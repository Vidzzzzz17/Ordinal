$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$projectRoot = Split-Path -Parent $PSScriptRoot
$toolsRoot = Join-Path $projectRoot 'tools'
New-Item -ItemType Directory -Force -Path $toolsRoot | Out-Null
$packages = @(
  @{Name='jdk'; Url='https://aka.ms/download-jdk/microsoft-jdk-17-windows-x64.zip'},
  @{Name='gradle'; Url='https://downloads.gradle.org/distributions/gradle-8.9-bin.zip'},
  @{Name='android-sdk'; Url='https://dl.google.com/android/repository/commandlinetools-win-13114758_latest.zip'}
)
foreach ($package in $packages) {
  $folder = Join-Path $toolsRoot $package.Name
  if (!(Test-Path $folder)) {
    $zip = Join-Path $toolsRoot ($package.Name + '.zip')
    Write-Output ('Downloading ' + $package.Name)
    Invoke-WebRequest -Uri $package.Url -OutFile $zip -TimeoutSec 180
    Expand-Archive -LiteralPath $zip -DestinationPath $folder -Force
  }
}
$env:JAVA_HOME = (Get-ChildItem (Join-Path $toolsRoot 'jdk') -Directory | Select-Object -First 1).FullName
$env:ANDROID_HOME = Join-Path $toolsRoot 'android-sdk'
$env:GRADLE_USER_HOME = Join-Path $toolsRoot 'gradle-cache'
$env:Path = (Join-Path $env:JAVA_HOME 'bin') + ';' + $env:Path
$sdkmanager = Join-Path $env:ANDROID_HOME 'cmdline-tools/bin/sdkmanager.bat'
@('y','y','y','y','y') | & $sdkmanager --sdk_root=$env:ANDROID_HOME 'platforms;android-35' 'build-tools;35.0.0'
if ($LASTEXITCODE -ne 0) { throw 'Android SDK setup did not finish. Review the license prompt or download error.' }
$gradle = Join-Path $toolsRoot 'gradle/gradle-8.9/bin/gradle.bat'
Push-Location (Join-Path $projectRoot 'android')
try { & $gradle --no-daemon assembleDebug lintDebug; if ($LASTEXITCODE -ne 0) { throw 'Android build failed' } } finally { Pop-Location }
New-Item -ItemType Directory -Force -Path (Join-Path $projectRoot 'release') | Out-Null
Copy-Item -LiteralPath (Join-Path $projectRoot 'android/app/build/outputs/apk/debug/app-debug.apk') -Destination (Join-Path $projectRoot 'release/Ordinal-Android-0.4.0.apk')
