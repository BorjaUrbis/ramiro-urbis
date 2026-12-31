const $=i=>document.getElementById(i),view=$('view'),cam=$('cam'),frame=document.createElement('canvas'),fx=frame.getContext('2d');
frame.width=view.width;frame.height=view.height;
let P={...DEFAULTS},on=true,amount=1,facing='user',stream,photo=null,running=false,L=null,raw=null,last=0,render,mesh,lostAt=0;
try{const s=JSON.parse(localStorage.q||'{}');Object.assign(P,s.P)}catch{}
const save=()=>{try{localStorage.q=JSON.stringify({P})}catch{}};
let noticeUntil=0;const notice=t=>{tip(t);noticeUntil=performance.now()+3000};   // aviso que el bucle no pisa
const tip=t=>{if($('tip').textContent!==t)$('tip').textContent=t};
const setOn=v=>{on=v;$('onoff').textContent='Efecto: '+(v?'sí':'no')};

const SL=[['fuerza','Intensidad',0,1.4],['ojos','Separación de ojos',0,.22],['caida','Ojos caídos',0,30],['tamOjos','Tamaño de ojos',.7,1.6],['nariz','Nariz corta',0,.7],['boca','Boca pegada a la nariz',0,1],['tamBoca','Tamaño de la boca',.5,1.4]];
function sliders(){$('sliders').innerHTML=SL.map(([k,n,a,b])=>`<label>${n}<input type="range" id="s-${k}" min="${a}" max="${b}" step="${(b-a)/100}" value="${P[k]}"></label>`).join('');
  SL.forEach(([k])=>$('s-'+k).oninput=e=>{P[k]=+e.target.value;setOn(true);save()})}
sliders();
$('reset').onclick=()=>{P={...DEFAULTS};sliders();save()};
$('open').onclick=()=>{$('sheet').hidden=false};$('close').onclick=()=>{$('sheet').hidden=true};
$('onoff').onclick=()=>setOn(!on);

async function init(){
  if(mesh)return;tip('Cargando…');render=makeRenderer(view,FACEMESH_TESSELATION);
  mesh=new FaceMesh({locateFile:f=>new URL('mp/'+f,location.href).href});
  mesh.setOptions({maxNumFaces:1,refineLandmarks:true,minDetectionConfidence:.5,minTrackingConfidence:.5});
  mesh.onResults(r=>{raw=r.multiFaceLandmarks?.[0]||null});await mesh.initialize();
}
async function openCam(keep){
  stream?.getTracks().forEach(t=>t.stop());
  stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:facing,width:{ideal:1280},height:{ideal:720}}});
  cam.srcObject=stream;await cam.play();if(!keep){photo=null;L=null}
}
function grab(src,w,h,mirror){
  const W=frame.width,H=frame.height,s=Math.max(W/w,H/h);fx.save();if(mirror){fx.translate(W,0);fx.scale(-1,1)}
  fx.drawImage(src,(W-w*s)/2,(H-h*s)/2,w*s,h*s);fx.restore();
}
const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function track(){
  const W=frame.width,H=frame.height,now=performance.now();
  if(!raw){if(now-lostAt>250)L=null;return}
  lostAt=now;const N=raw.map(p=>[p.x*W,p.y*H,p.z*W]);
  if(L&&!photo){const w=d(N[234],N[454]);           // suaviza el temblor sin arrastrar el movimiento rápido
    let mv=0;for(const i of[1,33,263,152])mv+=d(N[i],L[i])/4;const a=Math.min(1,.45+mv/w*14);
    L=N.map((p,i)=>p.map((v,j)=>L[i][j]+(v-L[i][j])*a))}else L=N;
}
async function loop(){
  if(running)return;running=true;let fails=0;
  while(running){
    try{
      if(photo)grab(photo,photo.width,photo.height,false);else if(cam.readyState>1)grab(cam,cam.videoWidth,cam.videoHeight,facing==='user');
      else{await new Promise(r=>setTimeout(r,60));continue}
      await mesh.send({image:frame});track();const now=performance.now(),dt=Math.min(100,now-last);last=now;
      amount+=((on?1:0)-amount)*(1-Math.exp(-dt/70));render(frame,L,P,amount);fails=0;if(!window.ok){window.ok=1;console.log('RAMIRO_LISTO '+cam.videoWidth+'x'+cam.videoHeight)}
      if(performance.now()>noticeUntil)tip(L?'':'Busca tu cara');
    }catch(e){console.error(e);if(++fails>10){running=false;tip('Error: '+e.message);return}}
    await new Promise(r=>document.hidden?setTimeout(r,300):requestAnimationFrame(r));
  }
}
const fail=e=>{console.log('RAMIRO_ERROR '+e.name+' '+e.message);$('start').hidden=false;$('msg').textContent=e.name==='NotAllowedError'?'Falta el permiso de cámara. Actívalo en los ajustes del móvil y vuelve a intentarlo.':!navigator.mediaDevices?'La cámara solo funciona si abres la app desde una dirección https.':'No se pudo abrir: '+e.message};
$('go').onclick=async()=>{$('msg').textContent='Preparando… la primera vez tarda un poco.';try{await openCam();await init();$('start').hidden=true;loop()}catch(e){fail(e)}};
$('flip').onclick=async()=>{const f=facing;facing=f==='user'?'environment':'user';try{await openCam()}catch(e){facing=f;await openCam().catch(fail)}};
$('go2').onclick=()=>$('file').click();$('pick').onclick=()=>{if(photo&&stream){photo=null;L=null;$('pick').textContent='Galería'}else $('file').click()};
$('file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const b=await createImageBitmap(f);await init();photo=b;L=null;setOn(true);$('start').hidden=true;$('pick').textContent=stream?'Cámara':'Otra foto';loop()}catch(x){fail(x)}};

// foto (toque) y vídeo (mantener pulsado)
let hold,rec,mic,cv,out,url,pressed=false,starting=false;
function show(blob,ext){out=new File([blob],`ramiro-${Date.now()}.${ext}`,{type:blob.type.split(';')[0]});url=URL.createObjectURL(out);
  const el=document.createElement(blob.type.startsWith('video')?'video':'img');el.src=url;if(el.tagName==='VIDEO'){el.controls=el.loop=el.playsInline=true}
  $('media').replaceChildren(el);$('result').hidden=false;console.log('RAMIRO_RESULTADO '+ext+' '+blob.size+' '+blob.type)}
// El micrófono puede tardar o no contestar: a los 1,5 s se graba sin sonido en vez de no grabar
function getMic(){let late=false;const m=navigator.mediaDevices.getUserMedia({audio:true}).then(s=>{if(late)s.getTracks().forEach(t=>t.stop());return s});
  return Promise.race([m,new Promise(r=>setTimeout(()=>{late=true;r(null)},1500))]).catch(e=>{console.log('RAMIRO_MIC '+e.name);return null})}
async function startRec(){
  if(starting||rec)return;starting=true;
  try{mic=await getMic();console.log('RAMIRO_GRABA micro='+!!mic+' pulsado='+pressed);
  if(!pressed){endRec();notice('Mantén pulsado hasta que se ponga rojo');return}
  cv=view.captureStream(30);mic?.getAudioTracks().forEach(t=>cv.addTrack(t));
  const type=['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4;codecs=avc1.640028,mp4a.40.2','video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4;codecs=avc1.42E01F,opus','video/mp4','video/webm;codecs=vp9,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t)),parts=[];
  rec=new MediaRecorder(cv,{mimeType:type,videoBitsPerSecond:8e6});rec.ondataavailable=e=>e.data.size&&parts.push(e.data);
  rec.onstart=()=>{$('shot').classList.add('rec');console.log('RAMIRO_GRABANDO '+rec?.mimeType)};
  rec.onerror=e=>console.log('RAMIRO_ERROR grabadora '+e.error?.name+' '+e.error?.message);
  rec.onstop=()=>{const t=rec.mimeType||type;rec=null;endRec();if(!parts.length){console.log('RAMIRO_ERROR vídeo vacío '+t);notice('No se pudo grabar');return}
    show(new Blob(parts,{type:t}),t.includes('mp4')?'mp4':'webm')};rec.start(500)}
  catch(e){console.log('RAMIRO_ERROR grabar '+e.name+' '+e.message);rec=null;endRec();notice('No se pudo grabar')}finally{starting=false}
}
function endRec(){$('shot').classList.remove('rec');mic?.getTracks().forEach(t=>t.stop());mic=null;cv?.getTracks().forEach(t=>t.stop());cv=null}
$('shot').onpointerdown=e=>{e.preventDefault();$('shot').setPointerCapture(e.pointerId);pressed=true;console.log('RAMIRO_PULSA');hold=setTimeout(()=>{hold=null;startRec()},350)};
$('shot').onpointerup=$('shot').onpointercancel=e=>{if(!pressed)return;pressed=false;console.log('RAMIRO_SUELTA '+e.type);if(hold){clearTimeout(hold);hold=null;view.toBlob(b=>show(b,'jpg'),'image/jpeg',.94)}else if(rec)rec.stop()};
$('shot').oncontextmenu=e=>e.preventDefault();
$('back').onclick=()=>{console.log('RAMIRO_CAMARA');$('result').hidden=true;$('media').replaceChildren();URL.revokeObjectURL(url)};
$('share').onclick=async()=>{
  if(window.Android){const b=$('share');b.disabled=true;try{                // app Android: guarda en la galería y abre el menú de compartir
    const u=new Uint8Array(await out.arrayBuffer());let ok=Android.begin(out.name,out.type);
    for(let i=0;ok&&i<u.length;i+=393216){let t='';const c=u.subarray(i,i+393216);for(let j=0;j<c.length;j+=8192)t+=String.fromCharCode.apply(null,c.subarray(j,j+8192));ok=Android.chunk(btoa(t))}
    if(ok)Android.end();else tip('No se pudo guardar')}finally{b.disabled=false}return}
if(navigator.canShare?.({files:[out]})){try{await navigator.share({files:[out]});return}catch(e){if(e.name==='AbortError')return}}
  const a=document.createElement('a');a.href=url;a.download=out.name;a.click()};
if(!window.Android&&'serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
// llamadas desde la app Android
function goBack(){if(!$('result').hidden){$('back').click();return true}if(!$('sheet').hidden){$('sheet').hidden=true;return true}return false}
function pauseCam(){if(rec)rec.stop();stream?.getTracks().forEach(t=>t.stop())}
function resumeCam(){if(stream)openCam(true).catch(fail)}
if(window.Android){$('share').textContent='Guardar y compartir';$('go').click()}
