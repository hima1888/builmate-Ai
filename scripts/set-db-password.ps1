# Asks only for the Supabase database password, builds DATABASE_URL, tests it, and saves it.
#   powershell -ExecutionPolicy Bypass -File scripts\set-db-password.ps1
# The password is hidden while you type and is never printed.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root "backend\.env"
$python = Join-Path $root "backend\.venv\Scripts\python.exe"

$ref = "fmgrivmisbfybvjjjzdi"
$hostName = "aws-0-ap-south-1.pooler.supabase.com"

Write-Host "`nBuildMate AI - database password`n" -ForegroundColor Cyan
Write-Host "Type the database password you set in Supabase, then press Enter."
Write-Host "(Nothing shows while you type. That is normal.)`n"

$secure = Read-Host -Prompt "Database password" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $pw = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
if (-not $pw) { Write-Host "`nNo password typed. Nothing saved." -ForegroundColor Yellow; exit 1 }

$enc = [Uri]::EscapeDataString($pw)
$url = "postgresql+asyncpg://postgres.${ref}:${enc}@${hostName}:6543/postgres"

Write-Host "`nTesting the connection..." -ForegroundColor Cyan
$env:BM_TEST_URL = $url
$test = @'
import asyncio, os, sys
import asyncpg
url = os.environ["BM_TEST_URL"].replace("postgresql+asyncpg://", "postgresql://")
async def main():
    c = await asyncpg.connect(url, timeout=20, statement_cache_size=0)
    v = await c.fetchval("select version_num from public.alembic_version")
    await c.close()
    print("OK", v)
try:
    asyncio.run(main())
except asyncpg.InvalidPasswordError:
    print("WRONG_PASSWORD"); sys.exit(2)
except Exception as e:
    print("ERROR " + type(e).__name__); sys.exit(3)
'@
$result = $test | & $python -
Remove-Item Env:BM_TEST_URL

if ($LASTEXITCODE -ne 0) {
    if ($result -match "WRONG_PASSWORD") {
        Write-Host "That password did not work. Check it (or reset it again in Supabase) and run this once more." -ForegroundColor Red
    } else {
        Write-Host "Could not connect ($result). Nothing saved." -ForegroundColor Red
    }
    exit 1
}

$lines = [System.Collections.Generic.List[string]]::new([IO.File]::ReadAllLines($envFile))
$found = $false
for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match '^\s*DATABASE_URL\s*=') { $lines[$i] = "DATABASE_URL=$url"; $found = $true }
}
if (-not $found) { $lines.Add("DATABASE_URL=$url") }
[IO.File]::WriteAllLines($envFile, $lines, [Text.UTF8Encoding]::new($false))

Write-Host "Connected and saved. DATABASE_URL is SET." -ForegroundColor Green
Write-Host "Go back to the chat and type: done`n" -ForegroundColor Green
