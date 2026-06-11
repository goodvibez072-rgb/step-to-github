# AmourScans — Flokinet Romania VPS Deployment Guide

This is the definitive step-by-step guide for deploying AmourScans on your
Flokinet (Romania) VPS. Follow every section in order.

---

## 0. Before You Start

You need:
- Your Flokinet VPS IP address (e.g. `185.x.x.x`)
- Root SSH credentials from the Flokinet control panel
- Your domain pointed at the VPS (or use the IP temporarily)
- This project folder (zip/upload from Replit or git clone)

---

## 1. Connect to Your VPS

```bash
ssh root@YOUR_VPS_IP
```

---

## 2. Initial Server Setup (run once)

```bash
# Update the OS
apt update && apt upgrade -y

# Install essentials
apt install -y curl git build-essential python3 pkg-config \
               nginx certbot python3-certbot-nginx sqlite3 ufw fail2ban

# Set up a basic firewall
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

# Install Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs

# Verify versions
node --version   # should be v20.x.x
npm --version
```

---

## 3. Upload the Project

**Option A — From Replit (recommended):**

On Replit, download the project as a ZIP, then from your local machine:

```bash
# Upload from your computer to the VPS
scp amourscans.zip root@YOUR_VPS_IP:/root/
```

Then on the VPS:

```bash
cd /root
unzip amourscans.zip
mv amourscans /opt/amourscans        # or whatever the folder is named
```

**Option B — Git clone (if you have a private repo):**

```bash
git clone https://yourrepo.git /opt/amourscans
```

---

## 4. Create App User & Directories

```bash
# Dedicated system user (no shell login for security)
useradd --system --shell /bin/false --home /opt/amourscans amourscans

# Ensure data directories exist
mkdir -p /opt/amourscans/data
mkdir -p /opt/amourscans/uploads
mkdir -p /opt/amourscans/public
```

---

## 5. Configure Environment Variables

```bash
cd /opt/amourscans

# Create .env from the template
cp .env.example .env

# Edit it
nano .env
```

**Minimum required values — change every REPLACE line:**

```env
NODE_ENV=production
PORT=3000
SITE_URL=https://yourdomain.com

DATABASE_PATH=/opt/amourscans/data/database.db
SESSIONS_PATH=/opt/amourscans/data/sessions.db

ADMIN_USERNAME=admin
ADMIN_PASSWORD=PickAStrongPassword123!
ADMIN_EMAIL=admin@yourdomain.com
```

**Generate your two secrets (run this on the VPS):**

```bash
node -e "console.log('SESSION_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
node -e "console.log('CSRF_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
```

Copy both lines into `.env`.

Save and exit nano: `Ctrl+O`, `Enter`, `Ctrl+X`

---

## 6. Install Dependencies & Build

```bash
cd /opt/amourscans

# Install all npm packages (compiles better-sqlite3 from source)
npm install

# If better-sqlite3 fails to compile, run:
# npm rebuild better-sqlite3

# Build the frontend (React) and backend bundle
npm run build
```

This produces:
- `dist/public/` — compiled React app (served as static files)
- `dist/index.js` — compiled Node.js server

---

## 7. Fix Permissions

```bash
chown -R amourscans:amourscans /opt/amourscans
chmod 700 /opt/amourscans/data
chmod 640 /opt/amourscans/.env
```

---

## 8. Install the systemd Service

```bash
# Copy the service file
cp /opt/amourscans/amourscans.service /etc/systemd/system/

# Reload systemd and enable the service
systemctl daemon-reload
systemctl enable amourscans

# Start it
systemctl start amourscans

# Check it is running
systemctl status amourscans
```

**View live logs at any time:**
```bash
journalctl -u amourscans -f
```

---

## 9. Configure Nginx (Reverse Proxy)

```bash
# Copy the config
cp /opt/amourscans/nginx.conf /etc/nginx/sites-available/amourscans

# Open it and replace yourdomain.com with your actual domain (or VPS IP)
nano /etc/nginx/sites-available/amourscans

# Enable the site
ln -s /etc/nginx/sites-available/amourscans /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default

# Test and reload Nginx
nginx -t
systemctl reload nginx
```

At this point your site should be reachable at `http://yourdomain.com` or
`http://YOUR_VPS_IP`.

---

## 10. Enable HTTPS (Free Let's Encrypt Certificate)

```bash
# Replace yourdomain.com with your actual domain
certbot --nginx -d yourdomain.com -d www.yourdomain.com
```

Follow the prompts. Certbot automatically edits your Nginx config and sets up
auto-renewal via a systemd timer.

**Test auto-renewal:**
```bash
certbot renew --dry-run
```

---

## 11. Smoke Test

```bash
# Should return {"csrfToken":"..."}
curl -s https://yourdomain.com/api/csrf-token

# Should return 401 (unauthenticated — that is correct)
curl -s https://yourdomain.com/api/auth/user
```

Then open your browser and visit `https://yourdomain.com`.

---

## 12. Post-Deployment Checklist

- [ ] Site loads with manga cards on the homepage
- [ ] Admin login works at `/admin` (username: `admin`, password from `.env`)
- [ ] Change the default admin password via the admin panel → Profile
- [ ] Upload a test chapter ZIP to verify the upload pipeline
- [ ] Restart the server and confirm data persists: `systemctl restart amourscans`
- [ ] Set up a weekly database backup cronjob (see below)

---

## 13. Automated Daily Backups

```bash
# Create backup script
cat > /opt/amourscans/backup.sh << 'EOF'
#!/bin/bash
cd /opt/amourscans
mkdir -p data/backups
sqlite3 data/database.db ".backup data/backups/db-$(date +%Y%m%d-%H%M%S).db"
# Keep only the last 14 backups
ls -t data/backups/db-*.db | tail -n +15 | xargs rm -f 2>/dev/null
EOF

chmod +x /opt/amourscans/backup.sh

# Run at 3 AM every day
(crontab -l 2>/dev/null; echo "0 3 * * * /opt/amourscans/backup.sh") | crontab -
```

---

## 14. Maintenance Commands

```bash
# View live logs
journalctl -u amourscans -f

# Restart after a code update
cd /opt/amourscans && npm run build && systemctl restart amourscans

# Stop / start
systemctl stop amourscans
systemctl start amourscans

# Check Nginx errors
nginx -t
journalctl -u nginx -n 50

# Check disk space
df -h /opt/amourscans

# Manual DB backup
sqlite3 /opt/amourscans/data/database.db ".backup /opt/amourscans/data/backups/manual-$(date +%Y%m%d).db"
```

---

## 15. Updating the App

When you have new code to deploy:

```bash
# Upload new files (from your local machine or Replit)
rsync -avz --exclude='.git' --exclude='node_modules' --exclude='data' \
      --exclude='.env' ./ root@YOUR_VPS_IP:/opt/amourscans/

# On the VPS:
cd /opt/amourscans
npm install
npm run build
chown -R amourscans:amourscans .
systemctl restart amourscans
systemctl status amourscans
```

---

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| `better-sqlite3` fails to compile | `apt install -y python3 build-essential && npm rebuild better-sqlite3` |
| Service won't start | `journalctl -u amourscans -n 50 --no-pager` |
| 502 Bad Gateway | App crashed — check `journalctl -u amourscans -f`, then restart |
| CSRF errors on login | Make sure `SITE_URL` in `.env` matches the domain you're accessing |
| File uploads fail | Check `chown -R amourscans /opt/amourscans/uploads` and Nginx `client_max_body_size` |
| SSL certificate fails | Make sure DNS A record points to your VPS IP and port 80 is open |
| Port 3000 not responding | `systemctl status amourscans` — check `PORT=3000` in `.env` |
| DB locked / corrupted | `cp data/database.db data/backups/emergency.db && systemctl restart amourscans` |
