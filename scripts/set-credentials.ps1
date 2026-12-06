# Fills in BuildMate AI's credentials without showing them on screen.
#   Run from the BuildMate-AI folder:  powershell -ExecutionPolicy Bypass -File scripts\set-credentials.ps1
# - Input is hidden (like a password prompt) and is never printed.
# - A value that is already set is kept unless you choose to replace it.
# - Press Enter on an empty prompt to skip that value.
# - Writes only backend\.env and frontend\.env.local (both ignored by git).

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend\.env"
$frontend = Join-Path $root "frontend\.env.local"
foreach ($f in @($backend, $frontend)) {
    if (-not (Test-Path $f)) { throw "Missing file: $f" }
}

function Get-EnvValue([string]$file, [string]$key) {
    foreach ($line in [IO.File]::ReadAllLines($file)) {
        if ($line -match "^\s*$([regex]::Escape($key))\s*=(.*)$") { return $Matches[1].Trim() }
    }
    return ""
}

function Set-EnvValue([string]$file, [string]$key, [string]$value) {
    $lines = [System.Collections.Generic.List[string]]::new([IO.File]::ReadAllLines($file))
    $found = $false
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match "^\s*$([regex]::Escape($key))\s*=") {
            $lines[$i] = "$key=$value"
            $found = $true
        }
    }
    if (-not $found) { $lines.Add("$key=$value") }
    [IO.File]::WriteAllLines($file, $lines, [Text.UTF8Encoding]::new($false))
}

function Read-Hidden([string]$prompt) {
    $secure = Read-Host -Prompt $prompt -AsSecureString
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { return ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)).Trim() }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

function Ask([string]$label, [string]$file, [string]$key) {
    if (Get-EnvValue $file $key) {
        $answer = Read-Host "$label is already SET. Replace it? (y/N)"
        if ($answer -notmatch '^(y|yes)$') { return $null }
    }
    $value = Read-Hidden "$label (input hidden, Enter to skip)"
    if (-not $value) { Write-Host "  skipped" -ForegroundColor Yellow; return $null }
    return $value.Trim('"', "'")
}

Write-Host "`nBuildMate AI credentials`n" -ForegroundColor Cyan

# 1. Google Gemini (free key from https://aistudio.google.com/apikey)
$v = Ask "Gemini API key" $backend "GEMINI_API_KEY"
if ($v) {
    if ($v -notlike "AIza*" -and $v -notlike "AQ.*") { Write-Host "  warning: Gemini keys usually start with AIza" -ForegroundColor Yellow }
    Set-EnvValue $backend "GEMINI_API_KEY" $v; Write-Host "  saved" -ForegroundColor Green
}

# 2. Supabase project URL -> backend and frontend
$v = Ask "Supabase Project URL (https://<ref>.supabase.co)" $backend "SUPABASE_URL"
if ($v) {
    $v = $v.TrimEnd("/")
    if ($v -notmatch '^https://[a-z0-9-]+\.supabase\.(co|in)$') {
        Write-Host "  warning: expected the form https://<project-ref>.supabase.co" -ForegroundColor Yellow
    }
    Set-EnvValue $backend "SUPABASE_URL" $v
    Set-EnvValue $frontend "VITE_SUPABASE_URL" $v
    Write-Host "  saved to both files" -ForegroundColor Green
}

# 3. Supabase publishable key -> backend and frontend
$v = Ask "Supabase publishable key (sb_publishable_...)" $backend "SUPABASE_PUBLISHABLE_KEY"
if ($v) {
    if ($v -like "sb_secret_*") {
        Write-Host "  That is the SECRET key. It must not be used here. Nothing saved." -ForegroundColor Red
    } else {
        if ($v -notlike "sb_publishable_*" -and $v -notlike "eyJ*") {
            Write-Host "  warning: expected a key starting with sb_publishable_" -ForegroundColor Yellow
        }
        Set-EnvValue $backend "SUPABASE_PUBLISHABLE_KEY" $v
        Set-EnvValue $frontend "VITE_SUPABASE_PUBLISHABLE_KEY" $v
        Write-Host "  saved to both files" -ForegroundColor Green
    }
}

# 4. Database URL (driver prefix fixed automatically)
$v = Ask "Supabase Transaction pooler URI (postgresql://...:6543/postgres)" $backend "DATABASE_URL"
if ($v) {
    $v = $v -replace '^postgres(ql)?://', 'postgresql+asyncpg://'
    if ($v -match '\[YOUR-PASSWORD\]') {
        Write-Host "  The URI still contains [YOUR-PASSWORD]. Put your database password in. Nothing saved." -ForegroundColor Red
    } else {
        Set-EnvValue $backend "DATABASE_URL" $v
        Write-Host "  saved (driver prefix set to postgresql+asyncpg://)" -ForegroundColor Green
    }
}

# Same frontend values as backend, in case only the backend ones were filled earlier.
foreach ($pair in @(@("SUPABASE_URL", "VITE_SUPABASE_URL"), @("SUPABASE_PUBLISHABLE_KEY", "VITE_SUPABASE_PUBLISHABLE_KEY"))) {
    $b = Get-EnvValue $backend $pair[0]
    if ($b -and -not (Get-EnvValue $frontend $pair[1])) { Set-EnvValue $frontend $pair[1] $b }
}

Write-Host "`nStatus:" -ForegroundColor Cyan
foreach ($item in @(
        @($backend, "GEMINI_API_KEY"), @($backend, "SUPABASE_URL"), @($backend, "SUPABASE_PUBLISHABLE_KEY"),
        @($backend, "DATABASE_URL"), @($frontend, "VITE_SUPABASE_URL"), @($frontend, "VITE_SUPABASE_PUBLISHABLE_KEY"))) {
    $state = if (Get-EnvValue $item[0] $item[1]) { "SET" } else { "MISSING" }
    $color = if ($state -eq "SET") { "Green" } else { "Red" }
    Write-Host ("  {0,-32} {1}" -f $item[1], $state) -ForegroundColor $color
}
Write-Host ""
