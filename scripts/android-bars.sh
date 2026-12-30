#!/usr/bin/env bash
# Opens the installed app again and again and checks that its menu never lies under Android's own
# buttons, where it cannot be tapped. This depends on timing, so once is not enough.
# usage: android-bars.sh <times> <output folder>
set -u
TIMES=$1 OUT=$2 APP=com.classeja.app bad=0
mkdir -p "$OUT"
buttons=$(adb shell dumpsys window | grep -oE 'type=navigationBars m?[fF]rame=\[[0-9]+,[0-9]+\]' | grep -oE '[0-9]+\]' | tr -d ']' | sort -n | tail -1)
if [ -z "$buttons" ]; then
  # The Android 14 emulator shows no buttons, so there the menu only has to be on the screen.
  [ "$(adb shell getprop ro.build.version.sdk)" -lt 35 ] || { echo "FAILED: where Android's buttons are"; exit 1; }
  buttons=$(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1 | cut -dx -f2)
fi
# check NAME: is the menu above Android's buttons?
check() {
  for _ in 1 2 3 4 5; do
    sleep 1; adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
    menu=$(adb exec-out cat /sdcard/ui.xml | grep -oE 'text="সেটিংস"[^>]*' | grep -oE '[0-9]+\]"' | grep -oE '[0-9]+' | sort -n | tail -1)
    [ -n "$menu" ] && break
  done
  [ -n "$menu" ] && [ "$menu" -le "$buttons" ] && return
  bad=$((bad + 1)); echo "$1: the menu ends at ${menu:-?}, Android's buttons begin at $buttons"
  adb exec-out screencap -p > "$OUT/menu-$1.png"
}
for i in $(seq 1 "$TIMES"); do
  adb shell am force-stop $APP; adb shell am start -W -n $APP/.MainActivity > /dev/null
  check "start-$i"
done
for i in 1 2 3; do
  adb shell cmd window user-rotation lock 1 > /dev/null; sleep 3
  adb exec-out screencap -p > "$OUT/turned.png"
  adb shell cmd window user-rotation lock 0 > /dev/null; sleep 2
  check "turned-$i"
done
[ $bad = 0 ] && echo "ok: the menu is above Android's buttons after $TIMES starts and 3 turns" || { echo "FAILED: menu under Android's buttons $bad times"; exit 1; }
