import * as THREE from 'three'

import { NOISE, noiseU } from './noise.js'
export { NOISE }

// One small wrapper around onBeforeCompile so every material reads the same way.
export function patch(mat, { key, uniforms = {}, vHead = '', vPos = '', vNor = '', fHead = '', color = '', normal = '', rough = '', light = '', end = '', fog = '' }) {
  mat.userData.u = uniforms
  mat.customProgramCacheKey = () => key
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms, noiseU)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aAux;varying vec4 vAux;varying vec3 vP;varying vec3 vNo;\n${vHead}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nvAux=aAux;vP=position;vNo=normal;\n${vNor}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vPos}`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vAux;varying vec3 vP;varying vec3 vNo;uniform mat3 normalMatrix;\n${NOISE}\n${fHead}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${light}`)
      .replace('#include <opaque_fragment>', `${end}\n#include <opaque_fragment>`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>\n${fog}`)
  }
  return mat
}

export const shade = { value: new THREE.Color('#f4e7cf') }
export const plaqueMask = { value: null }
export const plaqueAmt = { value: 0 }
export const wet = { value: 1 }

const ENAMEL_COLOR = /* glsl */`
  float ao=vAux.r, thk=vAux.g, tt=clamp(vP.y/uH,-1.,1.1);
  float mott=fbm(vP*vec3(.55,.35,.55)+uSeed)-.5;
  vec3 body=uShade*(1.+mott*.10);
  vec3 cerv=uShade*vec3(.90,.76,.55);
  vec3 col=mix(cerv,body,smoothstep(-.06,.5,tt+mott*.25));
  float thin=smoothstep(.42,.16,thk)*smoothstep(.55,.98,tt);
  col=mix(col,vec3(.66,.70,.73)*uShade*1.02,thin*.62);
  float root=smoothstep(.03,-.03,tt);
  col=mix(col,vec3(.72,.53,.30)*(1.+mott*.3),root);
`
export function toothMaterial(H, seed) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .34, clearcoat: 1, clearcoatRoughness: .07, ior: 1.6, envMapIntensity: 1 })
  return patch(m, {
    key: 'tooth',
    uniforms: { uH: { value: H }, uSeed: { value: seed }, uShade: shade, uMask: plaqueMask, uPlaque: plaqueAmt, uHot: { value: 0 }, uHotC: { value: new THREE.Color('#2747ff') } },
    vHead: 'varying vec3 vJ;', vPos: 'vJ=(modelMatrix*vec4(position,1.)).xyz;',
    fHead: 'uniform float uH,uSeed,uPlaque,uHot;uniform vec3 uShade,uHotC;uniform sampler2D uMask;varying vec3 vJ;float gPl=0.;',
    color: `${ENAMEL_COLOR}
      if(uPlaque>.001){
        vec2 q=vec2(vJ.x/64.+.5,(vJ.y+14.)/28.);
        float m=texture2D(uMask,q).r;
        float d=smoothstep(.75,.05,tt)*.65+smoothstep(.95,.45,ao)*.75+(fbm(vP*1.1+uSeed)-.42)*1.5;
        gPl=smoothstep(.22,.62,d)*(1.-smoothstep(.25,.7,m))*uPlaque*(1.-root);
        col=mix(col,vec3(.74,.53,.13)*(.75+.5*fbm(vP*2.6)),gPl*.9);
      }
      vec3 occ=pow(vec3(mix(.16,1.,ao)),vec3(.95,1.22,1.32));
      col*=occ;
      col=mix(col,uHotC*(.35+.65*ao),uHot*.82);
      diffuseColor.rgb=col;`,
    rough: 'roughnessFactor=mix(roughnessFactor,.7,max(gPl,root*.8));',
    normal: `vec3 g=gvn(vP*vec3(.8,.55,.8)+uSeed)*.030+gvn(vP*vec3(.7,5.5,.7)+uSeed)*vec3(.0,.012,.0);
      if(uPlaque>.001)g+=gvn(vP*3.2)*gPl*.10;
      normal=normalize(normal-normalize(normalMatrix*vec3(1.,0.,0.))*g.x-normalize(normalMatrix*vec3(0.,1.,0.))*g.y-normalize(normalMatrix*vec3(0.,0.,1.))*g.z);
      {float nv=dot(normal,normalize(vViewPosition));normal=normalize(normal+normalize(vViewPosition)*max(0.,.14-nv));}
      nonPerturbedNormal=normal;`,
    light: `material.clearcoat*=1.-gPl*.85;
      float wrap=saturate(dot(normal,normalize(vec3(-.35,.55,.75)))*.5+.5);
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.80,.60)*wrap*.10*vAux.r;`,
  })
}

export const skin = { value: Array.from({ length: 14 }, () => new THREE.Matrix4()) }
export const skin0 = { value: Array.from({ length: 14 }, () => new THREE.Matrix4()) }
export function gumMaterial(sk = skin0, tint = 1) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .46, clearcoat: .85, clearcoatRoughness: .2 })
  return patch(m, {
    key: 'gum',
    uniforms: { uSk: sk },
    vHead: 'attribute vec4 aSkin;uniform mat4 uSk[14];',
    vNor: `mat4 sA=uSk[int(aSkin.x+.5)],sB=uSk[int(aSkin.y+.5)];float wA=aSkin.z/252.,wB=aSkin.w/252.;
      objectNormal=normalize(objectNormal*(1.-wA-wB)+mat3(sA)*objectNormal*wA+mat3(sB)*objectNormal*wB);`,
    vPos: 'transformed=transformed*(1.-wA-wB)+(sA*vec4(position,1.)).xyz*wA+(sB*vec4(position,1.)).xyz*wB;',
    color: `float ao=vAux.r,mg=vAux.g*16.;
      float n1=fbm(vP*.35),n2=fbm(vP*1.3+4.);
      vec3 att=vec3(.80,.335,.335),muc=vec3(.62,.115,.135),marg=vec3(.80,.27,.28);
      float up=smoothstep(4.5,10.5,mg+n1*4.-2.);
      vec3 col=mix(marg,att,smoothstep(.1,1.6,mg));
      col=mix(col,muc,up*.85);
      col*=.86+.28*n2;
      float pal=smoothstep(.35,.8,abs(vNo.y))*step(4.,mg);
      col=mix(col,vec3(.76,.33,.33)*(.9+.25*n2),pal*.75);
      float ves=abs(fbm(vec3(vP.x*.55,vP.y*.16,vP.z*.55)+n1*.8)-.47);
      col=mix(col,vec3(.46,.04,.07),line(ves,.009)*up*.30*(1.-pal));
      col*=pow(vec3(ao),vec3(1.0,1.75,1.65));
      diffuseColor.rgb=col;`,
    normal: `float st=smoothstep(.4,1.8,mg)*(1.-up*.8);
      vec3 g=gvn(vP*1.45)*.075*st+gvn(vP*.6)*.05;
      normal=normalize(normal-normalize(normalMatrix*vec3(1.,0.,0.))*g.x-normalize(normalMatrix*vec3(0.,1.,0.))*g.y-normalize(normalMatrix*vec3(0.,0.,1.))*g.z);
      {float nv=dot(normal,normalize(vViewPosition));normal=normalize(normal+normalize(vViewPosition)*max(0.,.14-nv));}
      nonPerturbedNormal=normal;`,
    light: `float wrap=saturate(dot(normal,normalize(vec3(-.3,.6,.7)))*.5+.5);
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.35,.32)*wrap*.13*vAux.r;`,
  })
}

export const time = { value: 0 }
export function tongueMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .55, clearcoat: .7, clearcoatRoughness: .28 })
  return patch(m, {
    key: 'tongue',
    uniforms: { uTime: time },
    vHead: 'uniform float uTime;',
    vPos: 'float bk=smoothstep(-66.,-12.,position.z);transformed.y+=(sin(uTime*.9+position.z*.09)*.55+sin(uTime*1.7+position.x*.2)*.18)*bk;transformed.z+=sin(uTime*.6)*.5*bk;',
    color: `float ao=vAux.r;float n=fbm(vP*.5);float rr=.82+.3*vn(vP*.8);vec4 pc=cell(vP.xz*1.9);float dome=smoothstep(.50*rr,.08,pc.r);
      vec3 col=mix(vec3(.50,.085,.11),vec3(.66,.17,.19),n);
      col=mix(col*.95,col*1.12+vec3(.02,.008,.008),dome);float big=smoothstep(.17,.09,cell(vP.xz*.23+4.).r)*smoothstep(-30.,-18.,vP.z);col=mix(col,vec3(.78,.16,.17),big*.6);
      col*=mix(1.,.55,smoothstep(2.2,.0,abs(vP.x+.4*sin(vP.z*.2)))*.5);
      diffuseColor.rgb=col*pow(vec3(ao),vec3(1.,1.6,1.5));`,
    normal: `vec4 c0=cell(vP.xz*1.9);vec3 g=-vec3(c0.g*2.-1.,0.,c0.b*2.-1.)*-.17*smoothstep(.62,.30,c0.r)*smoothstep(.02,.14,c0.r)*-1.+gvn(vP*.7)*.08;
      normal=normalize(normal-normalize(normalMatrix*vec3(1.,0.,0.))*g.x-normalize(normalMatrix*vec3(0.,1.,0.))*g.y-normalize(normalMatrix*vec3(0.,0.,1.))*g.z);
      {float nv=dot(normal,normalize(vViewPosition));normal=normalize(normal+normalize(vViewPosition)*max(0.,.14-nv));}
      nonPerturbedNormal=normal;`,
  })
}

// Studio lighting: two tall softboxes, one overhead bank and a warm floor bounce.
export function studio(renderer) {
  const s = new THREE.Scene()
  const box = (w, h, x, y, z, c, k) => { // feathered, so reflections have soft edges
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.25, h * 1.25), new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color(c).multiplyScalar(k) } }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform vec3 c;varying vec2 q;void main(){vec2 a=smoothstep(vec2(1.),vec2(.5),abs(q));gl_FragColor=vec4(c*a.x*a.y,1.);}' }))
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m)
  }
  const room = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 d;void main(){vec3 n=normalize(d);vec3 c=mix(vec3(.50,.28,.27),vec3(.62,.60,.64),smoothstep(-.6,.7,n.y));c*=mix(.35,1.,smoothstep(-.8,.6,n.z));gl_FragColor=vec4(c,1.);}',
  }))
  s.add(room)
  box(5, 11, -9, 4, 9, '#fff6ec', 7)
  box(3.2, 10, 11, 2, 7, '#f1f4ff', 4.2)
  box(12, 5, 0, 12, 3, '#ffffff', 5)
  box(9, 1.2, 0, -9, 9, '#ffd9d2', 2)
  const p = new THREE.PMREMGenerator(renderer)
  const rt = p.fromScene(s, .012)
  p.dispose()
  return rt.texture
}
