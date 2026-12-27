# Delete and recreate the local database schema (alembic downgrade base, upgrade head),
# clear the API storage directory, then load the source registry again.
# Asks you to type "reset" first. -Yes skips the prompt. Refuses when VIRAASAT_ENV=production.
# Data kept only in a browser is not affected.
param([switch]$Yes)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')
Import-DotEnv
if ($env:VIRAASAT_ENV -eq 'production') {
    Write-Host 'Refusing to reset: VIRAASAT_ENV is production.'
    exit 2
}
$py = Get-ApiPython

$cliArgs = @('-m', 'viraasat.cli', 'reset')
if ($Yes) { $cliArgs += '--yes' }
Push-Location (Join-Path $Script:Root 'apps/api')
try {
    & $py @cliArgs
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    & $py -m viraasat.cli seed
    exit $LASTEXITCODE
} finally { Pop-Location }
