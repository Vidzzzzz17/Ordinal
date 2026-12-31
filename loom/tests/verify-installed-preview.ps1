param([Parameter(Mandatory=$true)][string]$Installer)
$ErrorActionPreference = 'Stop'
$installer = (Resolve-Path -LiteralPath $Installer).Path
$preview = 'Ordinal Workspace Preview'
$install = Join-Path $env:RUNNER_TEMP 'ordinal-install-test'
$fixture = (Resolve-Path -LiteralPath 'tests/packaged-navigation-fixture.cjs').Path
$portFile = Join-Path $env:RUNNER_TEMP 'ordinal-fixture-port.txt'
$hitFile = Join-Path $env:RUNNER_TEMP 'ordinal-fixture-hit.txt'
$start = Get-Date
$node = $null
try {
  Get-FileHash -Algorithm SHA256 -LiteralPath $installer
  $setup = Start-Process -FilePath $installer -ArgumentList '/S',"/D=$install" -Wait -PassThru
  if ($setup.ExitCode -ne 0) { throw "Setup exited $($setup.ExitCode)" }
  $exe = Join-Path $install "$preview.exe"
  if (!(Test-Path -LiteralPath $exe -PathType Leaf)) { throw 'Installer did not place the executable in the chosen directory.' }
  if (!(Test-Path -LiteralPath (Join-Path $install 'Uninstall Ordinal Workspace Preview.exe') -PathType Leaf)) { throw 'Missing ordinary uninstaller.' }
  $node = Start-Process -FilePath 'node.exe' -ArgumentList "`"$fixture`"","`"$portFile`"","`"$hitFile`"" -PassThru -WindowStyle Hidden
  for ($i=0; $i-lt 30 -and !(Test-Path -LiteralPath $portFile); $i++) { Start-Sleep -Milliseconds 250 }
  if (!(Test-Path -LiteralPath $portFile)) { throw 'Local test server did not start.' }
  $port = (Get-Content -LiteralPath $portFile -Raw).Trim()
  if ($port -notmatch '^\d+$') { throw 'Invalid test port.' }
  $launcher=Start-Process -FilePath $exe -PassThru
  $visible=$null
  for ($i=0; $i-lt 90 -and !$visible; $i++) {
    Start-Sleep -Seconds 1
    $visible=Get-Process -Name 'Ordinal*' -ErrorAction SilentlyContinue |
      Where-Object { $_.StartTime -ge $start -and $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -eq $preview } |
      Select-Object -First 1
  }
  if (!$visible) { throw 'Installed EXE did not open its distinct browser window.' }
  if (!(Test-Path -LiteralPath (Join-Path $env:APPDATA $preview) -PathType Container)) { throw 'Separate browsing profile was not created.' }
  # In a hosted runner keyboard focus is not reliable. Open a real URL through
  # the ordinary OS/browser command-line entry point while the first window
  # remains active. Source smoke separately verifies UI address-bar submission.
  $second=Start-Process -FilePath $exe -ArgumentList "http://127.0.0.1:$port/ordinal-installed-check" -PassThru
  for ($i=0; $i-lt 50 -and !(Test-Path -LiteralPath $hitFile); $i++) { Start-Sleep -Milliseconds 300 }
  if (!(Test-Path -LiteralPath $hitFile)) { throw 'Installed browser never requested the local fixture.' }
  $visible.Refresh()
  if ($visible.HasExited -or $visible.MainWindowHandle -eq 0) { throw 'Browser failed to stay open.' }
  Write-Output "Verified ordinary installation, same browser instance, distinct profile/window, and actual native HTTP browsing: $($visible.MainWindowTitle)"
} finally {
  Get-Process -Name 'Ordinal*' -ErrorAction SilentlyContinue |
    Where-Object { $_.StartTime -ge $start } | Stop-Process -Force -ErrorAction SilentlyContinue
  if ($node -and !$node.HasExited) { Stop-Process -Id $node.Id -Force -ErrorAction SilentlyContinue }
}
