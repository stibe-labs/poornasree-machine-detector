# deploy.ps1 - Deploy machine-detector to VPS
# Same pattern as psr-v4: tar locally, scp once, single ssh session
# Usage: cd P:\machine-detector ; .\deploy\deploy.ps1

$REMOTE = "poornasree-v4"
$DEST  = "/var/www/machine-detector"
$TAR   = "$env:TEMP\machine-detector-deploy.tar.gz"
$ROOT  = Split-Path $PSScriptRoot -Parent

Write-Host ""
Write-Host "[1/4] Creating tarball (excluding node_modules, logs)..." -ForegroundColor Cyan
Push-Location $ROOT
tar -czf $TAR --exclude=node_modules --exclude=logs --exclude=.git --exclude=deploy `
  src scripts ecosystem.config.js package.json package-lock.json
Pop-Location
Write-Host "  tarball: $TAR"

Write-Host ""
Write-Host "[2/4] Uploading tarball..." -ForegroundColor Cyan
scp $TAR "${REMOTE}:/tmp/machine-detector-deploy.tar.gz"
if ($LASTEXITCODE -ne 0) { Write-Error "Upload failed"; exit 1 }

Write-Host ""
Write-Host "[3/4] Uploading .env..." -ForegroundColor Cyan
$envFile = Join-Path $ROOT ".env"
scp $envFile "${REMOTE}:${DEST}/.env"
if ($LASTEXITCODE -ne 0) { Write-Warning ".env upload failed - ensure it exists on server" }

Write-Host ""
Write-Host "[4/4] Extracting, installing dependencies, restarting PM2..." -ForegroundColor Cyan
ssh $REMOTE "mkdir -p $DEST/logs && cd $DEST && tar -xzf /tmp/machine-detector-deploy.tar.gz && rm /tmp/machine-detector-deploy.tar.gz && npm install --omit=dev && pm2 startOrRestart ecosystem.config.js --only machine-detector && pm2 save"
if ($LASTEXITCODE -ne 0) { Write-Error "Remote setup failed"; exit 1 }

Remove-Item $TAR -Force

Write-Host ""
Write-Host "Deploy complete. machine-detector running on port 3001." -ForegroundColor Green
Write-Host "  Status : ssh $REMOTE pm2 status"
Write-Host "  Logs   : ssh $REMOTE pm2 logs machine-detector"