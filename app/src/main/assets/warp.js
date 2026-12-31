// Deformación: malla facial 3D cuya textura es la propia cámara (igual que hacían los filtros de Spark AR).
// Unidades locales: ancho de la cara = 1; x a la derecha, y hacia abajo, origen en el entrecejo.
const DEFAULTS={fuerza:1,ojos:.135,caida:14,tamOjos:1.15,nariz:.38,boca:.6,tamBoca:.85};
const OVAL=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
const v3={sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
 cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm:a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)}};

function buildMesh(edges){
  let tris=[];
  for(let i=0;i<edges.length;i+=3)tris.push([...new Set([edges[i],edges[i+1],edges[i+2]].flat())]);
  tris=tris.filter(t=>t.length===3);
  const mids=[];let n=468;                       // vértices extra = media de otros
  const count=new Map(),key=(a,b)=>a<b?a*1e4+b:b*1e4+a;
  for(const t of tris)for(let i=0;i<3;i++){const k=key(t[i],t[(i+1)%3]);count.set(k,(count.get(k)||0)+1)}
  const nb=new Map();
  for(const[k,c]of count)if(c===1){const a=Math.floor(k/1e4),b=k%1e4;for(const[p,q]of[[a,b],[b,a]])nb.set(p,[...(nb.get(p)||[]),q])}
  const seen=new Set(),oval=new Set(OVAL);
  for(const s of nb.keys())if(!seen.has(s)){       // rellena ojos y boca
    const loop=[];let c=s;while(c!==undefined&&!seen.has(c)){seen.add(c);loop.push(c);c=nb.get(c).find(x=>!seen.has(x))}
    if(loop.length<3||loop.filter(x=>oval.has(x)).length>loop.length/2)continue;
    const m=n++;mids.push(loop);loop.forEach((a,i)=>tris.push([a,loop[(i+1)%loop.length],m]));
  }
  const cache=new Map(),mid=(a,b)=>{const k=key(a,b);if(!cache.has(k)){cache.set(k,n++);mids.push([a,b])}return cache.get(k)};
  const out=[];
  for(const[a,b,c]of tris){const x=mid(a,b),y=mid(b,c),z=mid(c,a);out.push(a,x,z,x,b,y,z,y,c,x,y,z)}
  // anillos exteriores: llevan el desplazamiento a cero para que no haya costura
  const rim=[];OVAL.forEach((a,i)=>{rim.push(a,mid(a,OVAL[(i+1)%OVAL.length]))});
  const N=rim.length,rings=[[1.12,.6],[1.25,.2],[1.42,0]],base=n;
  let prev=rim;rings.forEach((_,r)=>{const cur=rim.map((_,i)=>base+r*N+i);for(let i=0;i<N;i++){const j=(i+1)%N;out.push(prev[i],cur[i],prev[j],prev[j],cur[i],cur[j])}prev=cur});
  return{idx:new Uint16Array(out),mids,rim,rings,inner:n,total:n+rings.length*N};
}

function solve(A,B){ // Gauss con pivote, dos columnas
  const n=A.length;
  for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;
    [A[c],A[p]]=[A[p],A[c]];[B[c],B[p]]=[B[p],B[c]];const d=A[c][c]||1e-9;
    for(let r=c+1;r<n;r++){const f=A[r][c]/d;if(!f)continue;for(let k=c;k<n;k++)A[r][k]-=f*A[c][k];B[r][0]-=f*B[c][0];B[r][1]-=f*B[c][1]}}
  for(let r=n-1;r>=0;r--)for(const j of[0,1]){let s=B[r][j];for(let k=r+1;k<n;k++)s-=A[r][k]*B[k][j];B[r][j]=s/(A[r][r]||1e-9)}
  return B;
}

// L: puntos 468+ en píxeles [x,y,z]. Devuelve pos (deformada) y uv (original) en píxeles.
function deform(mesh,L,P,amount){
  const X=v3.norm(v3.sub(L[454],L[234])),w=Math.hypot(...v3.sub(L[454],L[234]));
  let Y=v3.sub(L[152],L[10]);const k=v3.dot(Y,X);Y=v3.norm(Y.map((q,i)=>q-k*X[i]));const Z=v3.cross(X,Y),O=L[168];
  const T=mesh.total,src=new Array(T),loc=new Array(T);
  for(let i=0;i<468;i++)src[i]=L[i];
  mesh.mids.forEach((g,i)=>{const p=[0,0,0];for(const a of g)for(let j=0;j<3;j++)p[j]+=src[a][j]/g.length;src[468+i]=p});
  const toLoc=p=>{const d=v3.sub(p,O);return[v3.dot(d,X)/w,v3.dot(d,Y)/w,v3.dot(d,Z)/w]};
  for(let i=0;i<mesh.inner;i++)loc[i]=toLoc(src[i]);
  const C=[],D=[],put=(i,x,y)=>{C.push(loc[i]);D.push([x-loc[i][0],y-loc[i][1]])};
  const mean=a=>[0,1].map(j=>a.reduce((s,i)=>s+loc[i][j],0)/a.length);
  // ojos y cejas: se separan, se agrandan y se inclinan hacia fuera
  for(const[s,ids]of[[-1,[33,133,159,145,70,105,107,111,117]],[1,[263,362,386,374,300,334,336,340,346]]]){
    const c=mean([ids[0],ids[1]]),a=s*P.caida*Math.PI/180,co=Math.cos(a)*P.tamOjos,si=Math.sin(a)*P.tamOjos;
    ids.forEach((i,n)=>{const low=n>6,f=low?.55:1,x=loc[i][0]-c[0],y=loc[i][1]-c[1];
      const nx=c[0]+s*P.ojos+x*co-y*si,ny=c[1]+.015+x*si+y*co;put(i,loc[i][0]+(nx-loc[i][0])*f,loc[i][1]+(ny-loc[i][1])*f)});
  }
  // nariz: se acorta y se ensancha
  for(const i of[168,6,197,195,5,4,1,2,98,327,129,358]){const[x,y]=loc[i];put(i,x*1.35,y>0?y*(1-P.nariz):y)}
  // boca: sube hasta la nariz (el resto de la barbilla se estira sola)
  const m=mean([61,291]),top=loc[0][1],base=loc[2][1],up=top-(base*(1-P.nariz)+Math.max(.03,(top-base)*(1-P.boca))+0)-(m[1]-top)*(1-P.tamBoca);
  for(const i of[61,291,0,17,37,267,84,314])put(i,m[0]+(loc[i][0]-m[0])*P.tamBoca,m[1]-up+(loc[i][1]-m[1])*P.tamBoca);
  // contorno: casi fijo; las sienes acompañan a los ojos
  OVAL.forEach((i,n)=>{if(n%2&&i!==127&&i!==356)return;const[x,y]=loc[i],t=Math.exp(-(((y-.03)/.2)**2));put(i,x+Math.sign(x)*P.ojos*.55*t,y)});
  // interpolación suave (thin-plate + afín)
  const n=C.length,U=(a,b)=>{const r=(a[0]-b[0])**2+(a[1]-b[1])**2;return r>1e-12?r*Math.log(r):0},A=[];
  for(let i=0;i<n;i++){const r=new Float64Array(n+3);for(let j=0;j<n;j++)r[j]=U(C[i],C[j]);r[i]+=.002;r[n]=1;r[n+1]=C[i][0];r[n+2]=C[i][1];A.push(r)}
  for(let q=0;q<3;q++){const r=new Float64Array(n+3);for(let j=0;j<n;j++)r[j]=q?C[j][q-1]:1;A.push(r)}
  const W=solve(A,[...D.map(d=>[...d]),[0,0],[0,0],[0,0]]);
  const del=new Array(T),g=amount*P.fuerza;
  for(let i=0;i<mesh.inner;i++){const p=loc[i];let x=W[n][0]+W[n+1][0]*p[0]+W[n+2][0]*p[1],y=W[n][1]+W[n+1][1]*p[0]+W[n+2][1]*p[1];
    for(let j=0;j<n;j++){const u=U(p,C[j]);x+=W[j][0]*u;y+=W[j][1]*u}del[i]=[x*g,y*g]}
  const cy=(loc[10][1]+loc[152][1])/2,N=mesh.rim.length;
  mesh.rings.forEach(([s,f],r)=>mesh.rim.forEach((a,i)=>{const q=mesh.inner+r*N+i,p=loc[a],l=[p[0]*s,cy+(p[1]-cy)*s,p[2]+.02*(r+1)];
    src[q]=[0,1,2].map(j=>O[j]+w*(l[0]*X[j]+l[1]*Y[j]+l[2]*Z[j]));del[q]=[del[a][0]*f,del[a][1]*f]}));
  const pos=new Float32Array(T*3),uv=new Float32Array(T*2);
  for(let i=0;i<T;i++){const p=src[i],d=del[i];for(let j=0;j<3;j++)pos[i*3+j]=p[j]+w*(d[0]*X[j]+d[1]*Y[j]);uv[i*2]=p[0];uv[i*2+1]=p[1]}
  return{pos,uv};
}

function makeRenderer(canvas,edges){
  const mesh=buildMesh(edges),gl=canvas.getContext('webgl',{preserveDrawingBuffer:true,antialias:true,alpha:false});
  if(!gl)throw Error('Este navegador no tiene WebGL');
  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o};
  const pr=gl.createProgram();
  gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec3 p;attribute vec2 t;uniform vec2 s;varying vec2 v;void main(){v=t/s;gl_Position=vec4(p.x/s.x*2.-1.,1.-p.y/s.y*2.,clamp(p.z/s.x*.5,-.98,.98),1.);}'));
  gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,'precision highp float;varying vec2 v;uniform sampler2D i;void main(){gl_FragColor=texture2D(i,v);}'));
  gl.linkProgram(pr);gl.useProgram(pr);
  const at=n=>gl.getAttribLocation(pr,n),pb=gl.createBuffer(),tb=gl.createBuffer(),ib=gl.createBuffer(),S=gl.getUniformLocation(pr,'s');
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.idx,gl.STATIC_DRAW);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  for(const[a,b]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,a,b);
  const send=(b,n,k,d)=>{gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(at(n));gl.vertexAttribPointer(at(n),k,gl.FLOAT,false,0,0)};
  return(frame,L,P,amount)=>{
    const w=canvas.width,h=canvas.height;gl.viewport(0,0,w,h);gl.uniform2f(S,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,frame);
    gl.disable(gl.DEPTH_TEST);send(pb,'p',3,new Float32Array([0,0,0,w,0,0,0,h,0,w,h,0]));send(tb,'t',2,new Float32Array([0,0,w,0,0,h,w,h]));gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    if(!L||amount<=.001)return;
    const d=deform(mesh,L,P,amount);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);send(pb,'p',3,d.pos);send(tb,'t',2,d.uv);gl.drawElements(gl.TRIANGLES,mesh.idx.length,gl.UNSIGNED_SHORT,0);
  };
}
