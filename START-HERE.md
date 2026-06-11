# AmourScans — VPS Setup for amurscans.com + Cloudflare

Follow these steps in order. Each one is short. You've got this.

---

## Step 1 — Set Cloudflare SSL mode (do this FIRST)

Log into Cloudflare → click your domain (`amurscans.com`) →
**SSL/TLS** → **Overview** → select **"Full"**

> **Why:** If it's set to "Flexible", logins will silently break —
> you'll log in and instantly be logged out again. "Full" fixes this.

---

## Step 2 — SSH into your VPS

```
ssh amourscans@185.146.232.2
```

(or however you normally connect)

---

## Step 3 — Install Node.js (only needed once)

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo bash -
sudo apt install -y nodejs build-essential python3 nginx
node --version    # should show v20.x.x
```

---

## Step 4 — Upload the app files

In FileZilla, upload the contents of this folder to `/home/amourscans/app/`
on the VPS. (Create the `app` folder if it doesn't exist.)

The VPS should then have: `/home/amourscans/app/package.json`

---

## Step 5 — Create your settings file

```bash
cd /home/amourscans/app
cp .env.example .env
nano .env
```

Set these values (change the ones marked ←):

```
NODE_ENV=production
PORT=3000
SITE_URL=https://amurscans.com

DATABASE_PATH=/home/amourscans/app/data/database.db
SESSIONS_PATH=/home/amourscans/app/data/sessions.db

ADMIN_USERNAME=admin
ADMIN_PASSWORD=PickSomethingStrong123!    ← change this
ADMIN_EMAIL=your@email.com               ← change this
```

Now generate two secret keys — run each command and copy the output into `.env`:

```bash
node -e "console.log('SESSION_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
node -e "console.log('CSRF_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
```

Save: `Ctrl+O` → `Enter` → `Ctrl+X`

---

## Step 6 — Install packages

```bash
cd /home/amourscans/app
npm install
```

This takes 1–3 minutes and compiles the database driver. You'll see a progress bar.

If you see an error about `better-sqlite3`, run:
```bash
npm rebuild better-sqlite3
```

---

## Step 7 — Set up Nginx

```bash
sudo cp /home/amourscans/app/nginx.conf /etc/nginx/sites-available/amourscans
sudo ln -sf /etc/nginx/sites-available/amourscans /etc/nginx/sites-enabled/amourscans
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

---

## Step 8 — Create the data folder and start the app

```bash
mkdir -p /home/amourscans/app/data
mkdir -p /home/amourscans/app/uploads

# Test it works first:
cd /home/amourscans/app
node dist/index.js
```

You should see `serving on http://0.0.0.0:3000`

Open your browser: **https://amurscans.com** — your site is live!

Press `Ctrl+C` to stop the test, then continue to Step 9.

---

## Step 9 — Keep it running permanently

```bash
# Install PM2 (keeps the app alive forever)
sudo npm install -g pm2

# Start the app
cd /home/amourscans/app
pm2 start dist/index.js --name amourscans

# Auto-start when server reboots
pm2 save
pm2 startup   ← copy and run the command it prints
```

---

## You're done!

- Site: **https://amurscans.com**
- Admin panel: **https://amurscans.com/admin**
- Username: `admin`  Password: whatever you set in Step 5

---

## Useful commands after setup

```bash
pm2 logs amourscans          # see live logs
pm2 restart amourscans       # restart after uploading updates
pm2 status                   # check if it's running
```

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Login works but immediately logs you out | Cloudflare SSL must be set to **"Full"** (see Step 1) |
| Site shows "502 Bad Gateway" | App isn't running — run `pm2 restart amourscans` |
| Can't reach the site at all | Check `sudo systemctl status nginx` and `pm2 status` |
| `better-sqlite3` error | Run `npm rebuild better-sqlite3` |
| Port issues / can't connect | Run `sudo ufw allow 80` and `sudo ufw allow 443` |
| "Cannot find module" | Run `npm install` again |
| Admin password forgotten | Edit `.env`, change `ADMIN_PASSWORD`, run `pm2 restart amourscans` |
