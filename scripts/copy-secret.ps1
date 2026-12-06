# Copies one value from backend\.env to the clipboard without showing it, for pasting into
# a hosting dashboard (Render).
#   powershell -ExecutionPolicy Bypass -File scripts\copy-secret.ps1 GEMINI_API_KEY
#   powershell -ExecutionPolicy Bypass -File scripts\copy-secret.ps1 DATABASE_URL
param([Parameter(Mandatory = $true)][string]$Key)

$allowed = @("GEMINI_API_KEY", "DATABASE_URL")
if ($allowed -notcontains $Key) { Write-Host "Use one of: $($allowed -join ', ')" -ForegroundColor Red; exit 1 }

$envFile = Join-Path (Split-Path -Parent $PSScriptRoot) "backend\.env"
$value = $null
foreach ($line in [IO.File]::ReadAllLines($envFile)) {
    if ($line -match "^\s*$([regex]::Escape($Key))\s*=(.*)$") { $value = $Matches[1].Trim() }
}
if (-not $value) { Write-Host "$Key is MISSING in backend\.env" -ForegroundColor Red; exit 1 }

Set-Clipboard -Value $value
Write-Host "$Key copied to the clipboard (not shown). Paste it into Render with Ctrl+V." -ForegroundColor Green
