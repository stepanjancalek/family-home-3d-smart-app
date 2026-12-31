/* The baked house: geometry, light maps, live mix of moods, lamps and window coverings.
   surface light = mood map (sky + sun, baked with the roof open) minus what comes through covered windows + the sum of all lit lamps */
import * as THREE from 'three';
import {GLTFLoader} from './lib/GLTFLoader.js';
import {DRACOLoader} from './lib/DRACOLoader.js';

export const UP=new Set(['mezzanine','hall2','master','bath','green','study','balcony']), DOWN=new Set(['garage','pradelna','kotelna','satna','chodba1pp']);
/* exposure and lamp gain per mood; map = baked mood it uses; back = colour beyond the lawn */
export const LOOK={
  day:   {map:'day',   gain:1,   ev:.12, lamp:.75, halo:.10, sky:[.66,.79,1],    back:[.62,.70,.72]},
  golden:{map:'golden',gain:1,   ev:.40, lamp:.62, halo:.35, sky:[.62,.46,.40],  back:[.50,.40,.32]},
  dusk:  {map:'dusk',  gain:1.45,ev:.66, lamp:.66, halo:.75, sky:[.16,.19,.33],  back:[.085,.10,.165]},
  night: {map:'night', gain:1.15,ev:.42, lamp:.90, halo:1,   sky:[.04,.06,.12],  back:[.010,.015,.028]},
  away:  {map:'night', gain:1.9, ev:.55, lamp:.90, halo:1,   sky:[.05,.075,.15], back:[.016,.024,.044]}};
const F=v=>(+v).toFixed(5), ATLASES=['g0s','g0f','g1s','g1f','g2s','g2f','ext','gnd','far','dyn'], SWAP=new Set(['g0s','g0f','g1s','g1f','ext','gnd']);

const COMMON=`precision highp float;precision highp int;precision highp sampler3D;
uniform sampler3D lut;uniform float expo;
vec3 dec(vec3 c){return pow(c,vec3(2.4));}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 look(vec3 c){vec3 u=clamp((log2(max(c*expo,0.)+.001953125)+9.)/15.5,0.,1.);return texture(lut,(u*47.+.5)/48.).rgb+(hash(gl_FragCoord.xy)-.5)/255.;}
uniform vec3 back;uniform float ghost,gone;
vec3 finish(vec3 c,vec3 p){float r=length(p.xz);vec3 o=mix(look(c),back,smoothstep(30.,55.,r));float l=dot(o,vec3(.3,.59,.11));vec3 g=mix(mix(vec3(l),o,.22),back,.30)*.80;return mix(o,g,ghost);}
void dissolve(){if(gone>0.&&hash(floor(gl_FragCoord.xy))<gone)discard;}\n`;

export async function build(renderer,tier,onProgress){
  const S=await fetch('assets/scene.json').then(r=>{if(!r.ok)throw Error('scene.json');return r.json();});
  /* ---------- loading: a few files at a time, each retried */
  let run=0,done=0,total=0; const wait=[]; const slot=async f=>{if(run>=6)await new Promise(r=>wait.push(r)); run++; try{for(let k=0;;k++){try{return await f();}catch(e){if(k>=3)throw e; await new Promise(r=>setTimeout(r,300*(k+1)));}}}finally{run--; wait.shift()?.();}};
  const first=p=>{total++; return p.then(v=>{done++; onProgress(done/total); return v;});}, TL=new THREE.TextureLoader(), cache={};
  const tex=(n,o={})=>cache[n]??=slot(()=>TL.loadAsync(`assets/${o.hi?'hi':tier}/${n}.webp`)).then(t=>{t.colorSpace=THREE.NoColorSpace; t.flipY=false; if(o.grey)t.format=THREE.RedFormat; const v=o.vertex; t.generateMipmaps=!v&&!o.flat; t.minFilter=v?THREE.NearestFilter:o.flat?THREE.LinearFilter:THREE.LinearMipmapLinearFilter; t.magFilter=v?THREE.NearestFilter:THREE.LinearFilter; t.anisotropy=o.aniso||1; t.needsUpdate=true; return t;}).catch(e=>{delete cache[n]; throw e;});
  const black=new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1); black.needsUpdate=true;

  const scene=new THREE.Scene(), roomShade=new Float32Array(32), U={lut:{value:null},expo:{value:1},back:{value:new THREE.Vector3()},k:{value:1},shade:{value:roomShade},sky:{value:new THREE.Vector3()},time:{value:0},gA:{value:1},gB:{value:1}};
  const group=()=>({ghost:{value:0},gone:{value:0}}), LV={up:group(),mid:group(),low:group(),out:group()}, level=(g,v)=>v===1?LV.up:g==='g1s'||g==='g1f'?LV.mid:g[1]==='0'?LV.low:LV.out;

  /* ---------- lamp light: every lit circuit is added into one half-float map per atlas, only when something changes */
  const lampRT={}, cells={}, on={}, dirty=new Set(), W=tier==='hi'?1:.5, cam2=new THREE.OrthographicCamera(-1,1,1,-1,0,1), quadS=new THREE.Scene();
  const addMat=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,transparent:true,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,uniforms:{t:{value:null},o:{value:new THREE.Vector2()},c:{value:new THREE.Vector3()}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 u;uniform sampler2D t;uniform vec2 o;uniform vec3 c;void main(){gl_FragColor=vec4(c*pow(texture2D(t,u*.5+o).r,2.4),1.);}'});
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),addMat); quad.frustumCulled=false; quadS.add(quad);
  for(const g of [...ATLASES,'gar','pln']){const v=S.vw[g], n=S.lamps[g]?.length; if(!n){lampRT[g]=null; continue;}
    const R=v?[v,Math.ceil((g==='gar'?S.gardenVerts:S.indoorVerts)/v)]:(q=>[q,q])(({g0f:512,dyn:512,far:512}[g]||1024)*W);
    lampRT[g]=new THREE.WebGLRenderTarget(R[0],R[1],{type:THREE.HalfFloatType,format:THREE.RGBAFormat,depthBuffer:false,generateMipmaps:false,minFilter:v?THREE.NearestFilter:THREE.LinearFilter,magFilter:v?THREE.NearestFilter:THREE.LinearFilter}); dirty.add(g);
    S.lamps[g].forEach(s=>s.cells.forEach((c,i)=>(cells[c.c]??=[]).push({g,file:s.file,i,v:!!v,k:c.tint.map(t=>t*c.max)})));}
  const byAtlas={}; for(const c in cells)for(const q of cells[c])(byAtlas[q.g]??=[]).push({...q,c});
  const loading=new Set(); let changed=()=>{};
  function lampLight(weights){
    for(const c in weights)if(Math.abs((on[c]||0)-weights[c])>1e-4){on[c]=weights[c]; (cells[c]||[]).forEach(q=>dirty.add(q.g));}
    if(!dirty.size)return; const ac=renderer.autoClear, cc=renderer.getClearColor(new THREE.Color()), ca=renderer.getClearAlpha(); renderer.autoClear=false; renderer.setClearColor(0,1);
    for(const g of dirty){ if(!lampRT[g])continue; renderer.setRenderTarget(lampRT[g]); renderer.clear(true,false,false);
      for(const q of byAtlas[g]||[]){const w=on[q.c]||0; if(w<=0)continue; const t=cache[q.file+'!'];
        if(!t){if(!loading.has(q.file)){loading.add(q.file); tex(q.file,{grey:true,flat:!q.v,vertex:q.v,hi:q.v}).then(t=>{cache[q.file+'!']=t; S.lamps[g].forEach(()=>dirty.add(g)); changed();}).finally(()=>loading.delete(q.file));} continue;}
        addMat.uniforms.t.value=t; addMat.uniforms.o.value.set(q.i%2*.5,(q.v?q.i>1:q.i<2)?.5:0); addMat.uniforms.c.value.set(q.k[0]*w,q.k[1]*w,q.k[2]*w); renderer.render(quadS,cam2);}}
    dirty.clear(); renderer.setRenderTarget(null); renderer.autoClear=ac; renderer.setClearColor(cc,ca);
  }

  /* ---------- surfaces */
  const rooms=S.roomIndex, ix=n=>rooms.indexOf(n), mats={};
  const SHADE=`uniform float shade[32];
float cover(int r,vec3 p){float z=-p.z;if(r==${ix('living')}||r==${ix('dining')}||r==${ix('kitchen')}){float a=mix(shade[${ix('dining')}],shade[${ix('living')}],smoothstep(-.8,2.8,z));return mix(shade[${ix('kitchen')}],a,smoothstep(-3.7,-2.1,z));}return shade[r];}\n`;
  /* blades finer than the atlas, faded out before they would shimmer */
  const NOISE='float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}\n', GRASS='{float w=fwidth(vP.x)+fwidth(vP.z);float n=mix(.5,vn(vP.xz*vec2(38.,24.)),smoothstep(.05,.012,w))*.45+mix(.5,vn(vP.zx*13.+7.),smoothstep(.14,.04,w))*.35+vn(vP.xz*1.7)*.2;if(vP.z<17.7||vP.z>22.5)a*=.62+.76*n;}';
  const vert='attribute vec2 uv1;centroid varying vec2 vUv;varying float vR;varying vec3 vP,vN;void main(){vUv=uv;vR=uv1.x*32.;vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}';
  const surf={};                                                   // per atlas: uniforms that change with the mood
  for(const g of ATLASES)surf[g]={base:{value:black},rough:{value:black},mA:{value:black},mB:{value:black},xA:{value:0},xB:{value:0},wA:{value:black},wB:{value:black},yA:{value:0},yB:{value:0},lamp:{value:lampRT[g]?.texture||black}};
  function lit(g,lv,alpha){
    const win=['g1s','g1f','g2s','g2f'].includes(g), blind=g==='dyn', shades=!blind&&g!=='ext'&&g!=='gnd'&&g!=='far';
    return new THREE.ShaderMaterial({uniforms:{...U,...lv,...surf[g],alpha:{value:alpha||1}},vertexShader:vert,side:THREE.DoubleSide,transparent:!!alpha&&alpha<1,depthWrite:!(alpha<1),fragmentShader:`${COMMON}centroid varying vec2 vUv;varying float vR;varying vec3 vP,vN;uniform sampler2D base,rough,mA,mB,wA,wB,lamp;uniform float xA,xB,yA,yB,k,gA,gB,alpha;uniform vec3 sky;${SHADE}${NOISE}
void main(){dissolve();vec2 px=vUv*vec2(textureSize(base,0)),gx=dFdx(px),gy=dFdy(px);float lod=clamp(.5*log2(max(dot(gx,gx),dot(gy,gy)))-.3,0.,${g==='gnd'||g==='far'?'9.':'1.2'});   /* no coarser: neighbouring islands would bleed into the edges */
vec3 a=pow(textureLod(base,vUv,lod).rgb,vec3(2.2));
${g==='gnd'||g==='far'?GRASS:''}
vec3 day=mix(dec(textureLod(mA,vUv,0.).rgb)*xA*gA,dec(textureLod(mB,vUv,0.).rgb)*xB*gB,k);
${shades?`float b=cover(int(vR),vP);${win?'vec3 w=mix(dec(textureLod(wA,vUv,0.).rgb)*yA,dec(textureLod(wB,vUv,0.).rgb)*yB,k);day=max(day-w*b,day*.2);':''}day*=1.-.70*b;`:''}day=max(day,sky*${g==='ext'?'.32':g==='dyn'?'.34':'.09'});
vec3 L=texture2D(lamp,vUv).rgb,E=day+L;vec3 v=normalize(cameraPosition-vP),n=normalize(vN);if(dot(n,v)<0.)n=-n;
float gl=1.-textureLod(rough,vUv,0.).r,f=(.04+.96*pow(1.-clamp(dot(n,v),0.,1.),5.))*gl*gl;vec3 r=reflect(-v,n);
vec3 R=(sky*smoothstep(-.1,.5,r.y)*min(1.,dot(day,vec3(.33))*2.2/(dot(sky,vec3(.33))+.01))+L*.8)*f*${blind?'.3':'1.'};
gl_FragColor=vec4(finish(a*E+R,vP),alpha);}`});}

  /* ---------- geometry */
  const root=new THREE.Group(); scene.add(root); const draco=new DRACOLoader().setDecoderPath('./lib/draco/').setWorkerLimit(2);
  const pGlb=first(slot(()=>new GLTFLoader().setDRACOLoader(draco).loadAsync('assets/house.glb')));
  const pLut=first(slot(()=>fetch('assets/lut.bin').then(r=>{if(!r.ok)throw Error('lut');return r.arrayBuffer();}))), pPl=first(slot(()=>fetch('assets/plants.dat').then(r=>{if(!r.ok)throw Error('plants');return r.arrayBuffer();}).then(b=>{const h=new Uint8Array(b,0,2);return h[0]===31&&h[1]===139?new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():b;})));
  const bases=ATLASES.flatMap(g=>[first(tex('b_'+g,{aniso:8})).then(t=>surf[g].base.value=t),first(tex('r_'+g,{grey:true,flat:true})).then(t=>surf[g].rough.value=t)]);
  const nodes=[], dyn=[], emit={}, glass=[];
  const glb=await pGlb; draco.dispose();
  { const d=new Uint8Array(await pLut), q=new Uint8Array(d.length/3*4); for(let i=0,j=0;i<d.length;i+=3,j+=4){q[j]=d[i];q[j+1]=d[i+1];q[j+2]=d[i+2];q[j+3]=255;} const t=new THREE.Data3DTexture(q,S.lut,S.lut,S.lut); t.minFilter=t.magFilter=THREE.LinearFilter; t.unpackAlignment=1; t.needsUpdate=true; U.lut.value=t; }
  const roomOf=c=>S.circuits.find(q=>q.id===c)?.room, glassMat=lv=>new THREE.ShaderMaterial({uniforms:{...U,...lv},transparent:true,depthWrite:false,side:THREE.DoubleSide,vertexShader:'varying vec3 vP,vN;void main(){vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}',fragmentShader:`${COMMON}varying vec3 vP,vN;uniform vec3 sky;void main(){dissolve();vec3 v=normalize(cameraPosition-vP),n=normalize(vN);if(dot(n,v)<0.)n=-n;float f=.05+.95*pow(1.-clamp(dot(n,v),0.,1.),4.);vec3 r=reflect(-v,n);gl_FragColor=vec4(finish(sky*(.55+.45*smoothstep(-.2,.6,r.y)),vP),.07+.5*f);}`});
  for(const o of [...glb.scene.children]){const n=o.name, ms=[]; o.traverse(m=>m.isMesh&&ms.push(m)); let m;
    if((m=n.match(/^(g\d[sf]|ext|gnd|far)_v(\d)$/))){const lv=level(m[1],+m[2]), mt=lit(m[1],lv); ms.forEach(q=>q.material=mt); nodes.push({o,g:m[1],vis:+m[2]});}
    else if((m=n.match(/^dyn_(\d+)$/))){const d=S.dyn[+m[1]], mt=lit('dyn',UP.has(d.room)?LV.up:LV.mid,d.alpha||1); ms.forEach(q=>{q.material=mt; if(d.alpha<1)q.renderOrder=2;}); dyn.push({o,d,mesh:ms[0]});}
    else if(n.startsWith('EMIT_')){const c=n.slice(5), up=UP.has(roomOf(c)), mt=new THREE.ShaderMaterial({uniforms:{...U,...(up?LV.up:LV.mid),lit:{value:new THREE.Vector3()},off:{value:new THREE.Vector3()},on:{value:0}},side:THREE.DoubleSide,vertexShader:'varying vec3 vP;varying vec3 vL;void main(){vL=position;vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',fragmentShader:`${COMMON}varying vec3 vP,vL;uniform vec3 lit,off;uniform float on,time;
${c==='living_tv'?`void main(){dissolve();vec2 u=vec2((-vP.z-${F(S.tv[0][1])})/${F(S.tv[1][1]-S.tv[0][1])},(vP.y-${F(S.tv[0][2])})/${F(S.tv[1][2]-S.tv[0][2])});float t=time*.12;float h=.42+.10*sin(u.x*5.+t*2.)+.05*sin(u.x*13.-t*3.),s=smoothstep(h-.02,h+.02,u.y);vec3 a=mix(vec3(1.,.55,.28),vec3(.16,.36,.85),smoothstep(.35,1.,u.y)),g=mix(vec3(.02,.10,.16),vec3(.05,.22,.20),u.y*2.);float d=length((u-vec2(.62+.08*sin(t),.62))*vec2(1.8,1.));vec3 c=mix(g,a,s)+vec3(1.,.8,.5)*smoothstep(.09,.07,d)*s;gl_FragColor=vec4(finish(mix(vec3(.004),c*1.5,on),vP),1.);}`:'void main(){dissolve();gl_FragColor=vec4(finish(off+lit*on,vP),1.);}'}`}); ms.forEach(q=>q.material=mt); (emit[c]??=[]).push({o,mt});}
    else if(n.startsWith('GLASS_')){const f=n.slice(6), mt=glassMat(f==='UP'?LV.up:f==='MID'?LV.mid:LV.low); ms.forEach(q=>{q.material=mt; q.renderOrder=3;}); glass.push({o,f});}
    root.add(o);}

  /* ---------- plants: shared shapes, one light texel per vertex */
  const plantU={}; for(const g of ['gar','pln'])plantU[g]={mA:{value:black},mB:{value:black},pA:{value:new THREE.Vector3()},qA:{value:new THREE.Vector3()},pB:{value:new THREE.Vector3()},qB:{value:new THREE.Vector3()},lamp:{value:lampRT[g]?.texture||black}};
  const plantMat=(g,lv,inst)=>new THREE.ShaderMaterial({uniforms:{...U,...lv,...plantU[g]},side:THREE.DoubleSide,vertexShader:`precision highp int;uniform highp sampler2D mA,mB,lamp;uniform vec3 pA,qA,pB,qB;uniform float k,gA,gB;attribute vec3 col;${inst?'attribute float off;attribute vec3 tone;':'attribute float room;'}varying vec3 vC,vP;${SHADE}
void main(){int id=gl_VertexID${inst?'+int(off+.5)':''};ivec2 t=ivec2(id%${S.vw[g]},id/${S.vw[g]});float a=pow(texelFetch(mA,t,0).r,2.4),b=pow(texelFetch(mB,t,0).r,2.4);vec3 E=max(mix((pA*step(.002,a)+qA*a)*gA,(pB*step(.002,b)+qB*b)*gB,k),0.);vec4 p=modelMatrix${inst?'*instanceMatrix':''}*vec4(position,1.);vP=p.xyz;${inst?'':'E*=1.-.70*cover(int(room+.5),vP);'}
E+=texelFetch(lamp,t,0).rgb;vC=pow(col,vec3(2.2))${inst?'*tone':'*1.3'}*E;gl_Position=projectionMatrix*viewMatrix*p;}`,fragmentShader:`${COMMON}varying vec3 vC,vP;void main(){dissolve();gl_FragColor=vec4(finish(vC,vP),1.);}`});
  { const B=await pPl, C=new THREE.Matrix4().set(1,0,0,0, 0,0,1,0, 0,-1,0,0, 0,0,0,1), Ci=C.clone().invert(), matG=plantMat('gar',LV.out,true);
    for(const s of S.plants){const g=new THREE.BufferGeometry(), q=new Uint16Array(B,s.pos,s.n*3), p=new Float32Array(s.n*3); for(let i=0;i<p.length;i++)p[i]=s.lo[i%3]+q[i]/65535*s.size[i%3];
      g.setAttribute('position',new THREE.BufferAttribute(p,3)); g.setAttribute('col',new THREE.BufferAttribute(new Uint8Array(B,s.col,s.n*3),3,true)); const I=new (s.n<65536?Uint16Array:Uint32Array)(B,s.idx,s.t*3);
      if(s.inst){g.setIndex(new THREE.BufferAttribute(I,1)); const m=new THREE.InstancedMesh(g,matG,s.inst.length), off=new Float32Array(s.inst.length), tone=new Float32Array(s.inst.length*3); s.inst.forEach((o,i)=>{m.setMatrixAt(i,C.clone().multiply(new THREE.Matrix4().fromArray(o.m)).multiply(Ci)); off[i]=o.o; tone.set(o.k,i*3);}); g.setAttribute('off',new THREE.InstancedBufferAttribute(off,1)); g.setAttribute('tone',new THREE.InstancedBufferAttribute(tone,3)); m.frustumCulled=false; root.add(m); nodes.push({o:m,g:'gar',vis:0});}
      else {g.setAttribute('room',new THREE.BufferAttribute(new Uint8Array(B,s.room,s.n),1)); [[0,s.split,0],[s.split,s.t*3,1]].forEach(([a,b,v])=>{const h=g.clone(); h.setIndex(new THREE.BufferAttribute(I.slice(a,b),1)); const m=new THREE.Mesh(h,plantMat('pln',v?LV.up:LV.mid,false)); m.frustumCulled=false; root.add(m); nodes.push({o:m,g:'pln',vis:v});});}}}

  /* ---------- glow around the visible lamps, flames */
  const HALO={living_pendant:.95,dining_pendants:.8,dining_pillar_cubes:.5,mezzanine_reading:.5,master_bedside:.75,green_desk:.45,study_desk:.45,balcony_sconce:.6,exterior_entry:.6,exterior_garden:1.05,exterior_terrace:.8,living_fire:1.2,living_tv:.0}, hp=[],hs=[],hc=[],hi=[];
  for(const c of S.circuits)if(HALO[c.id])c.lamps.forEach(p=>{hp.push(...p); hs.push(HALO[c.id]); hc.push(...c.color); hi.push(c.id);});
  const hw=new Float32Array(hi.length), hg=new THREE.BufferGeometry(); hg.setAttribute('position',new THREE.Float32BufferAttribute(hp,3)); hg.setAttribute('size',new THREE.Float32BufferAttribute(hs,1)); hg.setAttribute('tint',new THREE.Float32BufferAttribute(hc,3)); hg.setAttribute('w',new THREE.BufferAttribute(hw,1));
  const halo=new THREE.Points(hg,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{H:{value:900}},vertexShader:'attribute float size,w;attribute vec3 tint;uniform float H;varying vec3 c;void main(){c=tint*w;vec4 p=viewMatrix*vec4(position,1.);p.xyz+=normalize(-p.xyz)*.35;gl_Position=projectionMatrix*p;gl_PointSize=w>.001?min(400.,size*H*projectionMatrix[1][1]/gl_Position.w):0.;}',fragmentShader:'varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;float g=max(0.,1.-d);gl_FragColor=vec4(c*(g*g*g*.55+smoothstep(.16,.0,d)*.5),1.);}'})); halo.frustumCulled=false; halo.renderOrder=5; scene.add(halo);
  const fireOn={value:0}, fp=S.circuits.find(c=>c.id==='living_fire').lamps[0], flames=new THREE.Group(); [0,1,2].forEach(i=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(.62-.1*i,.36),new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{time:U.time,fire:fireOn,s:{value:i*7.3}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 u;uniform float time,fire,s;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){float t=time*1.5,n=ns(vec2(u.x*5.+s,u.y*2.6-t))*.6+ns(vec2(u.x*11.+s,u.y*5.-t*1.9))*.4,e=1.-pow(abs(u.x*2.-1.),2.4),f=smoothstep(.05,.55,n*1.25*e*1.5-u.y*.95)*e*smoothstep(0.,.06,u.y);gl_FragColor=vec4(mix(vec3(.9,.16,.02),vec3(1.,.72,.30),f)*f*fire,1.);}`})); m.rotation.y=Math.PI/2; m.position.set(fp[0]+.03+.05*i,fp[1]-.05,fp[2]); m.renderOrder=4; flames.add(m);}); scene.add(flames);

  /* ---------- window coverings: 0 open, 1 closed. Venetian blinds: lowered with flat slats at .5, tilted shut at 1 */
  const slats=dyn.filter(q=>q.d.kind==='venetian').map(q=>{const d=q.d, p=q.mesh.geometry.attributes.position.clone(); q.mesh.updateMatrix(); const M=q.mesh.matrix, v=new THREE.Vector3(), w=Math.cos(38*Math.PI/180)*d.width, R=[]; for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(M); const n=(d.axis==='x'?-v.z:v.x)-d.at, s=Math.max(-1,Math.min(1,n/w)), y=v.y-s*d.width*Math.sin(38*Math.PI/180); R.push([d.axis==='x'?v.x:-v.z,Math.max(0,Math.round((d.top-.03-y)/d.pitch)),s]);}
    const a=new Float32Array(p.count*3); q.mesh.geometry.setAttribute('position',new THREE.BufferAttribute(a,3)); q.mesh.position.set(0,0,0); q.mesh.rotation.set(0,0,0); q.mesh.scale.set(1,1,1); q.mesh.frustumCulled=false; return Object.assign(q,{R,a});});
  function setCover(q,c){const d=q.d,o=q.o; if(q.c===c)return; q.c=c;
    if(d.kind==='venetian'){const low=Math.min(1,c*2), t=(8+66*Math.max(0,c*2-1))*Math.PI/180, pitch=d.pitch*low+.0035*(1-low), sn=Math.sin(t)*d.width, cs=Math.cos(t)*d.width; q.R.forEach(([u,i,s],j)=>{const y=d.top-.03-pitch*i+s*sn, n=d.at+s*cs; q.a[j*3]=d.axis==='x'?u:n; q.a[j*3+1]=y; q.a[j*3+2]=d.axis==='x'?-n:-u;}); q.mesh.geometry.attributes.position.needsUpdate=true;}
    else if(d.kind==='curtain'){const s=d.open+(1-d.open)*c; o.scale.x=s; o.position.x=d.pivot*(1-s);}
    else {const h=Math.max(.03,c), top=d.top; if(d.part==='fabric'){o.scale.y=h; o.position.y=top*(1-h);} else o.position.y=(top-d.bottom)*(1-h)-.02*(1-c);}}
  dyn.forEach(q=>{q.base=q.o.position.clone(); setCover(q,0);});

  /* ---------- which floors are drawn */
  let view='main', state='main';
  const showView=v=>{const up=v==='main'||v==='2np', pp=v==='1pp'; nodes.forEach(n=>n.o.visible=n.vis===0||(n.vis===1?up:n.vis===2?pp:v==='1np')); dyn.forEach(q=>q.o.visible=up||!UP.has(q.d.room)); glass.forEach(q=>q.o.visible=q.f==='UP'?up:true); for(const c in emit)emit[c].forEach(e=>e.o.visible=DOWN.has(roomOf(c))?pp:up||!UP.has(roomOf(c))); view=v;};

  /* ---------- moods: B is the mood shown at k = 1, A the one it came from */
  let cur=null; const stOf=(g,s)=>s==='pp'&&SWAP.has(g)&&S.max[`m_${g}_pp_day`]!=null?'pp':'main';
  async function maps(mood,s){const m=LOOK[mood].map, r={}; await Promise.all([...ATLASES.map(async g=>{const n=`m_${g}_${stOf(g,s)}_${m}`, w=`w_${g}_${m}`, q=r[g]={m:black,x:0,w:black,y:0}; if(S.max[n]!=null){q.m=await tex(n,{flat:true}); q.x=S.max[n];} if(S.max[w]!=null){q.w=await tex(w,{flat:true}); q.y=S.max[w];}}),...['gar','pln'].map(async g=>{const l=S.vlight[`${g}_${m}`]; r[g]=l?{t:await tex(`v_${g}_${m}`,{grey:true,vertex:true,hi:true}),l}:null;})]); return r;}
  const put=(r,s)=>{for(const g of ATLASES){const q=surf[g]; q['m'+s].value=r[g].m; q['x'+s].value=r[g].x; q['w'+s].value=r[g].w; q['y'+s].value=r[g].y;} for(const g in plantU)if(r[g]){const q=plantU[g]; q['m'+s].value=r[g].t; q['p'+s].value.fromArray(r[g].l.a); q['q'+s].value.fromArray(r[g].l.b).multiplyScalar(r[g].l.max);}};
  const api={S,scene,U,LV,emit,dyn,flames,halo,hi,hw,fireOn,roomShade,rooms,setCover,showView,lampLight,black,get view(){return view;},get mood(){return cur;},onChange:f=>changed=f,
    /* loads what the mood needs, then hands over a function that starts the fade */
    async prepare(mood,s){const r=await maps(mood,s); return fade=>{if(fade&&cur)put(api.last,'A'); else put(r,'A'); put(r,'B'); U.gA.value=fade&&cur?LOOK[cur].gain:LOOK[mood].gain; U.gB.value=LOOK[mood].gain; U.k.value=fade&&cur?0:1; api.last=r; cur=mood; state=s;};},
    idle:()=>loading.size===0&&dirty.size===0};
  await Promise.all(bases); return api;
}
