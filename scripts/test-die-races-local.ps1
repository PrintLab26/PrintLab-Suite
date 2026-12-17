# Die slice 7 two-session race tests (D-202) on the local synthetic PostgreSQL.
# Creates a disposable, labelled copy of the installed herma_synthetic
# database (CREATE DATABASE ... TEMPLATE, which leaves it unchanged), adds the
# Storage stub and the four die migrations, commits the
# TEST ONLY race fixture, runs both sides of each race in parallel and checks
# the outcome. The database is dropped after a pass and kept after a failure
# (or with -Keep) for inspection. It never touches herma_synthetic, the
# retained HERMA race database, any hosted project or USB backup.
param([switch]$Keep)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$root = Join-Path $repo 'tmp\herma-postgres'
$bin = Join-Path $root 'runtime\pgsql\bin\psql.exe'
$passwordFile = Join-Path $root 'local-test-password.txt'
$expectedData = [IO.Path]::GetFullPath((Join-Path $root 'data')).Replace('\','/')
$tests = Join-Path $repo 'supabase\tests\concurrency'
$races = @('receipt_retry','receipt_double','preset_double','damaged_double','order_double','file_versions','save_vs_archive')
if (-not (Test-Path -LiteralPath $bin) -or -not (Test-Path -LiteralPath $passwordFile)) { throw 'Synthetic local PostgreSQL not prepared' }
if ($env:PGPASSWORD -or $env:PGSERVICE -or $env:PGOPTIONS -or $env:PGPASSFILE) { throw 'Unset PostgreSQL connection override variables before running' }
$database = 'die_race_' + ([guid]::NewGuid().ToString('N').Substring(0, 12))
$common = @('--no-psqlrc','--host=127.0.0.1','--port=55439','--username=herma_local_admin','--set=ON_ERROR_STOP=1','--quiet')
$env:PGPASSWORD = [IO.File]::ReadAllText($passwordFile)
$created = $false; $passed = $false
try {
  $check = & $bin @common '--dbname=herma_synthetic' --tuples-only --no-align --command="select current_database() || '|' || host(inet_server_addr()) || '|' || inet_server_port() || '|' || replace(current_setting('data_directory'), E'\\\\', '/');"
  if ($LASTEXITCODE -ne 0 -or $check.Trim() -ne "herma_synthetic|127.0.0.1|55439|$expectedData") { throw 'Refusing unexpected PostgreSQL target' }
  & $bin @common '--dbname=herma_synthetic' --command="create database $database template herma_synthetic" --command="comment on database $database is 'TEST ONLY disposable die slice 7 race database'"
  if ($LASTEXITCODE -ne 0) { throw 'Could not create the race database' }
  $created = $true
  $target = "--dbname=$database"
  $install = @('--single-transaction','--file',(Join-Path $PSScriptRoot 'herma-synthetic-storage.sql'))
  foreach ($migration in Get-ChildItem -LiteralPath (Join-Path $repo 'supabase\migrations') -Filter '20261217*_die_*.sql' | Sort-Object Name) { $install += @('--file',$migration.FullName) }
  if ($install.Count -ne 11) { throw 'Expected the four die migrations' }
  & $bin @common $target @install | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Installing migrations into the race database failed' }
  & $bin @common $target '--file' (Join-Path $tests 'die_races.setup.sql') | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Race fixture failed' }
  $session = Join-Path $tests 'die_race_session.sql'
  foreach ($race in $races) {
    $sides = foreach ($side in 'a','b') {
      Start-Process -FilePath $bin -NoNewWindow -PassThru -ArgumentList (@($common) + @($target,'--tuples-only',"--set=race=$race","--set=side=$side",'--file',"`"$session`""))
    }
    $sides | Wait-Process -Timeout 60
    foreach ($process in $sides) { if ($process.ExitCode -ne 0) { throw "Race $race session failed" } }
  }
  & $bin @common $target '--file' (Join-Path $tests 'die_races.verify.sql')
  if ($LASTEXITCODE -ne 0) { throw 'Die race verification failed' }
  $passed = $true
} finally {
  if ($created -and $passed -and -not $Keep) {
    & $bin @common '--dbname=herma_synthetic' --command="drop database $database;" | Out-Null
    Write-Output "Passed; disposable database $database dropped."
  } elseif ($created) { Write-Output "Kept disposable database $database for inspection." }
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}
