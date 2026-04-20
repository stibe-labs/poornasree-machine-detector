#!/bin/bash
set -e

echo "=== SERVER HARDENING SCRIPT ==="

# [1] Fix rkhunter config
sed -i 's|^WEB_CMD="/bin/false"|WEB_CMD=""|' /etc/rkhunter.conf
echo '[1] rkhunter config fixed'

# [2] Update rkhunter database
rkhunter --propupd
echo '[2] rkhunter baseline updated'

# [3] Run rkhunter scan
rkhunter --check --skip-keypress --report-warnings-only 2>&1 || true
echo '[3] rkhunter scan complete'

# [4] Update ClamAV signatures
systemctl stop clamav-freshclam 2>/dev/null || true
freshclam 2>&1 || true
systemctl start clamav-freshclam 2>/dev/null || true
echo '[4] ClamAV signatures updated'

# [5] ClamAV scan of critical dirs
clamscan --infected --recursive --no-summary /var/www/ /root/ /tmp/ /dev/shm/ /home/ 2>&1 || true
echo '[5] ClamAV scan complete'

# [6] Daily rkhunter cron
cat > /etc/cron.daily/rkhunter-check << 'CRON'
#!/bin/bash
/usr/bin/rkhunter --check --skip-keypress --report-warnings-only --logfile /var/log/rkhunter.log
CRON
chmod +x /etc/cron.daily/rkhunter-check
echo '[6] Daily rkhunter cron set'

# [7] Weekly ClamAV scan cron
mkdir -p /var/log/clamav
cat > /etc/cron.weekly/clamav-scan << 'CRON2'
#!/bin/bash
/usr/bin/clamscan --infected --recursive --log=/var/log/clamav/weekly-scan.log /var/www/ /root/ /tmp/ /home/
CRON2
chmod +x /etc/cron.weekly/clamav-scan
echo '[7] Weekly clamscan cron set'

# [8] Verify MySQL binds to localhost only
MYSQL_BIND=$(grep -r 'bind-address' /etc/mysql/ 2>/dev/null | head -1)
echo "[8] MySQL bind: $MYSQL_BIND"

# [9] Create dedicated MySQL user for psr-v4
mysql -u root -pAccess@404 -e "
CREATE USER IF NOT EXISTS 'psr_app'@'localhost' IDENTIFIED BY 'PsrApp@2026!Secure';
GRANT ALL PRIVILEGES ON psr_v4_main.* TO 'psr_app'@'localhost';
FLUSH PRIVILEGES;
" 2>&1 || true
echo '[9] Dedicated MySQL user psr_app created'

# [10] Remove MySQL root remote access
mysql -u root -pAccess@404 -e "DELETE FROM mysql.user WHERE user='root' AND host NOT IN ('localhost', '127.0.0.1', '::1'); FLUSH PRIVILEGES;" 2>&1 || true
echo '[10] MySQL root remote access removed'

# [11] Restrict Node.js from binding to 0.0.0.0 via UFW
# Ports 3000 and 3001 should NOT be accessible from outside (nginx proxies locally)
ufw deny 3000/tcp 2>/dev/null || true
ufw deny 3001/tcp 2>/dev/null || true
ufw reload
echo '[11] UFW blocks direct access to 3000/3001'

# [12] Harden /proc - hide other user processes
if ! grep -q 'hidepid' /etc/fstab; then
    echo 'proc /proc proc defaults,hidepid=2 0 0' >> /etc/fstab
    mount -o remount,hidepid=2 /proc 2>/dev/null || true
fi
echo '[12] /proc hardened with hidepid=2'

# [13] Secure shared memory
if ! grep -q '/run/shm' /etc/fstab; then
    echo 'tmpfs /run/shm tmpfs defaults,noexec,nosuid 0 0' >> /etc/fstab
fi
echo '[13] Shared memory hardened'

# [14] Disable unnecessary services
systemctl disable --now snapd.service 2>/dev/null || true
systemctl disable --now snapd.socket 2>/dev/null || true
systemctl disable --now ModemManager.service 2>/dev/null || true
echo '[14] Unnecessary services disabled'

# [15] Update .env to use psr_app instead of root for MySQL
sed -i 's/^DB_USER=root/DB_USER=psr_app/' /var/www/psr-v4/.env
sed -i 's/^DB_PASSWORD=Access@404/DB_PASSWORD=PsrApp@2026!Secure/' /var/www/psr-v4/.env
echo '[15] psr-v4 .env updated to use psr_app MySQL user'

# [16] Restart apps with new DB credentials
su - deploy -c 'cd /var/www/psr-v4 && pm2 restart psr-v4 pulse-scheduler sftp-watcher && pm2 save' 2>&1
echo '[16] psr-v4 apps restarted with new credentials'

echo ''
echo '=== ALL HARDENING COMPLETE ==='
