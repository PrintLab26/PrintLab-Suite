param([Parameter(Mandatory=$true)][ValidateSet('install','receive','offline','herma-mapping','herma-batch','herma-new-width','die-library','die-plates','die-orders','die-files','die-acceptance','sequence-rights','owner-check')][string]$Action)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$root = Join-Path $repo 'tmp\herma-postgres'
$bin = Join-Path $root 'runtime\pgsql\bin\psql.exe'
$passwordFile = Join-Path $root 'local-test-password.txt'
$expectedData = [IO.Path]::GetFullPath((Join-Path $root 'data')).Replace('\','/')
if (-not (Test-Path -LiteralPath $bin) -or -not (Test-Path -LiteralPath $passwordFile)) { throw 'Synthetic local PostgreSQL not prepared' }
if ($env:PGPASSWORD -or $env:PGSERVICE -or $env:PGOPTIONS -or $env:PGPASSFILE) { throw 'Unset PostgreSQL connection override variables before running' }
$env:PGPASSWORD = [IO.File]::ReadAllText($passwordFile)
try {
  $base = @('--no-psqlrc','--host=127.0.0.1','--port=55439','--username=herma_local_admin','--dbname=herma_synthetic','--set=ON_ERROR_STOP=1')
  $check = & $bin @base --tuples-only --no-align --command="select current_database() || '|' || host(inet_server_addr()) || '|' || inet_server_port() || '|' || replace(current_setting('data_directory'), E'\\\\', '/');"
  if ($LASTEXITCODE -ne 0 -or $check.Trim() -ne "herma_synthetic|127.0.0.1|55439|$expectedData") { throw 'Refusing unexpected PostgreSQL target' }
  if ($Action -eq 'install') {
    $args = @('--single-transaction','--file', (Join-Path $PSScriptRoot 'herma-synthetic-auth.sql'),'--file',(Join-Path $PSScriptRoot 'herma-synthetic-storage.sql'))
    foreach ($migration in Get-ChildItem -LiteralPath (Join-Path $repo 'supabase\migrations') -Filter '*.sql' | Sort-Object Name) { $args += @('--file',$migration.FullName) }
  } elseif ($Action -eq 'herma-mapping') {
    $args = @('--command','BEGIN','--file',(Join-Path $repo 'supabase\migrations\20261210100000_herma_product_mappings.sql'),'--file',(Join-Path $repo 'supabase\tests\database\herma_product_mappings.test.sql'),'--command','ROLLBACK')
  } elseif ($Action -eq 'herma-batch') {
    $args = @('--command','BEGIN','--file',(Join-Path $repo 'supabase\migrations\20261210100000_herma_product_mappings.sql'),'--file',(Join-Path $repo 'supabase\migrations\20261210110000_herma_receive_batch.sql'),'--file',(Join-Path $repo 'supabase\tests\database\herma_receive_batch.test.sql'),'--command','ROLLBACK')
  } elseif ($Action -eq 'herma-new-width') {
    $args = @('--command','BEGIN','--file',(Join-Path $repo 'supabase\migrations\20261210100000_herma_product_mappings.sql'),'--file',(Join-Path $repo 'supabase\migrations\20261210110000_herma_receive_batch.sql'),'--file',(Join-Path $repo 'supabase\migrations\20261210120000_herma_new_width_receipt.sql'),'--file',(Join-Path $repo 'supabase\tests\database\herma_receive_batch.test.sql'),'--file',(Join-Path $repo 'supabase\tests\database\herma_new_width_receipt.test.sql'),'--command','ROLLBACK')
  } elseif ($Action -eq 'owner-check') {
    $args = @('--command','BEGIN','--file',(Join-Path $repo 'supabase\migrations\20261222120000_am_i_designated_owner.sql'),'--file',(Join-Path $repo 'supabase\tests\database\am_i_designated_owner.test.sql'),'--command','ROLLBACK')
  } elseif ($Action -eq 'sequence-rights') {
    $args = @('--command','BEGIN','--file',(Join-Path $repo 'supabase\migrations\20261222090000_revoke_order_history_sequence_rights.sql'),'--file',(Join-Path $repo 'supabase\tests\database\sequence_client_rights.test.sql'),'--command','ROLLBACK')
  } elseif ($Action -eq 'die-acceptance') {
    # Slice 7 (D-202): every die test plus the lifecycle story, rolled back.
    $args = @('--command','BEGIN','--file',(Join-Path $PSScriptRoot 'herma-synthetic-storage.sql'))
    foreach ($migration in Get-ChildItem -LiteralPath (Join-Path $repo 'supabase\migrations') -Filter '20261217*_die_*.sql' | Sort-Object Name) { $args += @('--file',$migration.FullName) }
    foreach ($test in 'die_library_foundation','die_plates_and_alerts','die_orders_and_receipts','die_attachments','die_lifecycle') { $args += @('--file',(Join-Path $repo "supabase\tests\database\$test.test.sql")) }
    $args += @('--command','ROLLBACK')
  } elseif ($Action -eq 'die-files') {
    $args = @('--command','BEGIN','--file',(Join-Path $PSScriptRoot 'herma-synthetic-storage.sql'),'--file',(Join-Path $repo 'supabase\migrations\20261217090000_die_library_foundation.sql'),'--file',(Join-Path $repo 'supabase\migrations\20261217140000_die_plates_and_alerts.sql'),'--file',(Join-Path $repo 'supabase\migrations\20261217180000_die_orders_and_receipts.sql'),'--file',(Join-Path $repo 'supabase\migrations\20261217220000_die_attachments.sql'),'--file',(Join-Path $repo 'supabase\tests\database\die_library_foundation.test.sql'),'--file',(Join-Path $repo 'supabase\tests\database\die_plates_and_alerts.test.sql'),'--file',(Join-Path $repo 'supabase\tests\database\die_orders_and_receipts.test.sql'),'--file',(Join-Path $repo 'supabase\tests\database\die_attachments.test.sql'),'--command','ROLLBACK')
  } elseif ($Action -eq 'die-orders') {
    $args = @('--command','BEGIN','--file',(Join-Path $repo 'supabase\migrations\20261217090000_die_library_foundation.sql'),'--file',(Join-Path $repo 'supabase\migrations\20261217140000_die_plates_and_alerts.sql'),'--file',(Join-Path $repo 'supabase\migrations\20261217180000_die_orders_and_receipts.sql'),'--file',(Join-Path $repo 'supabase\tests\database\die_library_foundation.test.sql'),'--file',(Join-Path $repo 'supabase\tests\database\die_plates_and_alerts.test.sql'),'--file',(Join-Path $repo 'supabase\tests\database\die_orders_and_receipts.test.sql'),'--command','ROLLBACK')
  } elseif ($Action -eq 'die-plates') {
    $args = @('--command','BEGIN','--file',(Join-Path $repo 'supabase\migrations\20261217090000_die_library_foundation.sql'),'--file',(Join-Path $repo 'supabase\migrations\20261217140000_die_plates_and_alerts.sql'),'--file',(Join-Path $repo 'supabase\tests\database\die_library_foundation.test.sql'),'--file',(Join-Path $repo 'supabase\tests\database\die_plates_and_alerts.test.sql'),'--command','ROLLBACK')
  } elseif ($Action -eq 'die-library') {
    $args = @('--command','BEGIN','--file',(Join-Path $repo 'supabase\migrations\20261217090000_die_library_foundation.sql'),'--file',(Join-Path $repo 'supabase\tests\database\die_library_foundation.test.sql'),'--command','ROLLBACK')
  } else {
    $test = if ($Action -eq 'receive') { 'online_receive.test.sql' } else { 'offline_sync.test.sql' }
    $args = @('--command','BEGIN','--file',(Join-Path $repo "supabase\tests\database\$test"),'--command','ROLLBACK')
  }
  & $bin @base @args
  if ($LASTEXITCODE -ne 0) { throw "Synthetic $Action failed" }
} finally { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue }
