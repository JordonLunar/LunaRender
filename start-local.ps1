$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "=== LunaRender ===" -ForegroundColor Cyan

Push-Location $Root

Write-Host "`n[1/4] Initializing MongoDB replica set..." -ForegroundColor Yellow
npm run init:mongo
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`n[2/4] Starting SFTP server on port 2222..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root'; npm run start:sftp" -WindowStyle Minimized

Write-Host "`n[3/4] Starting file server on port 8080..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root'; npm run start:files" -WindowStyle Minimized

Start-Sleep -Seconds 2

Write-Host "`n[4/4] Starting o!rdr server on port 3002..." -ForegroundColor Yellow
Write-Host "Press Ctrl+C in this window to stop the main server." -ForegroundColor DarkGray
Write-Host "SFTP and file-server windows run separately." -ForegroundColor DarkGray
npm start

Pop-Location
