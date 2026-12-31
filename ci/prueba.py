"""Instala la app en el emulador, la abre, hace una foto y un vídeo y comprueba que se guardan."""
import base64, io, os, re, subprocess, sys, time
PK = 'com.borjaurbis.ramiro'
os.makedirs('capturas', exist_ok=True)
def adb(*a, ok=False):
    r = subprocess.run(['adb', *a], capture_output=True, text=True, errors='replace')
    if r.returncode and not ok: sys.exit(f'adb {a} falló: {r.stdout}{r.stderr}')
    return r.stdout + r.stderr
def foto(n):
    with open(f'capturas/{n}.png', 'wb') as f: f.write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
def log(): return adb('logcat', '-d', ok=True)
def fin(m):
    foto('fallo'); ver('fallo'); open('capturas/logcat.txt', 'w').write(log())
    print('\n'.join(l for l in log().splitlines() if re.search('chromium|RAMIRO|AndroidRuntime|FATAL', l))[-6000:]); sys.exit('FALLO: ' + m)
def espera(f, t, m):
    for _ in range(t):
        r = f()
        if r: return r
        time.sleep(1)
    fin(m)
def ver(n):
    """Deja la captura en el registro, en pequeño."""
    from PIL import Image
    im = Image.open(f'capturas/{n}.png').convert('RGB'); im.thumbnail((360, 800)); b = io.BytesIO(); im.save(b, 'JPEG', quality=60)
    print(f'IMG {n} ' + base64.b64encode(b.getvalue()).decode(), flush=True)
def toca(dx, dy, ms=60):
    """dx: puntos desde el centro; dy: puntos desde abajo."""
    x, y = str(int(W / 2 + dx * K)), str(int(H - dy * K)); adb('shell', 'input', 'swipe', x, y, x, y, str(ms))
print(adb('install', '-r', sys.argv[1]))
for p in ('CAMERA', 'RECORD_AUDIO'): adb('shell', 'pm', 'grant', PK, 'android.permission.' + p)
adb('logcat', '-c', ok=True); adb('shell', 'am', 'start', '-W', '-n', PK + '/.MainActivity')
W, H = map(int, re.findall(r'(\d+)x(\d+)', adb('shell', 'wm', 'size'))[-1]); K = int(re.findall(r'\d+', adb('shell', 'wm', 'density'))[-1]) / 160
espera(lambda: re.search(r'RAMIRO_LISTO.*', log()), 150, 'la cámara o el detector no arrancan')
print(re.search(r'RAMIRO_LISTO[^"]*', log()).group()); time.sleep(5); foto('1-camara'); ver('1-camara')
for n, ms, ext, car in ((2, 60, 'jpg', 'Pictures'), (3, 6000, 'mp4', 'Movies')):
    toca(0, 63, ms)
    print(espera(lambda: re.search(r'RAMIRO_RESULTADO (%s|webm)[^"]*' % ext, log()), 40, f'no sale el resultado ({ext})').group())
    time.sleep(3); foto(f'{n}-{ext}'); ver(f'{n}-{ext}'); toca(56, 44)
    f = espera(lambda: re.search(r'\d+ \S+ \S+ ramiro-\S+', adb('shell', 'ls', '-l', f'/sdcard/{car}/Ramiro', ok=True)), 40, f'no se guardó ({ext})')
    print('guardado:', f.group()); time.sleep(5); foto(f'{n}-{ext}-compartir'); ver(f'{n}-{ext}-compartir')
    adb('shell', 'input', 'keyevent', '4'); time.sleep(4); toca(-93, 44); time.sleep(4)
print(adb('shell', 'dumpsys', 'package', PK, ok=True).split('versionName=')[1][:12])
if 'FATAL EXCEPTION' in log() and PK in log().split('FATAL EXCEPTION')[1][:400]: fin('la app se cerró')
open('capturas/logcat.txt', 'w').write(log()); print('TODO BIEN')
