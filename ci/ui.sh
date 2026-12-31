# Instala como lo hace una persona: abriendo el archivo con el instalador del sistema
img(){ adb exec-out screencap -p > s.png; python3 -c "
from PIL import Image;import io,base64
i=Image.open('s.png').convert('RGB');i.thumbnail((360,800));b=io.BytesIO();i.save(b,'JPEG',quality=60);print('IMG $1',base64.b64encode(b.getvalue()).decode())"; }
sleep 20
for r in ramiro-urbis/releases/latest/download/Ramiro.apk treadmill-urbis/releases/latest/download/TreadmillUrbis.apk; do
  f=$(basename $r); curl -sSLO https://github.com/BorjaUrbis/$r; adb push $f /sdcard/Download/ >/dev/null
  adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/$f >/dev/null
  adb shell content call --uri content://media --method scan_file --arg /storage/emulated/0/Download/$f; sleep 3
  for k in 1 2 3 4 5 6; do id=$(adb shell "content query --uri content://media/external/file --projection _id:_display_name" | grep "$f" | grep -oE '_id=[0-9]+' | cut -d= -f2 | head -1); [ -n "$id" ] && break; sleep 4; done; echo "ID $f $id"
  adb shell appops set com.android.shell REQUEST_INSTALL_PACKAGES allow
  adb logcat -c; adb shell am start -a android.intent.action.VIEW -d content://media/external/file/$id -t application/vnd.android.package-archive --grant-read-uri-permission
  sleep 12; img $f-1; adb shell dumpsys activity activities | grep -m2 -iE 'topResumed|mFocusedApp'
  adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb shell cat /sdcard/u.xml | grep -oE 'text="[^"]+"' | tr '\n' ' '; echo
  adb logcat -d | grep -v 'Instant App' | grep -iE 'packageinstaller|InstallStart|PackageUtil|ParsingPackage|PackageParser|InstallStag|INSTALL_FAILED|Parse' | tail -25 | sed "s/^/LOG $f /"
  adb shell input keyevent 3; sleep 2
done
