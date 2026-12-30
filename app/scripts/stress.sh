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
bad=0; again=0
why() { # does Android rebuild or end the app, and for which reason
  adb logcat -d -v time -b events | grep $PKG | grep -E 'wm_relaunch|wm_destroy|wm_on_destroy|am_kill|am_crash|am_proc_died|wm_finish' | cut -c1-300
  adb logcat -d -v time -b system,main | grep -E 'Config changes=|Relaunch|DEPENDENCY|onRenderProcessGone|Render process|has died|Force stopping' | cut -c1-400 | tail -40; }
for round in 1 2 3 4 5; do
  emulator -avd t -no-window -no-boot-anim -no-snapshot -wipe-data -gpu swangle_indirect -memory 4096 -partition-size 4096 > emu.log 2>&1 &
  timeout 240 adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done' || { echo "round $round: no boot"; adb emu kill; sleep 8; continue; }
  sleep 10; adb install "$APK" > /dev/null; adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
  adb logcat -G 16M; adb logcat -c; adb shell am start -W -n $PKG/.MainActivity > /dev/null
  for _ in $(seq 100); do adb logcat -d | grep -q 'SELFTEST {' && break; sleep 2; done
  for n in 1 2 3; do
    adb shell am force-stop $PKG; adb shell cmd connectivity airplane-mode enable; sleep 4
    adb shell am start -W -n $PKG/.MainActivity > /dev/null; sleep 18
    if adb shell pidof $PKG > /dev/null; then echo "round $round start $n: open"; else bad=$((bad+1)); echo "::error::round $round start $n: CLOSED"; adb shell dumpsys activity exit-info $PKG | head -40; adb logcat -d -b crash | tail -120 | cut -c1-240; fi
    adb shell cmd connectivity airplane-mode disable; sleep 8 # and the network comes back while the app is open
  done
  echo "--- round $round"; why > w.txt; cat w.txt; k=$(grep -c wm_relaunch w.txt); again=$((again+k)); echo "round $round: rebuilt $k times"
  adb emu kill; sleep 10
done
echo "closed $bad times, rebuilt $again times"; [ $bad = 0 ] && [ $again = 0 ]
