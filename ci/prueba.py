"""Instala la app en el emulador, la abre, hace una foto y un vídeo y comprueba que se guardan."""
import re, subprocess, sys, time, os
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
    foto('fallo'); open('capturas/logcat.txt', 'w').write(log())
    print('\n'.join(l for l in log().splitlines() if re.search('chromium|RAMIRO|AndroidRuntime|FATAL', l))[-6000:]); sys.exit('FALLO: ' + m)
def espera(f, t, m):
    for _ in range(t):
        r = f()
        if r: return r
        time.sleep(1)
    fin(m)
def busca(txt):
    adb('shell', 'uiautomator', 'dump', '/sdcard/u.xml', ok=True); x = adb('shell', 'cat', '/sdcard/u.xml', ok=True)
    for n in re.findall(r'<node[^>]*>', x):
        if re.search(f'(text|content-desc)="[^"]*{txt}', n): return [int(v) for v in re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n).groups()]
def toca(b, ms=60):
    x, y = str((b[0] + b[2]) // 2), str((b[1] + b[3]) // 2); adb('shell', 'input', 'swipe', x, y, x, y, str(ms))
print(adb('install', '-r', sys.argv[1]))
for p in ('CAMERA', 'RECORD_AUDIO'): adb('shell', 'pm', 'grant', PK, 'android.permission.' + p)
adb('logcat', '-c', ok=True); adb('shell', 'am', 'start', '-W', '-n', PK + '/.MainActivity')
espera(lambda: re.search(r'RAMIRO_LISTO.*', log()), 150, 'la cámara o el detector no arrancan')
print(re.search(r'RAMIRO_LISTO[^"]*', log()).group()); time.sleep(3); foto('1-camara')
for n, (ms, ext, car) in enumerate((('60', 'jpg', 'Pictures'), ('6000', 'mp4', 'Movies'))):
    toca(espera(lambda: busca('Toca para foto'), 20, 'no veo el botón de disparo'), int(ms))
    b = espera(lambda: busca('Guardar y compartir'), 40, f'no sale el resultado ({ext})'); foto(f'{n+2}-{ext}'); toca(b)
    f = espera(lambda: re.search(r'\d+ \S+ \S+ ramiro-\S+', adb('shell', 'ls', '-l', f'/sdcard/{car}/Ramiro', ok=True)), 40, f'no se guardó ({ext})')
    print('guardado:', f.group()); time.sleep(3); foto(f'{n+2}-{ext}-compartir')
    adb('shell', 'input', 'keyevent', '4'); time.sleep(3); toca(espera(lambda: busca('Descartar'), 20, 'no vuelve a la app')); time.sleep(3)
print(adb('shell', 'dumpsys', 'package', PK, ok=True).split('versionName=')[1][:12])
if 'FATAL EXCEPTION' in log() and PK in log().split('FATAL EXCEPTION')[1][:400]: fin('la app se cerró')
open('capturas/logcat.txt', 'w').write(log()); print('TODO BIEN')
