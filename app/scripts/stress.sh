#!/bin/bash
# TEMPORARY: many starts without internet on a fresh phone; prints why Android says the app ended.
# The phone is Android 16 with a current web view. On the Android 14 image the web view is the old version 113, which keeps a
# connection to Google's font provider, so Android closed any app with a web view there (12 of 12, also a bare web view without
# Capacitor), while the same app stayed open 12 of 12 on Android 16 with web view 133 (two runs on 2026-12-30).
set -u
APK=$1; PKG=com.misamoal.wordtrainer
SDK=${ANDROID_HOME:-/usr/local/lib/android/sdk}; export PATH=$SDK/platform-tools:$SDK/emulator:$SDK/cmdline-tools/latest/bin:$PATH
export ANDROID_AVD_HOME=$HOME/avd; mkdir -p "$ANDROID_AVD_HOME"
yes | sdkmanager --install emulator platform-tools > /dev/null
# API = Android versions to try, the first one that installs is used (36 = Android 16)
for v in ${API:-36 36.1 35}; do IMG="system-images;android-$v;google_apis;x86_64"; yes | sdkmanager --install "$IMG" > /dev/null 2>&1; [ -d "$SDK/system-images/android-$v/google_apis/x86_64" ] && break; IMG=; done
[ -n "$IMG" ] || { echo "no system image of: ${API:-36 36.1 35}"; exit 1; }; echo "image: $IMG"
echo no | avdmanager create avd -n t -k "$IMG" -d pixel_6 --force > /dev/null
printf 'hw.audioOutput=no\nhw.audioInput=no\n' >> "$ANDROID_AVD_HOME/t.avd/config.ini"
bad=0; again=0
why() { # does Android rebuild or end the app, and for which reason
  adb logcat -d -v time -b events | grep $PKG | grep -E 'wm_relaunch|wm_destroy|wm_on_destroy|am_kill|am_crash|am_proc_died|wm_finish' | cut -c1-300
  adb logcat -d -v time -b system,main | grep -E 'Config changes=|Relaunch|DEPENDENCY|onRenderProcessGone|Render process|has died|Force stopping' | cut -c1-400 | tail -40; }
for round in ${ROUNDS:-1 2 3 4 5}; do
  emulator -avd t -no-window -no-boot-anim -no-snapshot -wipe-data -gpu swangle_indirect -memory 4096 -partition-size 4096 > emu.log 2>&1 &
  timeout ${BOOT:-600} adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done' || { echo "round $round: no boot"; bad=99; adb emu kill; sleep 8; continue; }
  sleep 10; for _ in 1 2 3 4; do adb install "$APK" 2>&1 | grep -q Success && break; sleep 15; done; echo "installed: $(adb shell pm path $PKG | head -1 | cut -c1-60)"
  echo "android $(adb shell getprop ro.build.version.release), $(adb shell dumpsys webviewupdate | grep -i "current webview package" | cut -c1-120)"; adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
  adb logcat -G 16M; adb logcat -c; adb shell am start -W -n $PKG/.MainActivity > /dev/null
  for _ in $(seq 100); do adb logcat -d | grep -q 'SELFTEST {' && break; sleep 2; done
  if [ "${KILL:-no}" = yes ]; then # Google Play services are killed again and again while the app starts
    adb root; sleep 5; adb wait-for-device; adb shell cmd connectivity airplane-mode enable; killed=0
    for n in $(seq 12); do
      adb shell am force-stop $PKG; sleep 6; adb shell am start -W -n $PKG/.MainActivity > /dev/null; a=$(adb shell pidof $PKG)
      adb shell 'for i in 1 2 3 4 5 6 7 8 9 10; do p=$(pidof com.google.android.gms.persistent) && kill -9 $p && echo killed; sleep 0.8; done' > k.txt; killed=$((killed+$(grep -c killed k.txt)))
      sleep 4; b=$(adb shell pidof $PKG || true); if [ -z "$a" ]; then bad=$((bad+1)); echo "kill start $n: NOT STARTED"; elif [ "$a" = "$b" ]; then echo "kill start $n: open"; else bad=$((bad+1)); echo "kill start $n: CLOSED ($a, $b)"; fi
    done
    echo "Google's process killed $killed times"; [ $killed -gt 12 ] || { echo "nothing was killed: the test proves nothing"; bad=99; }
    why; adb shell dumpsys activity exit-info $PKG | grep description | sort | uniq -c; adb emu kill; sleep 10; continue
  fi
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
