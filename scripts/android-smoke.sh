#!/usr/bin/env bash
# Installs an APK on the running emulator, goes through first-time setup and saves what happened.
# usage: android-smoke.sh <apk> <output folder>
set -u
APK=$1 OUT=$2 APP=com.classeja.app
mkdir -p "$OUT"
shot() { adb exec-out screencap -p > "$OUT/$1.png"; }
screen() { adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1; adb exec-out cat /sdcard/ui.xml; }
# Taps the first element whose text contains $1. Waits up to 60 seconds for it.
tap() {
  for _ in $(seq 1 30); do
    read -r x y < <(screen | python3 -c '
import re, sys
box = lambda node: list(map(int, re.search(r"bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node).groups()))
nodes = re.findall(r"<node [^>]*>", sys.stdin.read())
# The tab bar of the app covers the bottom of the page. A row half behind it cannot be tapped.
bar = next((box(n)[1] for n in nodes if "মূল মেনু" in n), 10**6)
found = [box(n) for n in nodes if sys.argv[1] in n]
# Android 14 gives a panel the text of everything in it. The button is what lies inside.
inside = lambda i, o: i != o and i[0] >= o[0] and i[1] >= o[1] and i[2] <= o[2] and i[3] <= o[3]
for a, b, c, d in found:
    x, y = (a + c) // 2, (b + d) // 2
    visible = c > a and d > b and not (y >= bar and b < bar)
    if visible and not any(inside(o, [a, b, c, d]) for o in found if o[2] > o[0] and o[3] > o[1]):
        print(x, y)
        break' "$1") && [ -n "${x:-}" ] && { adb shell input tap "$x" "$y"; echo "tapped: $1"; sleep 2; return 0; }
    # It may be below the fold, as on a small screen: scroll down like a person would.
    read -r w h < <(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1 | tr x ' ')
    adb shell input swipe $((w / 2)) $((h * 7 / 10)) $((w / 2)) $((h * 3 / 10)) 300
    sleep 1
  done
  echo "NOT FOUND: $1"; screen > "$OUT/missing.xml"; shot missing; return 1
}
# Waits up to 60 seconds for text to appear on the screen.
see() { for _ in $(seq 1 30); do screen | grep -q "$1" && return 0; sleep 2; done; return 1; }
adb logcat -c
adb install -r "$APK" || exit 1
adb shell am start -W -n $APP/.MainActivity
sleep 8; shot 1-start
result=0
{ tap 'এগিয়ে যাও' && tap 'এগিয়ে যাও' && tap 'নিজে লিখব' && tap 'android.widget.EditText'; } || result=1
adb shell input text Physics; sleep 1; adb shell input keyevent ENTER; sleep 5
# android-alerts.sh says yes to this; here the app has to work after a no.
tap 'এখন না' || result=1
sleep 2; shot 2-today
see Physics || { echo 'THE CLASS IS NOT ON THE TODAY SCREEN'; result=1; }
# The class above needs a reminder, which Android must know about.
adb shell dumpsys alarm | grep "$APP" > "$OUT/alarms.txt"
# Only reminders wake the phone; the widget alarm does not.
grep -q "RTC_WAKEUP.*$APP" "$OUT/alarms.txt" || { echo 'NO REMINDER WAS SCHEDULED'; result=1; }
adb shell am force-stop $APP; adb shell am start -W -n $APP/.MainActivity; sleep 8; shot 3-reopened
see Physics || { echo 'THE CLASS IS GONE AFTER REOPENING'; result=1; }
bash "$(dirname "$0")/android-bars.sh" 10 "$OUT" || result=1
adb logcat -d > "$OUT/logcat.txt"
adb shell pidof $APP > /dev/null || { echo 'APP IS NOT RUNNING'; result=1; }
grep -q "Process: $APP" "$OUT/logcat.txt" && { echo 'THE APP CRASHED'; result=1; }
echo '--- problems in the log'
grep -E "FATAL EXCEPTION|E AndroidRuntime|Capacitor/Console.*(E |rror)|chromium.*(rror|efused)|net::ERR" "$OUT/logcat.txt" | head -60
exit $result
