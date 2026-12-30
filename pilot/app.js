import * as THREE from 'three';
import {GLTFLoader} from './lib/GLTFLoader.js';
import {DRACOLoader} from './lib/DRACOLoader.js';
import {Nodes,weights,need as needs,LUT} from './nodes.js?v=40';
const $=id=>document.getElementById(id), canvas=$('view'), Q=new URLSearchParams(location.search), touch=matchMedia('(pointer:coarse)').matches||Q.has('touch');
const fail=e=>{$('loadText')&&($('loadText').textContent='Některé soubory se nenačetly. Zkuste stránku obnovit.'); throw e;};
const FAST=Q.has('fast');   // test switch: no fades
const S=await fetch('assets/scene.json?v=40').then(r=>r.json()).catch(fail);
let renderer; try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}catch(e){$('loadText').textContent='Tento prohlížeč neumí zobrazit 3D (WebGL 2).'; throw e;}
const TIER=Q.get('q')||(touch||renderer.capabilities.maxTextureSize<8192||(navigator.deviceMemory||8)<8?'lo':'hi');
let ratio=Math.min(devicePixelRatio||1,2); renderer.setPixelRatio(ratio); renderer.toneMapping=THREE.AgXToneMapping; renderer.outputColorSpace=THREE.SRGBColorSpace;
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault(); location.search=TIER==='lo'?'?q=lo&mesh':'?q=lo';});
const scene=new THREE.Scene(), cam=new THREE.PerspectiveCamera(60,1,.05,400); cam.rotation.order='YXZ';

/* ---------- what can be controlled */
const MOODS={ // switches that are on in each mood; brightness per mood is in nodes.js
 day:{label:'Den',lights:['living','dining','spots','cove','pillar','hall']},
 golden:{label:'Zlatá hodinka',lights:['cove','pillar','dining']},
 dusk:{label:'Večer',lights:['living','dining','spots','cove','pillar','floorl','kitchen','hall','terrace']},
 night:{label:'Noc + TV',tv:1,lights:['living','dining','spots','cove','pillar','floorl','kitchen','hall','terrace']}};
const LIGHTS=[['dining','Lampy nad stolem',[1,.60,.28]],['living','Lampa v obýváku',[1,.60,.28]],['spots','Stropní bodovky',[1,.70,.42]],['cove','LED pásek a polička',[1,.70,.34]],['pillar','Kostky na sloupu',[1,.60,.28]],['floorl','Podlaha a schody',[1,.70,.42]],['kitchen','Kuchyň',[1,.86,.68]],['hall','Chodba',[1,.60,.28]],['terrace','Terasa',[1,.60,.28]]];
const ROOMS=[['Obývák',['living','spots','cove','pillar'],['fire','tv']],['Jídelna',['dining'],[]],['Kuchyň',['kitchen'],[]],['Terasa',['terrace'],[]],['Chodba',['hall','floorl'],[]]];
const NAME={...Object.fromEntries(LIGHTS.map(l=>[l[0],l[1]])),fire:'Krb',tv:'Televize'};
const baked=l=>S.groups.every(g=>S.max[g][l]!=null);
const moods=Object.keys(MOODS).filter(m=>baked(m)), circuits=LIGHTS.filter(c=>baked(c[0]));
const target={out:0,dim:1,blinds:0,expo:0,tv:0,fire:0,sky:{},lights:{}}, now={out:0,dim:1,blinds:0,expo:0,tv:0,fire:0,sky:{},lights:{}}; for(const m in MOODS){target.sky[m]=0; now.sky[m]=0;} for(const c of LIGHTS){target.lights[c[0]]=0; now.lights[c[0]]=0;}
let mood=null, need=true;

/* ---------- loading: four downloads at a time, each retried */
let done=0,total=3; const tick=()=>{done++; $('loadBar').style.width=100*done/total+'%'; $('loadText').textContent=`Načítám ${Math.round(100*done/total)} %`;};
let run=0; const wait=[]; const slot=async f=>{if(run>=4)await new Promise(r=>wait.push(r)); run++; try{for(let k=0;;k++){try{return await f();}catch(e){if(k>=4)throw e; await new Promise(r=>setTimeout(r,250*(k+1)));}}}finally{run--; wait.shift()?.();}};
const loader=new THREE.TextureLoader(), jobs=[];
const tex=(u,o={})=>{const t=new THREE.Texture(); total++; if(o.grey)t.format=THREE.RedFormat; jobs.push(slot(()=>loader.loadAsync(`assets/${TIER}/${u}.webp?v=40`)).then(q=>{t.image=q.image; t.colorSpace=THREE.NoColorSpace; t.flipY=!!o.pano; t.anisotropy=o.aniso||1; t.generateMipmaps=true; t.minFilter=THREE.LinearMipmapLinearFilter; if(o.pano)t.wrapS=THREE.RepeatWrapping; t.needsUpdate=true; tick();})); return t;};
const get=u=>slot(()=>loader.loadAsync(u)), black=new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1); black.needsUpdate=true;
/* room panorama (reflections) and garden seen from the terrace / the garden window, one picture per mood, fetched when first needed */
const WORLD=['room','gw','gs'], world={}; const worldTex=(w,m)=>world[w+m]??=get(`assets/${TIER}/${w}_${m}.webp?v=40`).then(t=>{t.colorSpace=THREE.NoColorSpace; t.generateMipmaps=true; t.minFilter=THREE.LinearMipmapLinearFilter; if(w==='room')t.wrapS=THREE.RepeatWrapping; return t;}).catch(e=>{delete world[w+m]; throw e;});

/* ---------- shaders */
const F=v=>(+v).toFixed(6), V3=a=>`vec3(${a.map(F).join(',')})`;
const COMMON=`precision highp sampler3D;uniform float expo;
vec3 dec(vec3 c,float m){return pow(c,vec3(2.4))*m;}
vec2 eq(vec3 d){return vec2(atan(d.x,-d.z)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.1415927+.5);}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
${LUT}uniform sampler3D lutA,lutB;uniform float lutK;
vec3 look(vec3 c){return mix(lut3(lutA,c),lut3(lutB,c),lutK)+(hash(gl_FragCoord.xy)-.5)/255.;}\n`;
const OUT='gl_FragColor.rgb=look(gl_FragColor.rgb);\n', ADD='gl_FragColor.rgb=max(look(gl_FragColor.rgb)-look(vec3(0.)),0.);\n';   // ADD: for glows drawn on top
/* picture of the two nearest panoramas, used wherever that panorama really saw this point (distance map) */
const PROJ=`uniform sampler2D pA,pB;uniform highp samplerCube zA,zB;uniform vec3 nA,nB;uniform float kA,kB;
vec2 eqd(vec3 d){return vec2(atan(d.x,-d.z)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.1415927+.5);}
vec3 ptex(sampler2D t,vec3 d){vec2 e=eqd(d),x=dFdx(e),y=dFdy(e);x.x-=floor(x.x+.5);y.x-=floor(y.x+.5);return textureGrad(t,e,x,y).rgb;}
float seen(samplerCube z,vec3 d,float L,float cs,vec3 n){vec3 a=normalize(cross(d,abs(d.y)<.9?vec3(0,1,0):vec3(1,0,0))),b=cross(d,a);float tol=.010+L*.0022/max(cs,.07),s=0.,k=dot(d,n);for(int i=0;i<9;i++){vec3 o=i==0?vec3(0.):i==1?a:i==2?-a:i==3?b:i==4?-b:(i==5?a+b:i==6?a-b:i==7?b-a:-a-b)*.72;vec3 e=normalize(d+o*.0046);float c=dot(e,n),w=c*k>0.?min(L*k/c,L*1.6):L;s+=step(abs(w-texture(z,e).r),tol);}return smoothstep(.72,1.,s/9.);}
vec3 project(vec3 F,vec3 p,vec3 n){if(p.x<${F(S.fire.x+.14)}&&abs(p.z-(${F(S.fire.z)}))<.37&&p.y>.46&&p.y<1.0)return F;vec4 s=vec4(0.);float m=0.;
 if(kA>0.){vec3 d=p-nA;float L=length(d);d/=L;float c=abs(dot(d,n)),v=seen(zA,d,L,c,n)*smoothstep(.02,.12,c)*kA;if(v>0.){float w=v*(.1+c)/(.4+L*L);s+=vec4(ptex(pA,d),1.)*w;m=max(m,v);}}
 if(kB>0.){vec3 d=p-nB;float L=length(d);d/=L;float c=abs(dot(d,n)),v=seen(zB,d,L,c,n)*smoothstep(.02,.12,c)*kB;if(v>0.){float w=v*(.1+c)/(.4+L*L);s+=vec4(ptex(pB,d),1.)*w;m=max(m,v);}}
 return m>0.?mix(F,s.rgb/s.a,m):F;}\n`;
const vert='varying vec2 vUv;varying vec3 vP,vN;void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}';
/* the room panorama for reflections, corrected for where the reflecting point really is */
const ROOM=`uniform sampler2D rA,rB;uniform float rk,mA,mB;
vec3 room(vec3 p,vec3 r,float lod){vec3 lo=vec3(-5.62,0.,-5.39),hi=vec3(1.4,3.3,5.95);vec3 d=r;if(all(greaterThan(p,lo-.3))&&all(lessThan(p,hi+.3))){vec3 s=mix(vec3(-1.),vec3(1.),step(0.,r))*max(abs(r),1e-4);vec3 t=max((lo-p)/s,(hi-p)/s);d=p+s*max(.05,min(t.x,min(t.y,t.z)))-${V3(S.pano.room_at)};}vec2 e=eq(normalize(d));return mix(dec(textureLod(rA,e,lod).rgb,mA),dec(textureLod(rB,e,lod).rgb,mB),rk);}\n`;
const U={expo:{value:1},rA:{value:null},rB:{value:null},rk:{value:1},mA:{value:1},mB:{value:1},rmean:{value:.4},gA:{value:null},gB:{value:null},gmA:{value:1},gmB:{value:1},gain:{value:1},time:{value:0},fire:{value:0},tv:{value:0},skyw:{value:new THREE.Vector3()},lutA:{value:null},lutB:{value:null},lutK:{value:1}};
const UP={pA:{value:black},pB:{value:black},zA:{value:null},zB:{value:null},nA:{value:new THREE.Vector3()},nB:{value:new THREE.Vector3()},kA:{value:0},kB:{value:0}}, noProj=new Set(['plants','lamps']);
const layers=S.quads.flat(), live=layers.map((l,i)=>({l,i})).filter(o=>o.l!=='gloss'&&baked(o.l)), wQ={value:new Float32Array(16)}, wRGB={value:new Float32Array(2)}, closed={value:new THREE.Vector3(1,1,1)};
const rgbL=S.rgb.filter(baked);
const lmC={}, lm=(n,o)=>lmC[n]??=tex(n,o);
function lit(g,img){
  const pj=!noProj.has(g), u={...U,...(pj?UP:{}),wQ,wRGB,closed,base:{value:img||tex(`base_${g}`,{aniso:8})}}; let d='',s='';
  rgbL.forEach(l=>{const i=S.rgb.indexOf(l); u['c'+i]={value:lm(`lm_${g}_${l}`)}; d+=`uniform sampler2D c${i};`; s+=`E+=wRGB[${i}]*dec(texture2D(c${i},vUv).rgb,${F(S.max[g][l])});`;});
  s+='vec2 h=clamp(vUv,.002,.998)*.5;vec2 dx=dFdx(h),dy=dFdy(h);';
  S.quads.forEach((q,k)=>{u['q'+k]={value:lm(`q${k}_${g}`,{grey:true})}; d+=`uniform sampler2D q${k};`; q.forEach((l,j)=>{const at=`textureGrad(q${k},h+vec2(${j%2?'.5':'0.'},${j>1?'.5':'0.'}),dx,dy).r`, i=k*4+j;
    if(l==='gloss')s+=`gl=${at};`; else if(baked(l))s+=`if(wQ[${i}]>0.)E+=wQ[${i}]*pow(${at},2.4)*${V3(S.tint[g][l].map(t=>t*S.max[g][l]))}${l==='closed'?'*closed':l==='dusk'?'*skyw':''};`;});});
  return new THREE.ShaderMaterial({uniforms:u,vertexShader:img?vert.replace('varying vec2 vUv;','varying vec2 vUv,vI;attribute vec2 pic;').replace('vUv=uv;','vUv=uv;vI=pic;'):vert,side:THREE.DoubleSide,fragmentShader:`varying vec2 vUv${img?',vI':''};varying vec3 vP,vN;uniform sampler2D base;uniform float wQ[16],wRGB[2],rmean;uniform vec3 closed,skyw;${d}${COMMON}${ROOM}${pj?PROJ:''}
  void main(){vec3 b=pow(texture2D(base,${img?'vI':'vUv'}).rgb,vec3(2.2)),E=vec3(0.);float gl=.4;${s}
  vec3 v=normalize(cameraPosition-vP),n=normalize(vN);if(dot(n,v)<0.)n=-n;${g==='plants'?'E=E*1.25+dot(E,vec3(.3,.6,.1))*vec3(.03,.16,0.);':''}float f=(.04+max(gl*gl-.04,0.)*pow(1.-clamp(dot(n,v),0.,1.),5.))*smoothstep(0.,.55,gl);
  float lum=dot(E,vec3(.3,.6,.1));vec3 R=room(vP,reflect(-v,n),(1.-gl)*7.)*min(1.6,lum/(rmean*1.2)+.1);gl_FragColor=vec4((b*E+R*f)*expo,1.);${OUT}${pj?'gl_FragColor.rgb=project(gl_FragColor.rgb,vP,n);':''}}`});}

/* ---------- house */
const draco=new DRACOLoader().setDecoderPath('./lib/draco/'), root=new THREE.Group(), emit={}; scene.add(root);
const glb=await slot(()=>new GLTFLoader().setDRACOLoader(draco).loadAsync('assets/house.glb?v=40')).catch(fail); tick(); draco.dispose();
for(const o of [...glb.scene.children]){const n=o.name;
  if(n.startsWith('EMIT_')){const id=n.slice(5); o.traverse(m=>{if(m.isMesh){m.material=new THREE.MeshBasicMaterial({color:0,side:THREE.DoubleSide}); m.userData.lamp=id; (emit[id]??=[]).push(m.material);}});}
  else if(S.groups.includes(n)){const m=lit(n); o.traverse(q=>{if(q.isMesh)q.material=m;});}
  root.add(o);}

/* ---------- TV, glass, blinds, fire, garden */
const quad=(p,mat)=>{const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(p.flat(),3)); g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1],2)); g.setIndex([0,1,2,0,2,3]); g.computeVertexNormals(); const m=new THREE.Mesh(g,mat); scene.add(m); return m;};
const tvTex=await slot(()=>loader.loadAsync('assets/tv.jpg')).catch(fail); tick(); tvTex.colorSpace=THREE.SRGBColorSpace;
const tvMesh=quad(S.tv,new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{...U,map:{value:tvTex}},vertexShader:vert,fragmentShader:`varying vec2 vUv;varying vec3 vP,vN;uniform sampler2D map;uniform float tv,time;${COMMON}${ROOM}void main(){vec3 v=normalize(cameraPosition-vP),n=normalize(vN);if(dot(n,v)<0.)n=-n;vec2 u=(vUv-.5)*(.93+.05*sin(time*.11))+.5+.012*vec2(sin(time*.17),cos(time*.13));vec3 c=texture2D(map,u).rgb*tv*1.15+(.002+room(vP,reflect(-v,n),0.)*(.05+.95*pow(1.-clamp(dot(n,v),0.,1.),5.)))*expo;gl_FragColor=vec4(c,1.);${OUT}}`}));
/* the painting: its own picture, lit by the light baked for the strip of wall just above it */
{ const [x0,x1,y0,y1,z]=[-2.775,-1.545,1.205,1.865,-5.3625], tl=await slot(()=>loader.loadAsync('assets/painting.jpg')).catch(fail); tl.colorSpace=THREE.NoColorSpace; tl.anisotropy=8; const m=quad([[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]],lit('shell',tl)), g=m.geometry; g.setAttribute('pic',g.attributes.uv.clone()); root.updateMatrixWorld(true); const rc=new THREE.Raycaster(), a=[];
  for(const [x,y] of [[x0,y1+.10],[x1,y1+.10],[x1,y1+.22],[x0,y1+.22]]){rc.set(new THREE.Vector3(x,y,z+.05),new THREE.Vector3(0,0,-1)); const h=rc.intersectObject(root,true)[0]; a.push(h?.uv?.x??.5,h?.uv?.y??.5);} g.setAttribute('uv',new THREE.Float32BufferAttribute(a,2)); }
/* lamp shades: the bulb shows through the weave as a soft round glow, the inside is gold */
const SHADES=[['living',[-2.733,1.615,-3.632],.2535,.245,.105],['dining',[-3.839,1.595,.33],.169,.175,.07],['dining',[-3.160,1.595,.31],.169,.175,.07]].map(([id,c,r,h,b])=>{const glow={value:0}, B=new THREE.Vector3(c[0],c[1]-.012,c[2]), G=[r*1.02,r*.965].map(q=>new THREE.CylinderGeometry(q,q,h,64,1,true)), mk=(side,body)=>{const m=new THREE.Mesh(G[+(side===THREE.BackSide)],new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side,uniforms:{...U,glow,B:{value:B}},vertexShader:vert,fragmentShader:`varying vec3 vP;uniform vec3 B;uniform float glow;${COMMON}void main(){vec3 v=normalize(vP-cameraPosition);float d=length(cross(B-vP,v))/${F(b)};${body}${ADD}}`})); m.position.set(...c); m.renderOrder=2; scene.add(m);}; mk(THREE.FrontSide,'float w=.85+.3*hash(floor(vP.xy*900.)+floor(vP.z*900.));gl_FragColor=vec4(vec3(1.,.56,.24)*(exp(-d*d*.62)*w+.04*smoothstep(4.2,.3,d))*glow,1.);'); mk(THREE.BackSide,'gl_FragColor=vec4(vec3(1.,.60,.22)*(.22+.5*smoothstep(3.,.6,distance(vP,B)/.16))*glow*3.,1.);'); return [id,glow];});
const glassMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:U,vertexShader:vert,fragmentShader:`varying vec2 vUv;varying vec3 vP,vN;${COMMON}${ROOM}void main(){vec3 v=normalize(cameraPosition-vP),n=normalize(vN);if(dot(n,v)<0.)n=-n;float f=.08+.92*pow(1.-clamp(dot(n,v),0.,1.),5.);gl_FragColor=vec4(room(vP,reflect(-v,n),0.)*expo,f);${OUT}}`}); S.glass.forEach(p=>quad(p,glassMat));
const blindCol={value:new THREE.Vector3()}, blindMat=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{...U,col:blindCol},vertexShader:vert,fragmentShader:`varying vec2 vUv;varying vec3 vP,vN;uniform vec3 col;${COMMON}void main(){float t=.94+.06*sin(vP.y*900.)*smoothstep(3.5,1.,distance(cameraPosition,vP));gl_FragColor=vec4(col*t*(.86+.14*vUv.y)*expo,1.);${OUT}}`});
const blinds=S.blinds.map(b=>{const m=quad(b.quad,blindMat); m.geometry.translate(0,-b.top,0); m.position.y=b.top; m.userData=b; return m;});
const R=S.fire, flames=[0,1,2].map(k=>{const x=R.x-.09*k+.05,w=R.w*(1-.12*k)/2,h=R.h*(.8+.1*k); const m=quad([[x,R.y,R.z+w],[x,R.y,R.z-w],[x,R.y+h,R.z-w],[x,R.y+h,R.z+w]],new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{...U,s:{value:k*7.3}},vertexShader:vert,fragmentShader:`varying vec2 vUv;uniform float time,fire,s;${COMMON}
  float h2(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
  void main(){vec2 u=vUv;float t=time*1.5;float n=ns(vec2(u.x*5.+s,u.y*2.6-t))*.6+ns(vec2(u.x*11.+s,u.y*5.-t*1.9))*.3+ns(vec2(u.x*23.-s,u.y*9.-t*2.8))*.1;float edge=1.-pow(abs(u.x*2.-1.),2.4);float tongue=.45+.55*ns(vec2(u.x*4.+s*2.,t*.35));float f=smoothstep(0.,.55,n*1.25*edge*tongue*1.7-u.y*.95+.05)*edge*smoothstep(0.,.05,u.y);vec3 c=mix(vec3(.75,.10,.01),mix(vec3(1.,.42,.06),vec3(1.,.80,.38),smoothstep(.45,1.,f)),smoothstep(.05,.55,f));gl_FragColor=vec4(c*f*fire*.8,1.);${ADD}}`})); m.visible=false; m.renderOrder=3; return m;});
/* garden: the view ray is followed to the real slope of the lawn, then looked up in the panorama taken just outside that window; a room panorama that saw the same spot wins */
{ const G={gA:{value:black},gB:{value:black},hA:{value:black},hB:{value:black},gm:{value:new THREE.Vector4(1,1,1,1)}}; Object.assign(U,G);
  const m=new THREE.Mesh(new THREE.SphereGeometry(150,64,32),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{...U,...UP},vertexShader:'varying vec3 vP;void main(){vP=position+cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}',fragmentShader:`varying vec3 vP;uniform sampler2D gA,gB,hA,hB;uniform vec4 gm;uniform float rk;${COMMON}${PROJ}
  float sm(float t){t=clamp(t,0.,1.);return t*t*(3.-2.*t);}
  float ground(vec3 p){float a=.30+.70*sm((p.x+13.)/7.)*(1.-.62*sm((p.x+3.6)/4.));return min(13.,-.35+1.95*a*sm((-p.z-10.)/10.)+max(0.,-p.z-20.5)*.36*(1.-.55*sm((-p.x-9.)/22.))+max(0.,-p.x-24.)*.10);}
  vec3 crop(sampler2D t,vec2 e,float x0,float m){vec2 q=vec2((e.x-x0)*2.,(e.y-.2)/.6);return dec(textureLod(t,clamp(q,.002,.998),0.).rgb,m);}
  void main(){vec3 o=cameraPosition,d=normalize(vP-o);float t=.6,l=0.,D=45.;for(int i=0;i<34;i++){vec3 p=o+d*t;if(p.y<ground(p)){for(int k=0;k<4;k++){float h=(l+t)*.5;vec3 q=o+d*h;if(q.y<ground(q))t=h;else l=h;}D=t;break;}l=t;t*=1.135;}
  vec3 p=o+d*D;bool in_=o.x>-5.75&&o.z>-5.5;float w=(-5.5-o.z)/d.z;vec3 q=o+d*w;bool south=in_&&d.z<0.&&q.x>-5.2&&q.x<-3.4&&q.y<2.4;vec3 c=south?vec3(-4.29,1.6,-6.3):vec3(-7.4,1.55,-1.2),r=normalize(p-c);vec2 e=eqd(r);
  vec3 k=south?mix(crop(hA,e,.25,gm.z),crop(hB,e,.25,gm.w),rk):mix(crop(gA,e,0.,gm.x),crop(gB,e,0.,gm.y),rk);if(in_)k*=south?${V3([].concat(S.pano.pane_s||.5,S.pano.pane_s||.5,S.pano.pane_s||.5).slice(0,3))}:${V3([].concat(S.pano.pane_w||.6,S.pano.pane_w||.6,S.pano.pane_w||.6).slice(0,3))};gl_FragColor=vec4(k*expo,1.);${OUT}}`})); m.frustumCulled=false; m.renderOrder=-1; scene.add(m); m.name='garden'; }

/* ---------- state -> picture */
let W=null;
function paint(){
  const b=now.blinds, k=now.sky, flick=1+.13*Math.sin(clock*7.1)*Math.sin(clock*3.3)+.08*Math.sin(clock*17.7);
  const on={}; for(const l in now.lights)on[l]=now.lights[l]*now.dim; W=weights(k,on,now.tv,now.fire*flick,now.expo-now.out*(1.8*k.day+.9*k.golden)); const L=W.lamp;
  wRGB.value[0]=W.day*(1-b); wRGB.value[1]=W.golden*(1-b); U.skyw.value.set(...W.sky).multiplyScalar(1-b); closed.value.set(...W.closed);
  for(const {l,i} of live)wQ.value[i]= l==='dusk'?1: l==='night'?L.moon*(1-b): l==='closed'?b: L[l]??0;
  U.expo.value=W.expo; U.fire.value=L.fire; U.tv.value=now.tv;
  for(const [id,,rgb] of circuits)(emit[id]||[]).forEach(m=>m.color.setRGB(...rgb.map(v=>.35+.65*v)).multiplyScalar(5*Math.min(1.2,L[id])*(.4+.6*W.expo)+.03));
  const lamp=W.closedLamps, c=W.closed; blindCol.value.set(.70*(c[0]+.10*lamp),.62*(c[1]+.065*lamp),.48*(c[2]+.035*lamp)); blinds.forEach(m=>m.scale.y=Math.max(m.userData.min,b));
  for(const [id,g] of SHADES)g.value=.13*Math.min(1.5,L[id]||0);
  flames.forEach(m=>m.visible=now.fire>.02);
}
async function setWorld(m){const [r,g,h]=await Promise.all(WORLD.map(w=>worldTex(w,m))); const P=S.pano; return()=>{const s=(a,b,t)=>{U[a].value=U[b].value&&U[b].value!==black?U[b].value:t; U[b].value=t;}; s('rA','rB',r); s('gA','gB',g); s('hA','hB',h); U.mA.value=U.mB.value; U.mB.value=P['room_'+m]; const q=U.gm.value; q.set(q.y,P['gw_'+m],q.w,P['gs_'+m]); if(U.rA.value===r){U.mA.value=U.mB.value; q.x=q.y; q.z=q.w;} U.rk.value=0; U.rmean.value=P[`room_${m}_mean`]||.4;};}
function animate(dt){ let busy=false; const slow_=1-Math.exp(-dt*6), quick=1-Math.exp(-dt*11), go=(o,t,k,a=slow_)=>{const d=t[k]-o[k]; if(Math.abs(d)<.002){if(d!==0){o[k]=t[k]; busy=true;}}else{o[k]+=d*a; busy=true;}};
  target.out=+(cam.position.x<-5.72||cam.position.z<-5.6); ['blinds','expo','out'].forEach(k=>go(now,target,k)); ['dim','tv','fire'].forEach(k=>go(now,target,k,quick)); for(const k in target.sky)go(now.sky,target.sky,k); for(const k in target.lights)go(now.lights,target.lights,k,quick); go(rkO,{v:1},'v'); U.rk.value=U.lutK.value=rkO.v; return busy;}
const rkO={v:1};
let shown=null;
async function setMood(m){ if(mood===m)return; mood=m; ui(); const p=MOODS[m], sky={[m]:1}, n=nodeHere(); let a;   // fetch what the new mood needs first, then fade
  try{[a]=await Promise.all([setWorld(m),pan.lut(m),pan.lut(shown||m),n?Promise.race([pan.load(n,needs(sky,p.tv||0,target.blinds)),new Promise(r=>setTimeout(r,6000))]).catch(()=>{}):0]);}catch(e){if(mood===m)mood=shown; ui(); return;}
  if(mood!==m)return; a(); await pan.table(shown||m,m); shown=m; tone(m); U.lutA.value=pan.lutA.value; U.lutB.value=pan.lutB.value; rkO.v=0; U.rk.value=U.lutK.value=0;
  for(const k in target.sky)target.sky[k]=+(k===m); target.tv=p.tv?1:0; for(const k in target.lights)target.lights[k]=+p.lights.includes(k); ui();}

/* ---------- Cycles panoramas */
const AT=S.nodes, NODES=Q.has('mesh')?{}:Object.fromEntries(Object.entries(AT).filter(([n])=>(S.haveNodes||Object.keys(AT)).includes(n)));
const VIEW_NODE=['liv','din','din','krb','sof','tv','gal','ter','mid']; S.views.push({label:'Střed místnosti',dir:[-.12,-.10,-.98],fov:70}); S.views.forEach((v,i)=>v.pos=[...AT[VIEW_NODE[i]]]); S.views[3].dir=[-1.55,-.35,-.98];
const pan=new Nodes(get,AT,S.blinds,TIER,TIER==='lo'?2:4), fade={v:0}; pan.lutK=U.lutK; scene.add(pan.mesh); let atNode=null, busyLoad=0;
const depthScene=new THREE.Scene(); { const c=root.clone(); c.traverse(o=>{if(o.isMesh)o.material=pan.distMat;}); depthScene.add(c); }
const dist=n=>{const q=NODES[n],p=cam.position; return Math.hypot(p.x-q[0],(p.y-q[1])*1.6,p.z-q[2])+((p.x<-5.7)!==(q[0]<-5.7)?2.5:0);};
const nodeHere=()=>Object.keys(NODES).find(n=>dist(n)<.06)||null;
const slots=[{n:null,k:0},{n:null,k:0}];
function nodes(dt){ atNode=fly||walkTo?null:nodeHere(); let ch=false;
  const sky={}; for(const k in now.sky)sky[k]=Math.max(now.sky[k],target.sky[k]); const keys=needs(sky,Math.max(now.tv,target.tv),Math.max(now.blinds,target.blinds)), near=Object.keys(NODES).sort((a,b)=>dist(a)-dist(b)).slice(0,2), first=fly?.node||atNode||near[0];
  if(!busyLoad){const n=[first,...near].find(n=>!pan.ready(n,keys)); if(n){busyLoad=1; pan.load(n,keys).then(()=>need=true).catch(()=>new Promise(r=>setTimeout(r,1500))).finally(()=>{busyLoad=0; pan.sweep([...new Set([first,...near,...slots.map(s=>s.n)])].filter(Boolean));});}
    else if(TIER==='lo'&&rkO.v>=1)for(const n of near)pan.nodes.get(n)?.trim(keys);}
  const here=atNode&&pan.ready(atNode,keys), t=+!!(here&&pan.lutB.value), o=fade.v; if(here)pan.mesh.material=here.live, shownNode=here; fade.v=Math.abs(t-o)<.01?t:o+(t-o)*(1-Math.exp(-dt*(t?7:14))); pan.alpha.value=fade.v; pan.mesh.visible=fade.v>0; ch=fade.v!==o;
  const want=near.filter(n=>pan.ready(n,keys)&&dist(n)<6); 
  for(const s of slots){const on=s.n&&want.includes(s.n), k0=s.k; s.k=Math.max(0,Math.min(1,s.k+(on?dt:-dt)/.5)); if(!on&&s.k===0){const n=want.find(n=>!slots.some(q=>q.n===n)); s.n=n||null; if(n)ch=true;} if(s.k!==k0)ch=true;}
  return ch;}
let shownNode=null;
function picture(){ // panoramas follow the same weights as the lightmaps
  const all=new Set(slots.map(s=>s.n&&pan.nodes.get(s.n)).filter(Boolean)); if(shownNode)shownNode.mix(W,now.blinds); all.forEach(q=>q.mix(W,now.blinds)); if(fade.v>=1){UP.kA.value=UP.kB.value=0; return;}
  slots.forEach((s,i)=>{const X='AB'[i], q=s.n&&pan.nodes.get(s.n); if(q&&s.k>0&&pan.lutB.value){q.bake(renderer,depthScene); q.used=performance.now(); UP['p'+X].value=q.rt.texture; UP['z'+X].value=q.depth.texture; UP['n'+X].value.set(...q.at); UP['k'+X].value=s.k;} else UP['k'+X].value=0;});}

/* ---------- interface */
const el=(tag,cls,...kids)=>{const e=document.createElement(tag); if(cls)e.className=cls; e.append(...kids); return e;}, btn=(label,f,cls)=>{const b=el('button',cls,label); b.type='button'; b.onclick=f; return b;};
const syncs=[], has=id=>baked(id), get01=id=>id==='fire'||id==='tv'?target[id]:target.lights[id];
/* light glass by day, dark glass in the evening */
const tone=m=>{const d=m==='dusk'||m==='night'; document.body.dataset.tone=d?'dark':'light'; document.querySelector('meta[name=theme-color]').content=d?'#17191b':'#ece7dc';};
let toastT=0; const toast=(text,on,ms=1500)=>{const t=$('toast'); t.textContent=text; t.dataset.on=on==null?'':on?'1':'0'; t.classList.add('on'); clearTimeout(toastT); toastT=setTimeout(()=>t.classList.remove('on'),ms);};
const toggle=(id,on)=>{if(id==='fire'||id==='tv')target[id]=+on; else target.lights[id]=+on;};
const flip=(id,say)=>{const on=!get01(id); toggle(id,on); if(say)toast(`${NAME[id]}: ${on?'zapnuto':'vypnuto'}`,on); ui();};
moods.forEach(m=>{const b=btn(MOODS[m].label,()=>setMood(m)); syncs.push(()=>b.setAttribute('aria-pressed',mood===m)); $('moods').append(b);});
$('moods').append(btn('Odchod',()=>{circuits.forEach(c=>toggle(c[0],0)); target.tv=target.fire=0; toast('Všechno zhasnuto',false); ui();},'leave'));
const knob=(id,label)=>{const b=btn('',()=>flip(id),'tile'); b.append(el('i'),el('span','',label)); syncs.push(()=>b.setAttribute('aria-pressed',get01(id)>.01)); return b;};
for(const [room,ids,more] of ROOMS){ const L=ids.filter(has), X=more.filter(has); if(!L.length)continue;
  const sub=el('small'), all=el('button','master',el('i')); all.type='button'; const head=el('div','head',el('div','',el('h3','',room),sub),all), card=el('section','card'+(L.length+X.length>2?' wide':''),head);
  all.onclick=()=>{const on=!L.some(get01); L.forEach(id=>toggle(id,on)); ui();}; all.setAttribute('role','switch'); all.setAttribute('aria-label',`Světla: ${room}`);
  syncs.push(()=>{const n=L.filter(get01).length; sub.textContent=n?(L.length>1?`Svítí ${n} ze ${L.length}`:'Svítí'):'Zhasnuto'; all.setAttribute('aria-checked',n>0); card.classList.toggle('lit',n>0);});
  if(L.length+X.length>1)card.append(el('div','tiles',...[...L,...X].map(id=>knob(id,id==='hall'?'Stropní světlo':NAME[id])))); $('rooms').append(card);}
[['Otevřené',0],['Napůl',.5],['Zavřené',1]].forEach(([t,v])=>{const b=btn(t,()=>{target.blinds=v; ui();}); syncs.push(()=>b.setAttribute('aria-pressed',target.blinds===v)); $('blindset').append(b);});
for(const id of ['blinds','dim','expo']){const i=$(id); i.oninput=e=>{target[id]=+e.target.value; ui();}; syncs.push(()=>{i.value=target[id]; i.style.setProperty('--v',(i.value-i.min)/(i.max-i.min)); i.parentElement.querySelector('output').textContent=id==='expo'?(target.expo>0?'+':'')+target.expo.toFixed(1).replace('.',','):Math.round(target[id]*100)+' %';});}
const panel=on=>{document.body.classList.toggle('open',on); $('panel').inert=!on; $('open').setAttribute('aria-expanded',on);}; $('open').onclick=()=>panel(!document.body.classList.contains('open')); $('fold').onclick=()=>{panel(false); $('open').focus({preventScroll:true});};
/* the drawer can be pulled down by its header */
{ const h=$('grab'), P=$('panel'); let y0=null; h.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return; y0=e.clientY; h.setPointerCapture(e.pointerId); P.style.transition='none';}); h.addEventListener('pointermove',e=>{if(y0!=null)P.style.transform=`translateY(${Math.max(0,e.clientY-y0)}px)`;}); const up=e=>{if(y0==null)return; const d=e.clientY-y0; y0=null; P.style.transition=P.style.transform=''; if(d>70)panel(false);}; h.addEventListener('pointerup',up); h.addEventListener('pointercancel',up); }
addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('open')){panel(false); $('open').focus({preventScroll:true});}});
function ui(){syncs.forEach(f=>f()); need=true;}
$('help').textContent=touch?'Tažením se rozhlížíte, kruhem vlevo dole chodíte. Klepnutím na podlahu tam dojdete, klepnutím na světlo, televizi nebo krb je zapnete či vypnete. Dvěma prsty přibližujete.':'Tažením se rozhlížíte, klávesami W A S D nebo šipkami chodíte, Shift zrychlí. Kliknutím na podlahu tam dojdete, kliknutím na světlo, televizi nebo krb je zapnete či vypnete. Kolečkem přibližujete.';

/* ---------- camera and walking */
let yaw=0,pitch=0,fovBase=60,zoom=1,fly=null,walkTo=null; const EYE=1.62;
const lens=()=>{const a=innerWidth/innerHeight; let f=Math.min(fovBase,78); if(a<1){const hf=2*Math.atan(Math.tan(f*Math.PI/360)*1.0); f=Math.min(84,Math.max(f,2*Math.atan(Math.tan(Math.min(hf,1.02)/2)/a)*180/Math.PI));} cam.aspect=a; cam.fov=Math.max(18,Math.min(95,f/zoom)); cam.updateProjectionMatrix(); need=true;};
function go(v,jump){const nd=VIEW_NODE[S.views.indexOf(v)]; const d=new THREE.Vector3(...v.dir).normalize(), y=Math.atan2(-d.x,-d.z), p=Math.asin(d.y); walkTo=null; fovBase=v.fov; zoom=1; lens(); if(jump){cam.position.set(...v.pos); yaw=y; pitch=p; need=true; return;} let dy=(y-yaw)%(2*Math.PI); if(dy>Math.PI)dy-=2*Math.PI; if(dy<-Math.PI)dy+=2*Math.PI; fly={t:0,a:cam.position.clone(),b:new THREE.Vector3(...v.pos),y0:yaw,dy,p0:pitch,dp:p-pitch,node:nd};}
S.views.forEach(v=>$('views').append(btn(v.label,()=>{go(v); if(innerWidth<=640)panel(false);})));
const inside=(x,z)=>S.walk.some(r=>x>r[0]&&x<r[1]&&z>r[2]&&z<r[3])&&!S.blocks.some(r=>x>r[0]-.18&&x<r[1]+.18&&z>r[2]-.18&&z<r[3]+.18);
function step(f,s){fly=null; const c=cam.position, x=c.x-Math.sin(yaw)*f+Math.cos(yaw)*s,z=c.z-Math.cos(yaw)*f-Math.sin(yaw)*s,free=!inside(c.x,c.z), x0=c.x,z0=c.z; if(free||inside(x,c.z))c.x=x; if(free||inside(c.x,z))c.z=z; c.x=Math.max(-9.1,Math.min(1.2,c.x)); c.z=Math.max(-5.9,Math.min(5.3,c.z)); c.y+=(EYE-c.y)*.12; need=true; return Math.hypot(c.x-x0,c.z-z0);}
const keys={}, ptr=new Map(); let moved=0,downAt=0,pinch=0,x0=0,y0=0;
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId,[e.clientX,e.clientY]); if(ptr.size===1){moved=0; downAt=e.timeStamp; x0=e.clientX; y0=e.clientY;}else moved=99; pinch=0; canvas.focus({preventScroll:true});});
const end=e=>{if(ptr.delete(e.pointerId)&&e.type==='pointerup'&&!ptr.size&&moved<(e.pointerType==='touch'?12:6)&&e.timeStamp-downAt<400)tap(e.clientX,e.clientY); pinch=0;}; canvas.addEventListener('pointerup',end); canvas.addEventListener('pointercancel',end);
canvas.addEventListener('pointermove',e=>{const p=ptr.get(e.pointerId); if(!p){if(e.pointerType==='mouse')hoverAt=[e.clientX,e.clientY]; return;} const dx=e.clientX-p[0],dy=e.clientY-p[1]; moved=Math.max(moved,Math.hypot(e.clientX-x0,e.clientY-y0)); p[0]=e.clientX; p[1]=e.clientY; if(ptr.size===2){const [a,b]=[...ptr.values()], d=Math.hypot(a[0]-b[0],a[1]-b[1]); if(pinch){zoom=Math.max(.7,Math.min(3,zoom*d/pinch)); lens();} pinch=d;}else{const k=cam.fov/innerHeight*Math.PI/180*(touch?1.25:1); if(fly&&!fly.soft)fly=null; if(fly){fly.y0+=dx*k; fly.p0=Math.max(-1.45,Math.min(1.45,fly.p0+dy*k));} yaw+=dx*k; pitch=Math.max(-1.45,Math.min(1.45,pitch+dy*k));} need=true;});
canvas.addEventListener('wheel',e=>{zoom=Math.max(.7,Math.min(3,zoom*Math.exp(-e.deltaY*.001))); lens(); e.preventDefault();},{passive:false}); addEventListener('gesturestart',e=>e.preventDefault());
addEventListener('keydown',e=>{if(e.target.tagName==='INPUT'||e.ctrlKey||e.metaKey||e.altKey)return; keys[e.code]=1; if(e.code.startsWith('Arrow'))e.preventDefault();}); addEventListener('keyup',e=>keys[e.code]=0); addEventListener('blur',()=>{for(const k in keys)keys[k]=0;});
/* joystick */
const joy=[0,0]; { const s=$('stick'), k=s.firstElementChild; let id=null; const mv=e=>{if(e.pointerId!==id)return; const r=s.getBoundingClientRect(); let x=(e.clientX-r.left-r.width/2)/42,y=(e.clientY-r.top-r.height/2)/42; const l=Math.hypot(x,y); if(l>1){x/=l;y/=l;} joy[0]=x; joy[1]=y; k.style.transform=`translate(${x*32}px,${y*32}px)`; walkTo=null; need=true;}, up=e=>{if(e.pointerId!==id)return; id=null; joy[0]=joy[1]=0; k.style.transform='';}; s.addEventListener('pointerdown',e=>{id=e.pointerId; s.setPointerCapture(id); mv(e); e.preventDefault();}); s.addEventListener('pointermove',mv); s.addEventListener('pointerup',up); s.addEventListener('pointercancel',up); }
/* tap: switch a thing on or off, or walk to that place on the floor. Every lit part of the model is a target with a finger-sized margin; it counts only when nothing stands in front of it */
const ray=new THREE.Raycaster(), HOT=[], hot=(id,lo,hi,slack=.12)=>HOT.push({id,box:new THREE.Box3(new THREE.Vector3(...lo),new THREE.Vector3(...hi)),slack});
{ root.updateMatrixWorld(true); const v=new THREE.Vector3();
  root.traverse(m=>{ if(!m.isMesh||!m.userData.lamp||!has(m.userData.lamp))return; const g=m.geometry,P=g.attributes.position,I=g.index, up=[...Array(P.count).keys()], at={}, f=i=>{while(up[i]!==i)i=up[i]=up[up[i]]; return i;};   // separate lamps = connected parts
    for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i); const k=[v.x,v.y,v.z].map(q=>Math.round(q*500)).join(); at[k]===undefined?at[k]=i:up[f(i)]=f(at[k]);} for(let i=0;i<I.count;i+=3){const a=f(I.getX(i)); up[f(I.getX(i+1))]=a; up[f(I.getX(i+2))]=a;}
    const B={}; for(let i=0;i<P.count;i++)(B[f(i)]??=new THREE.Box3()).expandByPoint(v.fromBufferAttribute(P,i).applyMatrix4(m.matrixWorld)); for(const k in B)HOT.push({id:m.userData.lamp,box:B[k],slack:m.userData.lamp==='cove'?.45:.14});});
  for(const [id,c,r,h] of [['living',[-2.733,1.615,-3.632],.2535,.245],['dining',[-3.839,1.595,.33],.169,.175],['dining',[-3.160,1.595,.31],.169,.175]])hot(id,[c[0]-r,c[1]-h/2,c[2]-r],[c[0]+r,c[1]+h/2,c[2]+r],.05);   // whole shades
  if(has('hall'))hot('hall',[-1.15,2.2,2.5],[-.7,2.5,2.95],.3);
  if(has('fire'))hot('fire',[R.x-.05,.45,R.z-.38],[R.x+.04,1.02,R.z+.38],.3); if(has('tv'))hot('tv',[-5.40,.72,-2.95],[-5.33,1.44,-1.71],.08); }
const tmpB=new THREE.Box3(), tmpV=new THREE.Vector3(), HALL=new THREE.Box3(new THREE.Vector3(-1.5,1.25,2.),new THREE.Vector3(2.6,2.6,6.2)), walls=[...root.children,...blinds];
function aim(x,y,px){ray.setFromCamera(new THREE.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),cam); const o=ray.ray.origin, tol=px*cam.fov/innerHeight*Math.PI/180; let hit; const first=()=>hit===undefined?hit=ray.intersectObjects(walls,true).find(h=>h.object.visible&&h.object.scale.y>.02)||null:hit;
  for(const k of [0,.3,.6,1]){let best=null,bd=1e9; for(const h of HOT){const c=h.box.getCenter(tmpV), D=o.distanceTo(c); if(D>16||D<.2)continue; tmpB.copy(h.box).expandByScalar(k*tol*D); const p=ray.ray.intersectBox(tmpB,new THREE.Vector3()); if(!p)continue; const d=tmpB.containsPoint(o)?0:o.distanceTo(p); if(d<bd&&(!first()||d<first().distance+h.slack)){bd=d; best=h;}} if(best)return {id:best.id};}
  /* lamps whose body is out of sight: the lit hall itself, and the terrace seen through its doors (not its floor, that one is for walking) */
  const h=first(), P=h?.point, d=ray.ray.direction; if(has('hall')&&P&&HALL.containsPoint(P))return {id:'hall'};
  if(has('terrace')&&o.x>-5.6&&d.x<-.05&&(!P||P.x<-5.85&&P.y>.35)){const t=(-5.7-o.x)/d.x, z=o.z+d.z*t, y=o.y+d.y*t; if(z>-1.55&&z<1.48&&y>.4&&y<2.16)return {id:'terrace'};}
  return {id:null,hit:h};}
function tap(x,y,px=touch?20:9){const a=aim(x,y,px); if(a.id)return flip(a.id,true); const h=a.hit; if(h&&h.point.y<.12&&h.distance<14){fly=null; walkTo={x:h.point.x,z:h.point.z,n:0}; need=true;}}
/* hand cursor over anything that can be switched */
let hoverAt=null,hoverT=0; const hover=t=>{if(!hoverAt||t-hoverT<70)return; hoverT=t; const id=aim(...hoverAt,9).id; hoverAt=null; canvas.classList.toggle('can',!!id);}; canvas.addEventListener('pointerleave',()=>{hoverAt=null; canvas.classList.remove('can');});
const fit=()=>{renderer.setSize(innerWidth,innerHeight,false); lens();}; addEventListener('resize',fit);

/* ---------- main loop: draws only when something changes */
let last=performance.now(),clock=0,slow=0,idle=null; function frame(t){requestAnimationFrame(frame); const raw=(t-last)/1000, dt=FAST?1:Math.min(.05,raw); last=t; clock+=dt; U.time.value=clock; hover(t);
  if(fly){fly.t=Math.min(1,fly.t+dt/1.1); const e=fly.t*fly.t*(3-2*fly.t); cam.position.lerpVectors(fly.a,fly.b,e); yaw=fly.y0+fly.dy*e; pitch=fly.p0+fly.dp*e; if(fly.t===1)fly=null; need=true;}
  const v=(keys.ShiftLeft||keys.ShiftRight?3.2:1.7)*dt; let f=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-joy[1],s=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+joy[0]; if(f||s){walkTo=null; step(f*v,s*v);}
  else if(walkTo){const dx=walkTo.x-cam.position.x,dz=walkTo.z-cam.position.z,d=Math.hypot(dx,dz); if(d<.12||walkTo.n>6)walkTo=null; else{const q=Math.min(d,2.2*dt)/d, fx=-Math.sin(yaw),fz=-Math.cos(yaw); const m=step((dx*fx+dz*fz)*q,(-dx*fz+dz*fx)*q); walkTo&&(walkTo.n=m<.2*d*q?walkTo.n+1:0);}}
  /* stopping close to a prepared viewpoint: glide onto it, the picture is sharpest there */
  if(f||s||walkTo)idle=0; else if(!fly&&idle!==null&&(idle+=dt)>.3){idle=null; const n=Object.keys(NODES).find(n=>{const q=NODES[n],c=cam.position; return Math.hypot(c.x-q[0],c.z-q[2])<.4&&Math.abs(c.y-q[1])<.4;}); if(n&&n!==nodeHere())fly={t:0,a:cam.position.clone(),b:new THREE.Vector3(...NODES[n]),y0:yaw,dy:0,p0:pitch,dp:0,node:n,soft:1};}
  if(animate(FAST?1:Math.min(.2,raw)))need=true; if(nodes(dt))need=true; if(now.fire>.02||now.tv>.02)need=true;
  if(need){need=false; paint(); picture(); cam.rotation.set(pitch,yaw,0); cam.updateMatrixWorld(); renderer.render(scene,cam); if(raw>.034&&raw<.3)slow++; else slow=Math.max(0,slow-.5); if(slow>25&&ratio>1){ratio=Math.max(1,ratio-.35); renderer.setPixelRatio(ratio); fit(); slow=0;}}}
await Promise.all(jobs).catch(fail); fit(); go(S.views[+(Q.get('view')||0)]||S.views[0],true); if(Q.has('blinds'))target.blinds=+Q.get('blinds');
await setMood(moods.includes(Q.get('mood'))?Q.get('mood'):moods[0]); if(!shown)fail(Error('world')); if(Q.has('fire'))target.fire=1; if(Q.has('lights')){const on=Q.get('lights').split(','); for(const k in target.lights)target.lights[k]=+on.includes(k);} if(Q.has('ev'))target.expo=+Q.get('ev');
target.out=+(cam.position.x<-5.72||cam.position.z<-5.6); for(const k of ['blinds','expo','tv','fire','out'])now[k]=target[k]; Object.assign(now.sky,target.sky); Object.assign(now.lights,target.lights); rkO.v=1; ui(); if(nodeHere()&&pan.nodes.has(nodeHere()))fade.v=.98;
$('load').remove(); if(!Q.has('bare')){for(const id of ['moods','open','panel'])$(id).hidden=false; $('stick').hidden=!touch; panel(Q.has('panel')); if(!Q.has('fast'))setTimeout(()=>toast(touch?'Klepněte na světlo a zapnete ho či vypnete':'Klikněte na světlo a zapnete ho či vypnete',null,4200),900);}
window.app={pan,NODES,slots,UP,get atNode(){return atNode;},get fade(){return fade.v;},target,now,setMood,go,cam,S,renderer,ui,tap,aim,HOT,step,TIER,paint,U,scene}; requestAnimationFrame(t=>{last=t; frame(t); requestAnimationFrame(()=>document.body.dataset.ready='1');});
