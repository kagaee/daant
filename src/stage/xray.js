// A real radiograph of the scene: every closed mesh adds its back depth and
// takes away its front depth, which leaves the length of material each ray
// passes through. Enamel, dentine, pulp, bone and metal have their own density.
import * as THREE from 'three'
import { NOISE, noiseU } from './noise.js'
import { live, get, set } from '../store.js'
import { found as ping } from '../sound.js'

const film = (mu, noise = 0) => new THREE.ShaderMaterial({
  uniforms: { uMu: { value: mu }, uN: { value: noise }, uMid: { value: new THREE.Vector3() }, ...noiseU },
  vertexShader: 'uniform vec3 uMid;varying float d;varying vec3 vP;void main(){vec4 m=modelViewMatrix*vec4(position,1.);d=(modelViewMatrix*vec4(uMid,1.)).z-m.z;vP=position;gl_Position=projectionMatrix*m;}',
  fragmentShader: `uniform float uMu,uN;varying float d;varying vec3 vP;${NOISE}
    void main(){float s=gl_FrontFacing?-1.:1.;float v=uMu*s*d;if(uN>0.)v+=uN*(vn(vP*1.1)*.65+vn(vP*2.3)*.35-.5);gl_FragColor=vec4(v,0.,0.,1.);}`,
  side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
})
const mid = (r, sc, c, geo, mat) => { mat.uniforms.uMid.value.copy(geo.boundingSphere.center); mat.uniformsNeedUpdate = true }

export const FINDINGS = {
  wisdom: { yaw: 34, label: 'Wisdom tooth, stuck' },
  abscess: { yaw: -12, label: 'Infected root' },
  decay: { yaw: -44, label: 'Decay' },
}

export function makeXray(jaws, { geo, places }, first, env) {
  const xs = new THREE.Scene(), up = new THREE.Group(), lo = new THREE.Group()
  up.matrixAutoUpdate = lo.matrixAutoUpdate = false; xs.add(up, lo)
  const M = { outer: film(1), core: film(-.42), pulp: film(-.55), gum: film(.21, 2.2), hole: film(-1.5), metal: film(6), gutta: film(1.6) }
  const add = (p, g, m, mat) => { const o = new THREE.Mesh(g, m); if (mat) { o.matrixAutoUpdate = false; o.matrix.copy(mat) } if (!g.boundingSphere) g.computeBoundingSphere(); o.onBeforeRender = mid; p.add(o); return o }
  const tooth = (p, n, mat) => { add(p, first.geo[n] || geo[n], M.outer, mat); add(p, geo[n + 'c'], M.core, mat); add(p, geo[n + 'p'], M.pulp, mat) }
  for (const t of jaws.teeth) tooth(t.up ? up : lo, t.n, t.base)
  add(up, geo.gumU, M.gum); add(lo, geo.gumL, M.gum)

  // what is hiding
  const mir = new THREE.Matrix4().makeScale(-1, 1, 1)
  const o8 = new THREE.Vector3().setFromMatrixPosition(places.l8.m)
  const wm = new THREE.Matrix4().makeTranslation(-o8.x + .5, o8.y - 6.5, o8.z - 1.5).multiply(new THREE.Matrix4().makeRotationX(1.22)).multiply(new THREE.Matrix4().makeTranslation(0, 2, 0))
  tooth(lo, 'l8', wm)
  const blob = (p, tooth, x, y, z, sx, sy, sz, mat) => {
    const o = add(p, new THREE.IcosahedronGeometry(1, 4), mat, new THREE.Matrix4().multiplyMatrices(tooth, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz))))
    const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const k = 1 + .14 * Math.sin(a.getX(i) * 5 + 1) * Math.cos(a.getY(i) * 4 + a.getZ(i) * 3); a.setXYZ(i, a.getX(i) * k, a.getY(i) * k, a.getZ(i) * k) }
    return o
  }
  const T = f => jaws.teeth.find(t => t.fdi === f).base
  blob(lo, T(36), .3, 3.6, 0, 2.7, 2.2, 3.6, M.hole)
  blob(up, T(22), .8, -12.6, 0, 3.7, 3.7, 4.4, film(-.75))
  blob(lo, T(46), .2, 5.2, 0, 2.6, 1.3, 2.2, M.metal); blob(up, T(16), .3, 5.4, .2, 1.7, 1.1, 2.9, M.metal)
  add(up, geo.u5p, M.gutta, T(25)) // an old root filling, nothing wrong with it

  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })
  const targets = { wisdom: { g: lo, p: new THREE.Vector3(-o8.x, o8.y - 6, o8.z + 1.5) }, decay: { g: lo, p: new THREE.Vector3(.3, 4, 0).applyMatrix4(T(36)) }, abscess: { g: up, p: new THREE.Vector3(.8, -12.8, 0).applyMatrix4(T(22)) } }
  const dwell = {}

  const hud = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000); hud.environment = env
  const lens = new THREE.Group(); hud.add(lens)
  const eye = new THREE.PerspectiveCamera(), tmpC = new THREE.Color()
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.ShaderMaterial({
    uniforms: { uX: { value: rt.texture }, uK: { value: 1 }, ...noiseU },
    vertexShader: 'varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D uX;uniform float uK;varying vec2 q;${NOISE}
      void main(){float r=length(q);
        float T=texture2D(uX,.5+.5*q*uK*(1.-.10*r*r*r)).r;
        float I=1.-exp(-max(T,0.)*.155);I=pow(I,1.5);
        vec3 c=mix(vec3(.012,.018,.035),vec3(.80,.88,.95),I);c=mix(c,vec3(1.),smoothstep(.86,1.,I));
        c+=(h31(vec3(gl_FragCoord.xy,1.))-.5)*.008; // just enough to stop banding
        c*=1.-.65*smoothstep(.82,1.,r);
        c+=vec3(.5,.6,.75)*.10*smoothstep(.55,.0,length(q-vec2(-.38,.52))*vec2(1.).x);
        gl_FragColor=vec4(c,1.);}`,
    toneMapped: false, depthTest: false,
  }))
  const steel = new THREE.MeshStandardMaterial({ color: '#dfe3ea', metalness: 1, roughness: .16 })
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.03, .062, 24, 120), steel)
  const prof = [[.05, 0], [.055, .5], [.07, .62], [.052, .7], [.05, 1.5], [.085, 1.62], [.1, 1.75], [.1, 6], [.06, 6.1], [0, 6.1]].map(p => new THREE.Vector2(...p))
  const handle = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), steel); handle.position.set(.76, -.76, 0); handle.rotation.set(.35, 0, -Math.PI * .75)
  const grip = new THREE.Group(); for (let i = 0; i < 9; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(.1, .012, 8, 28), steel); t.rotation.x = Math.PI / 2; t.position.y = 2 + i * .1; grip.add(t) }
  handle.add(grip)
  lens.add(disc, ring, handle); ring.renderOrder = 2; handle.renderOrder = 1

  const pos = new THREE.Vector2(), want = new THREE.Vector2(), w = new THREE.Vector3(); let init = false
  return {
    render(gl, v, dt, camera, W, H) {
      if (v.lens < .01) { init = false; return }
      const R = Math.min(W, H) * (live.phone ? .2 : .2) + 14, dpr = gl.getPixelRatio()
      const scr = (t, o) => { w.copy(t.p).applyMatrix4(t.g === up ? jaws.upper.matrixWorld : jaws.lower.matrixWorld).project(camera); return o.set((w.x * .5 + .5) * W, (w.y * .5 + .5) * H) }
      const cx = W * (.5 + (live.phone ? 0 : v.sx)), cy = H * (.5 + v.sy)
      if (live.lensTo && live.now < live.lensTo.until) scr(targets[live.lensTo.id], want)
      else if (live.ptrOn && !live.ptrUi) want.set(live.ptrPx.x, H - live.ptrPx.y)
      else want.set(cx + Math.sin(live.now * .5) * W * (live.phone ? .24 : .12), cy + Math.sin(live.now * .83) * H * .07)
      if (!init) { pos.copy(want); init = true }
      pos.lerp(want, 1 - Math.exp(-dt * 11))
      // found anything?
      if (v.lens > .8) for (const id in targets) {
        const s = scr(targets[id], new THREE.Vector2()), d = s.distanceTo(pos)
        live.anchors[id] = [s.x, H - s.y, d < R * .8]
        if (get().found.includes(id)) continue
        dwell[id] = d < R * .62 ? (dwell[id] || 0) + dt : 0
        if (dwell[id] > .45) { set({ found: [...get().found, id] }); ping() }
      }
      up.matrix.copy(jaws.upper.matrixWorld); lo.matrix.copy(jaws.lower.matrixWorld); up.matrixWorldNeedsUpdate = lo.matrixWorldNeedsUpdate = true
      // look through just the square of screen the lens covers
      const RR = R * 1.04, y = pos.y - (1 - v.lens) * H * .7, side = Math.min(Math.ceil(RR * 2 * Math.min(dpr, 2)), 900)
      if (rt.width !== side) rt.setSize(side, side)
      eye.copy(camera); eye.setViewOffset(W, H, -v.sx * W + pos.x - RR, v.sy * H + (H - y) - RR, RR * 2, RR * 2); eye.updateMatrixWorld()
      const cc = gl.getClearColor(tmpC), ca = gl.getClearAlpha(), tm = gl.toneMapping
      gl.setRenderTarget(rt); gl.setClearColor(0, 0); gl.clear(); gl.toneMapping = THREE.NoToneMapping; gl.render(xs, eye); gl.setRenderTarget(null); gl.setClearColor(cc, ca); gl.toneMapping = tm
      cam.left = 0; cam.right = W; cam.top = H; cam.bottom = 0; cam.updateProjectionMatrix()
      const s = R * (.2 + .8 * v.lens)
      lens.position.set(pos.x, y, 0); lens.scale.setScalar(s); ring.rotation.set((pos.y - cy) / H * .3, (pos.x - cx) / W * .4, 0)
      disc.material.uniforms.uK.value = s / RR
      const ac = gl.autoClear; gl.autoClear = false; gl.clearDepth(); gl.render(hud, cam); gl.autoClear = ac
    },
  }
}
