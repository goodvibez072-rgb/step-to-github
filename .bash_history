sudo -i
ls -la /var/www/amurscans
cat /var/www/amurscans/DEPLOYMENT_STATUS.md
sudo systemctl status amurscans
sudo journalctl -u amurscans -n 50 --no-pager
cat /var/www/amurscans/package.json
cat /etc/nginx/sites-enabled/amurscans
cd /var/www/amurscans
npm run build
sudo systemctl restart amurscans
sudo systemctl status amurscans
sudo journalctl -u amurscans -n 20 --no-pager
cat /var/www/amurscans/server/index.ts
cat /var/www/amurscans/package.json
sed -i 's/"build": "vite build && esbuild server\/index.ts --platform=node --bundle --format=esm --outdir=dist --external:better-sqlite3 --external:canvas --external:sharp"/"build": "vite build \&\& esbuild server\/index.ts --platform=node --bundle --format=esm --outfile=dist\/index.js --external:better-sqlite3 --external:canvas --external:sharp --banner:js=\\"import { createRequire } from '\''module'\''; const require = createRequire(import.meta.url);\\""/' /var/www/amurscans/package.json
grep "build" /var/www/amurscans/package.json
npm run build
sudo systemctl restart amurscans
sudo systemctl status amurscans
sudo journalctl -u amurscans -n 20 --no-pager
tail -n 50 /var/www/amurscans/server/index.ts
tail -n 20 /var/www/amurscans/dist/index.js
head -n 100 /var/www/amurscans/server/index.ts
ls -la /var/www/amurscans/server
grep -r "listen" /var/www/amurscans/server
cat /var/www/amurscans/server/routes.ts
grep -r "createServer" /var/www/amurscans/server
head -n 50 /var/www/amurscans/server/routes.ts
head -n 100 /var/www/amurscans/server/routes.ts
head -n 50 /var/www/amurscans/server/routes.ts
grep -n "export async function registerRoutes" /var/www/amurscans/server/routes.ts
tail -n 100 /var/www/amurscans/server/routes.ts
ls -F
cd ~ && ls -F
ls -F amurscans_backup_20260605_145837/
cd /var/www/amurscans
ls -F /
ls -F amurscans_backup_20260605_145837/
ls -F
cat campus/README.md
cat campus/ROADMAP.md
cat campus/VPS_ARCHITECTURE.md
cat campus/KNOWN_ERRORS_AND_FIXES.md
journalctl -u amurscans -e
ls -la
-rw-r--r--  1 amurscans amurscans     3771 Mar 31  2024 .bashrc
drwx------  2 amurscans amurscans     4096 Jun  5 04:16 .cache
drwxrwxr-x  4 amurscans amurscans     4096 Jun  5 13:58 .config
drwxrwxr-x  3 amurscans amurscans     4096 Jun  5 14:14 .local
drwxrwxr-x  5 amurscans amurscans     4096 Jun  5 04:22 .npm
drwxrwxr-x  6 amurscans amurscans     4096 Jun  5 04:22 .nvm
-rw-r--r--  1 amurscans amurscans      807 Mar 31  2024 .profile
drwx------  2 amurscans amurscans     4096 Jun  5 04:10 .ssh
-rw-r--r--  1 amurscans amurscans        0 Jun  5 04:13 .sudo_as_admin_successful
drwxrwxr-x 13 amurscans amurscans     4096 Jun  5 15:43 0000000000000000000000000000000
-rw-rw-r--  1 amurscans amurscans 61765181 Jun  5 15:31 0000000000000000000000000000000.zip
drwxrwxr-x  2 amurscans amurscans     4096 Jun  5 13:58 .amurscans
drwxrwxr-x  2 amurscans amurscans     4096 Jun  5 13:58 .pm2
drwxrwxr-x  3 amurscans amurscans     4096 Jun  5 04:18 snap
amurscans@amurscan:~$
ps aux | grep -E "node|pm2|python"
ss -tunlp
ls -d */
pwdx 69949
cd /var/www/amurscans
ls -la
cat .env
ls -l /var/www/amurscans/data/
sqlite3 /var/www/amurscans/data/database.db ".tables"
sqlite3 /var/www/amurscans/data/database.db "SELECT COUNT(*) FROM mangas;"
sqlite3 /var/www/amurscans/data/database.db "SELECT * FROM users WHERE username='admin' OR email='goodvibez072@gmail.com';"
sqlite3 /var/www/amurscans/data/database.db "SELECT COUNT(*) FROM series;"
pm2 logs
find / -name pm2 2>/dev/null
./node_modules/.bin/pm2 list
npm list -g --depth=0
./node_modules/.bin/pm2 list
sudo netstat -tulpn | grep :3000
sudo ss -tulpn | grep :3000
sqlite3 /var/www/amurscans/data/database.db ".schema series"
sqlite3 /var/www/amurscans/data/database.db "SELECT * FROM series LIMIT 5;"
cat /etc/nginx/sites-enabled/default
ls -la /etc/nginx/sites-enabled/
cat /etc/nginx/sites-enabled/amurscans
ls -la /var/www/amurscans/dist/public
ls -R /var/www/amurscans/server
cat /var/www/amurscans/server/routes.ts
grep -E "manga|series" /var/www/amurscans/server/routes.ts
cat /var/www/amurscans/server/storage.ts
cat /var/www/amurscans/shared/schema.ts
grep -n "export const series =" /var/www/amurscans/shared/schema.ts
cat /var/www/amurscans/shared/schema.ts | grep -A 50 "export const series ="
sudo journalctl -u amurscans -n 100
curl -s http://127.0.0.1:3000/api/series | jq .
q

sudo nginx -t
sudo systemctl restart nginx
[200~sudo systemctl restart nginx~
sudo systemctl restart nginx
sudo systemctl status nginx
sudo tail -n 20 /var/log/nginx/error.log
df -h
pm2 list
pm2 logs --lines 20
sudo systemctl status amurscans
ls -la /etc/nginx/sites-enabled/
cat /etc/nginx/sites-enabled/amurscans.com
cat /etc/nginx/sites-enabled/amurscans
-rwxr-xr-x 1 root root 1871 Jun  8 02:59 amurscans
__manus_ec=$?; trap '' PIPE; printf "%d:%s\n" $__manus_ec "$PWD" 2>/dev/null >&3; trap - PIPE
sqlite3 /var/www/amurscans/data/database.db "SELECT id, title, isFeatured FROM series WHERE isFeatured = 'true' OR isFeatured = '1';"
sqlite3 /var/www/amurscans/data/database.db ".schema series"
sqlite3 /var/www/amurscans/data/database.db "SELECT id, title, is_featured FROM series WHERE is_featured = 'true' OR is_featured = '1';"
npm install
npm run build
pm2 restart all
pm2 logs
pm2 flush
pm2 logs
nano /home/amurscans/shared/schema.ts
npm run build
pm2 restart all
cd /home/amurscans
npm run build
pm2 restart all
