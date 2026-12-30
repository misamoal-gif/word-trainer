#!/bin/bash
# TEMPORARY: many starts without internet on a fresh phone; prints why Android says the app ended.
set -u
APK=$1; PKG=com.misamoal.wordtrainer
SDK=${ANDROID_HOME:-/usr/local/lib/android/sdk}; export PATH=$SDK/platform-tools:$SDK/emulator:$SDK/cmdline-tools/latest/bin:$PATH
export ANDROID_AVD_HOME=$HOME/avd; mkdir -p "$ANDROID_AVD_HOME"
IMG="system-images;android-34;google_apis;x86_64"
yes | sdkmanager --install emulator platform-tools "$IMG" > /dev/null
echo no | avdmanager create avd -n t -k "$IMG" -d pixel_6 --force > /dev/null
printf 'hw.audioOutput=no\nhw.audioInput=no\n' >> "$ANDROID_AVD_HOME/t.avd/config.ini"
bad=0
for round in 1 2 3 4; do
  emulator -avd t -no-window -no-boot-anim -no-snapshot -wipe-data -gpu swangle_indirect -memory 4096 -partition-size 4096 > emu.log 2>&1 &
  timeout 240 adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done' || { echo "round $round: no boot"; adb emu kill; sleep 8; continue; }
  sleep 10; adb install "$APK" > /dev/null; adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
  adb logcat -G 16M; adb logcat -c; adb shell am start -W -n $PKG/.MainActivity > /dev/null
  for _ in $(seq 100); do adb logcat -d | grep -q 'SELFTEST {' && break; sleep 2; done
  adb shell input keyevent 4; sleep 4; adb shell input keyevent 4; sleep 2
  adb shell am force-stop $PKG; adb shell cmd connectivity airplane-mode enable
  for n in $(seq 12); do
    sleep 3; adb logcat -c; adb shell am start -W -n $PKG/.MainActivity > /dev/null; sleep 16
    if adb shell pidof $PKG > /dev/null; then echo "round $round start $n: open"; else bad=$((bad+1)); echo "::error::round $round start $n: CLOSED"; adb logcat -d -v time > l.txt; adb shell dumpsys activity exit-info $PKG | head -40; echo --- crash buffer; adb logcat -d -b crash | tail -120 | cut -c1-240; echo --- log; grep -nE ' [EF]/|ActivityManager|WebView|webview|chromium|Process|libc|DEBUG|lowmemory|AudioTrack|MediaPlayer' l.txt | cut -c1-260 | tail -150; fi
    adb shell am force-stop $PKG
  done
  adb emu kill; sleep 10
done
echo "closed $bad times"; [ $bad = 0 ]
