# Start the API (with auto-reload) and the Next.js dev server. Ctrl+C stops both.
#   .\scripts\dev.ps1             migrate, then start both
#   .\scripts\dev.ps1 -NoMigrate  skip `alembic upgrade head`
param([switch]$NoMigrate)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')
Import-DotEnv
$py = Get-ApiPython

$apiPort = if ($env:API_PORT) { $env:API_PORT } else { '8000' }
$webPort = if ($env:WEB_PORT) { $env:WEB_PORT } else { '3000' }
if (-not $env:VIRAASAT_API_URL) { $env:VIRAASAT_API_URL = "http://127.0.0.1:$apiPort" }
$apiDir = Join-Path $Script:Root 'apps/api'
$webDir = Join-Path $Script:Root 'apps/web'

if (-not $NoMigrate) {
    Push-Location $apiDir
    try {
        & $py -m alembic upgrade head
        if ($LASTEXITCODE -ne 0) { throw 'Migration failed. Is PostgreSQL running and VIRAASAT_DATABASE_URL right?' }
    } finally { Pop-Location }
}

$api = Start-Process -FilePath $py -WorkingDirectory $apiDir -NoNewWindow -PassThru `
    -ArgumentList '-m', 'uvicorn', 'viraasat.main:app', '--reload', '--host', '127.0.0.1', '--port', $apiPort
Write-Host "API: http://127.0.0.1:$apiPort/v1/docs   Web: http://localhost:$webPort"

Push-Location $webDir
try {
    & npx next dev -p $webPort
} finally {
    Pop-Location
    Stop-Tree $api
}
