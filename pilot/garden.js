/* The garden around the house for the view from above: lawn slope, hedge, firs, shrubs, path, shed and orchard at the places they have in the Blender model
   (work/scripts/exterior.py), drawn light enough for a phone. Built when the view from above is first prepared; walking never draws it. */
import * as THREE from 'three';
const sm=t=>{t=Math.max(0,Math.min(1,t)); return t*t*(3-2*t);};
export const ground=(x,z)=>{const side=.30+.70*sm((x+13)/7)*(1-.62*sm((x+3.6)/4)); return Math.min(13,-.35+1.95*side*sm((-z-10)/10)+Math.max(0,-z-20.5)*.36*(1-.55*sm((-x-9)/22))+Math.max(0,-x-24)*.10);};
const rnd=s=>()=>{s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296;};

const LIGHT=`uniform vec3 skyL,sunL,sunD,spill,haze;uniform float topk;
float bx(vec3 p,vec3 lo,vec3 hi){vec3 a=(lo-p)/sunD,b=(hi-p)/sunD,mn=min(a,b),mx=max(a,b);float n=max(max(mn.x,mn.y),mn.z),f=min(min(mx.x,mx.y),mx.z);return n<f&&f>0.?0.:1.;}
vec3 light(vec3 p,vec3 n,float ao){float s=dot(sunL,vec3(1.))>.001?bx(p,vec3(-6.05,-1.,-5.7),vec3(.2,2.9,6.))*bx(p,vec3(0.,-1.,-5.7),vec3(2.6,2.9,1.7)):1.;
 vec3 l=skyL*(.62+.38*n.y)*ao+sunL*max(dot(n,sunD),0.)*mix(.35,1.,s)*mix(1.,ao,.4);
 vec3 a=vec3(-6.6,1.9,0.)-p;float d=dot(a,a);return l+spill*max(.25+.75*dot(n,a)/sqrt(d),0.)/(1.+d*.16)*step(p.x,-5.9);}
float far_(vec3 p){return smoothstep(15.,46.,length(p.xz-vec2(-4.,-3.)));}\n`;

export function buildGarden(U,COMMON){
  const group=new THREE.Group(), P=[],N=[],C=[], r=rnd(7), v3=(x,y,z)=>new THREE.Vector3(x,y,z);
  const tri=(a,b,c,n,col)=>{for(const q of [a,b,c]){P.push(q.x,q.y,q.z); N.push(n.x,n.y,n.z); C.push(...col);}};
  const quad=(a,b,c,d,n,col)=>{tri(a,b,c,n,col); tri(a,c,d,n,col);};
  const box=(x0,x1,y0,y1,z0,z1,col)=>{const c=(i,j,k)=>v3(i?x1:x0,j?y1:y0,k?z1:z0); quad(c(0,1,0),c(0,1,1),c(1,1,1),c(1,1,0),v3(0,1,0),col); quad(c(0,0,1),c(1,0,1),c(1,1,1),c(0,1,1),v3(0,0,1),col); quad(c(1,0,0),c(0,0,0),c(0,1,0),c(1,1,0),v3(0,0,-1),col); quad(c(1,0,1),c(1,0,0),c(1,1,0),c(1,1,1),v3(1,0,0),col); quad(c(0,0,0),c(0,0,1),c(0,1,1),c(0,1,0),v3(-1,0,0),col);};
  const shades=[], shadow=(x,z,rad,k)=>shades.push([x,z,rad,k]), vary=(c,k)=>c.map(v=>v*k);
  /* one tuft: a small quad lying on the outer surface; it is lit like the surface, so a crown reads as one soft body */
  const tuft=(p,n,s,col)=>{const u=v3(r()-.5,r()-.5,r()-.5).cross(n).normalize(), w=u.clone().cross(n).addScaledVector(n,.55).normalize(); u.multiplyScalar(s*.5); w.multiplyScalar(s*.8); tri(p.clone().sub(u),p.clone().add(u),p.clone().add(w),n,col);};
  const crown=(x,z,rx,h,n,s,col,y=ground(x,z)-.05,flat=.9)=>{ for(let i=0;i<n*3;i++){const a=r()*6.283, t=Math.pow(r(),.8), e=t*Math.PI/2, k=Math.pow(Math.cos(e),flat), q=.86+.2*r(); tuft(v3(x+Math.cos(a)*rx*k*q,y+h*Math.sin(e)*q,z+Math.sin(a)*rx*k*q),v3(Math.cos(a)*k,.35+Math.sin(e),Math.sin(a)*k).normalize(),s*(.45+.4*r()),vary(col,.55+.75*r()));}
    cone(x,y,z,rx*.86,h*.86,vary(col,.35),.5); shadow(x,z,rx*1.7,.55);};
  const cone=(x,y,z,rx,h,col,top=0)=>{for(let i=0;i<10;i++){const a=i*.6283,b=a+.6283,n=v3(Math.cos(a+.314),.5,Math.sin(a+.314)).normalize(); const f=(t,k,yy)=>v3(x+Math.cos(t)*rx*k,y+yy,z+Math.sin(t)*rx*k); quad(f(a,1,0),f(b,1,0),f(b,top,h),f(a,top,h),n,col); if(top)tri(f(a,top,h),f(b,top,h),v3(x,y+h*1.05,z),v3(0,1,0),col);}};
  /* fir: whorls of drooping branches */
  const fir=(x,z,H,R,col,y=ground(x,z)-.1,dens=1)=>{ cone(x,y,z,R*.62,H*.93,vary(col,.22)); const L=Math.round(H/.075); for(let i=0;i<L;i++){const t=i/L, rad=R*Math.pow(1-t,.88)+.05, m=Math.round((10+rad*34)*dens); for(let j=0;j<m;j++){const a=r()*6.283, q=rad*(.55+.5*r()), dy=-.16*q, c=Math.cos(a),s=Math.sin(a), yy=y+.12+H*(t+r()*.04), w=.022+.026*r(), len=Math.min(.42,q*.6), n=v3(c*.62,.75,s*.62).normalize();
      const a0=v3(x+c*(q-len),yy,z+s*(q-len)), a1=v3(x+c*q,yy+dy+.05,z+s*q), sd=v3(-s*w,0,c*w), md=a0.clone().lerp(a1,.55); quad(a0,md.clone().add(sd),a1,md.clone().sub(sd),n,vary(col,(.5+.6*q/rad)*(.7+.6*r())));}} shadow(x,z,R*1.5,.75); };
  const limb=(a,b,ra,rb,col)=>{const d=b.clone().sub(a).normalize(), u=v3(d.y,-d.x,.3).cross(d).normalize(), w=d.clone().cross(u); for(let i=0;i<3;i++){const e=q=>u.clone().multiplyScalar(Math.cos(q*2.094)).addScaledVector(w,Math.sin(q*2.094)), p=e(i),q=e(i+1); quad(a.clone().addScaledVector(p,ra),a.clone().addScaledVector(q,ra),b.clone().addScaledVector(q,rb),b.clone().addScaledVector(p,rb),p.clone().add(q).normalize(),col);}};
  const bare=(x,z,s)=>{const grow=(p,d,l,rad,lev)=>{const e=p.clone().addScaledVector(d,l); limb(p,e,rad,rad*.66,[.075,.06,.048]); if(lev>=5)return; const k=lev<1?4:3; for(let i=0;i<k;i++){const q=d.clone().add(v3((r()-.5)*1.7,(r()-.25)*.9,(r()-.5)*1.7)).normalize(); grow(p.clone().lerp(e,.65+.35*r()),q,l*(.62+.2*r()),rad*.6,lev+1);}}; grow(v3(x,ground(x,z)-.1,z),v3(.05,1,.03).normalize(),1.6*s,.15*s,0); shadow(x,z,2.4*s,.3);};

  /* hedge: thuja columns along the west side */
  const T=[.048,.082,.030], H=[[-13.6,9.5],[-14.95,-2.4],[-16.9,-12.6],[-17.8,-17.5]]; for(let i=0;i<3;i++){const [ax,az]=H[i],[bx,bz]=H[i+1], n=Math.floor(Math.hypot(bx-ax,bz-az)/.52); for(let k=0;k<n;k++){const x=ax+(bx-ax)*k/n, z=az+(bz-az)*k/n, y=ground(x,z)-.05, h=2.05*(.97+.08*r()); cone(x,y,z,.47,h*.96,vary(T,.42),.8);
    for(let j=0;j<520;j++){const t=Math.pow(r(),.75), a=r()*6.283, q=(.54-.06*t)*(1-.4*sm((t-.9)/.1))*(.88+.18*r()), top=t>.93; tuft(v3(x+Math.cos(a)*q,y+h*t,z+Math.sin(a)*q),v3(Math.cos(a)*(top?.3:.9),top?1:.35,Math.sin(a)*(top?.3:.9)).normalize(),.075+.05*r(),vary(T,(.55+.6*r())*(.55+.6*t)));} shadow(x,z,1.25,.32);}}
  fir(-9,-5.95,3.55,1.75,[.085,.118,.082],-.4,1.25); fir(-8.41,-5.10,1.02,1.1,[.062,.098,.066],-.12,1.2); fir(-2.15,13.2,2.2,1.15,[.075,.105,.075]);
  for(const [n,s,rx,h,col,L] of [[230,.15,.62,1.0,[.30,.25,.06],[[-3.83,-18.7,1],[1.5,-21.5,1],[-12,-21.4,.9]]],[230,.15,.52,1.6,[.17,.18,.025],[[-1.32,-17.7,1],[.6,-19.4,1.1],[-9.5,-22,1]]],[260,.13,.80,.85,[.085,.036,.030],[[-3.02,-18.35,.92],[-2.3,-17.85,1],[-6.3,-21.2,.9]]],[200,.12,.62,.6,[.11,.13,.08],[[-4.72,-20.6,1],[-5.6,-20.9,1.3],[-2.9,-20.4,.9],[-7.4,-20.9,1.1],[1.4,-20.4,1]]],[160,.20,.62,1.15,[.24,.20,.13],[[-4.45,-21.7,1.05],[-3.95,-22.4,1],[-5.3,-22.3,1.1],[-8.2,-22.6,1.2]]]])for(const [x,z,k] of L)crown(x,z,rx*k,h*k,n,s*k,col);
  { const q=rnd(31); for(let i=0;i<90;i++){const x=-24+36*q(), z=-38+15.5*q(), k=.6+.6*q(), c=[[.22,.18,.11],[.085,.04,.032],[.10,.12,.075]][Math.floor(q()*3)]; crown(x,z,.7*k,.6*k,34,.26,c);} }
  for(const [x,z,s] of [[-20,-13.6,1.12],[-22.5,-19,.75],[-27,-17.5,.7],[-19.5,-18.8,.6],[-31,-9,.75],[-33,-4,.75]])bare(x,z,s);
  for(let k=0;k<24;k++){const x=-10.6+.52*k, z=-8.75+.18*Math.sin(k*.4), y=ground(x,z); box(x,x+.45,y-.05,y+.03,z-.17,z+.17,vary([.16,.165,.17],.85+.3*r()));}
  { const x=-15.15,z=-19.8,a=1.35,b=2.6,y=.8,h=2.75,R=1.34,w=[.085,.068,.056],c=[.30,.055,.055]; box(x-a,x+a,y-1,y+h,z-b,z+b,w); for(const s of [-1,1]){tri(v3(x-a,y+h,z+s*b),v3(x+a,y+h,z+s*b),v3(x,y+h+R,z+s*b),v3(0,0,s),w); const e=x+s*(a+.3),ey=y+h-.3*R/a; quad(v3(e,ey+.08,z-b-.3),v3(e,ey+.08,z+b+.3),v3(x,y+h+R+.08,z+b+.3),v3(x,y+h+R+.08,z-b-.3),v3(s*R,a,0).normalize(),c);} shadow(x,z,4.2,.6); }
  /* plain base under the raised gallery and the stair landing: the lower floor there is not part of the model */
  const base=[.40,.38,.34]; box(-.02,2.57,-.6,1.2,-5.67,-1.21,base); box(2.62,3.78,-.6,1.2,-.98,1.56,base);
  for(const [a,b,c,d] of [[-6.02,-.08,-5.66,5.58],[-.08,.19,1.5,5.58],[-6.3,-3.45,2.48,6.22],[-.08,2.58,1.48,1.73]])box(a,b,-.6,-.035,c,d,base);

  const un={skyL:U.skyL,sunL:U.sunL,sunD:U.sunD,spill:U.spill,haze:U.haze,topk:U.topk,expo:U.expo,lutA:U.lutA,lutB:U.lutB,lutK:U.lutK};
  const END='c=mix(c,haze,far_(vP));gl_FragColor=vec4(look(c*expo),1.);', IN='if(hash(gl_FragCoord.xy)>topk*1.04)discard;';
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3)); g.setAttribute('tone',new THREE.Float32BufferAttribute(C,3));
  group.add(new THREE.Mesh(g,new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:un,vertexShader:'attribute vec3 tone;varying vec3 vP,vN,vC;void main(){vP=position;vN=normal;vC=tone;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 vP,vN,vC;${COMMON}${LIGHT}void main(){${IN}vec3 c=vC*light(vP,normalize(vN),1.);${END}}`})));

  /* lawn: fine near the house, open where the house stands */
  const S=120, xs=[], zs=[]; for(let i=0;i<=S;i++){const t=i/S*2-1, k=t*(.35+.65*t*t); xs.push(-4+62*k); zs.push(-4+62*k);} const LP=[],LI=[]; for(const z of zs)for(const x of xs)LP.push(x,ground(x,z)+.12*(1-sm((Math.max(Math.abs(x+3)-7,Math.abs(z)-6.5))/2.5)),z); for(let j=0;j<S;j++)for(let i=0;i<S;i++){const a=j*(S+1)+i; LI.push(a,a+S+1,a+1,a+1,a+S+1,a+S+2);}
  const lg=new THREE.BufferGeometry(); lg.setAttribute('position',new THREE.Float32BufferAttribute(LP,3)); lg.setIndex(LI); lg.computeVertexNormals();
  group.add(new THREE.Mesh(lg,new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:un,vertexShader:'varying vec3 vP,vN;void main(){vP=position;vN=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 vP,vN;${COMMON}${LIGHT}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
  float rc(vec2 p,vec2 lo,vec2 hi){vec2 q=max(lo-p,p-hi);return length(max(q,0.))+min(max(q.x,q.y),0.);}
  void main(){${IN}vec2 p=vP.xz;float d=min(min(rc(p,vec2(-6.05,-5.7),vec2(.16,5.6)),rc(p,vec2(-6.3,2.45),vec2(-3.45,6.22))),min(rc(p,vec2(0.,-5.7),vec2(2.57,-1.1)),rc(p,vec2(0.,-1.2),vec2(3.8,1.6))));if(d<-.06)discard;d=min(d,rc(p,vec2(-9.2,-6.2),vec2(-6.,1.2)));
  float w=max(fwidth(p.x),fwidth(p.y)),a=vn(p*.32),b=vn(p*1.3+7.),e=mix(vn(p*7.),.5,smoothstep(.05,.2,w)),f=mix(vn(p*vec2(31.,27.)),.5,smoothstep(.012,.05,w));
  vec3 c=mix(vec3(.024,.050,.013),vec3(.048,.074,.022),a*.6+b*.4)*(.55+.45*e+.45*f);c=mix(c,vec3(.085,.080,.036),.28*smoothstep(.62,.9,b*.6+e*.4));
  c*=light(vP,normalize(vN),.35+.65*smoothstep(-.1,1.7,d));${END}}`})));
  /* soft shadows under plants */
  const SP=[],SU=[]; for(const [x,z,R,k] of shades)for(const [a,b] of [[-1,-1],[-1,1],[1,1],[-1,-1],[1,1],[1,-1]]){const X=x+a*R,Z=z+b*R; SP.push(X,ground(X,Z)+.05+.12*(1-sm((Math.max(Math.abs(X+3)-7,Math.abs(Z)-6.5))/2.5)),Z); SU.push(a,b,k);}
  const sg=new THREE.BufferGeometry(); sg.setAttribute('position',new THREE.Float32BufferAttribute(SP,3)); sg.setAttribute('sh',new THREE.Float32BufferAttribute(SU,3)); const sh=new THREE.Mesh(sg,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:un,vertexShader:'attribute vec3 sh;varying vec3 vS;void main(){vS=sh;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 vS;uniform float topk;void main(){float d=1.-smoothstep(.1,1.,length(vS.xy));gl_FragColor=vec4(0.,0.,0.,d*vS.z*topk);}'})); sh.renderOrder=1; group.add(sh);
  group.children.forEach(m=>m.frustumCulled=false); return group;}
