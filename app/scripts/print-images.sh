#!/bin/bash
# Prints every PNG in a folder as a small JPEG in base64, between "IMAGE <name>" and "END". Usage: print-images.sh <folder>
for f in "$1"/*.png; do
  [ -s "$f" ] || continue
  if command -v sips > /dev/null; then sips -Z 900 -s format jpeg -s formatOptions 60 "$f" --out /tmp/i.jpg > /dev/null; else convert "$f" -resize x900 -quality 60 /tmp/i.jpg; fi
  echo "IMAGE $(basename "$f" .png)"; base64 < /tmp/i.jpg | fold -w 1000; echo END
done
