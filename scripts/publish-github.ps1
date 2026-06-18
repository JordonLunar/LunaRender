# Create the LunaRender GitHub repository and push.
# Requires: GitHub CLI (winget install GitHub.cli) and `gh auth login`

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $Root

Write-Host "Checking GitHub authentication..." -ForegroundColor Cyan
gh auth status 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Log in to GitHub first:" -ForegroundColor Yellow
    gh auth login --hostname github.com --git-protocol https --web
}

Write-Host "Creating public repo JordonLunar/LunaRender..." -ForegroundColor Cyan
if (git remote get-url origin 2>$null) {
    git remote remove origin
}
gh repo create LunaRender --public --description "Self-hosted osu! replay video renderer (LunaRender)" --source . --remote origin --push

Write-Host "Done: https://github.com/JordonLunar/LunaRender" -ForegroundColor Green
