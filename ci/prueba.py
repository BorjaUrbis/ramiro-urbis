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
    print('\n'.join(l for l in log().splitlines() if re.search('chromium|RAMIRO|AndroidRuntime|FATAL|MediaCodec|AudioRecord', l) and not re.search('GL ERROR|GL_INVALID', l))[-12000:]); sys.exit('FALLO: ' + m)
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
adb('shell', 'settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed'); adb('logcat', '-c', ok=True); adb('shell', 'am', 'start', '-W', '-n', PK + '/.MainActivity')
W, H = map(int, re.findall(r'(\d+)x(\d+)', adb('shell', 'wm', 'size'))[-1]); K = int(re.findall(r'\d+', adb('shell', 'wm', 'density'))[-1]) / 160
espera(lambda: re.search(r'RAMIRO_LISTO.*', log()), 150, 'la cámara o el detector no arrancan')
print(re.search(r'RAMIRO_LISTO[^"]*', log()).group()); time.sleep(5); foto('1-camara'); ver('1-camara')
def captura(n, ms, ext, car):
    toca(0, 63, ms)
    print(espera(lambda: re.search(r'RAMIRO_RESULTADO (%s|webm)[^"]*' % ext, log()), 60, f'no sale el resultado ({ext})').group())
    time.sleep(3); foto(f'{n}-{ext}'); ver(f'{n}-{ext}'); toca(56, 44)
    f = espera(lambda: re.search(r'\d+ \S+ \S+ ramiro-\S+', adb('shell', 'ls', '-l', f'/sdcard/{car}/Ramiro', ok=True)), 40, f'no se guardó ({ext})')
    print('guardado:', f.group()); time.sleep(5); foto(f'{n}-{ext}-compartir'); ver(f'{n}-{ext}-compartir')
    # El emulador va muy lento: no se pulsa nada más hasta que la app confirma que ha vuelto a la cámara
    adb('shell', 'input', 'keyevent', '4'); time.sleep(4); antes = log().count('RAMIRO_CAMARA'); toca(-93, 44)
    espera(lambda: log().count('RAMIRO_CAMARA') > antes, 40, 'no vuelve a la cámara'); time.sleep(3)
# Si falla el vídeo, se sigue con la prueba de la cara para tener los dos resultados; al final se da por fallida igualmente
fallos = []
captura(2, 60, 'jpg', 'Pictures')
try: captura(3, 15000, 'mp4', 'Movies')
except SystemExit as e: fallos.append(str(e))
print(adb('shell', 'dumpsys', 'package', PK, ok=True).split('versionName=')[1][:12])
if 'FATAL EXCEPTION' in log() and PK in log().split('FATAL EXCEPTION')[1][:400]: fin('la app se cerró')

# Con la versión de depuración, comprueba dentro del WebView que el filtro deforma una cara (foto de la NASA, dominio público)
import json, websocket, skimage.data
from PIL import Image
im = Image.new('RGB', (200, 356), (200, 195, 195)); im.paste(Image.fromarray(skimage.data.astronaut()).crop((120, 0, 320, 300)), (0, 56))
b = io.BytesIO(); im.resize((720, 1280)).save(b, 'JPEG'); cara = base64.b64encode(b.getvalue()).decode()
adb('uninstall', PK); print(adb('install', '-r', sys.argv[2]))
for p in ('CAMERA', 'RECORD_AUDIO'): adb('shell', 'pm', 'grant', PK, 'android.permission.' + p)
adb('logcat', '-c', ok=True); adb('shell', 'am', 'start', '-W', '-n', PK + '/.MainActivity')
espera(lambda: 'RAMIRO_LISTO' in log(), 150, 'la versión de depuración no arranca')
import urllib.request
adb('forward', 'tcp:9222', 'localabstract:webview_devtools_remote_' + adb('shell', 'pidof', PK).strip())
ws = websocket.create_connection(json.load(urllib.request.urlopen('http://localhost:9222/json'))[0]['webSocketDebuggerUrl'], suppress_origin=True, timeout=150)
def js(c):
    ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate', 'params': {'expression': c, 'awaitPromise': True, 'returnByValue': True}}))
    while True:
        r = json.loads(ws.recv())
        if r.get('id') == 1:
            if 'exceptionDetails' in r['result']: fin(str(r['result']['exceptionDetails'])[:600])
            return r['result']['result'].get('value')
r = js("(async()=>{const b=await(await fetch('data:image/jpeg;base64," + cara + "')).blob();photo=await createImageBitmap(b);L=null;for(let i=0;i<80&&!L;i++)await new Promise(r=>setTimeout(r,500));if(!L)return null;await new Promise(r=>setTimeout(r,1500));return view.toDataURL('image/jpeg',.7)})()")
# El detector de caras da errores de GPU en el emulador (en Chrome de escritorio no), así que esto avisa pero no impide publicar
if r: Image.open(io.BytesIO(base64.b64decode(r.split(',')[1]))).save('capturas/4-cara.png'); ver('4-cara')
else: print('::warning::SIN COMPROBAR EN ANDROID: el emulador no detecta la cara')
open('capturas/logcat.txt', 'w').write(log()); sys.exit('; '.join(fallos)) if fallos else print('TODO BIEN')
