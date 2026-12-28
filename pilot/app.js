import * as THREE from 'three';
import {GLTFLoader} from './lib/GLTFLoader.js';
import {DRACOLoader} from './lib/DRACOLoader.js';
const $=id=>document.getElementById(id), canvas=$('view'), Q=new URLSearchParams(location.search), touch=matchMedia('(pointer:coarse)').matches||Q.has('touch');
const fail=e=>{$('loadText')&&($('loadText').textContent='Některé soubory se nenačetly. Zkuste stránku obnovit.'); throw e;};
const S=await fetch('assets/scene.json').then(r=>r.json()).catch(fail);
let renderer; try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}catch(e){$('loadText').textContent='Tento prohlížeč neumí zobrazit 3D (WebGL 2).'; throw e;}
const TIER=Q.get('q')||(touch||renderer.capabilities.maxTextureSize<8192||(navigator.deviceMemory||8)<8?'lo':'hi');
let ratio=Math.min(devicePixelRatio||1,2); renderer.setPixelRatio(ratio); renderer.toneMapping=THREE.AgXToneMapping; renderer.outputColorSpace=THREE.SRGBColorSpace;
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault(); location.search='?q=lo';});
const scene=new THREE.Scene(), cam=new THREE.PerspectiveCamera(60,1,.05,400); cam.rotation.order='YXZ';

/* ---------- what can be controlled */
const MOODS={ // sky weights, exposure (EV) and the lamps that are on
 day:{label:'Den',ev:.25,lights:{living:1,dining:1,spots:1,cove:1,pillar:1,hall:1}},
 golden:{label:'Zlatá hodinka',ev:-.35,lights:{cove:.4,pillar:1,dining:.6}},
 dusk:{label:'Večer',ev:.55,lights:{living:1,dining:1,spots:1,cove:1,pillar:1,hall:1,floorl:.5,kitchen:.35,terrace:1}},
 night:{label:'Noc + TV',ev:.8,tv:1,lights:{living:.6,dining:.7,cove:.4,pillar:1,hall:.5,floorl:.5,terrace:1}}};
const LIGHTS=[['dining','Lampy nad stolem',[1,.60,.28]],['living','Lampa v obýváku',[1,.60,.28]],['spots','Stropní bodovky',[1,.70,.42]],['cove','LED pásek a polička',[1,.70,.34]],['pillar','Kostky na sloupu',[1,.60,.28]],['floorl','Podlaha a schody',[1,.70,.42]],['kitchen','Kuchyň',[1,.86,.68]],['hall','Chodba',[1,.60,.28]],['terrace','Terasa',[1,.60,.28]]];
const baked=l=>S.groups.every(g=>S.max[g][l]!=null), pano=(w,m)=>[m,{golden:'day',dusk:'night',night:'dusk',day:'golden'}[m],'day','night'].map(k=>`${w}_${k}`).find(k=>S.pano[k]!=null);
const moods=Object.keys(MOODS).filter(m=>baked(m)), circuits=LIGHTS.filter(c=>baked(c[0]));
const target={blinds:0,expo:0,tv:0,fire:0,ev:0,sky:{},lights:{}}, now={blinds:0,expo:0,tv:0,fire:0,ev:0,sky:{},lights:{}}; for(const m in MOODS){target.sky[m]=0; now.sky[m]=0;} for(const c of LIGHTS){target.lights[c[0]]=0; now.lights[c[0]]=0;}
let mood=null, need=true;

/* ---------- loading: four downloads at a time, each retried */
let done=0,total=2; const tick=()=>{done++; $('loadBar').style.width=100*done/total+'%'; $('loadText').textContent=`Načítám ${Math.round(100*done/total)} %`;};
let run=0; const wait=[]; const slot=async f=>{if(run>=4)await new Promise(r=>wait.push(r)); run++; try{for(let k=0;;k++){try{return await f();}catch(e){if(k>=4)throw e; await new Promise(r=>setTimeout(r,250*(k+1)));}}}finally{run--; wait.shift()?.();}};
const loader=new THREE.TextureLoader(), jobs=[];
const tex=(u,o={})=>{const t=new THREE.Texture(); total++; if(o.grey)t.format=THREE.RedFormat; jobs.push(slot(()=>loader.loadAsync(`assets/${TIER}/${u}.webp`)).then(q=>{t.image=q.image; t.colorSpace=THREE.NoColorSpace; t.flipY=!!o.pano; t.anisotropy=o.aniso||1; t.generateMipmaps=true; t.minFilter=THREE.LinearMipmapLinearFilter; if(o.pano)t.wrapS=THREE.RepeatWrapping; t.needsUpdate=true; tick();})); return t;};
const panoTex={}; for(const w of ['room','garden'])for(const m of moods){const n=pano(w,m); panoTex[n]??=tex(n,{pano:true});}

/* ---------- shaders */
const F=v=>(+v).toFixed(6), V3=a=>`vec3(${a.map(F).join(',')})`;
const COMMON=`uniform float expo;
vec3 dec(vec3 c,float m){return pow(c,vec3(2.4))*m;}
vec2 eq(vec3 d){return vec2(atan(d.x,-d.z)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.1415927+.5);}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 look(vec3 c){c=mix(c,c*c*(3.-2.*c),.42);float l=dot(c,vec3(.2126,.7152,.0722));return mix(vec3(l),c,1.10)+(hash(gl_FragCoord.xy)-.5)/255.;}\n`;
const OUT=`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb=look(gl_FragColor.rgb);\n`;
const vert='varying vec2 vUv;varying vec3 vP,vN;void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}';
/* the room panorama for reflections, corrected for where the reflecting point really is */
const ROOM=`uniform sampler2D rA,rB;uniform float rk,mA,mB;
vec3 room(vec3 p,vec3 r,float lod){vec3 lo=vec3(-5.62,0.,-5.39),hi=vec3(1.4,3.3,5.95);vec3 d=r;if(all(greaterThan(p,lo-.3))&&all(lessThan(p,hi+.3))){vec3 s=mix(vec3(-1.),vec3(1.),step(0.,r))*max(abs(r),1e-4);vec3 t=max((lo-p)/s,(hi-p)/s);d=p+s*max(.05,min(t.x,min(t.y,t.z)))-${V3(S.pano.room_at)};}vec2 e=eq(normalize(d));return mix(dec(textureLod(rA,e,lod).rgb,mA),dec(textureLod(rB,e,lod).rgb,mB),rk);}\n`;
const U={expo:{value:1},rA:{value:null},rB:{value:null},rk:{value:1},mA:{value:1},mB:{value:1},rmean:{value:.4},gA:{value:null},gB:{value:null},gmA:{value:1},gmB:{value:1},gain:{value:1},time:{value:0},fire:{value:0},tv:{value:0}};
const layers=S.quads.flat(), live=layers.map((l,i)=>({l,i})).filter(o=>o.l!=='gloss'&&baked(o.l)), wQ={value:new Float32Array(16)}, wRGB={value:new Float32Array(2)}, closed={value:new THREE.Vector3(1,1,1)};
const rgbL=S.rgb.filter(baked);
const lmC={}, lm=(n,o)=>lmC[n]??=tex(n,o);
function lit(g,img){
  const u={...U,wQ,wRGB,closed,base:{value:img||tex(`base_${g}`,{aniso:8})}}; let d='',s='';
  rgbL.forEach(l=>{const i=S.rgb.indexOf(l); u['c'+i]={value:lm(`lm_${g}_${l}`)}; d+=`uniform sampler2D c${i};`; s+=`E+=wRGB[${i}]*dec(texture2D(c${i},vUv).rgb,${F(S.max[g][l])});`;});
  s+='vec2 h=clamp(vUv,.002,.998)*.5;vec2 dx=dFdx(h),dy=dFdy(h);';
  S.quads.forEach((q,k)=>{u['q'+k]={value:lm(`q${k}_${g}`,{grey:true})}; d+=`uniform sampler2D q${k};`; q.forEach((l,j)=>{const at=`textureGrad(q${k},h+vec2(${j%2?'.5':'0.'},${j>1?'.5':'0.'}),dx,dy).r`, i=k*4+j;
    if(l==='gloss')s+=`gl=${at};`; else if(baked(l))s+=`if(wQ[${i}]>0.)E+=wQ[${i}]*pow(${at},2.4)*${V3(S.tint[g][l].map(t=>t*S.max[g][l]))}${l==='closed'?'*closed':''};`;});});
  return new THREE.ShaderMaterial({uniforms:u,vertexShader:img?vert.replace('varying vec2 vUv;','varying vec2 vUv,vI;attribute vec2 pic;').replace('vUv=uv;','vUv=uv;vI=pic;'):vert,side:THREE.DoubleSide,fragmentShader:`varying vec2 vUv${img?',vI':''};varying vec3 vP,vN;uniform sampler2D base;uniform float wQ[16],wRGB[2],rmean;uniform vec3 closed;${d}${COMMON}${ROOM}
  void main(){vec3 b=pow(texture2D(base,${img?'vI':'vUv'}).rgb,vec3(2.2)),E=vec3(0.);float gl=.4;${s}
  vec3 v=normalize(cameraPosition-vP),n=normalize(vN);if(dot(n,v)<0.)n=-n;float f=(.04+.96*pow(1.-clamp(dot(n,v),0.,1.),5.)*gl)*gl*gl*1.4;
  float lum=dot(E,vec3(.3,.6,.1));vec3 R=room(vP,reflect(-v,n),(1.-gl)*7.)*min(1.6,lum/(rmean*1.2)+.1);gl_FragColor=vec4((b*E+R*f)*expo,1.);${OUT}}`});}

/* ---------- house */
const draco=new DRACOLoader().setDecoderPath('./lib/draco/'), root=new THREE.Group(), emit={}; scene.add(root);
const glb=await slot(()=>new GLTFLoader().setDRACOLoader(draco).loadAsync('assets/house.glb')).catch(fail); tick(); draco.dispose();
for(const o of [...glb.scene.children]){const n=o.name;
  if(n.startsWith('EMIT_')){const id=n.slice(5); o.traverse(m=>{if(m.isMesh){m.material=new THREE.MeshBasicMaterial({color:0,side:THREE.DoubleSide}); m.userData.lamp=id; (emit[id]??=[]).push(m.material);}});}
  else if(S.groups.includes(n)){const m=lit(n); o.traverse(q=>{if(q.isMesh)q.material=m;});}
  root.add(o);}

/* ---------- TV, glass, blinds, fire, garden */
const quad=(p,mat)=>{const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(p.flat(),3)); g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1],2)); g.setIndex([0,1,2,0,2,3]); g.computeVertexNormals(); const m=new THREE.Mesh(g,mat); scene.add(m); return m;};
const tvTex=await slot(()=>loader.loadAsync('assets/tv.jpg')).catch(fail); tick(); tvTex.colorSpace=THREE.SRGBColorSpace;
const tvMesh=quad(S.tv,new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{...U,map:{value:tvTex}},vertexShader:vert,fragmentShader:`varying vec2 vUv;varying vec3 vP,vN;uniform sampler2D map;uniform float tv,time;${COMMON}${ROOM}void main(){vec3 v=normalize(cameraPosition-vP),n=normalize(vN);if(dot(n,v)<0.)n=-n;vec2 u=(vUv-.5)*(.93+.05*sin(time*.11))+.5+.012*vec2(sin(time*.17),cos(time*.13));vec3 c=texture2D(map,u).rgb*tv*1.15+(.002+room(vP,reflect(-v,n),0.)*(.05+.95*pow(1.-clamp(dot(n,v),0.,1.),5.)))*expo;gl_FragColor=vec4(c,1.);${OUT}}`}));
/* the painting: its own picture, lit by the light baked for that patch of wall */
{ const [x0,x1,y0,y1,z]=[-2.775,-1.545,1.205,1.865,-5.3625], tl=await slot(()=>loader.loadAsync('assets/painting.jpg')).catch(fail); tl.colorSpace=THREE.NoColorSpace; tl.anisotropy=8; const m=quad([[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]],lit('living',tl)), g=m.geometry; g.setAttribute('pic',g.attributes.uv.clone()); root.updateMatrixWorld(true); const rc=new THREE.Raycaster(), a=[];
  for(const [x,y] of [[x0+.06,y0+.06],[x1-.06,y0+.06],[x1-.06,y1-.06],[x0+.06,y1-.06]]){rc.set(new THREE.Vector3(x,y,z+.05),new THREE.Vector3(0,0,-1)); const h=rc.intersectObject(root,true)[0]; a.push(h?.uv?.x??.5,h?.uv?.y??.5);} g.setAttribute('uv',new THREE.Float32BufferAttribute(a,2)); }
/* lamp shades: the bulb shows through the weave as a soft round glow, the inside is gold */
const SHADES=[['living',[-2.733,1.615,-3.632],.2535,.245,.105],['dining',[-3.839,1.595,.33],.169,.175,.07],['dining',[-3.160,1.595,.31],.169,.175,.07]].map(([id,c,r,h,b])=>{const glow={value:0}, B=new THREE.Vector3(c[0],c[1]-.012,c[2]), G=[r*1.02,r*.965].map(q=>new THREE.CylinderGeometry(q,q,h,64,1,true)), mk=(side,body)=>{const m=new THREE.Mesh(G[+(side===THREE.BackSide)],new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side,uniforms:{...U,glow,B:{value:B}},vertexShader:vert,fragmentShader:`varying vec3 vP;uniform vec3 B;uniform float glow;${COMMON}void main(){vec3 v=normalize(vP-cameraPosition);float d=length(cross(B-vP,v))/${F(b)};${body}${OUT}}`})); m.position.set(...c); m.renderOrder=2; scene.add(m);}; mk(THREE.FrontSide,'float w=.85+.3*hash(floor(vP.xy*900.)+floor(vP.z*900.));gl_FragColor=vec4(vec3(1.,.66,.33)*(smoothstep(1.5,.62,d)*w*.95+.05*smoothstep(4.2,.3,d))*glow,1.);'); mk(THREE.BackSide,'gl_FragColor=vec4(vec3(1.,.60,.22)*(.22+.5*smoothstep(3.,.6,distance(vP,B)/.16))*glow,1.);'); return [id,glow];});
const glassMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:U,vertexShader:vert,fragmentShader:`varying vec2 vUv;varying vec3 vP,vN;${COMMON}${ROOM}void main(){vec3 v=normalize(cameraPosition-vP),n=normalize(vN);if(dot(n,v)<0.)n=-n;float f=.08+.92*pow(1.-clamp(dot(n,v),0.,1.),5.);gl_FragColor=vec4(room(vP,reflect(-v,n),0.)*expo,f);${OUT}}`}); S.glass.forEach(p=>quad(p,glassMat));
const blindCol={value:new THREE.Vector3()}, blindMat=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{...U,col:blindCol},vertexShader:vert,fragmentShader:`varying vec2 vUv;varying vec3 vP,vN;uniform vec3 col;${COMMON}void main(){float t=.94+.06*sin(vP.y*900.)*smoothstep(3.5,1.,distance(cameraPosition,vP));gl_FragColor=vec4(col*t*(.86+.14*vUv.y)*expo,1.);${OUT}}`});
const blinds=S.blinds.map(b=>{const m=quad(b.quad,blindMat); m.geometry.translate(0,-b.top,0); m.position.y=b.top; m.userData=b; return m;});
const R=S.fire, flames=[0,1,2].map(k=>{const x=R.x-.09*k+.05,w=R.w*(1-.12*k)/2,h=R.h*(.8+.1*k); const m=quad([[x,R.y,R.z+w],[x,R.y,R.z-w],[x,R.y+h,R.z-w],[x,R.y+h,R.z+w]],new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{...U,s:{value:k*7.3}},vertexShader:vert,fragmentShader:`varying vec2 vUv;uniform float time,fire,s;
  float h2(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
  void main(){vec2 u=vUv;float t=time*1.5;float n=ns(vec2(u.x*5.+s,u.y*2.6-t))*.6+ns(vec2(u.x*11.+s,u.y*5.-t*1.9))*.3+ns(vec2(u.x*23.-s,u.y*9.-t*2.8))*.1;float edge=1.-pow(abs(u.x*2.-1.),2.4);float tongue=.45+.55*ns(vec2(u.x*4.+s*2.,t*.35));float f=smoothstep(0.,.55,n*1.25*edge*tongue*1.7-u.y*.95+.05)*edge*smoothstep(0.,.05,u.y);vec3 c=mix(vec3(.75,.10,.01),mix(vec3(1.,.42,.06),vec3(1.,.80,.38),smoothstep(.45,1.,f)),smoothstep(.05,.55,f));gl_FragColor=vec4(c*f*fire*.8,1.);}`})); m.visible=false; m.renderOrder=3; return m;});
{ const c=new THREE.Vector3(...S.pano.garden_at), D=70,h=c.y+.40, g=new THREE.SphereGeometry(1,128,96), p=g.attributes.position, d=new THREE.Vector3(); for(let i=0;i<p.count;i++){d.fromBufferAttribute(p,i).normalize(); const r=d.y<0?Math.min(D,h/Math.max(1e-4,-d.y)):D; p.setXYZ(i,d.x*r,d.y*r,d.z*r);}
  const m=new THREE.Mesh(g,new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{...U,c:{value:c}},vertexShader:'varying vec3 vP;void main(){vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',fragmentShader:`varying vec3 vP;uniform vec3 c;uniform sampler2D gA,gB;uniform float rk,gmA,gmB,gain;${COMMON}void main(){vec2 e=eq(normalize(vP-c));vec3 k=mix(dec(textureLod(gA,e,0.).rgb,gmA),dec(textureLod(gB,e,0.).rgb,gmB),rk);gl_FragColor=vec4(k*gain*expo,1.);${OUT}}`})); m.position.copy(c); m.frustumCulled=false; scene.add(m); m.name='garden'; }

/* ---------- state -> picture */
const GAIN={day:.55,golden:.75,dusk:1.5,night:2.2};
function paint(){
  const b=now.blinds, k=now.sky, flick=1+.13*Math.sin(clock*7.1)*Math.sin(clock*3.3)+.08*Math.sin(clock*17.7);
  wRGB.value[0]=(k.day||0)*(1-b); wRGB.value[1]=(k.golden||0)*(1-b);
  for(const {l,i} of live){wQ.value[i]= l==='dusk'?k.dusk*(1-.85*b): l==='night'?k.night*(1-.85*b): l==='closed'?b*Math.min(1,k.day+k.golden): l==='fire'?now.fire*flick: l==='tv'?now.tv: now.lights[l]??0;}
  const s=Math.max(1e-6,k.day+k.golden), gg=k.golden/s; closed.value.set(1-.05*gg,1-.38*gg,1-.62*gg).multiplyScalar(1+.6*gg);
  U.expo.value=2**(now.ev+now.expo); U.fire.value=now.fire*flick; U.tv.value=now.tv; U.gain.value=Object.keys(GAIN).reduce((a,m)=>a+GAIN[m]*k[m],0);
  for(const [id,,rgb] of circuits)(emit[id]||[]).forEach(m=>m.color.setRGB(...rgb.map(v=>.35+.65*v)).multiplyScalar(5*now.lights[id]*(.4+.6*U.expo.value)+.03));
  const lamp=circuits.reduce((a,c)=>a+now.lights[c[0]],0)/circuits.length, sky=k.day*.85+k.golden*.55+k.dusk*.03+k.night*.01, warm=k.golden*.35; blindCol.value.set(.70*(sky*(1+warm)+.20*lamp),.62*(sky+.13*lamp),.48*(sky*(1-warm)+.07*lamp)); blinds.forEach(m=>m.scale.y=Math.max(m.userData.min,b));
  for(const [id,g] of SHADES)g.value=(now.lights[id]||0)*(.5+.5*U.expo.value);
  flames.forEach(m=>m.visible=now.fire>.02);
}
const PK={room:['rA','rB','mA','mB'],garden:['gA','gB','gmA','gmB']};
function setPano(m){for(const w in PK){const [a,b,x,y]=PK[w], n=pano(w,m); U[a].value=U[b].value||panoTex[n]; U[x].value=U[y].value; U[b].value=panoTex[n]; U[y].value=S.pano[n];} if(U.rA.value===U.rB.value){U.mA.value=U.mB.value;} U.rk.value=0; U.rmean.value=S.pano[pano('room',m)+'_mean']||.4;}
function animate(dt){ let busy=false; const a=1-Math.exp(-dt*6), go=(o,t,k)=>{const d=t[k]-o[k]; if(Math.abs(d)<.002){if(d!==0){o[k]=t[k]; busy=true;}}else{o[k]+=d*a; busy=true;}};
  ['blinds','expo','tv','fire','ev'].forEach(k=>go(now,target,k)); for(const k in target.sky)go(now.sky,target.sky,k); for(const k in target.lights)go(now.lights,target.lights,k); go(rkO,{v:1},'v'); U.rk.value=rkO.v; return busy;}
const rkO={v:1};
function setMood(m){const p=MOODS[m]; mood=m; for(const k in target.sky)target.sky[k]=+(k===m); target.ev=p.ev; target.tv=p.tv?1:0; for(const k in target.lights)target.lights[k]=p.lights[k]??0; setPano(m); rkO.v=0; ui();}

/* ---------- interface */
const btn=(label,f)=>{const b=document.createElement('button'); b.textContent=label; b.onclick=f; return b;}, sw=(label,get,set)=>{const l=document.createElement('label'), i=Object.assign(document.createElement('input'),{type:'checkbox'}); l.className='sw'; l.append(label,i); i.setAttribute('role','switch'); i.onchange=()=>{set(i.checked); ui();}; l.sync=()=>i.checked=get()>.01; return l;};
const syncs=[]; moods.forEach(m=>{const b=btn(MOODS[m].label,()=>setMood(m)); syncs.push(()=>b.setAttribute('aria-pressed',mood===m)); $('moods').append(b);});
const toggle=(id,on)=>target.lights[id]=on?(MOODS[mood].lights[id]||1):0;
circuits.forEach(([id,label])=>{const l=sw(label,()=>target.lights[id],on=>toggle(id,on)); syncs.push(l.sync); $('lights').append(l);});
[['fire','Krb'],['tv','Televize']].filter(c=>baked(c[0])).forEach(([id,label])=>{const l=sw(label,()=>target[id],on=>target[id]=+on); syncs.push(l.sync); $('extras').append(l);});
[['Otevřené',0],['Napůl',.5],['Zavřené',1]].forEach(([t,v])=>{const b=btn(t,()=>{target.blinds=v; ui();}); syncs.push(()=>b.setAttribute('aria-pressed',target.blinds===v)); $('blindset').append(b);});
for(const id of ['blinds','expo']){$(id).oninput=e=>{target[id]=+e.target.value; ui();}; syncs.push(()=>{$(id).value=target[id]; $(id).parentElement.querySelector('output').textContent=id==='expo'?(target.expo>0?'+':'')+target.expo.toFixed(1).replace('.',','):Math.round(target.blinds*100)+' %';});}
$('allOn').onclick=()=>{circuits.forEach(c=>toggle(c[0],true)); ui();}; $('allOff').onclick=()=>{circuits.forEach(c=>target.lights[c[0]]=0); ui();};
const panel=on=>{$('panel').hidden=!on; $('open').hidden=on; $('open').setAttribute('aria-expanded',on);}; $('open').onclick=()=>panel(true); $('fold').onclick=()=>panel(false);
function ui(){syncs.forEach(f=>f()); need=true;}
$('help').textContent=touch?'Tažením se rozhlížíte, kruhem vlevo dole chodíte. Klepnutím na podlahu tam dojdete, klepnutím na lampu, televizi nebo krb je zapnete či vypnete. Dvěma prsty přibližujete.':'Tažením se rozhlížíte, klávesami W A S D nebo šipkami chodíte, Shift zrychlí. Klepnutím na podlahu tam dojdete, klepnutím na lampu, televizi nebo krb je zapnete či vypnete. Kolečkem přibližujete.';

/* ---------- camera and walking */
let yaw=0,pitch=0,fovBase=60,zoom=1,fly=null,walkTo=null; const EYE=1.62;
const lens=()=>{const a=innerWidth/innerHeight; let f=Math.min(fovBase,78); if(a<1){const hf=2*Math.atan(Math.tan(f*Math.PI/360)*1.0); f=Math.min(84,Math.max(f,2*Math.atan(Math.tan(Math.min(hf,1.02)/2)/a)*180/Math.PI));} cam.aspect=a; cam.fov=Math.max(18,Math.min(95,f/zoom)); cam.updateProjectionMatrix(); need=true;};
function go(v,jump){const d=new THREE.Vector3(...v.dir).normalize(), y=Math.atan2(-d.x,-d.z), p=Math.asin(d.y); walkTo=null; fovBase=v.fov; zoom=1; lens(); if(jump){cam.position.set(...v.pos); yaw=y; pitch=p; need=true; return;} let dy=(y-yaw)%(2*Math.PI); if(dy>Math.PI)dy-=2*Math.PI; if(dy<-Math.PI)dy+=2*Math.PI; fly={t:0,a:cam.position.clone(),b:new THREE.Vector3(...v.pos),y0:yaw,dy,p0:pitch,dp:p-pitch};}
S.views.forEach(v=>$('views').append(btn(v.label,()=>{go(v); if(innerWidth<=640)panel(false);})));
const inside=(x,z)=>S.walk.some(r=>x>r[0]&&x<r[1]&&z>r[2]&&z<r[3])&&!S.blocks.some(r=>x>r[0]-.18&&x<r[1]+.18&&z>r[2]-.18&&z<r[3]+.18);
function step(f,s){fly=null; const c=cam.position, x=c.x-Math.sin(yaw)*f+Math.cos(yaw)*s,z=c.z-Math.cos(yaw)*f-Math.sin(yaw)*s,free=!inside(c.x,c.z), x0=c.x,z0=c.z; if(free||inside(x,c.z))c.x=x; if(free||inside(c.x,z))c.z=z; c.x=Math.max(-9.1,Math.min(1.2,c.x)); c.z=Math.max(-5.9,Math.min(5.3,c.z)); c.y+=(EYE-c.y)*.12; need=true; return Math.hypot(c.x-x0,c.z-z0);}
const keys={}, ptr=new Map(); let moved=0,downAt=0,pinch=0;
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId,[e.clientX,e.clientY]); if(ptr.size===1){moved=0; downAt=performance.now();} pinch=0; canvas.focus({preventScroll:true});});
const end=e=>{if(ptr.delete(e.pointerId)&&e.type==='pointerup'&&!ptr.size&&moved<8&&performance.now()-downAt<350)tap(e.clientX,e.clientY); pinch=0;}; canvas.addEventListener('pointerup',end); canvas.addEventListener('pointercancel',end);
canvas.addEventListener('pointermove',e=>{const p=ptr.get(e.pointerId); if(!p)return; const dx=e.clientX-p[0],dy=e.clientY-p[1]; moved+=Math.abs(dx)+Math.abs(dy); p[0]=e.clientX; p[1]=e.clientY; if(ptr.size===2){const [a,b]=[...ptr.values()], d=Math.hypot(a[0]-b[0],a[1]-b[1]); if(pinch){zoom=Math.max(.7,Math.min(3,zoom*d/pinch)); lens();} pinch=d;}else{const k=cam.fov/innerHeight*Math.PI/180*(touch?1.25:1); if(fly)fly=null; yaw+=dx*k; pitch=Math.max(-1.45,Math.min(1.45,pitch+dy*k));} need=true;});
canvas.addEventListener('wheel',e=>{zoom=Math.max(.7,Math.min(3,zoom*Math.exp(-e.deltaY*.001))); lens(); e.preventDefault();},{passive:false}); addEventListener('gesturestart',e=>e.preventDefault());
addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return; keys[e.code]=1; if(e.code.startsWith('Arrow'))e.preventDefault();}); addEventListener('keyup',e=>keys[e.code]=0); addEventListener('blur',()=>{for(const k in keys)keys[k]=0;});
/* joystick */
const joy=[0,0]; { const s=$('stick'), k=s.firstElementChild; let id=null; const mv=e=>{if(e.pointerId!==id)return; const r=s.getBoundingClientRect(); let x=(e.clientX-r.left-r.width/2)/42,y=(e.clientY-r.top-r.height/2)/42; const l=Math.hypot(x,y); if(l>1){x/=l;y/=l;} joy[0]=x; joy[1]=y; k.style.transform=`translate(${x*32}px,${y*32}px)`; walkTo=null; need=true;}, up=e=>{if(e.pointerId!==id)return; id=null; joy[0]=joy[1]=0; k.style.transform='';}; s.addEventListener('pointerdown',e=>{id=e.pointerId; s.setPointerCapture(id); mv(e); e.preventDefault();}); s.addEventListener('pointermove',mv); s.addEventListener('pointerup',up); s.addEventListener('pointercancel',up); }
/* tap: switch a thing on or off, or walk to that place on the floor */
const ray=new THREE.Raycaster(), HOT=[['living',[-2.733,1.62,-3.632],.36],['dining',[-3.84,1.56,.32],.33],['dining',[-3.14,1.56,.29],.33],['pillar',[-2.345,2.2,-1.6],.32]].map(h=>[h[0],new THREE.Vector3(...h[1]),h[2]]);
function tap(x,y){ray.setFromCamera(new THREE.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),cam); const h=ray.intersectObjects([root,tvMesh],true)[0]; if(!h)return; const p=h.point;
  if(h.object===tvMesh||(Math.abs(p.x+5.35)<.05&&p.y>.72&&p.y<1.43&&p.z>-2.95&&p.z<-1.71)){target.tv=target.tv?0:1; return ui();}
  if(p.x<R.x+.2&&p.x>-5.75&&Math.abs(p.z-R.z)<.38&&p.y>.45&&p.y<1.01){target.fire=target.fire?0:1; return ui();}
  const id=h.object.userData.lamp||HOT.find(q=>q[1].distanceTo(p)<q[2])?.[0]; if(id&&circuits.some(c=>c[0]===id)){toggle(id,!target.lights[id]); return ui();}
  if(p.y<.12&&h.distance<14){fly=null; walkTo={x:p.x,z:p.z,n:0}; need=true;}}
const fit=()=>{renderer.setSize(innerWidth,innerHeight,false); lens();}; addEventListener('resize',fit);

/* ---------- main loop: draws only when something changes */
let last=performance.now(),clock=0,slow=0; function frame(t){requestAnimationFrame(frame); const raw=(t-last)/1000, dt=Math.min(.05,raw); last=t; clock+=dt; U.time.value=clock;
  if(fly){fly.t=Math.min(1,fly.t+dt/1.1); const e=fly.t*fly.t*(3-2*fly.t); cam.position.lerpVectors(fly.a,fly.b,e); yaw=fly.y0+fly.dy*e; pitch=fly.p0+fly.dp*e; if(fly.t===1)fly=null; need=true;}
  const v=(keys.ShiftLeft||keys.ShiftRight?3.2:1.7)*dt; let f=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-joy[1],s=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+joy[0]; if(f||s){walkTo=null; step(f*v,s*v);}
  else if(walkTo){const dx=walkTo.x-cam.position.x,dz=walkTo.z-cam.position.z,d=Math.hypot(dx,dz); if(d<.12||walkTo.n>6)walkTo=null; else{const q=Math.min(d,2.2*dt)/d, fx=-Math.sin(yaw),fz=-Math.cos(yaw); const m=step((dx*fx+dz*fz)*q,(-dx*fz+dz*fx)*q); walkTo&&(walkTo.n=m<.2*d*q?walkTo.n+1:0);}}
  if(animate(dt))need=true; if(now.fire>.02||now.tv>.02)need=true;
  if(need){need=false; paint(); cam.rotation.set(pitch,yaw,0); renderer.render(scene,cam); if(raw>.034&&raw<.3)slow++; else slow=Math.max(0,slow-.5); if(slow>25&&ratio>1){ratio=Math.max(1,ratio-.35); renderer.setPixelRatio(ratio); fit(); slow=0;}}}
await Promise.all(jobs).catch(fail); fit(); setMood(moods.includes(Q.get('mood'))?Q.get('mood'):moods[0]); if(Q.has('fire'))target.fire=1; if(Q.has('blinds'))target.blinds=+Q.get('blinds'); if(Q.has('lights')){const on=Q.get('lights').split(','); for(const k in target.lights)target.lights[k]=+on.includes(k);} if(Q.has('ev'))target.ev=+Q.get('ev');
for(const k of ['blinds','expo','tv','fire','ev'])now[k]=target[k]; Object.assign(now.sky,target.sky); Object.assign(now.lights,target.lights); rkO.v=1; ui(); go(S.views[+(Q.get('view')||0)]||S.views[0],true);
$('load').remove(); if(!Q.has('bare')){$('moods').hidden=false; $('stick').hidden=!touch; panel(Q.has('panel')||(!touch&&innerWidth>900));}
window.app={target,now,setMood,go,cam,S,renderer,ui,tap,step,TIER,paint,U,scene}; requestAnimationFrame(t=>{last=t; frame(t); requestAnimationFrame(()=>document.body.dataset.ready='1');});
