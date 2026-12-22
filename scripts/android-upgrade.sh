#!/usr/bin/env bash
# Checks that an update keeps the user's data: first a plain install over the previous release,
# then the app's own "check for updates" button.
# usage: android-upgrade.sh <previous apk> <new apk> <output folder>
set -u
OLD=$1 NEW=$2 OUT=$3 APP=com.classeja.app
mkdir -p "$OUT"
eval "$(sed -n '/^shot()/,/^see()/p' "$(dirname "$0")/android-smoke.sh")"
result=0
fail() { echo "FAILED: $1"; result=1; shot "failed-$(date +%s)"; }
kept() {
  adb shell am force-stop $APP; adb shell am start -W -n $APP/.MainActivity > /dev/null
  see Physics && echo "ok: the routine is still there $1" || fail "the routine is gone $1"
  adb shell dumpsys package $APP | grep -q 'POST_NOTIFICATIONS: granted=true' &&
    echo "ok: notifications are still allowed $1" || fail "permission lost $1"
  adb shell dumpsys alarm | grep -q "RTC_WAKEUP.*$APP" && echo "ok: reminders are set $1" || fail "no reminders $1"
}

echo '== a routine made with the previous release'
adb uninstall $APP > /dev/null 2>&1
adb install "$OLD" > /dev/null || { echo 'FAILED: install the previous release'; exit 1; }
adb shell am start -W -n $APP/.MainActivity > /dev/null; sleep 5
tap 'এগিয়ে যাও' && tap 'এগিয়ে যাও' && tap 'নিজে লিখব' && tap 'android.widget.EditText' || fail 'setup'
adb shell input text Physics; sleep 1; adb shell input keyevent ENTER; sleep 3
tap 'নোটিফিকেশন চালু করো' && tap 'permission_allow_button'
see 'আর একটা ধাপ' && { tap 'সেটিংস খোলো'; tap 'Allow setting alarms'; sleep 1; adb shell input keyevent BACK; sleep 3; }
see Physics || fail 'routine in the previous release'; shot 1-previous

echo '== installed over it'
adb install -r "$NEW" > /dev/null || fail 'install over the previous release'
kept 'after installing over the previous release'; shot 2-updated

echo "== the app's own update"
# The app reads the release from this test computer instead of GitHub.
digest=$(sha256sum "$NEW" | cut -d' ' -f1)
mkdir -p "$OUT/serve"; cp "$NEW" "$OUT/serve/new.apk"
printf '{"tag_name":"v99.99.100","body":"Test release","assets":[{"name":"new.apk","browser_download_url":"http://127.0.0.1:8000/new.apk","digest":"sha256:%s"}]}' "$digest" > "$OUT/serve/release.json"
(cd "$OUT/serve" && exec python3 -m http.server 8000 < /dev/null > ../server.log 2>&1) &
echo $! > "$OUT/server.pid"
# A server left running keeps the test job from ever finishing.
trap 'kill "$(cat "$OUT/server.pid")" 2> /dev/null' EXIT
for _ in $(seq 1 10); do curl -sf http://127.0.0.1:8000/release.json > /dev/null && break; sleep 1; done
curl -sf http://127.0.0.1:8000/release.json > /dev/null && echo 'ok: the test server answers' || fail 'test server'
# Becoming root restarts adb, which forgets port forwarding, so root comes first.
adb root > /dev/null; sleep 3; adb wait-for-device
adb reverse tcp:8000 tcp:8000
owner=$(adb shell stat -c %u /data/data/$APP)
adb shell "mkdir -p /data/data/$APP/files && echo http://127.0.0.1:8000/release.json > /data/data/$APP/files/update-source.txt && chown -R $owner:$owner /data/data/$APP/files"
before=$(adb shell dumpsys package $APP | grep lastUpdateTime)
adb shell am force-stop $APP; adb shell am start -W -n $APP/.MainActivity > /dev/null; sleep 4
tap 'text="সেটিংস"'
# The update row is near the end of Settings.
for _ in 1 2 3; do adb shell input swipe 160 450 160 150 300; sleep 1; done
tap 'নতুন আপডেট আছে কিনা দেখো' || fail 'update row'
see 'নতুন ভার্সন' && echo 'ok: the app finds the new version' || fail 'finding the update'
shot 3-available
tap 'ডাউনলোড করে আপডেট করো'
# The first time, Android asks to allow installing from this app.
if see 'Allow from this source'; then
  tap 'Allow from this source'; sleep 1; adb shell input keyevent BACK; sleep 2
  tap 'ডাউনলোড করে আপডেট করো'
fi
sleep 5; shot 4-installer
# Android 14 does not show this dialog to the screen reader. There, UPDATE is always in the same
# place: the bottom right of a dialog in the middle of the screen.
# tap() would scroll while searching, and a touch outside the dialog cancels it, so no tap() here.
if screen | grep -q 'android:id/button1'; then
  tap 'android:id/button1'
else
  read -r w h < <(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1 | tr x ' ')
  adb shell input tap $((w * 80 / 100)) $((h * 617 / 1000))
fi
for _ in $(seq 1 30); do [ "$(adb shell dumpsys package $APP | grep lastUpdateTime)" != "$before" ] && break; sleep 2; done
[ "$(adb shell dumpsys package $APP | grep lastUpdateTime)" != "$before" ] && echo 'ok: Android installed the update' || fail 'installing the update'
adb shell rm /data/data/$APP/files/update-source.txt
kept 'after updating from inside the app'; shot 5-after
adb shell "ls '/sdcard/Download/Class-e Ja/'" | grep -q 'backup' && echo 'ok: a backup is in Downloads' || fail 'backup in Downloads'

adb logcat -d > "$OUT/logcat.txt"
grep -q "Process: $APP" "$OUT/logcat.txt" && { grep -A6 "Process: $APP" "$OUT/logcat.txt" | head -20; fail 'the app crashed'; }
exit $result
