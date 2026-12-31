import * as THREE from 'three';
import {build,LOOK,UP,DOWN} from './house.js';
const $=id=>document.getElementById(id), Q=new URLSearchParams(location.search), canvas=$('view'), FAST=Q.has('fast'), phone=()=>innerWidth<760, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const el=(t,a={},...c)=>{const e=document.createElement(t); for(const k in a)k==='on'?Object.entries(a.on).forEach(([n,f])=>e.addEventListener(n,f)):a[k]===true?e.setAttribute(k,''):a[k]!==false&&a[k]!=null&&e.setAttribute(k,a[k]); e.append(...c.filter(x=>x!=null)); return e;};
const stop=(msg,e)=>{document.body.classList.add('failed'); $('loadText').textContent=msg; throw e;};
let renderer; try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}catch(e){stop('Tento prohlížeč neumí zobrazit 3D (WebGL 2).',e);}
const TIER=Q.get('q')||(matchMedia('(pointer:coarse)').matches||renderer.capabilities.maxTextureSize<8192||(navigator.deviceMemory||8)<4?'lo':'hi');
renderer.toneMapping=THREE.NoToneMapping; renderer.setPixelRatio(Math.min(devicePixelRatio||1,2)); renderer.info.autoReset=true;
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault(); $('loadText').textContent='Obnovuji zobrazení'; setTimeout(()=>location.reload(),800);});
const H=await build(renderer,TIER,k=>{$('loadBar').style.width=Math.round(k*100)+'%'; $('loadText').textContent=`Načítám dům ${Math.round(k*100)} %`;}).catch(e=>stop('Některé soubory se nenačetly. Zkuste stránku obnovit.',e));
const S=H.S, cam=new THREE.PerspectiveCamera(33,1,.5,220), ROOM=Object.fromEntries(S.rooms.map(r=>[r.id,r])), CIRC=Object.fromEntries(S.circuits.map(c=>[c.id,c]));

/* ================= what can be controlled */
const FLOORS=[['main','1NP + 2NP','Hlavní'],['2np','2NP','Horní patro'],['1np','1NP','Přízemí'],['1pp','1PP','Suterén']];
const CELLAR=S.circuits.filter(c=>DOWN.has(c.room)).map(c=>c.id), SCENIC=['living_fire','living_tv'];
const GOLD=['living_pendant','living_cove','dining_pendants','dining_pillar_cubes','dining_fern_shelf','kitchen_undercab','hall_niche','stairs_steps','master_bedside','mezzanine_reading','study_desk','balcony_sconce'];
const EVE=[...GOLD,'living_spots','living_fire','dining_uplights','kitchen_ceiling','hall_ceiling','wc_ceiling','mezzanine_ceiling','hall2_ceiling','master_ceiling','bath_ceiling','bath_mirror','green_ceiling','green_desk','study_ceiling','exterior_terrace','exterior_entry','exterior_garden'];
const MOODS={day:{label:'Den',on:['kitchen_undercab','dining_fern_shelf',...CELLAR]},golden:{label:'Zlatá hodinka',on:[...GOLD,...CELLAR]},dusk:{label:'Soumrak',on:[...EVE,...CELLAR]},night:{label:'Noc',on:[...EVE,'living_tv','living_roof_fill','dining_roof_fill','dining_bulkhead_spots','mezzanine_picture',...CELLAR]},away:{label:'Odchod',on:['exterior_entry','exterior_garden'],cover:1}};
const ICON={day:'<circle cx="12" cy="12" r="4"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.600 5.600L7 7m10 10l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400"/>',golden:'<path d="M3 18h18M6 15a6 6 0 0 1 12 0M12 4v2M4.500 8L6 9.300M19.500 8L18 9.300"/>',dusk:'<path d="M3 19h18M6 16a6 6 0 0 1 12 0M12 3v6m-2.500-2.500L12 9l2.500-2.500"/>',night:'<path d="M19 14.500A8 8 0 0 1 9.500 5 8 8 0 1 0 19 14.500z"/>',away:'<path d="M13 4H6v16h7M10 12h10m-3.500-3.500L20 12l-3.500 3.500"/>'};
const svg=p=>{const s=el('span',{class:'ic'}); s.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`; return s;};
/* window coverings: one device = fabric + rail, or a pair of curtain wings */
const WHERE={garden_window:'okno do zahrady',terrace_door_S:'terasa, jižní dveře',terrace_door_N:'terasa, severní dveře',north_window:'severní okno',kitchen_venetian:'severní okno',east_window:'východní okno',north_balcony_door:'dveře na balkon',south_balcony_door:'dveře na jižní balkon',south_window:'jižní okno',entry_door:'vstupní dveře'};
const KIND={roller:'Roleta',venetian:'Žaluzie',screen:'Venkovní clona',sheer:'Záclona',drape:'Závěs'}, STOP={roller:.75,venetian:.80,screen:.85,sheer:.30,drape:.80}, DEV={};
for(const q of H.dyn){const d=q.d, kind=d.kind==='curtain'?d.part:d.kind, id=d.id.replace(/_(Fabric|Rail|Slats|L|R)$/,''), v=DEV[id]??={id,kind,room:d.room,window:d.window==='kitchen_venetian'?'north_window':d.window,label:KIND[kind],parts:[],box:new THREE.Box3()}; v.parts.push(q);}
const devs=Object.values(DEV), WIN={};
{ const g={garden_window:['x',-4.95,-3.62,5.69,.03,2.15],terrace_door_S:['y',.10,1.56,-5.85,.02,2.15],terrace_door_N:['y',-1.50,.04,-5.85,.02,2.15],'north_window|kitchen':['x',-4.87,-3.68,-5.88,.97,2.30],'north_window|wc':['x',-2.88,-2.37,-5.94,1.44,2.06],east_window:['y',-.22,.32,5.64,1.66,3.45],'north_balcony_door|green':['x',.98,2.45,-5.80,1.53,3.45],'north_balcony_door|study':['x',3,5,-5.80,1.53,3.45],south_balcony_door:['x',3.12,4.92,5.52,1.53,3.45],south_window:['x',.98,2.40,5.52,1.53,3.44],entry_door:['x',-1.32,-.10,-5.40,0,2.10]};
  for(const d of devs){const k=d.window+'|'+d.room, a=g[k]||g[d.window]; const w=WIN[k]??=(()=>{const [ax,u0,u1,n,z0,z1]=a, t=.20; return {id:k,room:d.room,label:WHERE[d.window],devs:[],box:ax==='x'?new THREE.Box3(new THREE.Vector3(u0,z0,-n-t),new THREE.Vector3(u1,z1,-n+t)):new THREE.Box3(new THREE.Vector3(n-t,z0,-u1),new THREE.Vector3(n+t,z1,-u0))};})(); w.devs.push(d); d.win=k;} }
const wins=Object.values(WIN);

const st={mood:null,view:'main',light:{},cover:{},focus:null,labels:false,drawer:false,tab:'lights',card:null}, now={light:{},cover:{}};
for(const c of S.circuits){st.light[c.id]={on:false,dim:1}; now.light[c.id]=0;} for(const d of devs){st.cover[d.id]=0; now.cover[d.id]=0;}
const lampGain={v:LOOK.day.lamp,t:LOOK.day.lamp}, haloGain={v:.1,t:.1}, fade={k:1,ev:LOOK.day.ev,ev0:LOOK.day.ev}, col={sky:new THREE.Vector3(),sky0:new THREE.Vector3(),back:new THREE.Vector3(),back0:new THREE.Vector3()}, up={v:1,t:1,next:null}; let need=true, moodJob=0, coverBefore=null, busyMood=null;
const poke=()=>{need=true;};
H.onChange(poke);

function setLight(id,on,dim){const l=st.light[id]; if(!l)return; if(on!=null)l.on=!!on; if(dim!=null){l.dim=clamp(dim,.05,1); if(on==null)l.on=true;} ui(); poke();}
const lightsOf=r=>S.circuits.filter(c=>c.room===r), coversOf=r=>devs.filter(d=>d.room===r);
const setCover=(ids,v)=>{for(const i of [].concat(ids))if(i in st.cover)st.cover[i]=clamp(v,0,1); ui(); poke();};
const mainLights=()=>S.circuits.filter(c=>!SCENIC.includes(c.id)), allOn=()=>mainLights().every(c=>st.light[c.id].on);
const setAll=on=>{for(const c of on?mainLights():S.circuits)Object.assign(st.light[c.id],{on,dim:on?1:st.light[c.id].dim}); ui(); poke();};
async function setMood(m,first){ if(!MOODS[m]||st.mood===m)return; const job=++moodJob, prev=st.mood; st.mood=m; busyMood=m; const p=MOODS[m];
  for(const c of S.circuits)Object.assign(st.light[c.id],{on:p.on.includes(c.id),dim:1});
  if(p.cover!=null){coverBefore??={...st.cover}; for(const d of devs)st.cover[d.id]=p.cover;} else if(coverBefore){Object.assign(st.cover,coverBefore); coverBefore=null;}
  ui(); poke(); let go; try{go=await H.prepare(m,stateOf(st.view));}catch(e){if(job===moodJob){toast('Světlo se nenačetlo, zkuste to znovu'); st.mood=prev; busyMood=null; ui();} if(first)throw e; return;} if(job!==moodJob)return; busyMood=null;
  const L=LOOK[m]; col.sky0.copy(H.U.sky.value); col.back0.copy(H.U.back.value); col.sky.fromArray(L.sky); col.back.fromArray(L.back); fade.ev0=first?L.ev:fade.now??L.ev; fade.ev=L.ev; lampGain.t=L.lamp; haloGain.t=L.halo; go(!first); fade.k=first?1:0; ui(); poke();}
const stateOf=v=>v==='1np'||v==='1pp'?'pp':'main';
async function setView(v,keep){ if(!FLOORS.some(f=>f[0]===v)||st.view===v)return; const from=st.view; st.view=v; if(!keep){st.focus=null; if(st.card&&!shown(st.card))st.card=null; home();} ui();
  if(stateOf(from)!==stateOf(v)){const go=await H.prepare(st.mood,stateOf(v)).catch(e=>{toast('Podlaží se nenačetlo, zkuste to znovu'); st.view=from; ui(); return null;}); if(!go||st.view!==v)return; up.t=stateOf(v)==='main'?1:0; if(up.t){go(false); H.showView(v); up.v=Math.min(up.v,.02);} else up.next=()=>{go(false); H.showView(v);};} else H.showView(v);
  poke();}

/* ================= camera */
const HOME={main:{t:[.2,1.0,.75],yaw:-.63,pitch:1.02,r:12.3,rx:11.7},'2np':{t:[2.9,2.3,.6],yaw:-.63,pitch:1.02,r:9.6,rx:8.6},'1np':{t:[-1.2,.6,.4],yaw:-.63,pitch:1.02,r:11.2,rx:10},'1pp':{t:[1.3,-.3,.8],yaw:-.55,pitch:1.08,r:10.9,rx:9.8}};
const pose={t:new THREE.Vector3(),yaw:0,pitch:1,d:35}, goal={t:new THREE.Vector3(),yaw:0,pitch:1,d:35}, LIM={p0:.36,p1:1.545,d0:5,d1:62};
/* free picture area left by the panels, in pixels */
const area=()=>{const w=innerWidth,h=innerHeight; return phone()?{l:0,r:0,t:104,b:st.drawer?h*.52:112}:{l:0,r:st.drawer?372:0,t:64,b:70};};
const fit=(r,rx=r)=>{const a=area(), w=innerWidth-a.l-a.r, h=innerHeight-a.t-a.b, v=Math.tan(cam.fov*Math.PI/360)*2/innerHeight; return clamp(Math.max(r*2*.84/(h*v),rx*2/(w*v)),LIM.d0,LIM.d1);};
function aim(t,yaw,pitch,d){goal.t.fromArray(t); if(yaw!=null)goal.yaw=pose.yaw+Math.atan2(Math.sin(yaw-pose.yaw),Math.cos(yaw-pose.yaw)); if(pitch!=null)goal.pitch=pitch; goal.d=d; poke();}
function home(){const h=HOME[st.view]; aim(h.t,h.yaw,h.pitch,fit(h.r,h.rx));}
function focus(id){const r=ROOM[id]; if(!r)return; const v=st.view, f=r.floor; if(f==='1PP'){if(v!=='1pp')setView('1pp',true);} else if(f==='2NP'){if(v!=='main'&&v!=='2np')setView('main',true);} else if(v==='2np'||v==='1pp')setView('main',true);
  st.focus=id; let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9; const B=id==='balcony'?[r.boxes[0]]:r.boxes; for(const b of B){x0=Math.min(x0,b[0]);x1=Math.max(x1,b[1]);y0=Math.min(y0,b[2]);y1=Math.max(y1,b[3]);} const h=Math.hypot(x1-x0,y1-y0)/2; aim([(x0+x1)/2,r.z+.5,-(y0+y1)/2],null,1.13,fit(Math.max(2.3,h*1.22),Math.max(1.9,h*1.12))); st.card=id; ui();}
function place(){const p=pose, a=area(), cp=Math.cos(p.pitch); cam.position.set(p.t.x+p.d*cp*Math.sin(p.yaw),p.t.y+p.d*Math.sin(p.pitch),p.t.z+p.d*cp*Math.cos(p.yaw)); cam.up.set(0,1,0); cam.lookAt(p.t); const W=innerWidth,h=innerHeight, ox=(shift.r-shift.l)/2, oy=(shift.b-shift.t)/2; cam.setViewOffset(W,h,ox,oy,W,h); cam.updateMatrixWorld();}
const shift={l:0,r:0,t:64,b:70};
function size(){const w=innerWidth,h=innerHeight; renderer.setSize(w,h,false); cam.aspect=w/h; cam.updateProjectionMatrix(); H.halo.material.uniforms.H.value=h*renderer.getPixelRatio()/2; poke();}
addEventListener('resize',()=>{size(); if(!st.focus&&!touched)home();}); let touched=false;
/* drag = orbit, right / two fingers / shift = pan, wheel and pinch = zoom */
const ptr=new Map(); let drag=null;
const ground=(x,y,h)=>{ray(x,y); const d=R.ray.direction; if(d.y>-.02)return null; return R.ray.at((h-R.ray.origin.y)/d.y,new THREE.Vector3());};
const keepIn=()=>{goal.t.x=clamp(goal.t.x,-15,15); goal.t.z=clamp(goal.t.z,-15,15); goal.t.y=clamp(goal.t.y,-1,3.5);};
const pan=(dx,dy)=>{const k=pose.d*Math.tan(cam.fov*Math.PI/360)*2/innerHeight, s=Math.sin(goal.yaw), c=Math.cos(goal.yaw), f=1/Math.max(.45,Math.sin(goal.pitch)); goal.t.x-=(dx*c+dy*f*s)*k; goal.t.z-=(-dx*s+dy*f*c)*k; keepIn(); poke();};
const zoom=(f,x,y)=>{const d=clamp(goal.d*f,LIM.d0,LIM.d1), p=x!=null&&ground(x,y,goal.t.y); if(p)goal.t.lerp(p,(1-d/goal.d)*.9); goal.d=d; keepIn(); poke();};
const turn=(dx,dy)=>{goal.yaw-=dx; goal.pitch=clamp(goal.pitch+dy,LIM.p0,LIM.p1); poke();};
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId,{x:e.clientX,y:e.clientY}); if(ptr.size===1)drag={x:e.clientX,y:e.clientY,t:performance.now(),moved:false,pan:e.button===2||e.button===1||e.shiftKey}; else if(drag){drag.moved=true; drag.two=null;} tip();});
canvas.addEventListener('pointermove',e=>{const p=ptr.get(e.pointerId); if(!p){if(e.pointerType==='mouse')hover(e.clientX,e.clientY); return;} const dx=e.clientX-p.x, dy=e.clientY-p.y; p.x=e.clientX; p.y=e.clientY; if(!drag)return;
  if(ptr.size===1){if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return; drag.moved=true; touched=true; drag.pan?pan(dx,dy):turn(dx*.0062,dy*.0050);}
  else if(ptr.size===2){touched=true; const [a,b]=[...ptr.values()], q={x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y),a:Math.atan2(b.y-a.y,b.x-a.x)}; if(drag.two){const o=drag.two; pan(q.x-o.x,q.y-o.y); zoom(clamp(o.d/Math.max(20,q.d),.8,1.25),q.x,q.y); const da=Math.atan2(Math.sin(q.a-o.a),Math.cos(q.a-o.a)); if(Math.abs(da)<.5)turn(da,0);} drag.two=q;}});
const lift=e=>{const tap=ptr.size===1&&drag&&!drag.moved&&e.type==='pointerup'&&e.button===0; ptr.delete(e.pointerId); if(drag)drag.two=null; if(!ptr.size){if(tap)click(e.clientX,e.clientY,e.pointerType!=='mouse'); drag=null;}};
canvas.addEventListener('pointerup',lift); canvas.addEventListener('pointercancel',lift); canvas.addEventListener('contextmenu',e=>e.preventDefault()); canvas.addEventListener('pointerleave',()=>tip());
canvas.addEventListener('wheel',e=>{e.preventDefault(); touched=true; zoom(Math.exp(clamp(e.deltaY*(e.deltaMode?18:1),-160,160)*.0013),e.clientX,e.clientY);},{passive:false});
canvas.addEventListener('dblclick',e=>{const h=pick(e.clientX,e.clientY); if(h?.room)focus(h.room);});
canvas.addEventListener('keydown',e=>{const k={ArrowLeft:()=>turn(.12,0),ArrowRight:()=>turn(-.12,0),ArrowUp:()=>turn(0,.08),ArrowDown:()=>turn(0,-.08),'+':()=>zoom(.85),'=':()=>zoom(.85),'-':()=>zoom(1.18),Home:()=>{st.focus=null;home();}}[e.key]; if(k){e.preventDefault(); touched=true; k();}});
addEventListener('keydown',e=>{if(e.key==='Escape'){if(st.drawer)drawer(false); else if(st.card){st.card=null; ui();}}});

/* ================= pointing at things: rooms, windows and lamps are simple boxes, so no triangle search is needed */
const R=new THREE.Raycaster(), ray=(x,y)=>R.setFromCamera(new THREE.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),cam);
const shown=r=>st.view==='1pp'?DOWN.has(r):DOWN.has(r)?false:st.view==='1np'?!UP.has(r):st.view==='2np'?UP.has(r):true;
const boxes=S.rooms.flatMap(r=>r.boxes.map(b=>({r:r.id,z:r.z,box:new THREE.Box3(new THREE.Vector3(b[0]-.06,r.z,-b[3]-.06),new THREE.Vector3(b[1]+.06,r.id==='balcony'?r.z+.9:r.top,-b[2]+.06))}))), tmp=new THREE.Vector3();
function pick(x,y,touch){ ray(x,y); const o=R.ray.origin; let room=null,tr=1e9,tf=1e9; for(const b of boxes){if(!shown(b.r)||!R.ray.intersectBox(b.box,tmp))continue; const t=tmp.distanceTo(o); if(t<tr){tr=t; room=b.r; const d=R.ray.direction.y; tf=d<0?(b.z-o.y)/d:1e9;}}
  let win=null,tw=1e9; for(const w of wins){if(!shown(w.room)||!R.ray.intersectBox(w.box,tmp))continue; const t=tmp.distanceTo(o); if(t<tw&&t<tf+.4){tw=t; win=w;}}
  let lamp=null,best=touch?24:15; for(const c of S.circuits){if(!c.emit||!(shown(c.room)||c.room==='out'&&st.view!=='1pp'||c.room==='out'))continue; for(const p of c.lamps){tmp.fromArray(p).project(cam); const d=Math.hypot((tmp.x+1)/2*innerWidth-x,(1-tmp.y)/2*innerHeight-y); if(d<best){best=d; lamp=c;}}}
  if(lamp)return {lamp,room:lamp.room==='out'?null:lamp.room}; if(win)return {win,room:win.room}; return room?{room}:null;}
const coverOf=w=>w.devs.reduce((a,d)=>a+st.cover[d.id],0)/w.devs.length, pct=v=>Math.round(v*100)+' %', word=v=>v<.02?'otevřeno':v>.98?'zavřeno':pct(v);
function click(x,y,touch){const h=pick(x,y,touch); if(!h){if(st.card){st.card=null; ui();} return;}
  if(h.lamp){const l=st.light[h.lamp.id]; setLight(h.lamp.id,!l.on); toast(`${h.lamp.label} · ${l.on?'zapnuto':'vypnuto'}`);}
  else if(h.win){const v=coverOf(h.win), n=v<.25?.5:v<.75?1:0; setCover(h.win.devs.map(d=>d.id),n); toast(`${ROOM[h.room].label}, ${h.win.label} · ${word(n)}`);}
  else {st.card=st.card===h.room?null:h.room; ui();}}
let hq=0; function hover(x,y){if(hq)return; hq=requestAnimationFrame(()=>{hq=0; const h=pick(x,y); canvas.style.cursor=h?'pointer':'grab'; tip(h&&(h.lamp?`${h.lamp.label} · ${st.light[h.lamp.id].on?'zapnuto':'vypnuto'}`:h.win?`${ROOM[h.room].label}, ${h.win.label} · ${word(coverOf(h.win))}`:ROOM[h.room].label),x,y);});}
function tip(t,x,y){const e=$('tip'); e.hidden=!t; if(t){e.textContent=t; e.style.transform=`translate(${Math.min(innerWidth-e.offsetWidth-12,x+16)}px,${Math.min(innerHeight-50,y+18)}px)`;}}
let toastT=0; function toast(t){const e=$('toast'); e.textContent=t; e.hidden=false; clearTimeout(toastT); toastT=setTimeout(()=>e.hidden=true,2200);}

/* ================= panels. Controls are built once; sync() writes the state into them */
const syncs=[]; const bind=f=>{syncs.push(f); f();};
const pills=(host,list,get,set)=>list.forEach(([v,a,b,ic])=>{const x=el('button',{role:'radio',on:{click:()=>set(v)}},ic?svg(ic):null,el('span',{},a),b?el('small',{},b):null); host.append(x); bind(()=>{const s=get()===v; x.setAttribute('aria-checked',s); x.classList.toggle('sel',s); x.classList.toggle('busy',busyMood===v);});});
pills($('floors'),FLOORS,()=>st.view,v=>setView(v)); pills($('moods'),Object.entries(MOODS).map(([k,m])=>[k,m.label,null,ICON[k]]),()=>st.mood,setMood);
$('all').onclick=()=>setAll(!allOn()); bind(()=>{const a=allOn(); $('all').setAttribute('aria-pressed',a); $('all').classList.toggle('sel',a);});
const sw=(get,set,label)=>{const b=el('button',{class:'sw',role:'switch','aria-label':label,on:{click:()=>set(!get())}},el('i')); return [b,()=>b.setAttribute('aria-checked',!!get())];};
const slider=(get,set,label,step=1)=>{const i=el('input',{type:'range',min:0,max:100,step,'aria-label':label,on:{input:()=>set(i.value/100)}}); return [i,()=>{const v=Math.round(get()*100); if(+i.value!==v)i.value=v; i.style.setProperty('--v',v+'%');}];};
const trio=(get,set,label)=>{const g=el('div',{class:'trio',role:'group','aria-label':label}), B=[[0,'Otevřít','0 %'],[.5,'Napůl','50 %'],[1,'Zavřít','100 %']].map(([v,t,p])=>{const b=el('button',{title:p,on:{click:()=>set(v)}},t); g.append(b); return [v,b];}); return [g,()=>{const c=get(); B.forEach(([v,b])=>b.classList.toggle('sel',Math.abs(c-v)<.02));}];};
const lightRow=c=>{const l=st.light[c.id], [s,a]=sw(()=>l.on,v=>setLight(c.id,v),c.label), [r,b]=slider(()=>l.on?l.dim:0,v=>v<.03?setLight(c.id,false):setLight(c.id,true,v),`Jas: ${c.label}`), p=el('em'), row=el('div',{class:'row light'},el('span',{class:'nm'},c.label),r,p,s); return [row,()=>{a(); b(); p.textContent=l.on?pct(l.dim):'—'; row.classList.toggle('on',l.on);}];};
const devRow=d=>{const get=()=>st.cover[d.id], set=v=>setCover(d.id,v), name=`${d.label} · ${WHERE[d.window]}`, [r,a]=slider(get,set,name), [t,b]=trio(get,set,name), p=el('em'), row=el('div',{class:'row dev'},el('span',{class:'nm'},el('b',{},d.label),el('small',{},WHERE[d.window])),p,r,t); return [row,()=>{a(); b(); p.textContent=pct(get());}];};
const mean=ids=>ids.length?ids.reduce((a,i)=>a+st.cover[i],0)/ids.length:0, same=ids=>ids.every(i=>Math.abs(st.cover[i]-st.cover[ids[0]])<.02)?st.cover[ids[0]]:-1;
let panelSync=[], cardSync=[], openRooms=new Set(['living']);
function section(id,label,tab){ const L=lightsOf(id), D=coversOf(id), lights=tab==='lights', list=lights?L:D; if(!list.length)return null; const body=el('div',{class:'body'}), f=[]; let head;
  if(lights){const any=()=>L.some(c=>st.light[c.id].on), [s,a]=sw(any,v=>{L.forEach(c=>st.light[c.id].on=v); ui(); poke();},`Světla: ${label}`), n=el('small'); f.push(a,()=>n.textContent=`${L.filter(c=>st.light[c.id].on).length} z ${L.length}`); head=[n,s];}
  else {const ids=D.map(d=>d.id), n=el('small'), [t,a]=trio(()=>same(ids),v=>setCover(ids,v),`Zastínění: ${label}`); f.push(()=>n.textContent=pct(mean(ids)),a); body.append(t); head=[n];}
  list.forEach(x=>{const [r,s]=lights?lightRow(x):devRow(x); body.append(r); f.push(s);});
  const d=el('details',{open:openRooms.has(tab+id)||(!phone()&&openRooms.has(id)),on:{toggle:()=>{d.open?openRooms.add(tab+id):(openRooms.delete(tab+id),openRooms.delete(id));}}},el('summary',{},el('span',{class:'nm'},label),...head),body); head.forEach(h=>h.classList.contains('sw')&&h.addEventListener('click',e=>e.preventDefault())); panelSync.push(...f); return d;}
function panel(){ const P=$('panel'); P.replaceChildren(); panelSync=[]; P.scrollTop=0; const T=st.tab; document.querySelectorAll('#tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===T));
  const groups=[['1NP','Přízemí'],['2NP','Horní patro'],['1PP','Suterén']], order=st.view==='1pp'?[2,0,1]:st.view==='2np'?[1,0,2]:[0,1,2];
  if(T==='lights'){const a=el('div',{class:'quick'},el('button',{on:{click:()=>setAll(true)}},'Zapnout vše'),el('button',{on:{click:()=>setAll(false)}},'Vypnout vše')); P.append(a);}
  if(T==='shades'){const all=devs.map(d=>d.id), [r,b]=slider(()=>mean(all),v=>setCover(all,v),'Celý dům'), [t,c]=trio(()=>same(all),v=>setCover(all,v),'Celý dům'), p=el('em'); panelSync.push(b,c,()=>p.textContent=pct(mean(all))); P.append(el('div',{class:'row dev whole'},el('span',{class:'nm'},el('b',{},'Celý dům'),el('small',{},'žaluzie, rolety, závěsy i venkovní clony')),p,r,t));}
  for(const i of order){const [f,n]=groups[i], rs=S.rooms.filter(r=>r.floor===f); if(T==='rooms'){P.append(el('h3',{},`${f} · ${n}`),el('div',{class:'grid'},...rs.map(r=>{const b=el('button',{on:{click:()=>{focus(r.id); if(phone())drawer(false);}}},el('span',{},r.label),el('small',{},`${r.area.toLocaleString('cs',{maximumFractionDigits:1})} m²`)); panelSync.push(()=>{b.classList.toggle('sel',st.focus===r.id); b.classList.toggle('lit',lightsOf(r.id).some(c=>st.light[c.id].on));}); return b;}))); continue;}
    const s=rs.map(r=>section(r.id,r.label,T)).filter(Boolean); if(s.length)P.append(el('h3',{},`${f} · ${n}`),...s);}
  if(T==='lights')P.append(el('h3',{},'Venku'),section('out','Terasa, vjezd a zahrada',T)); panelSync.forEach(f=>f());}
function drawer(o,tab){ st.drawer=o; if(tab)st.tab=tab; $('drawer').inert=!o; document.body.classList.toggle('open',o); $('open').setAttribute('aria-expanded',o); if(o){if(phone())st.card=null; panel();} ui(); if(!st.focus&&!touched)home(); poke();}
$('open').onclick=()=>drawer(!st.drawer); $('close').onclick=()=>drawer(false); $('tabs').onclick=e=>{const t=e.target.dataset?.tab; if(t){st.tab=t; panel();}};
let cardFor=null; function card(){ const C=$('card'), id=st.card; C.hidden=!id; if(id===cardFor)return; cardFor=id; cardSync=[]; C.replaceChildren(); if(!id)return; const r=ROOM[id], L=lightsOf(id), D=coversOf(id), ids=D.map(d=>d.id);
  C.append(el('div',{class:'head'},el('div',{},el('h2',{},r.label),el('small',{},`${r.floor} · ${r.area.toLocaleString('cs',{maximumFractionDigits:1})} m²`)),el('button',{'aria-label':'Přiblížit místnost',title:'Přiblížit místnost',on:{click:()=>focus(id)}},svg('<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>')),el('button',{'aria-label':'Zavřít',on:{click:()=>{st.card=null; ui();}}},svg('<path d="M6 6l12 12M18 6L6 18"/>'))));
  L.forEach(c=>{const [x,s]=lightRow(c); C.append(x); cardSync.push(s);}); if(ids.length){const [t,s]=trio(()=>same(ids),v=>setCover(ids,v),`Zastínění: ${r.label}`), p=el('em'); cardSync.push(s,()=>p.textContent=pct(mean(ids))); C.append(el('div',{class:'row dev sum'},el('span',{class:'nm'},el('b',{},'Zastínění')),p,t));}}
const tags=S.rooms.map(r=>{const b=el('button',{tabindex:-1,on:{click:()=>{st.card=st.card===r.id?null:r.id; ui();}}},el('i'),r.label); $('labels').append(b); const B=r.boxes[0]; return {r,b,p:new THREE.Vector3((B[0]+B[1])/2,r.z+(r.floor==='2NP'?.9:.7),-(B[2]+B[3])/2)};});
function placeTags(){for(const t of tags){const v=st.labels&&shown(t.r.id); t.b.style.display=v?'':'none'; if(!v)continue; tmp.copy(t.p).project(cam); t.b.style.transform=`translate(-50%,-50%) translate(${((tmp.x+1)/2*innerWidth).toFixed(1)}px,${((1-tmp.y)/2*innerHeight).toFixed(1)}px)`;}}
function ui(){ card(); syncs.forEach(f=>f()); if(st.drawer)panelSync.forEach(f=>f()); cardSync.forEach(f=>f()); for(const t of tags)t.b.classList.toggle('lit',lightsOf(t.r.id).some(c=>st.light[c.id].on)); const f=FLOORS.find(f=>f[0]===st.view); $('where').textContent=st.focus?ROOM[st.focus].label:`Pohled shora · ${f[1]}`; document.querySelector('[data-cam=labels]').setAttribute('aria-pressed',st.labels); document.body.dataset.mood=st.mood||'day';}
$('tools').onclick=e=>{const c=e.target.closest('button')?.dataset.cam; ({in:()=>zoom(.78),out:()=>zoom(1.28),left:()=>turn(-Math.PI/4,0),right:()=>turn(Math.PI/4,0),plan:()=>{goal.yaw=Math.round(goal.yaw/(Math.PI/2))*Math.PI/2; goal.pitch=LIM.p1; poke();},home:()=>{st.focus=null; touched=false; home(); ui();},labels:()=>{st.labels=!st.labels; ui(); poke();}})[c]?.();};

/* ================= state -> picture */
const ease=t=>t*t*(3-2*t), step=(o,k,t,a)=>{const d=t-o[k]; if(Math.abs(d)<.0015){if(d){o[k]=t; return true;} return false;} o[k]+=d*a; return true;};
function animate(dt){ let b=false; const A=r=>FAST||dt>5?1:1-Math.exp(-dt*r), cv=A(3.2), li=A(9), cm=A(5.5);
  for(const c of S.circuits){const l=st.light[c.id]; b=step(now.light,c.id,l.on?l.dim:0,li)||b;} for(const d of devs)b=step(now.cover,d.id,st.cover[d.id],cv)||b;
  b=step(lampGain,'v',lampGain.t,li)||b; b=step(haloGain,'v',haloGain.t,li)||b; if(fade.k<1){fade.k=FAST||dt>5?1:Math.min(1,fade.k+dt/1.1); b=true;} if(up.v!==up.t){up.v=FAST||dt>5?up.t:clamp(up.v+Math.sign(up.t-up.v)*dt/.7,0,1); b=true;} if(up.v===up.t&&up.next){up.next(); up.next=null; b=true;}
  for(const k of ['yaw','pitch','d'])b=step(pose,k,goal[k],cm)||b; for(const k of ['x','y','z'])b=step(pose.t,k,goal.t[k],cm)||b; const a=area(); for(const k in a){const d=a[k]-shift[k]; if(Math.abs(d)>.5){shift[k]+=d*cm; b=true;} else shift[k]=a[k];} return b;}
function paint(){ const U=H.U, k=ease(fade.k), w={}, day=st.mood?LOOK[st.mood]:LOOK.day;
  if(U.k.value<1||fade.k<1)U.k.value=k; fade.now=fade.ev0+(fade.ev-fade.ev0)*k; U.expo.value=2**fade.now; U.sky.value.lerpVectors(col.sky0,col.sky,k); U.back.value.lerpVectors(col.back0,col.back,k); H.scene.background=(H.scene.background||new THREE.Color()).setRGB(U.back.value.x,U.back.value.y,U.back.value.z,THREE.SRGBColorSpace);
  for(const c of S.circuits)w[c.id]=now.light[c.id]**1.6*lampGain.v*(SCENIC.includes(c.id)?1.15:DOWN.has(c.room)?(st.mood==='day'?.85:.9):1); H.lampLight(w);
  H.halo.geometry.attributes.w.needsUpdate=true; H.hi.forEach((c,i)=>{const r=CIRC[c].room, v=r==='out'||(st.view==='1pp'?false:st.view==='1np'?!UP.has(r):true); H.hw[i]=v?now.light[c]*haloGain.v*(UP.has(r)?ease(up.v):1):0;});
  for(const c in H.emit){const rgb=CIRC[c]?.color||[1,.8,.6], v=c==='kitchen_clock'?.4:now.light[c]||0; H.emit[c].forEach(({mt})=>{mt.uniforms.on.value=v; mt.uniforms.lit.value.set(...rgb.map(q=>(.45+.55*q)*(c==='exterior_garden'?5:4.2)/U.expo.value)); mt.uniforms.off.value.copy(U.sky.value).multiplyScalar(.42);});}
  H.fireOn.value=now.light.living_fire; H.flames.visible=now.light.living_fire>.02;
  const vis={}; for(const r of S.rooms){const W=wins.filter(q=>q.room===r.id); vis[r.id]=W.length?W.reduce((a,q)=>a+1-q.devs.reduce((p,d)=>p*(1-STOP[d.kind]*now.cover[d.id]),1),0)/W.length:0;} vis.stairs=.45*vis.dining; vis.hall2=.35*vis.study; H.rooms.forEach((r,i)=>H.roomShade[i]=vis[r]||0);
  for(const q of H.dyn){const id=q.d.id.replace(/_(Fabric|Rail|Slats|L|R)$/,''); H.setCover(q,now.cover[id]);}
  const LV=H.LV, e=1-ease(up.v); LV.up.gone.value=e; H.dyn.forEach(q=>{}); const g=st.view==='2np'?1:0, p=st.view==='1pp'?.35:0; ghost.a=g; ghost.b=p; return w;}
const ghost={a:0,b:0,va:0,vb:0};
let last=performance.now(), tv=0, frames=0, hold=false;
function frame(t){ requestAnimationFrame(frame); if(hold)return; const dt=Math.min(.1,(t-last)/1000); const moving=animate(dt)||need; last=t; const live=!FAST&&(now.light.living_fire>.02||now.light.living_tv>.02)&&st.view!=='1pp'&&t-tv>50; if(!moving&&!live)return; draw(t,dt); }
function draw(t,dt=9){ need=false; tv=t; H.U.time.value=t/1000%1000; paint(); const a=FAST||dt>5?1:1-Math.exp(-dt*7); for(const [k,l,s] of [['va',H.LV.mid,'a'],['vb',H.LV.mid,'b']]){const d=ghost[s]-ghost[k]; if(Math.abs(d)>.003){ghost[k]+=d*a; need=true;} else ghost[k]=ghost[s];} H.LV.mid.ghost.value=Math.max(ghost.va,ghost.vb); H.LV.low.ghost.value=ghost.va; place(); renderer.render(H.scene,cam); placeTags(); frames++; }

/* ================= start */
st.view=FLOORS.some(f=>f[0]===Q.get('view'))?Q.get('view'):'main'; st.labels=!phone()&&!Q.has('nolabels'); up.v=up.t=stateOf(st.view)==='main'?1:0; H.showView(st.view); size(); Object.assign(shift,area()); home(); pose.t.copy(goal.t); pose.yaw=goal.yaw; pose.pitch=goal.pitch; pose.d=goal.d;
await setMood(MOODS[Q.get('mood')]?Q.get('mood'):'day',true).catch(e=>stop('Některé soubory se nenačetly. Zkuste stránku obnovit.',e)); lampGain.v=lampGain.t; haloGain.v=haloGain.t; ui();
animate(9); draw(performance.now()); document.body.classList.remove('loading'); requestAnimationFrame(frame);
/* settle(): resolves when loads, fades and camera moves are finished */
const settle=async()=>{hold=true; try{for(let i=0,calm=0;i<1500;i++){await new Promise(r=>setTimeout(r,20)); if(busyMood)continue; const m=animate(9); paint(); calm=!m&&H.idle()?calm+1:0; if(calm>1){draw(performance.now()); draw(performance.now()); return true;}} return false;}finally{hold=false;}};
window.__dollhouse={ready:true,house:H,draw:()=>draw(performance.now()),state:st,rooms:S.rooms.map(r=>r.id),circuits:S.circuits.map(c=>c.id),covers:devs.map(d=>d.id),setMood,setView,setLight,setCover,setAll,setCovers:v=>setCover(devs.map(d=>d.id),v),focus,drawer,pick,settle,aim,home,frames:()=>frames,tier:TIER,info:()=>({...renderer.info.render,...renderer.info.memory}),
  screen:(x,y,z)=>{tmp.set(x,y,z).project(cam); return [(tmp.x+1)/2*innerWidth,(1-tmp.y)/2*innerHeight];},lamp:id=>CIRC[id].lamps[0],win:id=>WIN[id]?.box.getCenter(new THREE.Vector3()).toArray(),wins:wins.map(w=>w.id)};
