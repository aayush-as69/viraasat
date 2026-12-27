# Load the public source registry and, when VIRAASAT_DEMO_USERS_ENABLED=true outside production,
# demo accounts with a fictional sample case.
#   .\scripts\seed.ps1
#   .\scripts\seed.ps1 -DemoPassword 'choose-a-demo-password'
param([string]$DemoPassword)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')
Import-DotEnv
$py = Get-ApiPython

$cliArgs = @('-m', 'viraasat.cli', 'seed')
if ($DemoPassword) { $cliArgs += @('--demo-password', $DemoPassword) }
Push-Location (Join-Path $Script:Root 'apps/api')
try {
    & $py @cliArgs
    exit $LASTEXITCODE
} finally { Pop-Location }
