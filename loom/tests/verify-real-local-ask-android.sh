#!/usr/bin/env bash
set -euo pipefail

package='app.loom.browser.workspacepreview'
apk="$(realpath "$1")"
test -f "$apk"
test -c /dev/kvm
sudo chown "$(id -u)" /dev/kvm
image='system-images;android-35;google_apis;x86_64'
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
tools="$sdk/cmdline-tools/latest/bin"
if [ ! -x "$tools/sdkmanager" ]; then
  manager="$(find "$sdk/cmdline-tools" -type f -path '*/bin/sdkmanager' | sort -V | tail -n 1)"
  test -n "$manager"
  tools="$(dirname "$manager")"
fi
export PATH="$tools:$sdk/platform-tools:$PATH"
"$tools/sdkmanager" --install 'emulator' 'platform-tools' "$image" 'build-tools;35.0.0'
"$sdk/build-tools/35.0.0/apksigner" verify --verbose "$apk"
"$sdk/build-tools/35.0.0/aapt" dump badging "$apk" >"$RUNNER_TEMP/ordinal-preview-badging.txt"
grep -F "package: name='$package' versionCode='12' versionName='0.6.6-preview'" "$RUNNER_TEMP/ordinal-preview-badging.txt"
grep -Fx "application-label:'Ordinal Workspace Preview'" "$RUNNER_TEMP/ordinal-preview-badging.txt"
sha256sum "$apk"

export ANDROID_USER_HOME="$RUNNER_TEMP/ordinal-preview-android-user"
export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
mkdir -p "$ANDROID_AVD_HOME"
# Keep Gradle and the isolated emulator's AVD/profile directories separate.
echo no | "$tools/avdmanager" create avd --force --name ordinal-preview-ci --package "$image" --path "$ANDROID_AVD_HOME/ordinal-preview-ci.avd"
# Keep the disposable QA profile small enough for hosted runners.
config="$ANDROID_AVD_HOME/ordinal-preview-ci.avd/config.ini"
sed -i '/^disk.dataPartition.size=/d' "$config"
printf '\ndisk.dataPartition.size=3072M\n' >>"$config"
emulator="$sdk/emulator/emulator"
test -x "$emulator"
"$emulator" -list-avds | grep -Fx 'ordinal-preview-ci'
"$emulator" -accel-check
"$emulator" -avd ordinal-preview-ci -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader -memory 4096 -cores 2 -no-metrics >"$RUNNER_TEMP/ordinal-preview-emulator.log" 2>&1 &
emulator_pid=$!
cleanup() {
  result=$?
  if [ "$result" -ne 0 ]; then tail -100 "$RUNNER_TEMP/ordinal-preview-emulator.log"; adb logcat -d -s AndroidRuntime ActivityTaskManager | tail -100 || true; fi
  adb emu kill >/dev/null 2>&1 || kill "$emulator_pid" 2>/dev/null || true
}
trap cleanup EXIT
for _ in $(seq 1 85); do
  if [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)" = 1 ]; then break; fi
  kill -0 "$emulator_pid" 2>/dev/null || { echo 'Emulator exited before boot'; exit 1; }
  sleep 3
done
test "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1
adb shell input keyevent 82 || true
sleep 15
adb install "$apk"
# Hosted boot_complete can precede WebView/launcher readiness; retry once and still require foreground.
for attempt in 1 2; do
 adb shell am start -W -n "$package/app.loom.browser.MainActivity" | tee "$RUNNER_TEMP/ordinal-preview-start.txt"
 for _ in $(seq 1 15); do
  adb shell dumpsys activity activities >"$RUNNER_TEMP/ordinal-preview-activity.txt"
  if grep -E 'ResumedActivity.*app\.loom\.browser\.workspacepreview/app\.loom\.browser\.MainActivity' "$RUNNER_TEMP/ordinal-preview-activity.txt"; then break 2; fi
  sleep 2
 done
done
adb shell pidof "$package"
grep -E 'ResumedActivity.*app\.loom\.browser\.workspacepreview/app\.loom\.browser\.MainActivity' "$RUNNER_TEMP/ordinal-preview-activity.txt"
echo 'Exact Ordinal Workspace Preview APK installed and stayed in the Android 15 foreground.'
test -f "$2"
adb install "$2"
adb install "$3"
test -f "$4"
adb shell 'run-as dev.substrate.localmodel.preview mkdir -p files'
adb shell -T "run-as dev.substrate.localmodel.preview sh -c 'cat > files/qwen.gguf'" < "$4"
adb shell am force-stop "$package"
adb shell appwidget grantbind --package "$package"
timeout 360 adb shell am instrument -w -r -e class app.loom.browser.RealLocalAskTest,app.loom.browser.SearchWidgetTest "$package.test/android.test.InstrumentationTestRunner" | tee "$RUNNER_TEMP/ordinal-widget-test.txt"
grep -Eq 'OK \(2 tests\)' "$RUNNER_TEMP/ordinal-widget-test.txt"
