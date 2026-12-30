/* Cycles panoramas in the walkthrough. A node = surface colour + light layers, mixed live per mood and per switch, then the colour table measured from Blender.
   Standing at a node the panorama is the picture; while walking the nearest panoramas are projected on the 3D model wherever they really saw the surface. */
import * as THREE from 'three';
export const LAMPS=['moon','spots','living','dining','cove','pillar','fire','floorl','kitchen','hall','terrace','tv'], N=40;
export const EV={day:.85,golden:1.05,dusk:.75,night:.92};
// lamp power per mood when the switch is on (states.py presets)
export const POWER={day:{},golden:{cove:.4,dining:.6},dusk:{living:2.2,dining:2.6,spots:.5,cove:.7,pillar:.8,floorl:.5,kitchen:.3,hall:.3,terrace:4.5},night:{living:1.5,dining:1.8,spots:.10,cove:.26,pillar:.6,floorl:.4,kitchen:.15,hall:.13,terrace:3.5}};
const SKY={dusk:[.95,1.25,1.95],night:[.19,.25,.42]}, MOON={dusk:.3,night:1.7}, ROOM=['living','dining','spots','cove','pillar','floorl','kitchen','hall'];
/* one set of weights for panoramas and lightmaps. k: mood weights (sum 1), on: switches 0..1 */
export function weights(k,on,tv,fire,ev=0){
  let e=ev; for(const m in EV)e+=EV[m]*(k[m]||0); const lamp={};
  for(const l of LAMPS)lamp[l]= l==='moon'?(k.dusk||0)*MOON.dusk+(k.night||0)*MOON.night: l==='tv'?tv: l==='fire'?fire: Object.keys(EV).reduce((a,m)=>a+(k[m]||0)*(POWER[m][l]??1),0)*(on[l]||0);
  const g=k.golden||0, d=(k.day||0)+g*.8+(k.dusk||0)*.05+(k.night||0)*.01;
  return {expo:2**e,day:k.day||0,golden:g,sky:[0,1,2].map(i=>(k.dusk||0)*SKY.dusk[i]+(k.night||0)*SKY.night[i]),lamp,closed:[d,d*(1-.2*g),d*(1-.4*g)],closedLamps:ROOM.reduce((a,l)=>a+lamp[l]/(POWER.dusk[l]||1),0)/ROOM.length};}
export const LUT=`vec3 lut3(sampler3D t,vec3 c){vec3 u=clamp((log2(max(c,0.)+.001953125)+9.)/15.5,0.,1.);return texture(t,(u*${N-1}.+.5)/${N}.).rgb;}\n`;
const SPHERE='varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}';
const FLAT='varying vec2 vE;void main(){vE=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const F=v=>(+v).toFixed(4);
/* 1 = behind the lowered fabric, 0 = open part of a window, otherwise the share of closed light in the room */
const COVER=B=>`float cover(vec3 d,float b){float t;vec3 q;${B.map(({quad:p,top})=>{const x=p[0][0]===p[1][0], ax=x?'x':'z', o=x?'z':'x', c=p[0][x?0:2], v=p.map(e=>e[x?2:0]), lo=Math.min(...v), hi=Math.max(...v), y0=Math.min(...p.map(e=>e[1])); return `t=(${F(c)}-at.${ax})/d.${ax};q=at+d*t;if(t>0.&&q.${o}>${F(lo)}&&q.${o}<${F(hi)}&&q.y>${F(y0-.05)}&&q.y<${F(top)})return step(${F(top)}-b*${F(top-y0)},q.y);`;}).join('')}return b;}\n`;
const FRAG=(flat,B)=>`precision highp float;precision highp sampler3D;${flat?'varying vec2 vE;':'varying vec3 vD;'}
uniform sampler2D alb,day,golden,sky,tvc,csky,clamps,s0,s1,s2;uniform sampler3D lutA,lutB;uniform float lutK,expo,alpha,mDay,mGolden,mSky,wDay,wGolden,wTv,mTv,shut,mCs,mCl,wCl;uniform vec3 wCs,wSky,at;uniform vec3 wL[12];
vec3 dec(vec3 c,float m){return pow(c,vec3(2.4))*m;}
vec3 dim(vec3 c){return mix(c,vec3(dot(c,vec3(.3,.6,.1)))*vec3(.84,1.,1.3),.72);}   // twilight and moonlight: colours fade, as for the eye
float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec2 rnd;   // smooths the 8-bit steps of the compressed pictures: where a random neighbour pair differs by less than about 1.5 steps, its mean is used; real detail stays
vec3 soft(sampler2D t,vec2 e){vec3 v=textureLod(t,e,0.).rgb;vec2 o=rnd/vec2(textureSize(t,0));vec3 a=.5*(textureLod(t,e+o,0.).rgb+textureLod(t,e-o,0.).rgb);return mix(a,v,step(vec3(.0063),abs(a-v)));}
float cell(sampler2D t,vec2 e,int j){vec2 s=vec2(textureSize(t,0))*.5;vec2 q=clamp(e*s,vec2(.5),s-.5)/s*.5;vec2 c=vec2(j%2==1?.5:0.,j<2?.5:0.),o=rnd*.7/s*.5,lo=.5/s*.5,hi=.5-lo;float v=textureLod(t,q+c,0.).r,a=.5*(textureLod(t,clamp(q+o,lo,hi)+c,0.).r+textureLod(t,clamp(q-o,lo,hi)+c,0.).r);return pow(abs(a-v)<.0063?a:v,2.4);}
${LUT}${COVER(B)}void main(){${flat?'vec2 e=vE;vec2 q=(e-.5)*vec2(6.2831853,3.1415927);vec3 d=vec3(sin(q.x)*cos(q.y),sin(q.y),-cos(q.x)*cos(q.y));':'vec3 d=normalize(vD);vec2 e=vec2(atan(d.x,-d.z)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.1415927+.5);'}
float an=hs(gl_FragCoord.xy)*6.2831853;rnd=vec2(cos(an),sin(an))*(3.+19.*hs(gl_FragCoord.yx+7.3));vec3 a=pow(textureLod(alb,e,0.).rgb,vec3(2.2)),L=vec3(0.),c=vec3(0.);
for(int j=0;j<4;j++){if(wL[j].g+wL[j+4].g+wL[j+8].g>0.)L+=wL[j]*cell(s0,e,j)+wL[j+4]*cell(s1,e,j)+wL[j+8]*cell(s2,e,j);}
vec3 l=max(a,vec3(.004))*L;if(wDay>0.)c+=wDay*dec(soft(day,e),mDay);if(wGolden>0.)c+=wGolden*dec(soft(golden,e),mGolden);if(wTv>0.)l+=wTv*dec(textureLod(tvc,e,0.).rgb,mTv);if(wSky.g>0.)c+=dim(wSky*dec(soft(sky,e),mSky));if(wL[0].g>0.){vec3 o=max(a,vec3(.004))*wL[0]*cell(s0,e,0);l+=dim(o)-o;}
if(shut>0.){float h=cover(d,shut);c=mix(c,wCs*dec(soft(csky,e),mCs),h);if(h==1.&&shut<1.)l=wCl*dec(textureLod(clamps,e,0.).rgb,mCl);}
c=(c+l)*expo;gl_FragColor=vec4(mix(lut3(lutA,c),lut3(lutB,c),lutK)+(hs(gl_FragCoord.xy+3.1)-.5)/255.,alpha);}`;
const FILE={alb:'alb',day:'day',golden:'golden',sky:'sky',tvc:'tvc',csky:'closed_sky',clamps:'closed_lamps',s0:'s0',s1:'s1',s2:'s2'}, MAX={day:'mDay',golden:'mGolden',sky:'mSky',tvc:'mTv',csky:'mCs',clamps:'mCl'};
const black=new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1); black.needsUpdate=true;
/* which layers a state needs; the rest is neither downloaded nor kept in memory on a phone */
export const need=(k,tv,shut)=>['alb','s0','s1','s2',...(k.day>.001?['day']:[]),...(k.golden>.001?['golden']:[]),...(k.dusk>.001||k.night>.001?['sky']:[]),...(tv>.001?['tvc']:[]),...(shut>.004?['csky','clamps']:[])];
class Node{
  constructor(P,n,J){this.at=P.at[n]; this.P=P; this.n=n; this.J=J; this.T={}; const u=this.u={lutA:P.lutA,lutB:P.lutB,lutK:P.lutK,alpha:P.alpha,at:{value:new THREE.Vector3(...P.at[n])}};
    for(const k in FILE)u[k]={value:black}; for(const k of ['wDay','wGolden','wTv','shut','wCl'])u[k]={value:0}; u.expo={value:1}; u.wSky={value:new THREE.Vector3()}; u.wCs={value:new THREE.Vector3()}; u.wL={value:LAMPS.map(()=>new THREE.Vector3())}; for(const k in MAX)u[MAX[k]]={value:J.max[FILE[k]]||0};
    this.live=new THREE.ShaderMaterial({uniforms:u,vertexShader:SPHERE,fragmentShader:FRAG(false,P.blinds),side:THREE.BackSide,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}); this.canShut=!!(J.max.closed_sky&&J.max.closed_lamps); this.dirty=true; this.sig='';}
  has(keys){return keys.every(k=>this.T[k]?.image||!this.exists(k));}
  exists(k){return k==='alb'||k[0]==='s'&&k.length===2||!!this.J.max[FILE[k]];}
  want(keys){return Promise.all(keys.filter(k=>this.exists(k)).map(k=>this.T[k]?.wait??(this.T[k]={wait:this.P.get(`${this.P.base}nodes/${this.P.tier}/${this.n}_${FILE[k]}.webp`).then(t=>{if(this.dead){t.dispose();return;} t.colorSpace=THREE.NoColorSpace; t.generateMipmaps=false; t.minFilter=t.magFilter=THREE.LinearFilter; t.onUpdate=()=>{t.onUpdate=null; t.source.data=null;};   // the decoded picture is not needed once it is on the graphics card
     this.T[k].image=t; this.u[k].value=t; this.dirty=true;}).catch(e=>{delete this.T[k]; throw e;})}).wait));}
  trim(keys){for(const k in this.T)if(!keys.includes(k)&&this.T[k].image){this.T[k].image.dispose(); this.u[k].value=black; delete this.T[k];}}
  mix(w,shut){const u=this.u,J=this.J,s=[w.expo,w.day,w.golden,...w.sky,...LAMPS.map(l=>w.lamp[l]),...w.closed,w.closedLamps,shut,this.P.lutK.value,this.P.lutName].map(v=>typeof v==='number'?v.toFixed(3):v).join(); if(s===this.sig)return; this.sig=s; this.dirty=true;
    u.expo.value=w.expo; u.wDay.value=w.day; u.wGolden.value=w.golden; u.wTv.value=w.lamp.tv; u.wSky.value.set(...w.sky); u.shut.value=this.canShut?shut:0; u.wCs.value.set(...w.closed); u.wCl.value=w.closedLamps;
    LAMPS.forEach((l,i)=>{const p=l==='tv'?0:w.lamp[l]*(J.max[l]||0), t=J.tint[l]||[1,1,1]; u.wL.value[i].set(t[0]*p,t[1]*p,t[2]*p);});}
  /* finished picture as a texture for the projection + distance map of what the panorama can see */
  bake(renderer,depthScene){const P=this.P, at=this.at; if(!this.depth){this.depth=new THREE.WebGLCubeRenderTarget(P.tier==='lo'?768:1024,{type:THREE.HalfFloatType,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,generateMipmaps:false}); const c=new THREE.CubeCamera(.03,100,this.depth); c.position.set(...at); P.distAt.value.set(...at); const o=renderer.getClearColor(new THREE.Color()).clone(),al=renderer.getClearAlpha(); renderer.setClearColor(0x000000,0); c.update(renderer,depthScene); renderer.setClearColor(o,al);}
    if(!this.dirty)return; if(!this.rt){const w=P.tier==='lo'?3072:4096; this.rt=new THREE.WebGLRenderTarget(w,w/2,{depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter}); this.flat=new THREE.ShaderMaterial({uniforms:{...this.u,alpha:{value:1}},vertexShader:FLAT,fragmentShader:FRAG(true,P.blinds),depthTest:false,depthWrite:false,toneMapped:false});}
    P.quad.material=this.flat; const old=renderer.getRenderTarget(); renderer.setRenderTarget(this.rt); renderer.render(P.quadScene,P.quadCam); renderer.setRenderTarget(old); this.dirty=false;}
  free(){this.dead=true; this.trim([]); this.rt?.dispose(); this.depth?.dispose(); this.live.dispose(); this.flat?.dispose();}
}
export class Nodes{
  constructor(get,at,blinds,tier='hi',keep=4,base='assets/'){Object.assign(this,{get,at,blinds,base,tier,keep}); this.lutA={value:null}; this.lutB={value:null}; this.lutK={value:1}; this.lutName=''; this.alpha={value:0}; this.luts={}; this.meta={}; this.nodes=new Map();
    this.mesh=new THREE.Mesh(new THREE.SphereGeometry(1,64,32),new THREE.MeshBasicMaterial()); this.mesh.frustumCulled=false; this.mesh.renderOrder=100; this.mesh.visible=false;
    this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2)); this.quad.frustumCulled=false; this.quadScene=new THREE.Scene(); this.quadScene.add(this.quad); this.quadCam=new THREE.Camera();
    this.distAt={value:new THREE.Vector3()}; this.distMat=new THREE.ShaderMaterial({side:THREE.DoubleSide,toneMapped:false,uniforms:{at:this.distAt},vertexShader:'varying vec3 vP;void main(){vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',fragmentShader:'varying vec3 vP;uniform vec3 at;void main(){gl_FragColor=vec4(distance(vP,at),0.,0.,1.);}'});}
  async lut(m){return this.luts[m]??=fetch(`${this.base}lut_${m}.bin?v=40`).then(r=>{if(!r.ok)throw Error('lut '+m); return r.arrayBuffer();}).then(b=>{const s=new Uint8Array(b), d=new Uint8Array(N**3*4); for(let i=0;i<N**3;i++){d[i*4]=s[i*3];d[i*4+1]=s[i*3+1];d[i*4+2]=s[i*3+2];d[i*4+3]=255;} const t=new THREE.Data3DTexture(d,N,N,N); t.minFilter=t.magFilter=THREE.LinearFilter; t.unpackAlignment=1; t.needsUpdate=true; return t;});}
  async table(a,b){[this.lutA.value,this.lutB.value]=await Promise.all([this.lut(a),this.lut(b)]); this.lutName=a+b;}
  async open(n){if(!this.meta[n])this.meta[n]=fetch(`${this.base}nodes/${n}.json`).then(r=>{if(!r.ok)throw Error('node '+n); return r.json();}).catch(e=>{delete this.meta[n]; throw e;}); const J=await this.meta[n]; let q=this.nodes.get(n); if(!q)this.nodes.set(n,q=new Node(this,n,J)); return q;}
  async load(n,keys){const q=await this.open(n); q.used=performance.now(); await q.want(keys); return q;}
  ready(n,keys){const q=this.nodes.get(n); return q&&q.has(keys)?q:null;}
  /* keep the most recently used nodes only */
  sweep(hold){const L=[...this.nodes.values()].filter(q=>!hold.includes(q.n)).sort((a,b)=>b.used-a.used); for(const q of L.slice(Math.max(0,this.keep-hold.length))){this.nodes.delete(q.n); q.free();}}
}
