# Shared helpers for the Viraasat PowerShell scripts. Dot-source it; do not run it.

$Script:Root = Split-Path -Parent $PSScriptRoot

# Load KEY=VALUE lines from the repository's .env without overriding variables already set.
# Empty values are skipped so the application default applies.
function Import-DotEnv {
    param([string]$Path = (Join-Path $Script:Root '.env'))
    if (-not (Test-Path -LiteralPath $Path)) { return }
    foreach ($line in Get-Content -LiteralPath $Path) {
        $l = $line.Trim()
        if ($l -eq '' -or $l.StartsWith('#')) { continue }
        $i = $l.IndexOf('=')
        if ($i -lt 1) { continue }
        $key = $l.Substring(0, $i).Trim()
        $val = $l.Substring($i + 1).Trim().Trim('"').Trim("'")
        if ($key -notmatch '^[A-Za-z_][A-Za-z0-9_]*$' -or $val -eq '') { continue }
        if (-not (Test-Path -LiteralPath "Env:$key")) { Set-Item -LiteralPath "Env:$key" -Value $val }
    }
}

# The API's Python inside the project virtual environment (Windows or Unix layout).
function Get-ApiPython {
    $win = Join-Path $Script:Root 'apps/api/.venv/Scripts/python.exe'
    $nix = Join-Path $Script:Root 'apps/api/.venv/bin/python'
    if (Test-Path -LiteralPath $win) { return $win }
    if (Test-Path -LiteralPath $nix) { return $nix }
    throw 'No Python environment at apps/api/.venv. Run scripts/setup.ps1 first.'
}

# Stop a process and its children (uvicorn --reload starts a child process).
function Stop-Tree {
    param($Process)
    if (-not $Process -or $Process.HasExited) { return }
    if ($IsWindows -or $env:OS -eq 'Windows_NT') {
        & taskkill /PID $Process.Id /T /F | Out-Null
    } else {
        Stop-Process -Id $Process.Id -ErrorAction SilentlyContinue
    }
}
