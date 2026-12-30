#!/bin/bash
# Installs an APK built with WT_SELFTEST=1 on a fresh virtual Android, starts it once with internet (it downloads a language)
# and once in airplane mode and checks what the
# self-test reports, then presses Back. Screenshots and the log go to check/. Usage: check-android.sh <app.apk> (needs KVM)
# GPU = the emulator's -gpu mode, SOUND = yes or no. Exit code 75: the emulator itself died, which says nothing about the app.
set -eu
APK=$1; PKG=com.misamoal.wordtrainer; OUT=check; mkdir -p $OUT
SDK=${ANDROID_HOME:-/usr/local/lib/android/sdk}; export PATH=$SDK/platform-tools:$SDK/emulator:$SDK/cmdline-tools/latest/bin:$PATH
export ANDROID_AVD_HOME=$HOME/avd; mkdir -p "$ANDROID_AVD_HOME" # otherwise avdmanager and the emulator may look in different folders
# whatever happens, the log ends with small screenshots as base64 text, because a log is easier to reach than an artifact
finish() { code=$?; [ $code = 0 ] || pgrep -f qemu-system > /dev/null || { echo "the emulator died (GPU=${GPU:-}, SOUND=${SOUND:-})"; code=75; }; [ $code = 0 ] || { tail -40 $OUT/emulator.log; echo "--- after Back"; cut -c1-300 $OUT/after-back.txt 2>/dev/null; echo '--- how the app ended, by Android'; timeout 20 adb shell dumpsys activity exit-info $PKG | head -60; timeout 20 adb logcat -d -b crash | tail -80; timeout 20 adb logcat -d -b events | grep $PKG | grep -E 'wm_relaunch|wm_.*destroy|am_kill|am_crash|am_proc_died' | tail -20; timeout 20 adb logcat -d -b system | grep 'Config changes=' | tail -20; grep -E '^[EF]/|AndroidRuntime|Capacitor' $OUT/logcat.txt 2>/dev/null | cut -c1-300 | tail -80; }; bash "$(dirname "$0")/print-images.sh" $OUT; exit $code; }
trap finish EXIT
IMG="system-images;android-34;google_apis;x86_64"
yes | sdkmanager --install emulator platform-tools "$IMG" > /dev/null
echo no | avdmanager create avd -n t -k "$IMG" -d pixel_6 --force > /dev/null
[ "${SOUND:-yes}" = yes ] || printf 'hw.audioOutput=no\nhw.audioInput=no\n' >> "$ANDROID_AVD_HOME/t.avd/config.ini"
${RUNNER:-} emulator -avd t -no-window -no-boot-anim -no-snapshot -gpu "${GPU:-swiftshader_indirect}" -memory 4096 -partition-size 4096 > $OUT/emulator.log 2>&1 &
sleep 15; pgrep -f 'qemu-system|emulator' > /dev/null || { echo "the emulator did not start"; exit 1; }
timeout 300 adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done'
sleep 10
adb shell pm list packages | grep -c .
adb install "$APK"
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
adb logcat -c; adb logcat -v brief > $OUT/logcat.txt &
start() { # number of finished self-tests to wait for
  adb shell am start -W -n $PKG/.MainActivity
  sleep 9; adb exec-out screencap -p > $OUT/start-$1.png
  for _ in $(seq 120); do [ "$(grep -c 'SELFTEST {' $OUT/logcat.txt || true)" -ge "$1" ] && break; adb shell pidof $PKG > /dev/null || { echo "the app closed by itself at start $1"; exit 1; }; sleep 2; done
}
start 1; adb exec-out screencap -p > $OUT/study.png
adb shell input keyevent 4; sleep 4; adb exec-out screencap -p > $OUT/menu.png
adb shell dumpsys window | grep mCurrentFocus | tee $OUT/focus-menu.txt
adb shell input keyevent 4; sleep 2; adb shell dumpsys window | grep mCurrentFocus | tee $OUT/focus-left.txt
adb logcat -d -v time | sed -n '/SELFTEST {/,$p' | grep -vE 'Handling local request' | head -150 > $OUT/after-back.txt
adb shell am force-stop $PKG; adb shell cmd connectivity airplane-mode enable
# the phone needs a moment to drop its connections; a start before that would still have internet
for n in $(seq 30); do adb shell dumpsys connectivity | grep -q 'Active default network: none' && break; [ $n = 30 ] && echo "airplane mode: still connected after 60 s"; sleep 2; done
sleep 3; start 2; adb exec-out screencap -p > $OUT/study-offline.png
grep -hoE '(SELFTEST \{.*|SCREEN \w+)' $OUT/logcat.txt | tee $OUT/result.txt
grep -E 'FATAL EXCEPTION|AndroidRuntime' $OUT/logcat.txt | grep $PKG && { echo "the app crashed"; exit 1; }
node app/scripts/check-result.mjs $OUT/result.txt android
grep -q $PKG $OUT/focus-menu.txt || { echo "Back left the app from the study screen"; exit 1; }
grep -q $PKG $OUT/focus-left.txt && { echo "Back did not leave from the menu"; exit 1; }
# Back in eight more starts, half of them first starts: on 2026-12-24 it was ignored on 2 phones, cause not found, then worked 54 times of 54
miss=0
for n in 3 4 5 6 7 8 10 12; do
  # every second start is a first start again, with empty storage
  if [ $((n % 2)) = 0 ]; then adb shell pm clear $PKG > /dev/null; adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS; else adb shell am force-stop $PKG; fi
  adb logcat -c; start_n=$(grep -c 'SELFTEST {' $OUT/logcat.txt || true); start $((start_n + 1))
  sleep $((n % 3)); adb shell input keyevent 4; sleep 4; adb shell input keyevent 4; sleep 3
  if adb shell dumpsys window | grep mCurrentFocus | grep -q $PKG; then miss=$((miss + 1)); echo "--- Back ignored, start $n"; adb logcat -d -v time | sed -n '/SELFTEST {/,$p' | grep -v 'Handling local request' | cut -c1-300 | head -120; adb exec-out screencap -p > $OUT/ignored-$n.png
  else echo "start $n: Back works"; fi
done
[ $miss = 0 ] || { echo "Back was ignored in $miss of 8 starts"; exit 1; }
echo "ok: downloads a language, starts and works without internet, keeps progress, Back button works"
