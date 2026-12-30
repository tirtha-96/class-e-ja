#!/usr/bin/env bash
# Checks reminders and the widget on a running emulator by setting its clock a few seconds before
# something should happen. usage: android-alerts.sh <output folder>, after android-smoke.sh.
#
# The app also recalculates whenever the clock changes, so the clock is never set past a reminder:
# that would show it even if the alarm itself were broken.
set -u
OUT=$3 APP=com.classeja.app
mkdir -p "$OUT"
eval "$(sed -n '/^shot()/,/^see()/p' "$(dirname "$0")/android-smoke.sh")"
result=0
fail() { echo "FAILED: $1"; result=1; shot "failed-$(date +%s)"; }
adb root > /dev/null; sleep 3; adb wait-for-device
adb shell settings put global auto_time 0
adb shell settings put global auto_time_zone 0
# The emulator goes back to UTC after a restart, so this is needed twice.
use_dhaka() { adb shell cmd alarm set-timezone Asia/Dhaka; sleep 1; adb shell date; }
use_dhaka
# Mondays are normal class days. After a restart the emulator has today's date again, and from there
# the clock may only go forward, so one Monday is before today and the other after it.
PAST=$(TZ=Asia/Dhaka date -d 'last monday' +%Y%m%d) NEXT=$(TZ=Asia/Dhaka date -d 'next monday' +%Y%m%d)
# clock HHMM.SS [YYYYMMDD]
clock() { local d=${2:-$PAST}; adb shell "date ${d:4}${1%.*}${d:0:4}.${1#*.}" > /dev/null; sleep 1; }
titles() { adb shell dumpsys notification --noredact | awk -v app="pkg=$APP" '/NotificationRecord\(/ { mine = index($0, app) } mine && /android.title=/'; }
# expect <text> <what it proves> [tries of 2 seconds]
expect() {
  for _ in $(seq 1 "${3:-20}"); do titles | grep -q "$1" && { echo "ok: $2"; return; }; sleep 2; done
  fail "$2"; titles
}
open_app() { adb shell am start -W -n $APP/.MainActivity > /dev/null; sleep 5; }

# set_up <notification or alarm>: as a new user does it, ending on the home screen
set_up() {
  clock 0830.00; adb shell pm clear $APP > /dev/null; open_app
  tap 'এগিয়ে যাও' && tap 'এগিয়ে যাও' && tap 'নিজে লিখব' && tap 'android.widget.EditText' || fail 'setup'
  adb shell input text Physics; sleep 1; adb shell input keyevent ENTER; sleep 3
  see 'পরীক্ষার আগে জানিয়ে দেব' && echo 'ok: asks for permission by itself' || fail 'does not ask for permission'
  tap "text=\"$1\""; shot "asks-$2"
  tap 'নোটিফিকেশন চালু করো'; tap 'permission_allow_button'
  if see 'আর একটা ধাপ'; then
    tap 'সেটিংস খোলো'; sleep 2; shot "exact-$2"; tap 'Allow setting alarms' || tap 'android:id/switch_widget'; sleep 1; adb shell input keyevent BACK; sleep 3
  fi
  adb shell dumpsys package $APP | grep -q 'POST_NOTIFICATIONS: granted=true' || { fail 'notification permission'; exit 1; }
  adb shell cmd appops get $APP SCHEDULE_EXACT_ALARM | grep -q allow || { screen > "$OUT/exact.xml"; fail 'exact alarm permission'; }
  see 'Physics' || fail 'back in the app'; shot "ready-$2"
  adb shell input keyevent HOME; sleep 2
}

echo '== notification'
set_up 'নোটিফিকেশন' notify
clock 0849.52; expect '১০ মিনিট পরে Physics' 'notification 10 minutes before class'; shot popup-before
clock 0859.52; expect 'Physics ক্লাস শুরু হয়েছে' 'notification when class starts'; shot popup-start
titles | grep -q 'মিনিট পরে' && fail 'the older notification is still there'

echo '== alarm, with the phone in deep sleep'
set_up 'অ্যালার্ম' alarm
adb shell input keyevent SLEEP; adb shell dumpsys battery unplug
adb shell dumpsys deviceidle enable > /dev/null; adb shell dumpsys deviceidle force-idle
clock 0849.52; expect '১০ মিনিট পরে Physics' 'alarm while the phone sleeps'
adb shell dumpsys notification --noredact | grep -q "pkg=$APP.*channel=alarm" && echo 'ok: on the alarm channel' || fail 'alarm channel'
adb shell dumpsys audio | grep -q 'usage=USAGE_ALARM.*state:started\|state:started.*usage=USAGE_ALARM' && echo 'ok: the alarm sound is playing' || echo 'note: could not confirm the sound'
adb shell dumpsys deviceidle unforce > /dev/null; adb shell dumpsys battery reset
adb shell input keyevent WAKEUP; adb shell wm dismiss-keyguard; sleep 2; adb shell cmd statusbar expand-notifications; sleep 2; shot alarm
tap 'text="বন্ধ করো"' && { sleep 2; titles | grep -q 'মিনিট পরে' && fail 'stop button' || echo 'ok: the button stops the alarm'; } || fail 'no stop button'
adb shell cmd statusbar collapse
clock 0859.52; expect 'Physics ক্লাস শুরু হয়েছে' 'class start is announced'
adb shell dumpsys notification --noredact | grep -q "pkg=$APP.*channel=classes" && echo 'ok: as a notification, not an alarm' || fail 'class start channel'

echo '== restart, without opening the app'
adb logcat -d > "$OUT/logcat-before-restart.txt"
clock 0830.00; adb reboot; adb wait-for-device
until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ]; do sleep 2; done; sleep 20
adb shell dumpsys alarm | grep -q "RTC_WAKEUP.*$APP" && echo 'ok: reminders were set again' || fail 'reminders after a restart'
adb root > /dev/null; sleep 3; adb wait-for-device; adb shell wm dismiss-keyguard; use_dhaka
# The emulator restarts with today's real date. Going forward to the next Monday tests the alarm that
# was set while starting up. (Going back in time is not realistic, and Android 14 tells apps late.)
clock 0849.52 "$NEXT"; expect '১০ মিনিট পরে Physics' 'reminder after a restart'

echo '== without the exact alarm permission'
adb shell cmd appops set $APP SCHEDULE_EXACT_ALARM deny; sleep 2
clock 0830.00 "$NEXT"; open_app; adb shell input keyevent HOME; sleep 2
# Android may choose any moment from 08:45 to 08:55
clock 0844.40 "$NEXT"; expect '১০ মিনিট পরে Physics' 'still reminds well before class' 330; adb shell date
adb shell cmd appops set $APP SCHEDULE_EXACT_ALARM allow

echo '== widget'
clock 0905.00 "$NEXT"; open_app
adb shell dumpsys window | grep -oE 'LIGHT_(NAVIGATION|STATUS)_BARS' | sort | uniq -c
tap 'text="সেটিংস"'; adb shell input swipe 160 480 160 280 400; sleep 2
tap 'হোম স্ক্রিনে উইজেট বসাও'; sleep 3; shot widget-ask
tap 'text="ADD TO HOME SCREEN"' || tap 'dd to home screen' || fail 'add the widget'
sleep 6; adb shell input keyevent HOME; sleep 2
for _ in 1 2 3; do screen | grep -q 'এখন চলছে' && break; adb shell input swipe 280 300 40 300 200; sleep 3; done
shot widget
screen | grep -q 'এখন চলছে' && echo 'ok: the widget shows the running class' || fail 'widget content'

adb logcat -d > "$OUT/logcat.txt"
grep -q "Process: $APP" "$OUT/logcat.txt" && { grep -A6 "Process: $APP" "$OUT/logcat.txt" | head -20; fail 'the app crashed'; }
exit $result
