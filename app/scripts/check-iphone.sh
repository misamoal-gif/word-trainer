#!/bin/bash
# Installs an app built with WT_SELFTEST=1 on a virtual iPhone, starts it twice and checks what the self-test reports.
# Screenshots and the log go to check/. Usage: check-iphone.sh <App.app> (macOS with Xcode)
set -eu
APP=$1; PKG=com.misamoal.wordtrainer; OUT=check; mkdir -p $OUT; : > $OUT/log.txt
finish() { code=$?; [ $code = 0 ] || tail -60 $OUT/log.txt; bash "$(dirname "$0")/print-images.sh" $OUT; exit $code; }
trap finish EXIT
ID=$(xcrun simctl list devices available -j | node -e 'const d=JSON.parse(require("fs").readFileSync(0)).devices;const k=Object.keys(d).filter((x)=>/iOS/.test(x)&&d[x].some((y)=>/^iPhone/.test(y.name))).sort((a,b)=>a.localeCompare(b,"en",{numeric:true})).pop();const p=d[k].find((y)=>/^iPhone/.test(y.name));console.error(k,p.name);console.log(p.udid)')
xcrun simctl boot "$ID"; xcrun simctl bootstatus "$ID" -b > /dev/null
xcrun simctl install "$ID" "$APP"
for n in 1 2; do
  xcrun simctl launch --console-pty --terminate-running-process "$ID" $PKG >> $OUT/log.txt 2>&1 &
  sleep 8; xcrun simctl io "$ID" screenshot $OUT/start-$n.png
  # stops as soon as the result is there; a busy Mac was not done after 3 minutes with the very first start
  for _ in $(seq 270); do [ "$(grep -c 'SELFTEST {' $OUT/log.txt || true)" -ge "$n" ] && break; sleep 2; done
  xcrun simctl io "$ID" screenshot $OUT/study-$n.png
done
grep -hoE '(SELFTEST \{.*|SCREEN [a-zA-Z]+)' $OUT/log.txt | tee $OUT/result.txt || exit 1
node app/scripts/check-result.mjs $OUT/result.txt ios
echo "ok: starts, works and keeps progress"
