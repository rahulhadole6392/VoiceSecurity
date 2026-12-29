<#
.SYNOPSIS
    One-command Windows demo launcher for VoiceSecurity-Round2.
.DESCRIPTION
    1) Starts the unified Flask backend (.venv\Scripts\python.exe backend\server.py) on port 5000.
    2) Starts a Cloudflare quick tunnel (cloudflared tunnel --url http://127.0.0.1:5000) if available.
    3) Prints instructions to start the laptop SOC dashboard (frontend\ -> npm run dev).
#>

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$VenvPython = Join-Path $RepoRoot ".venv\Scripts\python.exe"
$ServerScript = Join-Path $RepoRoot "backend\server.py"

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  VOICE.DEF SOC - VoiceSecurity-Round2 Live Demo Launcher" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

if (-not (Test-Path $VenvPython)) {
    Write-Host "[ERROR] Virtual environment Python not found at: $VenvPython" -ForegroundColor Red
    Write-Host "        Create it first with: uv venv --python 3.11 .venv" -ForegroundColor Yellow
    exit 1
}

if (-not (Test-Path $ServerScript)) {
    Write-Host "[ERROR] Backend server script not found at: $ServerScript" -ForegroundColor Red
    exit 1
}

# 1) Launch unified Flask backend
Write-Host "[1/3] Starting Flask backend on http://127.0.0.1:5000 ..." -ForegroundColor Green
Start-Process -FilePath "powershell.exe" -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$RepoRoot'; & '$VenvPython' 'backend\server.py'"
) -WindowStyle Normal

Start-Sleep -Seconds 2

# 2) Launch cloudflared HTTPS quick tunnel (for phone mic access -> /mobile)
$Cloudflared = Get-Command "cloudflared" -ErrorAction SilentlyContinue
if ($Cloudflared) {
    Write-Host "[2/3] Starting Cloudflare HTTPS quick tunnel ..." -ForegroundColor Green
    Start-Process -FilePath "powershell.exe" -ArgumentList @(
        "-NoExit",
        "-Command",
        "cloudflared tunnel --url http://127.0.0.1:5000"
    ) -WindowStyle Normal
    Write-Host "      Copy the https://*.trycloudflare.com URL from the tunnel window" -ForegroundColor Gray
    Write-Host "      and open  <URL>/mobile  on your phone!" -ForegroundColor Yellow
} else {
    Write-Host "[2/3] 'cloudflared' not found in PATH — skipping tunnel." -ForegroundColor Yellow
    Write-Host "      To expose /mobile over HTTPS to phones, install with:" -ForegroundColor Gray
    Write-Host "        winget install Cloudflare.cloudflared" -ForegroundColor Gray
    Write-Host "      Local desktop test URL: http://127.0.0.1:5000/mobile" -ForegroundColor Cyan
}

# 3) Frontend SOC Dashboard reminder
Write-Host ""
Write-Host "[3/3] Start the laptop SOC dashboard in another terminal:" -ForegroundColor Green
Write-Host "        cd frontend" -ForegroundColor White
Write-Host "        npm run dev" -ForegroundColor White
Write-Host ""
Write-Host "Useful endpoints:" -ForegroundColor Cyan
Write-Host "  Health check : http://127.0.0.1:5000/health"
Write-Host "  SSE stream   : http://127.0.0.1:5000/api/stream"
Write-Host "  Mobile tap   : http://127.0.0.1:5000/mobile"
Write-Host "  Hot-reload   : Invoke-RestMethod -Method Post http://127.0.0.1:5000/api/models/reload"
Write-Host ""
