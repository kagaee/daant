// The tooth that gets cut open. Its enamel, dentine and pulp live in a 3D
// texture of distances, so the cut face, the decay, the drilling and the
// fillings are all worked out per pixel and stay sharp at any zoom.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { patch, shade } from './materials.js'
import { live } from '../store.js'

const U = () => ({
  uVol: { value: null }, uVO: { value: new THREE.Vector3() }, uVD: { value: new THREE.Vector3() }, uVH: { value: 1 },
  uCut: { value: 9 }, uDecay: { value: 0 }, uDrill: { value: 0 }, uDeep: { value: 0 }, uFill: { value: 0 }, uSeal: { value: 0 }, uCure: { value: 0 },
  uClean: { value: 0 }, uGutta: { value: 0 }, uPrep: { value: 0 }, uHollow: { value: 0 }, uHeal: { value: 0 }, uImplant: { value: 0 }, uWhole: { value: 1 }, uAny: { value: 0 },
})

const TOOTH = /* glsl */`
uniform highp sampler3D uVol;uniform vec3 uVO,uVD,uShade;uniform float uVH,uCut,uDecay,uDrill,uDeep,uFill,uSeal,uCure,uClean,uGutta,uPrep,uHollow,uHeal,uImplant,uPart,uWhole,uAny;
varying vec3 vRd;
vec3 S(vec3 p){vec3 q=((p-uVO)/uVH+.5)/uVD;return textureLod(uVol,clamp(q,.5/uVD,1.-.5/uVD),0.).xyz;}
float rbox(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float floorY(){return mix(6.2,mix(2.75,.7,uDeep),uDrill);}
float cav(vec3 p){
  if(uDrill<.002)return 9.;
  float yb=floorY(),w=mix(.4,mix(2.3,2.15,uDeep),uDrill)+(p.y-yb)*.06;
  return rbox(p-vec3(.05,(yb+12.)*.5,0.),vec3(w,(12.-yb)*.5,w*.85),min(.75,w*.9));
}
float loss(vec3 p){
  if(uDecay<1.6)return 9.;
  float R=mix(1.5,5.6,(uDecay-1.6)/2.4);
  return -3.4*smoothstep(5.0,6.6,p.y)*smoothstep(3.1,3.9,uDecay)+length((p-vec3(.5,7.1,.2))*vec3(.82,1.,.9))-R+(fbm0(p*.75)-.5)*2.7*smoothstep(1.6,3.,uDecay);
}
float fillY(){return uFill<.001?-30.:mix(floorY()-.2,9.,uFill);}
float decay(vec3 p){
  float a=clamp(uDecay,0.,1.),b=clamp(uDecay-1.,0.,1.),c=clamp(uDecay-2.,0.,1.),d=clamp(uDecay-3.,0.,1.);
  float n=(fbm(p*1.2+2.)-.5)*1.5*smoothstep(0.,1.4,uDecay);
  float e=length(vec2(length(p.xz-vec2(.05,0.)),max(0.,abs(p.y-4.75)-1.1*a)))-(.05+.62*a+.8*b+1.2*c);
  vec3 r=vec3(.1+.7*a+2.*b+.9*c+1.*d,.05+.25*a+1.0*b+.9*c+.8*d,.1+.6*a+1.6*b+.8*c+1.*d);
  float f=(length((p-vec3(.05,3.35-.45*b-.55*c,0.))/r)-1.)*min(r.x,min(r.y,r.z));
  float t=c>0.?length(vec2(length(p.xz-vec2(-.4,0.))-.0,max(0.,abs(p.y-2.)-1.8*c)))-.9*c:9.;
  return min(min(e,f),t)+n;
}
float voids(vec3 p,vec3 s){
  float v=max(min(cav(p),loss(p)),fillY()-p.y);
  if(uClean>.001){float top=mix(2.6,-15.,uClean),g=uGutta<.001?-20.:mix(-14.5,3.6,uGutta);v=min(v,max(s.z,max(top-p.y,g-p.y)));}
  if(uHollow>.5)v=min(v,s.z);
  return v;
}
bool march(inout vec3 p,vec3 rd,out vec3 n){
  float t=0.;vec3 q=p;bool hit=false;
  for(int i=0;i<30;i++){
    vec3 s=S(q);float v=voids(q,s);
    if(s.x>.05&&t>.35)return false;
    if(v>-.012&&t>.02){hit=true;break;}
    float h=clamp(-v*.75,.05,.9);q+=rd*h;t+=h;
  }
  if(!hit)return false;
  vec2 e=vec2(.16,0.);
  n=-normalize(vec3(voids(q+e.xyy,S(q+e.xyy))-voids(q-e.xyy,S(q-e.xyy)),voids(q+e.yxy,S(q+e.yxy))-voids(q-e.yxy,S(q-e.yxy)),voids(q+e.yyx,S(q+e.yyx))-voids(q-e.yyx,S(q-e.yyx)))+1e-5);
  p=q;return true;
}
float gWall=0.;
// anti-aliased step: a one pixel blend however near or far the camera is
float aa(float v){float w=max(fwidth(v)*.75,1e-4);return smoothstep(-w,w,v);}
vec3 layer(vec3 p,vec3 s,inout float rg,inout vec3 glow){
  vec2 e=vec2(.3,0.);
  vec3 g=normalize(vec3(S(p+e.xyy).y-S(p-e.xyy).y,S(p+e.yxy).y-S(p-e.yxy).y,S(p+e.yyx).y-S(p-e.yyx).y)+1e-4);
  float f=0.;for(int i=-1;i<2;i++)f+=vn((p+g*float(i)*.6)*3.1)*.3333;
  float m=fbm(p*.7);
  vec3 en=mix(vec3(1.,.945,.83),vec3(.92,.86,.745),smoothstep(-.1,-2.2,s.x)*.55+(f-.5)*.35)*(1.+(m-.5)*.05);
  vec3 de=mix(vec3(.95,.765,.47),vec3(.84,.585,.285),clamp(smoothstep(.0,-3.,s.y)*.45+(f-.5)*1.5+.25,0.,1.));
  de=mix(de,vec3(.985,.865,.63),smoothstep(-.5,.0,s.y)*.6);
  float ek=aa(s.y)*aa(p.y+.06);
  vec3 col=mix(de,en,ek);rg=mix(.5,.22,ek);
  float dk=decay(p);
  if(uDecay>.01){
    float live=1.-uDrill;
    float a=smoothstep(.45,-.35,dk)*live,core=smoothstep(-.1,-1.3,dk)*live;
    vec3 brown=mix(vec3(.96,.93,.86),vec3(.38,.165,.055),smoothstep(.35,1.,uDecay));
    col=mix(col,brown,a);col=mix(col,vec3(.07,.036,.024),core*smoothstep(.8,1.6,uDecay));
    rg=mix(rg,.75,a);
  }
  if(uDecay>1.6&&uDrill<.5)col=mix(col,vec3(.50,.335,.18)*(.8+.4*m),smoothstep(.3,-.02,loss(p))*.8);
  if(uHollow<.5){
    float pk=1.-aa(s.z+.14*gWall);
    vec3 q=vec3(p.x*.85,p.y*.24,p.z*.85)+3.;
    float v=abs(vn(q)+.35*vn(q*2.1+5.)-.675);
    vec3 pu=mix(vec3(.80,.085,.10),vec3(.58,.03,.055),smoothstep(.0,-1.3,s.z)*.6+(m-.5)*.5);
    pu=mix(pu,vec3(.97,.60,.30),line(v,.020)*.85);
    pu=mix(pu,vec3(.95,.04,.03),smoothstep(1.8,2.6,uDecay)*(1.-smoothstep(3.,3.6,uDecay))*.6);
    pu=mix(pu,vec3(.10,.036,.03),smoothstep(3.05,3.8,uDecay)*smoothstep(-15.,3.,p.y+8.));
    if(uClean>.001)pu=mix(vec3(.95,.42,.28)*(.94+.12*m),vec3(.95,.89,.78),smoothstep(.2,.35,p.y));
    col=mix(col,pu,pk);rg=mix(rg,.35,pk);
  }
  if(uFill>.001){
    float rp=min(cav(p),loss(p)),fk=1.-aa(rp-.03);
    vec3 cp=mix(vec3(.66,.545,.41),vec3(.97,.91,.80),smoothstep(.0,-.12,rp));
    col=mix(col,cp,fk);rg=mix(rg,.25,fk);
    glow+=vec3(.03,.16,1.)*uCure*.9*fk;
  }
  return col;
}
`
const vHead = 'varying vec3 vRd;'
const vPos = 'vRd=position-(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;'
const setN = v => `normal=normalize(normalMatrix*(${v}));`
const FINISH = 'nonPerturbedNormal=normal;'

function solid(u, part) { // enamel shell (0) or dentine core (1), seen from outside
  const m = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .3, clearcoat: 1, clearcoatRoughness: .06, ior: 1.6 })
  return patch(m, {
    key: 'solid' + part, uniforms: { ...u, uPart: { value: part }, uShade: shade }, vHead, vPos,
    fHead: TOOTH + 'vec3 gN;float gR=.3,gC=1.;vec3 gGlow=vec3(0.);bool gIn=false;',
    color: `
      vec3 p=vP;gN=vNo;
      if(p.z>uCut)discard;
      ${part === 0 ? 'if(uPrep>.001&&p.y>mix(8.6,-.4,uPrep))discard;' : ''}
      vec3 s=S(p);float ao=vAux.r,dim=1.;
      if(uAny>.5&&voids(p,s)<-.015){vec3 o=p;if(!march(p,normalize(vRd),gN))discard;gIn=true;s=S(p);if(uDecay>1.6&&uDrill<.5)gN=normalize(gN-gvn(p*1.5)*.30-gvn(p*3.4+2.)*.16);dim=mix(.32,1.,exp(-.22*distance(o,p)));}
      float rIn=.3;vec3 gl=vec3(0.),inCol=vec3(0.);if(uAny>.5)inCol=layer(p,gIn?s:s-vec3(.05,0.,0.),rIn,gl);
      float mott=fbm(vP*vec3(.55,.35,.55))-.5;vec3 col;
      ${part === 0 ? `float tt=vP.y/7.7;col=mix(uShade*vec3(.92,.80,.60),uShade,smoothstep(-.02,.45,tt+mott*.3))*(1.+mott*.1);`
      : 'col=mix(vec3(.90,.69,.40),vec3(.82,.58,.31),fbm(vP*.8))*(1.+mott*.15);gR=.55;gC=.3;'}
      float dk=decay(vP);
      if(uDecay>.01){float a=smoothstep(.4,-.3,dk)*(1.-uDrill);
        col=mix(col,mix(vec3(1.),vec3(.23,.09,.03),smoothstep(.3,1.,uDecay)),a*.95);gR=mix(gR,.75,a);}
      if(uSeal>.001){float q=smoothstep(3.6,2.4,length(vP.xz*vec2(.85,1.)))*smoothstep(.62,.38,ao)*step(4.,vP.y);col=mix(col,vec3(.98,.95,.93),q*uSeal);gGlow+=vec3(.03,.16,1.)*uCure*q*.5;}
      if(uFill>.001){float k=1.-aa(min(cav(vP),loss(vP)));col=mix(col,inCol,k);gGlow+=gl*k;}
      col*=pow(vec3(ao),vec3(.9,1.15,1.25));
      if(gIn){col=inCol*dim;gR=max(rIn,.45);gC=.25;gGlow=gl;}
      diffuseColor.rgb=col;`,
    rough: 'roughnessFactor=gR;',
    normal: `{vec3 g=gvn(vP*vec3(.8,.55,.8))*.03+gvn(vP*vec3(.7,5.,.7))*vec3(0.,.012,0.);${setN('gN-(gIn?vec3(0.):g)')}}
      {float nv=dot(normal,normalize(vViewPosition));normal=normalize(normal+normalize(vViewPosition)*max(0.,.12-nv));}${FINISH}`,
    light: `material.clearcoat*=gC;reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.8,.6)*.06*vAux.r;`,
    end: 'outgoingLight+=gGlow;',
  })
}

function face(u, part) { // the flat cut: enamel alone (0), the whole tooth or its dentine (1), ceramic crown (2)
  const m = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .3, clearcoat: .6, clearcoatRoughness: .14, alphaToCoverage: true })
  return patch(m, {
    key: 'face' + part, uniforms: { ...u, uPart: { value: part }, uShade: shade }, vHead, vPos: vPos + `vP=vec3(position.xy,uCutV);transformed.z=uCutV+${part === 2 ? '.10' : '.07'};vRd=vP-(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;`,
    fHead: TOOTH + 'vec3 gN;float gR=.3,gC=1.,gA=1.;vec3 gGlow=vec3(0.);float gIn=0.;',
    color: `
      vec3 p=vP;gN=vec3(0.,0.,1.);vec3 s=S(p);vec3 col;
      float shell=(1.-aa(s.x-.035))*aa(s.y)*aa(p.y+.06);
      ${part === 2 ? 'gA=shell;if(gA<.004)discard;col=vec3(.94,.92,.89);gR=.18;' : `
      float gone=uPrep>.001?aa(p.y-mix(8.6,-.4,uPrep)):0.;
      ${part === 0 ? 'gA=shell*(1.-gone);' : 'gA=(1.-aa(s.x-.035))*(uWhole>.5?1.-aa(s.y-.07)*aa(p.y+.01)*gone:max(1.-aa(s.y),1.-aa(p.y+.06)));'}
      ${part === 1 ? `float sl=uSeal>.001?aa(s.x-.03)*(1.-aa(s.x-1.15))*(1.-aa(abs(p.x)-2.7*uSeal))*aa(p.y-3.)*(1.-aa(p.y-5.75-.12*cos(p.x*2.))):0.;gA=max(gA,sl);` : ''}
      if(gA<.004)discard;
      col=layer(p,s,gR,gGlow);
      if(uAny>.5){
        float v=voids(p,s),hol=1.-aa(v),dim=1.;vec3 q=p,sq=s,hn=gN;
        if(hol>.003){if(!march(q,normalize(vRd),hn)){if(hol>.5)discard;hol=0.;q=p;hn=gN;}else{sq=S(q);dim=mix(.22,1.,exp(-.30*distance(p,q)));}}
        if(uDecay>1.6&&uDrill<.5)hn=normalize(hn-(gvn(q*1.5)*.30+gvn(q*3.4+2.)*.16)*hol);
        gIn=hol;gN=normalize(mix(gN,hn,hol));
        float r2=.3;vec3 g2=vec3(0.);gWall=1.;vec3 holC=layer(q,sq,r2,g2)*dim;
        col=mix(col,holC,hol);gR=mix(gR,max(r2,.45),hol);gGlow=mix(gGlow,g2,hol);gC=mix(1.,.25,hol);
      }
      ${part === 1 ? 'col=mix(col,vec3(.97,.94,.92),sl);gR=mix(gR,.12,sl);gGlow+=vec3(.03,.16,1.)*uCure*.7*sl;' : ''}`}
      diffuseColor.rgb=col;`,
    rough: 'roughnessFactor=gR;',
    normal: `{vec3 n=gN;{vec2 e=vec2(.16,0.);vec3 so=S(vP);float k=1.-gIn;
        vec2 g=vec2(S(vP+e.xyy).x-S(vP-e.xyy).x,S(vP+e.yxy).x-S(vP-e.yxy).x);
        n.xy+=normalize(g+1e-5)*smoothstep(-.30,-.10,so.x)*(1.-smoothstep(-.10,.0,so.x))*.22*k;
        vec2 h=vec2(S(vP+e.xyy).z-S(vP-e.xyy).z,S(vP+e.yxy).z-S(vP-e.yxy).z);
        n.xy+=normalize(h+1e-5)*smoothstep(-.5,-.05,so.z)*(1.-smoothstep(-.05,.05,so.z))*.45*k*(1.-uHollow);
        n+=gvn(vP*1.6)*.022;}
        ${setN('n')}}${FINISH}`,
    light: 'material.clearcoat*=gC;',
    end: 'outgoingLight+=gGlow;',
    fog: 'gl_FragColor.a=gA;',
  })
}

function boneMaterial(u) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .6, clearcoat: .5, clearcoatRoughness: .3 })
  return patch(m, {
    key: 'bone', uniforms: { ...u, uPart: { value: 3 }, uShade: shade }, vHead, vPos,
    fHead: TOOTH + 'float gH=0.;float gR=.6;float gum(float x){return -.55+1.15*exp(-pow((abs(x)-5.1)/1.7,2.));}\nfloat marrow(vec3 p){vec3 w=gvn(p*.55)*.42+gvn(p*1.5+3.)*.16;float f=cell(vec2(p.x*.80+p.z*.5,p.y*.66)+w.xy).a;float t=mix(.10,.26,vn(p*.45+9.));t=mix(t,.62,smoothstep(3.9,3.0,-.55-p.y)+smoothstep(12.,17.5,-p.y)*.55);float a=max(fwidth(f),.05);return 1.-smoothstep(t-a,t+a,f);}',
    color: `
      vec3 p=vP;float front=step(-.05,p.z);vec3 s=S(vec3(p.xy,min(p.z,0.)));
      float th=s.x+uHeal*7.,gy=gum(p.x),depth=gy-p.y;
      float h=marrow(p);
      vec3 bone=mix(vec3(.62,.215,.155),vec3(.955,.825,.64),h);
      float cort=max(smoothstep(4.3,3.2,depth),smoothstep(-17.6,-18.6,p.y));
      cort=max(cort,smoothstep(14.4,15.2,abs(p.x)));
      bone=mix(bone,vec3(.96,.865,.71)*(.97+.05*vn(p*1.5)),cort);gH=(1.-cort)*h;
      if(front>.5)bone=mix(bone,vec3(.96,.88,.74),smoothstep(1.,.55,th)*(1.-uHeal));
      vec3 gm=mix(vec3(.86,.33,.35),vec3(.72,.16,.20),smoothstep(.2,2.2,depth))*(.9+.2*fbm(p*2.));
      gm=mix(gm,vec3(.78,.03,.06),smoothstep(1.7,3.4,uDecay)*(1.-uHeal)*smoothstep(9.,4.,abs(p.x))*.75);
      gm=mix(gm,vec3(.95,.60,.58),smoothstep(.38,.2,depth)*front);
      float g=1.-aa(depth-2.65);
      vec3 col=mix(bone,gm,g);gR=mix(.62,.38,g);gH*=1.-g;
      if(front>.5){
        float lig=smoothstep(.34,.26,th)*(1.-uHeal);
        col=mix(col,vec3(.82,.33,.31),lig*step(depth,14.5));
        float hk=1.-aa(th);col=mix(col,vec3(.27,.025,.035)*(.55+.6*smoothstep(0.,-2.5,th))*(.8+.4*fbm(p*.9)),hk);gR=mix(gR,.35,hk);
        float ab=smoothstep(2.9,4.,uDecay)*(1.-uHeal);
        if(ab>.03){
          float r=min(length((p-vec3(-3.9,-13.2,0.))*vec3(1.,.9,1.)),length((p-vec3(4.1,-12.4,0.))*vec3(1.,.9,1.))+.5)+(fbm(p*1.2)-.5)*1.5;
          float R=3.9*ab;
          vec3 ap=mix(vec3(.86,.70,.30),vec3(.50,.03,.03),smoothstep(R*.45,R*.8,r));
          if(th>0.)col=mix(col,ap,smoothstep(R+.25,R-.25,r));
        }
        if(uImplant>.001){float w=2.25-smoothstep(-4.,-12.,p.y)*.65,bot=mix(3.,-11.9,uImplant);
          float ih=max(abs(p.x)-w,bot-p.y);col=mix(col,vec3(.20,.05,.04),smoothstep(.12,-.05,ih));}
      }else col*=.92;
      diffuseColor.rgb=col;`,
    rough: 'roughnessFactor=gR;',
    normal: `{vec3 n=vNo;if(vP.z>-.05){vec2 ee=vec2(.1,0.);float c=marrow(vP);vec2 sl=vec2(marrow(vP+ee.xyy)-c,marrow(vP+ee.yxy)-c);float in1=smoothstep(2.7,3.4,gum(vP.x)-vP.y)*smoothstep(.3,.7,S(vP).x+uHeal*7.);n.xy-=clamp(sl*1.1,-.6,.6)*in1;}
      else if(vNo.y>.3){vec2 e=vec2(.05,0.);n=normalize(vec3(-(gum(vP.x+e.x)-gum(vP.x-e.x))/.1,1.,0.));}
      n+=gvn(vP*1.1)*.05;${setN('n')}}${FINISH}`,
  })
}

const metal = (c, r = .22) => new THREE.MeshStandardMaterial({ color: c, metalness: 1, roughness: r })

// softens the corners of a turned profile
const round = (pts, n = 3) => { for (; n--;) { const o = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = pts[i], [c, d] = pts[i + 1]; if (i) o.push([a * .75 + c * .25, b * .75 + d * .25]); if (i < pts.length - 2) o.push([a * .25 + c * .75, b * .25 + d * .75]) } o.push(pts[pts.length - 1]); pts = o } return pts.map(p => new THREE.Vector2(...p)) }

function screwGeometry() {
  const nu = 72, nv = 260, L = 11, turns = 9.5, P = [], N = [], I = []
  const rad = (y, a) => { // y from 0 (top) to L (tip)
    const core = 1.75 - .55 * Math.pow(y / L, 1.6) - Math.max(0, y - L + .9) ** 2 * 1.3
    const ph = ((y / L * turns - a / (Math.PI * 2)) % 1 + 1) % 1
    const crest = Math.max(0, 1 - Math.abs(ph - .5) / .34)
    const on = Math.min(1, Math.max(0, (y - 1.1) / .8)) * Math.min(1, (L - y) / .7)
    return Math.max(core + .52 * Math.pow(crest, .8) * on, .02)
  }
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const y = j / nv * L, a = i / nu * Math.PI * 2, r = rad(y, a)
    P.push(Math.cos(a) * r, -y, Math.sin(a) * r)
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; I.push(a, a + 1, b, a + 1, b + 1, b) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals()
  const n = g.attributes.normal
  for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu, v = new THREE.Vector3().fromBufferAttribute(n, a).add(new THREE.Vector3().fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z) }
  const cap = new THREE.CircleGeometry(1.75, 48); cap.rotateX(-Math.PI / 2); cap.deleteAttribute('uv')
  return mergeGeometries([g, cap])
}

function makeFile(color, x0, x1) {
  const g = new THREE.Group(), pts = []
  const L = 16, seg = 240, P = [], I = []
  for (let j = 0; j <= seg; j++) { // square wire, twisted and tapered
    const y = j / seg * L, r = .10 + .26 * y / L, tw = y * 3.1
    for (let i = 0; i < 4; i++) { const a = tw + i * Math.PI / 2; P.push(Math.cos(a) * r, y, Math.sin(a) * r) }
  }
  for (let j = 0; j < seg; j++) for (let i = 0; i < 4; i++) { const a = j * 4 + i, b = j * 4 + (i + 1) % 4; I.push(a, a + 4, b, b, a + 4, b + 4) }
  let w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); w.setIndex(I); w = w.toNonIndexed(); w.computeVertexNormals()
  const wire = new THREE.Mesh(w, metal('#dfe3ea', .25))
  for (const [r, y] of [[0, 0], [1.0, 0], [1.25, .4], [1.25, 1.2], [.95, 1.7], [.95, 2.4], [1.25, 2.9], [1.25, 3.7], [.95, 4.2], [.95, 4.8], [1.2, 5.3], [1.1, 6.4], [0, 6.6]]) pts.push([r, y])
  const h = new THREE.Mesh(new THREE.LatheGeometry(round(pts), 32), new THREE.MeshPhysicalMaterial({ color, roughness: .35, clearcoat: .6 }))
  h.position.y = L
  const spin = new THREE.Group(); spin.add(wire, h); g.add(spin); g.rotation.z = Math.atan2(x1 - x0, 14)
  g.userData = { x0, x1, spin }
  return g
}

function makeHandpiece() {
  const g = new THREE.Group(), chrome = metal('#e9ecf2', .14), dark = metal('#8f98a8', .3)
  const lathe = (pts, m) => new THREE.Mesh(new THREE.LatheGeometry(round(pts), 48), m)
  const bur = lathe([[0, 0], [.55, .15], [.8, .6], [.62, 1.5], [.3, 1.9], [.3, 5.5]], metal('#f4d58a', .35))
  const head = lathe([[.3, 5.2], [1.3, 5.3], [2.3, 5.9], [2.5, 6.6], [2.5, 9.6], [2.2, 10.4], [1.4, 10.8], [0, 10.9]], chrome)
  const c = new THREE.CatmullRomCurve3([[1.5, 8.2, 0], [7, 8.6, -1], [15, 11.5, -4], [30, 19, -11], [52, 31, -22]].map(p => new THREE.Vector3(...p)))
  const tube = new THREE.TubeGeometry(c, 60, 1, 28), pos = tube.attributes.position, v = new THREE.Vector3()
  for (let i = 0; i <= 60; i++) { const o = c.getPointAt(i / 60), r = 1.45 + 1.7 * Math.min(1, i / 24); for (let j = 0; j <= 28; j++) { const k = i * 29 + j; v.fromBufferAttribute(pos, k).sub(o).multiplyScalar(r).add(o); pos.setXYZ(k, v.x, v.y, v.z) } }
  const neck = new THREE.Mesh(tube, chrome)
  g.add(bur, head, neck)
  for (const t of [.3, .33, .36]) { const r = new THREE.Mesh(new THREE.TorusGeometry(3.05, .22, 10, 40), dark); r.position.copy(c.getPointAt(t)); r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), c.getTangentAt(t)); g.add(r) }
  g.userData.bur = bur
  return g
}

function makeLamp() {
  const g = new THREE.Group()
  const lathe = (pts, m) => new THREE.Mesh(new THREE.LatheGeometry(round(pts), 48), m)
  const tip = lathe([[0, 0], [1.7, 0], [1.9, .5], [1.9, 1.6]], new THREE.MeshBasicMaterial({ color: new THREE.Color(.35, .6, 3) }))
  const body = lathe([[1.9, 1.5], [2.3, 1.8], [2.5, 5], [3.1, 8], [3.2, 30], [2.6, 32], [0, 32]], new THREE.MeshPhysicalMaterial({ color: '#f7f7fb', roughness: .3, clearcoat: 1 }))
  const light = new THREE.PointLight('#2f55ff', 0, 40, 1.4); light.position.y = -1.2
  g.add(tip, body, light); g.userData = { light, tip }
  return g
}

export function makeMolar({ geo, vol, places }) {
  const root = new THREE.Group(), body = new THREE.Group(), u = U()
  root.add(body)
  u.uVol.value = vol.tex; u.uVO.value.fromArray(vol.o); u.uVD.value.fromArray(vol.dim); u.uVH.value = vol.h
  const pu = U(); Object.assign(pu, { uVol: u.uVol, uVO: u.uVO, uVD: u.uVD, uVH: u.uVH, uCut: u.uCut }) // untouched copy for the ceramic crown
  const mk = (g, m, parent) => { const o = new THREE.Mesh(g, m); parent.add(o); return o }
  const E = new THREE.Group(), D = new THREE.Group(); body.add(E, D)
  mk(geo.Henamel, solid(u, 0), E); mk(geo.Hcore, solid(u, 1), D)
  const quad = new THREE.PlaneGeometry(16, 26); quad.translate(0, -2.6, 0)
  quad.setAttribute('aAux', new THREE.Float32BufferAttribute(new Float32Array(16).fill(1), 4))
  const mkFace = (part, parent, uu) => {
    const m = face(uu, part), ob = m.onBeforeCompile
    m.onBeforeCompile = s => { ob(s); s.vertexShader = s.vertexShader.replace('varying vec3 vRd;', 'varying vec3 vRd;uniform float uCut;\n#define uCutV uCut') }
    const f = mk(quad, m, parent); f.frustumCulled = false; return f
  }
  const fE = mkFace(0, E, u), fD = mkFace(1, D, u)
  const pulp = mk(geo.Hpulp, patch(new THREE.MeshPhysicalMaterial({ roughness: .35, clearcoat: 1, clearcoatRoughness: .15 }), {
    key: 'pulp3d',
    color: `vec3 q=vec3(vP.x*.85,vP.y*.24,vP.z*.85)+3.;float v=abs(vn(q)+.35*vn(q*2.1+5.)-.675);vec3 c=mix(vec3(.80,.075,.09),vec3(.56,.025,.05),fbm(vP*.8));
      c=mix(c,vec3(.98,.62,.30),line(v,.020)*.85);diffuseColor.rgb=c*mix(.5,1.,vAux.r);`,
    normal: `{vec3 g=gvn(vP*1.2)*.07;normal=normalize(normalMatrix*(vNo-g));}nonPerturbedNormal=normal;`,
  }), body)

  // ceramic crown: same shell, new material
  const crown = new THREE.Group(); body.add(crown)
  const ceramic = patch(new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .16, clearcoat: 1, clearcoatRoughness: .04 }), {
    key: 'ceramic', uniforms: { uCut: { value: 99 } }, fHead: 'uniform float uCut;',
    color: 'if(vP.z>uCut)discard;diffuseColor.rgb=mix(vec3(.90,.84,.74),vec3(.95,.93,.89),smoothstep(0.,3.5,vP.y))*pow(vec3(vAux.r),vec3(.8,.95,1.));',
    normal: '{float nv=dot(normal,normalize(vViewPosition));normal=normalize(normal+normalize(vViewPosition)*max(0.,.16-nv));}nonPerturbedNormal=normal;',
  })
  mk(geo.Henamel, ceramic, crown)
  const fC = mkFace(2, crown, pu)

  // jaw section
  const sh = new THREE.Shape(), gy = x => -.55 + 1.15 * Math.exp(-(((Math.abs(x) - 5.1) / 1.7) ** 2))
  const X = 16, B = -19.5, R = 3.2
  sh.moveTo(-X, gy(X) - 1.2); sh.quadraticCurveTo(-X, gy(X), -X + 1.2, gy(X))
  for (let x = -X + 1.4; x <= X - 1.4; x += .3) sh.lineTo(x, gy(x))
  sh.lineTo(X - 1.2, gy(X)); sh.quadraticCurveTo(X, gy(X), X, gy(X) - 1.2); sh.lineTo(X, B + R); sh.quadraticCurveTo(X, B, X - R, B); sh.lineTo(-X + R, B); sh.quadraticCurveTo(-X, B, -X, B + R)
  const block = new THREE.ExtrudeGeometry(sh, { depth: 11, bevelEnabled: false, curveSegments: 10 }); block.translate(0, 0, -11.04); block.deleteAttribute('uv')
  block.setAttribute('aAux', new THREE.Float32BufferAttribute(new Float32Array(block.attributes.position.count * 4).fill(1), 4))
  const socket = mk(block, boneMaterial(u), root)

  const screw = new THREE.Group(); root.add(screw)
  mk(screwGeometry(), metal('#c9ced8', .3), screw)
  const post = mk(new THREE.LatheGeometry(round([[0, 4.1], [1.5, 4.0], [1.85, 3.5], [2.3, 1.6], [2.6, .6], [2.1, -.2], [1.75, -.9], [0, -.9]].reverse()), 48), metal('#e4c98c', .24), root)
  const files = [makeFile('#e23b3b', -2.6, -3.6), makeFile('#2747ff', 2.6, 3.7)]; files.forEach(f => root.add(f))
  const hp = makeHandpiece(), lamp = makeLamp(); root.add(hp, lamp)

  const from = new THREE.Matrix4().copy(places.l6.m), tmpM = new THREE.Matrix4()
  const p0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), s0 = new THREE.Vector3(), p1 = new THREE.Vector3(), q1 = new THREE.Quaternion(), eu = new THREE.Euler()
  const one = new THREE.Vector3(1, 1, 1), HOLD = new THREE.Vector3(0, 0, 60)
  root.userData.stage = true

  function update(v, dt, jawLower) {
    root.visible = v.lift > .002 && v.up < .985
    if (!root.visible) { lamp.userData.light.intensity = 0; return }
    const t = v.lift
    tmpM.copy(jawLower).multiply(from).decompose(p0, q0, s0)
    p1.copy(HOLD); p1.y += -v.up * -46 + Math.sin(t * Math.PI) * 6
    eu.set((v.rx + live.par.y * 5) * Math.PI / 180, (v.ry + live.par.x * 9) * Math.PI / 180, 0); q1.setFromEuler(eu)
    root.position.lerpVectors(p0, p1, t); root.quaternion.slerpQuaternions(q0, q1, t); root.scale.copy(one)

    u.uCut.value = v.cut > 7.2 ? 99 : v.cut
    for (const [k, n] of [['uDecay', 'decay'], ['uDrill', 'drill'], ['uDeep', 'deep'], ['uFill', 'fill'], ['uSeal', 'seal'], ['uCure', 'cure'], ['uClean', 'clean'], ['uGutta', 'gutta'], ['uPrep', 'prep'], ['uHeal', 'heal'], ['uImplant', 'implant']]) u[k].value = v[n]
    u.uAny.value = v.drill > .002 || v.decay > 1.6 || v.clean > .001 || v.burst > .01 || v.fill > .001 ? 1 : 0
    const cutting = u.uCut.value < 50
    const b = v.burst
    u.uWhole.value = b > .01 ? 0 : 1; fE.visible = cutting && b > .01; fD.visible = cutting
    u.uHollow.value = b > .01 ? 1 : 0
    E.position.set(0, b * 5.4, 0); D.position.set(0, -b * 2.2, 0)
    E.visible = v.prep < .995
    pulp.visible = b > .01
    pulp.position.set(b * 11, -b * 1.6, b * 3); pulp.rotation.y = b * (live.now * .5 % (Math.PI * 2)) * 0 + b * .4
    body.position.set(0, v.out * v.out * 44, .05); body.rotation.z = Math.sin(v.out * 9) * .05 * (1 - v.out); body.visible = v.out < .97 || v.cap > .001
    E.visible &&= v.out < .97; D.visible = v.out < .97; if (v.out >= .97) { fE.visible = fD.visible = false }
    // crown for the root canal, or for the implant
    const c = Math.max(v.crown, v.cap)
    crown.visible = c > .002
    ceramic.userData.u.uCut.value = v.cap > .001 ? 99 : u.uCut.value; fC.visible = cutting && v.cap < .001
    if (v.cap > .001) { body.position.set(0, 0, .05); body.rotation.z = 0 }
    crown.position.y = (1 - c) * (1 - c) * 20 + .05
    socket.visible = v.socket > .002; socket.position.y = -(1 - v.socket) * 34
    screw.visible = v.implant > .001; screw.position.y = -.6 + (1 - v.implant) * 24; screw.rotation.y = -(1 - v.implant) * 24 / (11 / 9.5) * Math.PI * 2 * -1
    post.visible = v.post > .002; post.position.y = (1 - v.post) * 18
    for (const f of files) { f.visible = v.file > .002 && v.file <= 1; const k = v.file; { const y = 15 - 27 * k; f.position.set(f.userData.x1 + (f.userData.x0 - f.userData.x1) * (y + 12) / 14, y, .35); f.userData.spin.rotation.y = live.now * (k > .15 && k < .99 ? 5 : .7) } }
    const yb = 6.2 + (2.75 + (.7 - 2.75) * v.deep - 6.2) * v.drill
    hp.visible = v.bur > .002; hp.position.set(.05 + (1 - v.bur) * 20 + (v.drill > .02 && v.drill < .98 ? Math.sin(live.now * 5) * .8 * v.drill : 0), yb + (1 - v.bur) * 34, 0); hp.userData.bur.rotation.y = live.now * 40
    lamp.visible = v.cure > .002; lamp.position.set(-3 - (1 - v.cure) * 26, 10.5 + (1 - v.cure) * 26, 3); lamp.rotation.set(.25, 0, .42)
    lamp.userData.light.intensity = 130 * Math.max(0, v.cure * 1.4 - .4)
  }
  return { object: root, update, parts: { E, D, pulp } }
}
