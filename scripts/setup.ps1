# One-time local setup on Windows PowerShell or PowerShell 7: Python virtual environment for the API
# and npm packages for the web app. Installs only the pinned packages from the lockfiles.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')

$apiDir = Join-Path $Script:Root 'apps/api'
$webDir = Join-Path $Script:Root 'apps/web'

if (-not (Test-Path -LiteralPath (Join-Path $apiDir '.venv'))) {
    if (Get-Command py -ErrorAction SilentlyContinue) { & py -3 -m venv (Join-Path $apiDir '.venv') }
    else { & python -m venv (Join-Path $apiDir '.venv') }
    if ($LASTEXITCODE -ne 0) { throw 'Could not create the virtual environment. Install Python 3.11 or newer.' }
}
$py = Get-ApiPython
& $py -m pip install --upgrade pip | Out-Null
& $py -m pip install -r (Join-Path $apiDir 'requirements.lock')
if ($LASTEXITCODE -ne 0) { throw 'pip install failed' }

Push-Location $webDir
try {
    & npm ci
    if ($LASTEXITCODE -ne 0) { throw 'npm ci failed' }
} finally { Pop-Location }

$envFile = Join-Path $Script:Root '.env'
if (-not (Test-Path -LiteralPath $envFile)) {
    Copy-Item (Join-Path $Script:Root '.env.example') $envFile
    Write-Host 'Created .env from .env.example.'
}
Write-Host 'Setup done. Next: create the database (see README), then scripts\dev.ps1'
