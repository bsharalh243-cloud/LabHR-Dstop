param(
  [int]$Port = 4173
)

$ErrorActionPreference = 'Stop'

# Locate ready web app folder (bundled web-app first, then ..\dist, then .\dist)
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$appRoot = Split-Path -Parent $scriptDir
$bundledWebApp = Join-Path $scriptDir 'web-app'
if (Test-Path (Join-Path $bundledWebApp 'index.html')) {
  $distRoot = $bundledWebApp
  if (-not (Test-Path (Join-Path $appRoot 'dist\index.html'))) {
    $appRoot = $scriptDir
  }
} elseif (Test-Path (Join-Path $appRoot 'dist\index.html')) {
  $distRoot = Join-Path $appRoot 'dist'
} else {
  $appRoot = $scriptDir
  $distRoot = Join-Path $scriptDir 'dist'
}
$distRoot = [System.IO.Path]::GetFullPath($distRoot)
$distPrefix = if ($distRoot.EndsWith('\')) { $distRoot } else { "$distRoot\" }

if (-not (Test-Path (Join-Path $distRoot 'index.html'))) {
  Write-Host '[ERROR] Could not find web-app\index.html or dist\index.html.' -ForegroundColor Red
  exit 1
}

$dataDir = Join-Path $appRoot 'data'
$backupsDir = Join-Path $dataDir 'backups'
if (-not (Test-Path $dataDir)) { New-Item -ItemType Directory -Path $dataDir -Force | Out-Null }
if (-not (Test-Path $backupsDir)) { New-Item -ItemType Directory -Path $backupsDir -Force | Out-Null }

$dbPath = Join-Path $dataDir 'LabHR_DB.accdb'
$fileMirrorPath = Join-Path $dataDir 'LabHR_DB.db.json'
$url = "http://127.0.0.1:$Port/"
$maxBodyBytes = 104857600 # 100 MB local payload ceiling; Access chunks are committed transactionally
$chunkSize = 20000
$maxBackupsKeep = 25

function Write-StartupLog([string]$msg) {
  try {
    $logPath = Join-Path $dataDir 'server-startup.log'
    $ts = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    Add-Content -Path $logPath -Value "[$ts] $msg" -Encoding UTF8
  } catch {}
}

function Open-AppWindow([string]$targetUrl) {
  # Open in a normal full browser tab (identical to preview - no --app frameless mode)
  $pf86 = ${env:ProgramFiles(x86)}
  $localApp = $env:LOCALAPPDATA
  $chromePaths = @(
    $(Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
    $(if ($pf86) { Join-Path $pf86 'Google\Chrome\Application\chrome.exe' }),
    $(if ($localApp) { Join-Path $localApp 'Google\Chrome\Application\chrome.exe' })
  ) | Where-Object { $_ }
  foreach ($cp in $chromePaths) {
    if (Test-Path $cp) {
      Start-Process -FilePath $cp -ArgumentList @($targetUrl)
      return
    }
  }
  $edgePaths = @(
    $(if ($pf86) { Join-Path $pf86 'Microsoft\Edge\Application\msedge.exe' }),
    $(Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe')
  ) | Where-Object { $_ }
  foreach ($ep in $edgePaths) {
    if (Test-Path $ep) {
      Start-Process -FilePath $ep -ArgumentList @($targetUrl)
      return
    }
  }
  Start-Process $targetUrl
}

function Test-LabHRServerRunning([int]$checkPort) {
  try {
    $req = [System.Net.HttpWebRequest]::Create("http://127.0.0.1:$checkPort/api/access/status")
    $req.Timeout = 1500
    $req.ReadWriteTimeout = 1500
    $req.Method = 'GET'
    $res = $req.GetResponse()
    try {
      $sr = New-Object System.IO.StreamReader ($res.GetResponseStream(), [System.Text.Encoding]::UTF8)
      $txt = $sr.ReadToEnd()
      $sr.Close()
      return ($txt -like '*"available":*')
    } finally {
      $res.Close()
    }
  } catch {
    return $false
  }
}

function Detect-AceProvider {
  try {
    $enum = New-Object System.Data.OleDb.OleDbEnumerator
    $dt = $enum.GetElements()
    $names = @($dt | ForEach-Object { [string]$_.SOURCES_NAME })
    if ($names -contains 'Microsoft.ACE.OLEDB.16.0') { return 'Microsoft.ACE.OLEDB.16.0' }
    if ($names -contains 'Microsoft.ACE.OLEDB.12.0') { return 'Microsoft.ACE.OLEDB.12.0' }
  } catch {}
  return ''
}

function Test-MsAccessCom {
  try {
    $t = [Type]::GetTypeFromProgID('Access.Application')
    return ($null -ne $t)
  } catch {
    return $false
  }
}

$script:AceProvider = Detect-AceProvider
$script:HasMsAccessCom = Test-MsAccessCom
$script:AccessError = ''
$script:AccessReady = $false
$script:LastBackupFile = $null
$script:LastAutoBackupUtc = [DateTime]::MinValue

function Get-ConnString {
  return "Provider=$($script:AceProvider);Data Source=$dbPath;Persist Security Info=False;"
}

function Ensure-AccessDatabase {
  if ([string]::IsNullOrEmpty($script:AceProvider)) {
    $script:AccessReady = $false
    $script:AccessError = 'Microsoft ACE OLEDB provider not installed (install Access or accessdatabaseengine_X64.exe).'
    return $false
  }

  try {
    if (-not (Test-Path $dbPath)) {
      $created = $false
      try {
        $cat = New-Object -ComObject ADOX.Catalog
        $cat.Create("Provider=$($script:AceProvider);Data Source=$dbPath;") | Out-Null
        [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($cat)
        $created = (Test-Path $dbPath)
      } catch {
        $created = $false
      }

      if (-not $created -and $script:HasMsAccessCom) {
        $acc = $null
        try {
          $acc = New-Object -ComObject Access.Application
          $acc.Visible = $false
          $acc.NewCurrentDatabase($dbPath)
          $acc.CloseCurrentDatabase()
          $acc.Quit()
          $created = (Test-Path $dbPath)
        } finally {
          if ($null -ne $acc) {
            try { [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($acc) } catch {}
          }
        }
      }

      if (-not $created) {
        $script:AccessReady = $false
        $script:AccessError = 'Could not auto-create LabHR_DB.accdb. Check folder permissions and ACE/ADOX installation.'
        return $false
      }
      Write-Host "[OK] Auto-created Microsoft Access database: $dbPath" -ForegroundColor Green
    }

    # Ensure authoritative lossless state table exists inside LabHR_DB.accdb
    $conn = New-Object System.Data.OleDb.OleDbConnection (Get-ConnString)
    try {
      $conn.Open()
      $tables = $conn.GetSchema('Tables')
      $exists = $false
      foreach ($row in $tables.Rows) {
        if ([string]$row['TABLE_NAME'] -ieq 'tblAppStateStore') {
          $exists = $true
          break
        }
      }
      if (-not $exists) {
        $cmd = $conn.CreateCommand()
        $cmd.CommandText = 'CREATE TABLE [tblAppStateStore] ([StoreKey] TEXT(64), [ChunkIndex] LONG, [Version] LONG, [UpdatedAt] TEXT(40), [Payload] MEMO, CONSTRAINT [PK_tblAppStateStore] PRIMARY KEY ([StoreKey], [ChunkIndex]))'
        [void]$cmd.ExecuteNonQuery()
      }
    } finally {
      if ($conn.State -ne 'Closed') { $conn.Close() }
      $conn.Dispose()
    }

    $script:AccessReady = $true
    $script:AccessError = ''
    return $true
  } catch {
    $script:AccessReady = $false
    $script:AccessError = $_.Exception.Message
    return $false
  }
}

function Prune-OldBackups([string]$pattern) {
  try {
    $old = Get-ChildItem -Path $backupsDir -Filter $pattern -File -ErrorAction SilentlyContinue |
      Sort-Object LastWriteTimeUtc -Descending |
      Select-Object -Skip $maxBackupsKeep
    foreach ($f in $old) {
      Remove-Item -Path $f.FullName -Force -ErrorAction SilentlyContinue
    }
  } catch {}
}

function Create-DiskBackup {
  $stamp = (Get-Date).ToString('yyyy-MM-dd_HH-mm-ss')
  $createdName = $null
  $createdSize = 0
  if ((Test-Path $dbPath) -and $script:AccessReady) {
    $dest = Join-Path $backupsDir "LabHR_DB_$stamp.accdb"
    Copy-Item -Path $dbPath -Destination $dest -Force
    $createdName = [System.IO.Path]::GetFileName($dest)
    $createdSize = [math]::Round((Get-Item $dest).Length / 1KB, 1)
    Prune-OldBackups 'LabHR_DB_*.accdb'
  }
  if (Test-Path $fileMirrorPath) {
    $destJson = Join-Path $backupsDir "LabHR_DB_$stamp.db.json"
    Copy-Item -Path $fileMirrorPath -Destination $destJson -Force
    if ($null -eq $createdName) {
      $createdName = [System.IO.Path]::GetFileName($destJson)
      $createdSize = [math]::Round((Get-Item $destJson).Length / 1KB, 1)
    }
    Prune-OldBackups 'LabHR_DB_*.db.json'
  }
  if ($null -ne $createdName) {
    $script:LastBackupFile = $createdName
    $script:LastAutoBackupUtc = [DateTime]::UtcNow
  }
  return @{ file = $createdName; sizeKb = $createdSize }
}

function Get-AccessMeta {
  $updatedAt = $null
  $version = 0
  $tablesCount = 0
  $queriesCount = 0
  $schemaVersion = 0
  $schemaSyncedAt = $null
  if ($script:AccessReady -and (Test-Path $dbPath)) {
    $conn = New-Object System.Data.OleDb.OleDbConnection (Get-ConnString)
    try {
      $conn.Open()
      $tbls = $conn.GetSchema('Tables')
      foreach ($r in $tbls.Rows) {
        $tt = [string]$r['TABLE_TYPE']
        $tn = [string]$r['TABLE_NAME']
        if ($tt -eq 'TABLE' -and $tn -notlike 'MSys*' -and $tn -ne 'tblAppStateStore') {
          $tablesCount++
        }
      }
      try {
        $views = $conn.GetSchema('Views')
        $queriesCount = $views.Rows.Count
      } catch { $queriesCount = 0 }
      try {
        $schemaCmd = $conn.CreateCommand()
        $schemaCmd.CommandText = "SELECT TOP 1 [Version], [UpdatedAt] FROM [tblAppStateStore] WHERE [StoreKey]='schema' ORDER BY [ChunkIndex] ASC"
        $schemaReader = $schemaCmd.ExecuteReader()
        if ($schemaReader.Read()) {
          if (-not $schemaReader.IsDBNull(0)) { $schemaVersion = [int]$schemaReader.GetValue(0) }
          if (-not $schemaReader.IsDBNull(1)) { $schemaSyncedAt = [string]$schemaReader.GetValue(1) }
        }
        $schemaReader.Close()
      } catch { $schemaVersion = 0; $schemaSyncedAt = $null }
      try {
        $cmd = $conn.CreateCommand()
        $cmd.CommandText = "SELECT TOP 1 [Version], [UpdatedAt] FROM [tblAppStateStore] WHERE [StoreKey]='main' ORDER BY [ChunkIndex] ASC"
        $rdr = $cmd.ExecuteReader()
        if ($rdr.Read()) {
          if (-not $rdr.IsDBNull(0)) { $version = [int]$rdr.GetValue(0) }
          if (-not $rdr.IsDBNull(1)) { $updatedAt = [string]$rdr.GetValue(1) }
        }
        $rdr.Close()
      } catch {}
    } finally {
      if ($conn.State -ne 'Closed') { $conn.Close() }
      $conn.Dispose()
    }
  } elseif (Test-Path $fileMirrorPath) {
    try {
      $fi = Get-Item $fileMirrorPath
      $updatedAt = $fi.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss')
    } catch {}
  }

  $backups = @(Get-ChildItem -Path $backupsDir -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in @('.accdb', '.json') })
  $dbSizeKb = if (Test-Path $dbPath) { [math]::Round((Get-Item $dbPath).Length / 1KB, 1) } else { 0 }
  return @{
    available      = $true
    mode           = $(if ($script:AccessReady) { 'access' } else { 'file' })
    engine         = $(if ($script:AccessReady) { "$($script:AceProvider) ($([IntPtr]::Size * 8)-bit)" } else { 'Disk JSON Mirror (ACE not installed)' })
    dbPath         = $dbPath
    dbExists       = (Test-Path $dbPath)
    dbSizeKb       = $dbSizeKb
    fileMirrorPath = $fileMirrorPath
    updatedAt      = $updatedAt
    version        = $version
    tablesCount    = $tablesCount
    queriesCount   = $queriesCount
    schemaVersion  = $schemaVersion
    schemaSyncedAt = $schemaSyncedAt
    lastBackupFile = $script:LastBackupFile
    backupsCount   = $backups.Count
    error          = $script:AccessError
  }
}

function Write-AtomicFileMirror([string]$jsonPayload) {
  $tmp = "$fileMirrorPath.tmp"
  [System.IO.File]::WriteAllText($tmp, $jsonPayload, (New-Object System.Text.UTF8Encoding($false)))
  if (Test-Path $fileMirrorPath) {
    try {
      [System.IO.File]::Replace($tmp, $fileMirrorPath, $null)
    } catch {
      # Fallback for filesystems that do not implement Replace semantics.
      [System.IO.File]::Copy($tmp, $fileMirrorPath, $true)
      Remove-Item -Path $tmp -Force -ErrorAction SilentlyContinue
    }
  } else {
    [System.IO.File]::Move($tmp, $fileMirrorPath)
  }
}

function Save-StateToAccess([string]$dbJson, [int]$version, [string]$updatedAt) {
  if (-not $script:AccessReady) { return $false }
  $conn = New-Object System.Data.OleDb.OleDbConnection (Get-ConnString)
  $tx = $null
  try {
    $conn.Open()
    $tx = $conn.BeginTransaction()

    $del = $conn.CreateCommand()
    $del.Transaction = $tx
    $del.CommandText = 'DELETE FROM [tblAppStateStore] WHERE [StoreKey] = ?'
    $pKey = $del.Parameters.Add('pKey', [System.Data.OleDb.OleDbType]::VarWChar, 64)
    $pKey.Value = 'main'
    [void]$del.ExecuteNonQuery()

    $totalLen = $dbJson.Length
    $chunks = [math]::Max(1, [math]::Ceiling($totalLen / [double]$chunkSize))

    for ($i = 0; $i -lt $chunks; $i++) {
      $start = $i * $chunkSize
      $len = [math]::Min($chunkSize, $totalLen - $start)
      $slice = if ($totalLen -eq 0) { '' } else { $dbJson.Substring($start, $len) }

      $ins = $conn.CreateCommand()
      $ins.Transaction = $tx
      $ins.CommandText = 'INSERT INTO [tblAppStateStore] ([StoreKey], [ChunkIndex], [Version], [UpdatedAt], [Payload]) VALUES (?, ?, ?, ?, ?)'
      $pk = $ins.Parameters.Add('pKey', [System.Data.OleDb.OleDbType]::VarWChar, 64); $pk.Value = 'main'
      $pi = $ins.Parameters.Add('pIdx', [System.Data.OleDb.OleDbType]::Integer); $pi.Value = $i
      $pv = $ins.Parameters.Add('pVer', [System.Data.OleDb.OleDbType]::Integer); $pv.Value = $version
      $pu = $ins.Parameters.Add('pUpd', [System.Data.OleDb.OleDbType]::VarWChar, 40); $pu.Value = $updatedAt
      $pp = $ins.Parameters.Add('pPay', [System.Data.OleDb.OleDbType]::LongVarWChar); $pp.Value = $slice
      [void]$ins.ExecuteNonQuery()
    }

    $tx.Commit()
    return $true
  } catch {
    if ($null -ne $tx) {
      try { $tx.Rollback() } catch {}
    }
    $script:AccessError = $_.Exception.Message
    return $false
  } finally {
    if ($conn.State -ne 'Closed') { $conn.Close() }
    $conn.Dispose()
  }
}

function Load-StateFromAccess {
  if ($script:AccessReady -and (Test-Path $dbPath)) {
    $conn = New-Object System.Data.OleDb.OleDbConnection (Get-ConnString)
    try {
      $conn.Open()
      $cmd = $conn.CreateCommand()
      $cmd.CommandText = 'SELECT [Version], [UpdatedAt], [Payload] FROM [tblAppStateStore] WHERE [StoreKey] = ? ORDER BY [ChunkIndex] ASC'
      $pk = $cmd.Parameters.Add('pKey', [System.Data.OleDb.OleDbType]::VarWChar, 64); $pk.Value = 'main'
      $rdr = $cmd.ExecuteReader()
      $sb = New-Object System.Text.StringBuilder
      $ver = 0
      $upd = $null
      $found = $false
      while ($rdr.Read()) {
        $found = $true
        if (-not $rdr.IsDBNull(0)) { $ver = [int]$rdr.GetValue(0) }
        if (-not $rdr.IsDBNull(1)) { $upd = [string]$rdr.GetValue(1) }
        if (-not $rdr.IsDBNull(2)) { [void]$sb.Append([string]$rdr.GetValue(2)) }
      }
      $rdr.Close()
      if ($found) {
        return @{
          ok        = $true
          source    = 'access'
          found     = $true
          rawDbJson = $sb.ToString()
          version   = $ver
          updatedAt = $upd
        }
      }
    } catch {
      $script:AccessError = $_.Exception.Message
    } finally {
      if ($conn.State -ne 'Closed') { $conn.Close() }
      $conn.Dispose()
    }
  }

  # Recovery/migration path: if Access has no saved state yet, import the
  # last atomic disk mirror into Access before exposing it as the loaded state.
  if (Test-Path $fileMirrorPath) {
    try {
      $script:AccessError = ''
      $raw = [System.IO.File]::ReadAllText($fileMirrorPath, [System.Text.Encoding]::UTF8)
      $parsed = $raw | ConvertFrom-Json
      if ($null -ne $parsed.db) {
        $rawDbJson = ($parsed.db | ConvertTo-Json -Depth 40 -Compress)
        $mirrorVersion = if ($null -ne $parsed.version) { [int]$parsed.version } else { 1 }
        $mirrorUpdatedAt = if ($parsed.updatedAt) { [string]$parsed.updatedAt } else { (Get-Date).ToString('yyyy-MM-dd HH:mm:ss') }
        if ($script:AccessReady) {
          $migrated = Save-StateToAccess -dbJson $rawDbJson -version $mirrorVersion -updatedAt $mirrorUpdatedAt
          if (-not $migrated) {
            throw "Could not migrate the disk mirror into Microsoft Access: $($script:AccessError)"
          }
          return @{ ok = $true; source = 'access'; found = $true; rawDbJson = $rawDbJson; version = $mirrorVersion; updatedAt = $mirrorUpdatedAt }
        }
        throw 'Microsoft Access is required; disk-only fallback is disabled.'
      }
    } catch {
      $script:AccessError = $_.Exception.Message
    }
  }

  return @{
    ok        = [string]::IsNullOrEmpty($script:AccessError)
    source    = 'access'
    found     = $false
    rawDbJson = ''
    version   = 0
    updatedAt = $null
    error     = $script:AccessError
  }
}

function Save-RelationalSyncMarker {
  if (-not $script:AccessReady) { return $false }
  $conn = New-Object System.Data.OleDb.OleDbConnection (Get-ConnString)
  $tx = $null
  try {
    $conn.Open()
    $tx = $conn.BeginTransaction()
    $del = $conn.CreateCommand()
    $del.Transaction = $tx
    $del.CommandText = 'DELETE FROM [tblAppStateStore] WHERE [StoreKey] = ?'
    $pDel = $del.Parameters.Add('pKey', [System.Data.OleDb.OleDbType]::VarWChar, 64)
    $pDel.Value = 'schema'
    [void]$del.ExecuteNonQuery()
    $ins = $conn.CreateCommand()
    $ins.Transaction = $tx
    $ins.CommandText = 'INSERT INTO [tblAppStateStore] ([StoreKey], [ChunkIndex], [Version], [UpdatedAt], [Payload]) VALUES (?, ?, ?, ?, ?)'
    $pKey = $ins.Parameters.Add('pKey', [System.Data.OleDb.OleDbType]::VarWChar, 64); $pKey.Value = 'schema'
    $pIndex = $ins.Parameters.Add('pIdx', [System.Data.OleDb.OleDbType]::Integer); $pIndex.Value = 0
    $pVersion = $ins.Parameters.Add('pVer', [System.Data.OleDb.OleDbType]::Integer); $pVersion.Value = 1
    $pUpdated = $ins.Parameters.Add('pUpd', [System.Data.OleDb.OleDbType]::VarWChar, 40); $pUpdated.Value = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    $pPayload = $ins.Parameters.Add('pPay', [System.Data.OleDb.OleDbType]::LongVarWChar); $pPayload.Value = 'relational-schema-ok'
    [void]$ins.ExecuteNonQuery()
    $tx.Commit()
    return $true
  } catch {
    if ($null -ne $tx) { try { $tx.Rollback() } catch {} }
    $script:AccessError = $_.Exception.Message
    return $false
  } finally {
    if ($null -ne $tx) { try { $tx.Dispose() } catch {} }
    if ($conn.State -ne 'Closed') { $conn.Close() }
    $conn.Dispose()
  }
}

function Sync-RelationalAccess($payload) {
  if (-not $script:AccessReady) {
    return @{
      ok = $false
      tablesCreated = 0; tablesSynced = 0; rowsInserted = 0; queriesCreated = 0; constraintsApplied = 0
      warnings = @()
      error = 'Microsoft Access Database Engine (ACE OLEDB) is not installed on this PC.'
    }
  }

  $tablesCreated = 0
  $tablesSynced = 0
  $rowsInserted = 0
  $queriesCreated = 0
  $constraintsApplied = 0
  $warnings = New-Object System.Collections.Generic.List[string]

  $conn = New-Object System.Data.OleDb.OleDbConnection (Get-ConnString)
  $syncTx = $null
  try {
    $conn.Open()

    # 1. Existing table lookup
    $existingTables = @{}
    foreach ($r in $conn.GetSchema('Tables').Rows) {
      if ([string]$r['TABLE_TYPE'] -eq 'TABLE') {
        $existingTables[([string]$r['TABLE_NAME']).ToLowerInvariant()] = [string]$r['TABLE_NAME']
      }
    }

    # 2. Create missing canonical tables
    if ($null -ne $payload.createTables) {
      foreach ($t in $payload.createTables) {
        $tn = [string]$t.tableName
        if ($existingTables.ContainsKey($tn.ToLowerInvariant())) { continue }
        try {
          $cmd = $conn.CreateCommand()
          $cmd.CommandText = [string]$t.sql
          [void]$cmd.ExecuteNonQuery()
          $existingTables[$tn.ToLowerInvariant()] = $tn
          $tablesCreated++
        } catch {
          $warnings.Add("CREATE TABLE $tn : $($_.Exception.Message)")
        }
      }
    }

    # 3. Clear & repopulate all canonical tables in one transaction.
    # A failed insert rolls back the deletes so the last consistent data remains.
    $syncTx = $conn.BeginTransaction()
    $tableList = @($payload.tables)
    for ($i = $tableList.Count - 1; $i -ge 0; $i--) {
      $tn = [string]$tableList[$i].tableName
      if (-not $existingTables.ContainsKey($tn.ToLowerInvariant())) { continue }
      try {
        $del = $conn.CreateCommand()
        $del.Transaction = $syncTx
        $del.CommandText = "DELETE FROM [$tn]"
        [void]$del.ExecuteNonQuery()
      } catch {
        throw "DELETE $tn failed; relational sync was rolled back: $($_.Exception.Message)"
      }
    }

    foreach ($tbl in $tableList) {
      $tn = [string]$tbl.tableName
      if (-not $existingTables.ContainsKey($tn.ToLowerInvariant())) { continue }
      $headers = @($tbl.headers)
      $rows = @($tbl.rows)
      if ($headers.Count -eq 0 -or $rows.Count -eq 0) { continue }

      # Inspect actual columns in Access table to avoid unknown-column errors
      $colTypes = @{}
      $colSchema = $conn.GetSchema('Columns', @($null, $null, $tn, $null))
      foreach ($cr in $colSchema.Rows) {
        $cname = ([string]$cr['COLUMN_NAME']).ToLowerInvariant()
        $colTypes[$cname] = @{
          Name = [string]$cr['COLUMN_NAME']
          Type = [int]$cr['DATA_TYPE']
        }
      }

      $validCols = New-Object System.Collections.Generic.List[object]
      for ($ci = 0; $ci -lt $headers.Count; $ci++) {
        $hKey = ([string]$headers[$ci]).ToLowerInvariant()
        if ($colTypes.ContainsKey($hKey)) {
          $validCols.Add(@{ Index = $ci; Name = $colTypes[$hKey].Name; OleType = $colTypes[$hKey].Type })
        }
      }
      if ($validCols.Count -eq 0) { continue }

      $colNamesSql = ($validCols | ForEach-Object { "[$($_.Name)]" }) -join ', '
      $placeholders = ($validCols | ForEach-Object { '?' }) -join ', '
      $insertSql = "INSERT INTO [$tn] ($colNamesSql) VALUES ($placeholders)"

      $tblInserted = 0
      foreach ($row in $rows) {
        $cmd = $conn.CreateCommand()
        $cmd.Transaction = $syncTx
        $cmd.CommandText = $insertSql
        try {
          foreach ($vc in $validCols) {
            $val = $row[$vc.Index]
            $p = $cmd.CreateParameter()
            if ($null -eq $val -or ($val -is [string] -and [string]::IsNullOrEmpty($val) -and $vc.OleType -in @(2,3,4,5,6,7,11,17,72,131,133,134,135))) {
              $p.Value = [DBNull]::Value
            } elseif ($vc.OleType -eq 11) {
              # Boolean / YESNO
              $p.OleDbType = [System.Data.OleDb.OleDbType]::Boolean
              $p.Value = [bool]$val
            } elseif ($vc.OleType -eq 7 -or $vc.OleType -eq 133 -or $vc.OleType -eq 135) {
              # Date/Time
              $dtVal = [DateTime]::MinValue
              if ([DateTime]::TryParse([string]$val, [ref]$dtVal)) {
                $p.OleDbType = [System.Data.OleDb.OleDbType]::Date
                $p.Value = $dtVal
              } else {
                $p.Value = [DBNull]::Value
              }
            } elseif ($vc.OleType -eq 6) {
              # Currency
              $dec = [decimal]0
              if ([decimal]::TryParse([string]$val, [ref]$dec)) {
                $p.OleDbType = [System.Data.OleDb.OleDbType]::Currency
                $p.Value = $dec
              } else {
                $p.Value = [DBNull]::Value
              }
            } elseif ($vc.OleType -in @(2, 3, 17)) {
              $iv = [int]0
              if ([int]::TryParse([string]$val, [ref]$iv)) {
                $p.Value = $iv
              } else {
                $p.Value = [DBNull]::Value
              }
            } elseif ($vc.OleType -in @(4, 5, 131)) {
              $dv = [double]0
              if ([double]::TryParse([string]$val, [ref]$dv)) {
                $p.Value = $dv
              } else {
                $p.Value = [DBNull]::Value
              }
            } else {
              $p.OleDbType = [System.Data.OleDb.OleDbType]::LongVarWChar
              $p.Value = [string]$val
            }
            [void]$cmd.Parameters.Add($p)
          }
          [void]$cmd.ExecuteNonQuery()
          $tblInserted++
        } catch {
          if ($warnings.Count -lt 40) {
            $warnings.Add("INSERT $tn : $($_.Exception.Message)")
          }
          throw "INSERT $tn failed; relational sync was rolled back: $($_.Exception.Message)"
        } finally {
          $cmd.Dispose()
        }
      }
      if ($tblInserted -gt 0) {
        $tablesSynced++
        $rowsInserted += $tblInserted
      }
    }

    $syncTx.Commit()
    $syncTx.Dispose()
    $syncTx = $null

    # 4. Apply FK constraints (skip already-existing constraints quietly)
    if ($null -ne $payload.fkConstraints) {
      foreach ($fkSql in $payload.fkConstraints) {
        try {
          $cmd = $conn.CreateCommand()
          $cmd.CommandText = [string]$fkSql
          [void]$cmd.ExecuteNonQuery()
          $constraintsApplied++
        } catch {
          # Ignore if constraint already exists
        }
      }
    }
  } catch {
    if ($null -ne $syncTx) {
      try { $syncTx.Rollback() } catch {}
      try { $syncTx.Dispose() } catch {}
    }
    return @{
      ok = $false
      tablesCreated = $tablesCreated
      tablesSynced = 0
      rowsInserted = 0
      queriesCreated = 0
      constraintsApplied = 0
      warnings = $warnings.ToArray()
      error = $_.Exception.Message
    }
  } finally {
    if ($conn.State -ne 'Closed') { $conn.Close() }
    $conn.Dispose()
  }

  # 5. Create/update saved Access SQL queries via ADOX (or Access COM fallback)
  if ($null -ne $payload.queries) {
    $adoCat = $null
    try {
      $adoCat = New-Object -ComObject ADOX.Catalog
      $adoCat.ActiveConnection = (Get-ConnString)
      foreach ($q in $payload.queries) {
        $qn = [string]$q.name
        $qs = [string]$q.sql
        try {
          try { $adoCat.Views.Delete($qn) } catch {}
          try { $adoCat.Procedures.Delete($qn) } catch {}
          $adoCmd = New-Object -ComObject ADODB.Command
          $adoCmd.CommandText = $qs
          $adoCat.Views.Append($qn, $adoCmd)
          $queriesCreated++
        } catch {
          if ($warnings.Count -lt 50) {
            $warnings.Add("QUERY $qn : $($_.Exception.Message)")
          }
        }
      }
    } catch {
      if ($warnings.Count -lt 50) {
        $warnings.Add("ADOX Queries: $($_.Exception.Message)")
      }
    } finally {
      if ($null -ne $adoCat) {
        try { [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($adoCat) } catch {}
      }
    }
  }

  return @{
    ok                 = ($warnings.Count -eq 0)
    tablesCreated      = $tablesCreated
    tablesSynced       = $tablesSynced
    rowsInserted       = $rowsInserted
    queriesCreated     = $queriesCreated
    constraintsApplied = $constraintsApplied
    warnings           = $warnings.ToArray()
    error              = $(if ($warnings.Count -gt 0) { $warnings -join ' | ' } else { '' })
  }
}

function Send-Json($response, [int]$statusCode, [string]$jsonString) {
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($jsonString)
  $response.StatusCode = $statusCode
  $response.ContentType = 'application/json; charset=utf-8'
  $response.ContentLength64 = $bytes.Length
  $response.Headers.Add('Cache-Control', 'no-store')
  $response.Headers.Add('X-Content-Type-Options', 'nosniff')
  $response.KeepAlive = $false
  $response.OutputStream.Write($bytes, 0, $bytes.Length)
}

function Read-RequestBody($request) {
  if ($request.ContentLength64 -gt $maxBodyBytes) {
    throw 'Request body exceeds 25 MB limit.'
  }
  $sr = New-Object System.IO.StreamReader($request.InputStream, [System.Text.Encoding]::UTF8)
  try { return $sr.ReadToEnd() } finally { $sr.Close() }
}

function Test-SameOrigin($request) {
  $origin = $request.Headers['Origin']
  if ([string]::IsNullOrEmpty($origin)) { return $true }
  return ($origin -eq "http://127.0.0.1:$Port" -or $origin -eq "http://localhost:$Port")
}

# Check if LabHR is already serving on the requested port
if (Test-LabHRServerRunning -checkPort $Port) {
  $url = "http://127.0.0.1:$Port/"
  Write-Host "LabHR is already running at $url" -ForegroundColor Green
  Open-AppWindow $url
  exit 0
}

# Probe and auto-create LabHR_DB.accdb right at startup.
# This distribution is configured for Access-authoritative persistence: never
# silently launch in browser/JSON-only mode when the ACE provider is unavailable.
$null = Ensure-AccessDatabase
if (-not $script:AccessReady) {
  $accessRequiredMessage = 'Microsoft Access Database Engine (ACE OLEDB) is required. Install Microsoft Access or the matching offline Access Database Engine, then launch LabHR again. No browser-only or JSON-only data mode will be used.'
  Write-StartupLog "ACCESS REQUIRED: $accessRequiredMessage Details: $($script:AccessError)"
  Write-Host ''
  Write-Host '[ACCESS REQUIRED] لم يتم تشغيل النظام لأن محرك Microsoft Access غير متوفر.' -ForegroundColor Red
  Write-Host 'ثبّت Microsoft Access أو Access Database Engine المطابق لمعمارية Office/Windows، ثم أعد التشغيل.' -ForegroundColor Yellow
  Write-Host 'لن يتم حفظ بياناتك في المتصفح أو في وضع JSON بديل.' -ForegroundColor Yellow
  Write-Host $script:AccessError -ForegroundColor DarkYellow
  try {
    Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop
    [System.Windows.Forms.MessageBox]::Show(
      "لم يتم تشغيل نظام LabHR لأن محرك Microsoft Access (ACE OLEDB) غير متوفر أو تعذر فتح قاعدة البيانات.`r`n`r`nثبّت محرك Access المطابق لمعمارية Office ثم أعد المحاولة.`r`n`r`n$($script:AccessError)",
      'LabHR — Microsoft Access Required',
      [System.Windows.Forms.MessageBoxButtons]::OK,
      [System.Windows.Forms.MessageBoxIcon]::Error
    ) | Out-Null
  } catch {}
  exit 2
}

$mimeTypes = @{
  '.html'  = 'text/html; charset=utf-8'
  '.htm'   = 'text/html; charset=utf-8'
  '.js'    = 'text/javascript; charset=utf-8'
  '.mjs'   = 'text/javascript; charset=utf-8'
  '.css'   = 'text/css; charset=utf-8'
  '.json'  = 'application/json; charset=utf-8'
  '.svg'   = 'image/svg+xml'
  '.png'   = 'image/png'
  '.jpg'   = 'image/jpeg'
  '.jpeg'  = 'image/jpeg'
  '.gif'   = 'image/gif'
  '.webp'  = 'image/webp'
  '.ico'   = 'image/x-icon'
  '.woff'  = 'font/woff'
  '.woff2' = 'font/woff2'
  '.ttf'   = 'font/ttf'
  '.otf'   = 'font/otf'
  '.txt'   = 'text/plain; charset=utf-8'
  '.xml'   = 'application/xml; charset=utf-8'
  '.xlsx'  = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  '.pdf'   = 'application/pdf'
}

# Try binding to requested port, falling back cleanly across 4173..4190 if occupied
$listener = $null
$boundPort = $Port
$candidatePorts = @($Port) + @(4173..4190 | Where-Object { $_ -ne $Port })
foreach ($tryPort in $candidatePorts) {
  if ($tryPort -ne $Port -and (Test-LabHRServerRunning -checkPort $tryPort)) {
    $url = "http://127.0.0.1:$tryPort/"
    Write-Host "LabHR is already running at $url" -ForegroundColor Green
    Open-AppWindow $url
    exit 0
  }
  $tryUrl = "http://127.0.0.1:$tryPort/"
  $l = New-Object System.Net.HttpListener
  $l.Prefixes.Add($tryUrl)
  try {
    $l.Start()
    $listener = $l
    $boundPort = $tryPort
    $url = $tryUrl
    break
  } catch {
    try { $l.Close() } catch {}
    Write-StartupLog "Port $tryPort unavailable: $($_.Exception.Message)"
  }
}

if ($null -eq $listener) {
  $errMsg = 'Could not bind local server on any port (4173..4190). Check data\server-startup.log.'
  Write-Host "[ERROR] $errMsg" -ForegroundColor Red
  Write-StartupLog $errMsg
  exit 1
}
$Port = $boundPort
Write-StartupLog "Started server at $url (distRoot=$distRoot, accessReady=$($script:AccessReady), engine=$($script:AceProvider))"

Write-Host '================================================================' -ForegroundColor Cyan
Write-Host '  LabHR System - Offline Microsoft Access Bridge Server' -ForegroundColor Green
Write-Host "  URL      : $url" -ForegroundColor White
Write-Host "  App Data : $dataDir" -ForegroundColor Gray
if ($script:AccessReady) {
  Write-Host "  Database : CONNECTED -> $dbPath ($($script:AceProvider))" -ForegroundColor Green
} else {
  Write-Host "  Database : DISK MIRROR -> $fileMirrorPath" -ForegroundColor Yellow
  Write-Host "  Notice   : Install MS Access or accessdatabaseengine_X64.exe to enable .accdb" -ForegroundColor Yellow
}
Write-Host '  Keep this window open while working. Close it when finished.' -ForegroundColor Yellow
Write-Host '================================================================' -ForegroundColor Cyan

Open-AppWindow $url

try {
  while ($listener.IsListening) {
    $context = $listener.GetContext()
    $request = $context.Request
    $response = $context.Response

    try {
      $rawPath = [System.Uri]::UnescapeDataString($request.Url.AbsolutePath)

      # ---- Local Microsoft Access REST Bridge ----
      if ($rawPath.StartsWith('/api/access/')) {
        if (-not (Test-SameOrigin $request)) {
          Send-Json $response 403 '{"ok":false,"error":"Origin not allowed."}'
          continue
        }

        if ($rawPath -eq '/api/access/status' -and $request.HttpMethod -eq 'GET') {
          if (-not $script:AccessReady) {
            $script:AceProvider = Detect-AceProvider
            $null = Ensure-AccessDatabase
          }
          $meta = Get-AccessMeta
          Send-Json $response 200 ($meta | ConvertTo-Json -Depth 6 -Compress)
          continue
        }

        if ($rawPath -eq '/api/access/state' -and $request.HttpMethod -eq 'GET') {
          $loaded = Load-StateFromAccess
          if (-not $loaded.ok) {
            Send-Json $response 503 (@{ ok = $false; error = $loaded.error; mode = 'access' } | ConvertTo-Json -Compress)
            continue
          }
          if ($loaded.found -and -not [string]::IsNullOrEmpty($loaded.rawDbJson)) {
            $updJson = if ($loaded.updatedAt) { ($loaded.updatedAt | ConvertTo-Json -Compress) } else { 'null' }
            $out = "{`"ok`":true,`"source`":`"$($loaded.source)`",`"found`":true,`"version`":$($loaded.version),`"updatedAt`":$updJson,`"db`":$($loaded.rawDbJson)}"
            Send-Json $response 200 $out
          } else {
            Send-Json $response 200 "{`"ok`":true,`"source`":`"$($loaded.source)`",`"found`":false,`"version`":0,`"updatedAt`":null,`"db`":null}"
          }
          continue
        }

        if ($rawPath -eq '/api/access/state' -and $request.HttpMethod -eq 'POST') {
          $body = Read-RequestBody $request
          $parsed = $body | ConvertFrom-Json
          if ($null -eq $parsed.db) {
            Send-Json $response 400 '{"ok":false,"error":"Missing db payload."}'
            continue
          }
          $version = if ($null -ne $parsed.version) { [int]$parsed.version } else { 1 }
          $updatedAt = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
          $dbJson = ($parsed.db | ConvertTo-Json -Depth 40 -Compress)

          # Microsoft Access is authoritative. Confirm its transaction first;
          # only then refresh the recovery mirror and report success to the UI.
          if (-not $script:AccessReady) {
            Send-Json $response 503 (@{ ok = $false; error = 'Microsoft Access is unavailable. Save rejected; no fallback storage is permitted.'; mode = 'access' } | ConvertTo-Json -Compress)
            continue
          }
          $savedAccess = Save-StateToAccess -dbJson $dbJson -version $version -updatedAt $updatedAt
          if (-not $savedAccess) {
            Send-Json $response 503 (@{ ok = $false; error = "تعذر الحفظ داخل Microsoft Access: $($script:AccessError)"; mode = 'access' } | ConvertTo-Json -Compress)
            continue
          }
          $mirrorObj = @{ version = $version; updatedAt = $updatedAt; db = $parsed.db }
          Write-AtomicFileMirror ($mirrorObj | ConvertTo-Json -Depth 40 -Compress)

          # 3. Auto rotating backup on manual trigger or every 10 minutes
          $backupFile = $script:LastBackupFile
          $minutesSinceBackup = ([DateTime]::UtcNow - $script:LastAutoBackupUtc).TotalMinutes
          if ($parsed.createBackup -eq $true -or $minutesSinceBackup -ge 10) {
            $bk = Create-DiskBackup
            $backupFile = $bk.file
          }

          $resp = @{
            ok         = $true
            mode       = 'access'
            dbPath     = $dbPath
            updatedAt  = $updatedAt
            version    = $version
            backupFile = $backupFile
            error      = ''
          }
          Send-Json $response 200 ($resp | ConvertTo-Json -Compress)
          continue
        }

        if ($rawPath -eq '/api/access/sync-relational' -and $request.HttpMethod -eq 'POST') {
          $body = Read-RequestBody $request
          $payload = $body | ConvertFrom-Json
          $backup = Create-DiskBackup
          if ($null -eq $backup.file) {
            Send-Json $response 409 (@{ ok = $false; error = 'تعذر إنشاء نسخة احتياطية قبل مزامنة الجداول؛ أُلغيت العملية لحماية البيانات.'; warnings = @() } | ConvertTo-Json -Compress)
            continue
          }
          $result = Sync-RelationalAccess $payload
          if ($result.ok -and -not (Save-RelationalSyncMarker)) {
            $result.ok = $false
            $result.error = "تعذر حفظ علامة اكتمال المزامنة داخل Access: $($script:AccessError)"
          }
          $result['backupFile'] = $backup.file
          Send-Json $response 200 ($result | ConvertTo-Json -Depth 6 -Compress)
          continue
        }

        if ($rawPath -eq '/api/access/backup' -and $request.HttpMethod -eq 'POST') {
          $bk = Create-DiskBackup
          $ok = ($null -ne $bk.file)
          $resp = @{ ok = $ok; file = $bk.file; sizeKb = $bk.sizeKb }
          Send-Json $response 200 ($resp | ConvertTo-Json -Compress)
          continue
        }

        if ($rawPath -eq '/api/access/backups' -and $request.HttpMethod -eq 'GET') {
          $items = @(Get-ChildItem -Path $backupsDir -File -ErrorAction SilentlyContinue |
            Where-Object { $_.Extension -in @('.accdb', '.json') } |
            Sort-Object LastWriteTimeUtc -Descending |
            Select-Object -First 30 |
            ForEach-Object {
              @{
                name       = $_.Name
                kind       = $(if ($_.Extension -eq '.accdb') { 'accdb' } else { 'json' })
                sizeKb     = [math]::Round($_.Length / 1KB, 1)
                modifiedAt = $_.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss')
              }
            })
          Send-Json $response 200 (@{ ok = $true; backups = $items } | ConvertTo-Json -Depth 5 -Compress)
          continue
        }

        if ($rawPath -eq '/api/access/open-folder' -and $request.HttpMethod -eq 'POST') {
          Start-Process -FilePath 'explorer.exe' -ArgumentList $dataDir
          Send-Json $response 200 '{"ok":true}'
          continue
        }

        if ($rawPath -eq '/api/access/download-db' -and $request.HttpMethod -eq 'GET') {
          if (Test-Path $dbPath) {
            $bytes = [System.IO.File]::ReadAllBytes($dbPath)
            $response.StatusCode = 200
            $response.ContentType = 'application/octet-stream'
            $response.Headers.Add('Content-Disposition', 'attachment; filename="LabHR_DB.accdb"')
            $response.ContentLength64 = $bytes.Length
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
          } else {
            Send-Json $response 404 '{"ok":false,"error":"Database file not created yet."}'
          }
          continue
        }

        Send-Json $response 404 '{"ok":false,"error":"Unknown API endpoint."}'
        continue
      }

      # ---- Static Offline SPA Serving ----
      $relPath = $rawPath.TrimStart('/') -replace '/', '\'
      if ([string]::IsNullOrWhiteSpace($relPath)) {
        $relPath = 'index.html'
      }

      $candidate = [System.IO.Path]::GetFullPath((Join-Path $distRoot $relPath))
      $isInsideDist = $candidate.StartsWith($distPrefix, [System.StringComparison]::OrdinalIgnoreCase)

      if (-not $isInsideDist) {
        $response.StatusCode = 403
        $response.Close()
        continue
      }

      if (-not (Test-Path $candidate -PathType Leaf)) {
        if ([string]::IsNullOrEmpty([System.IO.Path]::GetExtension($candidate))) {
          $candidate = Join-Path $distRoot 'index.html'
        } else {
          $response.StatusCode = 404
          $response.Close()
          continue
        }
      }

      $ext = [System.IO.Path]::GetExtension($candidate).ToLowerInvariant()
      $contentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { 'application/octet-stream' }
      $bytes = [System.IO.File]::ReadAllBytes($candidate)

      $response.StatusCode = 200
      $response.ContentType = $contentType
      $response.ContentLength64 = $bytes.Length
      $response.Headers.Add('Cache-Control', 'no-cache')
      $response.Headers.Add('X-Content-Type-Options', 'nosniff')
      $response.KeepAlive = $false
      $response.OutputStream.Write($bytes, 0, $bytes.Length)
    } catch {
      try {
        Send-Json $response 500 (@{ ok = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress)
      } catch {}
    } finally {
      try { $response.Close() } catch {}
    }
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
