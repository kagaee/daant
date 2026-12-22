import * as THREE from 'three'
import { toothMaterial, gumMaterial, tongueMaterial, skin, skin0, patch, plaqueMask } from './materials.js'
import { live, get, set } from '../store.js'

const D = Math.PI / 180, HINGE = new THREE.Vector3(0, 10, -72)
// Where each tooth starts before the aligners: sideways, up/down, forward (mm), turn, lean (degrees).
const CROOK = {
  u: { R: [[.5, .2, 1.3, 17, -5], [-.4, -.4, -1.0, -20, 6], [.2, 1.2, 1.2, 12, 5], [0, 0, -.9, -16, 0], [.2, 0, .7, 10, 0], [0, 0, 0, 4, 0], [0, 0, 0, 0, 0]],
       L: [[.3, 0, -.5, -15, 6], [.3, .3, 1.5, 26, -5], [-.2, .9, .9, -14, -6], [0, 0, .7, 14, 0], [0, 0, -.8, -11, 0], [0, 0, 0, -3, 0], [0, 0, 0, 0, 0]] },
  l: { R: [[.2, .4, 1.2, 22, 5], [.2, -.5, -1.5, -20, -6], [0, .6, 1.3, 18, 5], [0, 0, -.8, -14, 0], [0, 0, .6, 9, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]],
       L: [[.2, -.3, -1.3, -20, -6], [.2, .5, 1.4, 23, 6], [0, 0, -.8, -16, -5], [0, 0, .9, 15, 0], [0, 0, -.5, -8, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]] },
}

function trayMaterial(H) { // clear plastic: a rim, a sheen and nothing else, so it costs next to nothing
  return new THREE.ShaderMaterial({
    uniforms: { uH: { value: H }, uA: trayA }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 n,e;varying float y;void main(){vec4 m=modelViewMatrix*vec4(position+normal*.32,1.);n=normalMatrix*normal;e=-m.xyz;y=position.y;gl_Position=projectionMatrix*m;}',
    fragmentShader: `uniform float uH,uA;varying vec3 n,e;varying float y;void main(){if(y<uH*.10)discard;vec3 N=normalize(n),E=normalize(e);
      float fr=pow(1.-clamp(dot(N,E),0.,1.),2.2),rim=smoothstep(uH*.26,uH*.12,y),sp=pow(max(dot(N,normalize(E+normalize(vec3(-.5,.55,.8)))),0.),60.)+.6*pow(max(dot(N,normalize(E+normalize(vec3(.7,.3,.7)))),0.),90.);
      gl_FragColor=vec4(mix(vec3(.80,.97,.95),vec3(1.),min(sp,1.)),clamp(uA*(.08+.62*fr+.42*rim+.85*sp),0.,1.));}`,
  })
}
const trayA = { value: 0 }

export function makeJaws({ geo, places }) {
  const root = new THREE.Group(), upper = new THREE.Group(), pivot = new THREE.Group(), lower = new THREE.Group()
  pivot.position.copy(HINGE); lower.position.copy(HINGE).negate(); pivot.add(lower)
  const upWrap = new THREE.Group(), loWrap = new THREE.Group()
  upWrap.add(upper); loWrap.add(pivot); root.add(upWrap, loWrap)
  const teeth = [], mirror = new THREE.Matrix4().makeScale(-1, 1, 1)
  for (const up of [true, false]) for (const left of [false, true]) for (let i = 0; i < 7; i++) {
    const n = (up ? 'u' : 'l') + (i + 1), pl = places[n]
    const base = left ? pl.m.clone() : mirror.clone().multiply(pl.m)
    const mesh = new THREE.Mesh(geo[n], toothMaterial(pl.H, i * 7.3 + (left ? 3.1 : 0) + (up ? 0 : 11)))
    mesh.matrixAutoUpdate = false; mesh.matrix.copy(base)
    const parent = up ? upper : lower; parent.add(mesh)
    const tray = new THREE.Mesh(geo[n], trayMaterial(pl.H)); tray.matrixAutoUpdate = false; tray.renderOrder = 5; parent.add(tray)
    const fdi = (up ? (left ? 2 : 1) : (left ? 3 : 4)) * 10 + i + 1
    teeth.push({ n, up, left, i, mesh, tray, base, inv: base.clone().invert(), crook: CROOK[up ? 'u' : 'l'][left ? 'L' : 'R'][i], fdi, rise: 0, hot: 0, H: pl.H, W: pl.W })
    mesh.userData.t = teeth[teeth.length - 1]
  }
  const skU = { value: skin.value }, skL = { value: Array.from({ length: 14 }, () => new THREE.Matrix4()) }
  const gU = new THREE.Mesh(undefined, gumMaterial(skU)), gL = new THREE.Mesh(undefined, gumMaterial(skL))
  const hU = new THREE.Mesh(geo.heroU, gumMaterial(skin0)), hL = new THREE.Mesh(geo.heroL, gumMaterial(skin0))
  for (const g of [gU, gL, hU, hL]) g.frustumCulled = false
  gU.visible = gL.visible = false
  const tongue = new THREE.Mesh(geo.tongue, tongueMaterial())
  upper.add(gU, hU); lower.add(gL, hL, tongue)
  const off = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), X = new THREE.Vector3(1, 0, 0)
  const ray = new THREE.Raycaster()

  const api = {
    object: root, teeth, lower, upper, pivot, root,
    addRest(g) { gU.geometry = g.gumU; gL.geometry = g.gumL },
    pick(cam) {
      ray.setFromCamera(live.ptr, cam)
      const h = ray.intersectObjects(teeth.map(t => t.mesh), false)[0]
      return h && { t: h.object.userData.t, point: h.point, normal: h.face.normal.clone().transformDirection(h.object.matrixWorld) }
    },
    near(cam, W, H, reach) { // a fingertip is wider than a front tooth: take the closest one
      let best = null, d = reach
      for (const t of teeth) { p.set(0, t.H * .8, 0).applyMatrix4(t.mesh.matrixWorld).project(cam); const k = Math.hypot((p.x - live.ptr.x) * W / 2, (p.y - live.ptr.y) * H / 2); if (k < d) { d = k; best = t.fdi } }
      return best
    },
    update(v, dt) {
      root.visible = v.jaws > .5
      if (!root.visible) return
      const rest = !!gU.geometry.index
      const lip = v.lip > .5 || !rest
      hU.visible = hL.visible = lip; gU.visible = gL.visible = !lip
      tongue.visible = v.tongue > .5
      root.rotation.set(v.pitch * D, v.yaw * D, 0); root.position.set(0, 0, -25).applyEuler(root.rotation).multiplyScalar(-1); root.position.z -= 25 // turn about the middle of the mouth
      const s = v.spread, es = s
      upWrap.rotation.x = -Math.PI / 2 * es; loWrap.rotation.x = Math.PI / 2 * es
      upWrap.position.set(0, 57 * es, 0); loWrap.position.set(0, -54 * es, 0)
      const bite = live.bite
      pivot.rotation.x = Math.max(v.open * (1 - es) - bite * v.open, 0) * D
      // teeth
      const app = get(), crookU = v.crook
      for (const t of teeth) {
        const c = t.crook
        // the back teeth settle first, the front ones take the longest
        const k = THREE.MathUtils.smoothstep(crookU, (6 - t.i) * .05, .55 + (6 - t.i) * .075)
        const want = v.pick > .5 ? (app.tooth === t.fdi ? 1 : app.hover === t.fdi ? .55 : 0) : 0
        t.hot += (want - t.hot) * (1 - Math.exp(-dt * 12))
        const rise = t.hot * 2.6 * v.pick
        p.set(c[0] * k, c[1] * k + rise, c[2] * k); e.set(c[4] * k * D * .4, c[3] * k * D, c[4] * k * D); q.setFromEuler(e)
        off.compose(p, q, one)
        t.mesh.matrix.multiplyMatrices(t.base, off); t.mesh.matrixWorldNeedsUpdate = true
        const S = (t.up ? skU : skL).value[(t.left ? 7 : 0) + t.i]
        off.setPosition(c[0] * k, c[1] * k, c[2] * k)
        S.multiplyMatrices(t.base, off).multiply(t.inv)
        t.mesh.material.userData.u.uHot.value = t.hot * (t.hot > .6 ? 1 : .6)
        t.tray.visible = v.trays > .01
        t.tray.matrix.copy(t.mesh.matrix); t.tray.matrixWorldNeedsUpdate = true
        if (t.n === 'l6' && t.left) t.mesh.visible = v.lift < .002 || v.up > .5
      }
      trayA.value = v.trays * THREE.MathUtils.smoothstep(Math.sin(v.crook * Math.PI * 7) * .5 + .5, 0, .2)
      root.updateMatrixWorld(true)
    },
  }
  return api
}

// Cheeks, throat and uvula: what the camera flies through.
export function makeCavity() {
  const g = new THREE.Group(), geo = new THREE.SphereGeometry(1, 96, 64), a = geo.attributes.position, p = new THREE.Vector3()
  const f = (x, y, z) => Math.sin(x * 2.1 + z * 1.3) * Math.cos(y * 2.7 + x) * .5 + Math.sin(x * 5.3 - y * 4.1 + z * 6.2) * .22 + Math.sin(y * 9 + z * 11) * .1
  for (let i = 0; i < a.count; i++) {
    p.fromBufferAttribute(a, i); const back = THREE.MathUtils.smoothstep(-p.z, .5, .95), r = Math.hypot(p.x / .34, (p.y - .12) / .30)
    let k = 1 + f(p.x, p.y, p.z) * (.03 + back * .06)
    const hole = THREE.MathUtils.smoothstep(1.25 - r, 0, .7) * back
    a.setXYZ(i, p.x * 38 * k, -8 + p.y * 34 * k, -30 + p.z * (44 + hole * 40) * k)
  }
  geo.computeVertexNormals(); geo.setAttribute('aAux', new THREE.Float32BufferAttribute(new Float32Array(a.count * 4).fill(1), 4))
  const flesh = side => patch(new THREE.MeshPhysicalMaterial({ side, transparent: true, roughness: .5, clearcoat: .6, clearcoatRoughness: .3 }), {
    key: 'cheek' + side,
    color: `if(vP.z>-20.)discard;
      float n=fbm(vP*.16),n2=fbm(vP*.9);float ves=abs(fbm(vec3(vP.x*.2,vP.y*.32,vP.z*.13)+n)-.47);
      vec3 col=mix(vec3(.60,.12,.14),vec3(.74,.25,.25),n)*(.85+.3*n2);
      col=mix(col,vec3(.40,.02,.05),line(ves,.008)*.45);
      col*=mix(1.,.10,smoothstep(-62.,-96.,vP.z));diffuseColor.rgb=col;`,
    normal: `{vec3 g=gvn(vP*.4)*.2+gvn(vP*1.7)*.045;normal=normalize(normal-normalize(normalMatrix*vec3(1.,0.,0.))*g.x-normalize(normalMatrix*vec3(0.,1.,0.))*g.y-normalize(normalMatrix*vec3(0.,0.,1.))*g.z);}nonPerturbedNormal=normal;`,
    fog: 'gl_FragColor.a=smoothstep(-21.,-37.,vP.z);',
  })
  const shell = new THREE.Mesh(geo, flesh(THREE.BackSide)); shell.frustumCulled = false; shell.renderOrder = -1
  const uv = new THREE.LatheGeometry([[0, 0], [1.5, .25], [2.3, 1.4], [2.35, 2.8], [1.7, 5], [1.45, 7], [2.2, 9.5], [5, 12], [9, 13.6]].map(q => new THREE.Vector2(...q)), 40)
  uv.setAttribute('aAux', new THREE.Float32BufferAttribute(new Float32Array(uv.attributes.position.count * 4).fill(1), 4))
  const m = flesh(THREE.DoubleSide), ob = m.onBeforeCompile; m.customProgramCacheKey = () => 'uvula'
  m.onBeforeCompile = s => { ob(s); s.fragmentShader = s.fragmentShader.replace('if(vP.z>-20.)discard;', '').replace('smoothstep(-21.,-37.,vP.z)', '1.') }
  const uvula = new THREE.Mesh(uv, m); uvula.position.set(0, 1.5, -64); g.add(shell, uvula)
  return { object: g, update(v) { g.visible = v.tongue > .5; uvula.rotation.z = Math.sin(live.now * 1.1) * .06; uvula.rotation.x = Math.sin(live.now * .8) * .05 } }
}

export function makeHeadline(letters) {
  const g = new THREE.Group(), mat = new THREE.MeshPhysicalMaterial({ color: '#ffb300', emissive: '#ff8a00', emissiveIntensity: .12, toneMapped: false, roughness: .32, clearcoat: 1, clearcoatRoughness: .1 })
  const S = 12.6, items = []
  const shapeOf = ch => {
    const sp = new THREE.ShapePath()
    for (const [c, ...a] of letters[ch].d) {
      if (c === 'm') sp.moveTo(a[0], a[1]); else if (c === 'l') sp.lineTo(a[0], a[1])
      else if (c === 'q') sp.quadraticCurveTo(...a)
    }
    return sp.toShapes(true)
  }
  const cache = {}
  for (const [w, word] of ['Open', 'wide'].entries()) {
    let x = 0
    for (const ch of word) {
      cache[ch] ||= new THREE.ExtrudeGeometry(shapeOf(ch), { depth: .16, bevelEnabled: true, bevelThickness: .035, bevelSize: .022, bevelSegments: 4, curveSegments: 10 })
      const m = new THREE.Mesh(cache[ch], mat); m.userData = { w, x, adv: letters[ch].w, i: items.length }
      items.push(m); g.add(m); x += letters[ch].w
    }
    items.filter(m => m.userData.w === w).forEach(m => m.userData.len = x)
  }
  return {
    object: g,
    update(v) {
      g.visible = v.words > .01 && live.intro > .01
      if (!g.visible) return
      const ph = live.phone, gap = letters[' '].w, tot = items[0].userData.len + gap + items[4].userData.len
      const size = ph ? 10.9 * THREE.MathUtils.clamp(live.aspect / .5, 1, 1.32) : Math.min(S, 12.4 * Math.min(1.1, live.aspect / 1.6))
      const jaw = Math.max(1 - live.bite, .02) * live.intro, squash = Math.max(jaw, .04)
      const part = THREE.MathUtils.smoothstep(v.cz, 40, 4)
      const mid = ph ? -13.5 : -11.2
      for (const m of items) {
        const { w, x, len, i } = m.userData
        const wob = Math.sin(live.now * 1.3 + i * .9) * .18
        if (ph) m.position.set((x - len / 2) * size, mid + (w ? -size * .92 : size * .06) * squash + wob, -3 - w * 1.5)
        else m.position.set((x - tot / 2 + (w ? items[0].userData.len + gap : 0)) * size + (w ? 1 : -1) * (1 - part) * 26 * 0, mid - size * .33 * squash + wob, -4)
        // the two words swing open like doors as the camera comes through
        const open = 1 - part
        const k = (1 - part) * 0 + (v.cz < 40 ? THREE.MathUtils.smoothstep(40 - v.cz, 0, 34) : 0)
        m.position.x += (w ? 1 : -1) * k * 15; m.position.z += k * 4
        m.rotation.y = (w ? -1 : 1) * k * .9 + live.par.x * -.12
        if (ph) m.position.y += (w ? -1 : 1) * k * 12
        m.scale.set(size, size * squash, size)
      }
    },
  }
}

// --------------------------------------------------------------- toothbrush
const MW = 512, MH = 224, GW = 64, GH = 28
export function makeBrush(jaws) {
  const g = new THREE.Group()
  const blue = new THREE.MeshPhysicalMaterial({ color: '#1c39d4', roughness: .28, clearcoat: 1 }), white = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .6, sheen: 1 }), red = new THREE.MeshPhysicalMaterial({ color: '#ff5c6c', roughness: .6 })
  // local space: bristles point to -z (at the teeth), handle runs along +x
  const prof = [[0, 0], [.86, 0], [.95, .02], [.99, .09], [1, .24], [1, .62], [.98, .82], [.92, .94], [.8, 1], [0, 1.02]].map(q => new THREE.Vector2(...q))
  const head = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(60), 72), blue); head.rotation.x = Math.PI / 2; head.position.z = 8.2; head.scale.set(12.2, 3.4, 5.1); g.add(head)
  const c = new THREE.CatmullRomCurve3([[9, 0, 10], [18, 0, 10.4], [30, .4, 12], [48, 1.5, 15], [80, 3, 17], [130, 6, 20]].map(p => new THREE.Vector3(...p)))
  const tube = new THREE.TubeGeometry(c, 90, 1, 24), pos = tube.attributes.position, a = new THREE.Vector3()
  for (let i = 0; i <= 90; i++) { const o = c.getPointAt(i / 90), r = 1.7 + 3.4 * THREE.MathUtils.smoothstep(i, 14, 46); for (let j = 0; j <= 24; j++) { const k = i * 25 + j; a.fromBufferAttribute(pos, k).sub(o); a.set(a.x * r, a.y * r * 1.15, a.z * r * .8).add(o); pos.setXYZ(k, a.x, a.y, a.z) } }
  tube.computeVertexNormals(); g.add(new THREE.Mesh(tube, blue))
  const tuft = new THREE.CylinderGeometry(.92, .8, 9, 10); tuft.rotateX(Math.PI / 2); tuft.translate(0, 0, 4.4)
  const spots = []
  for (let x = -9; x <= 9.01; x += 2.25) for (let y = -3; y <= 3.01; y += 2) if ((x / 10.6) ** 2 + (y / 4.1) ** 2 < 1) spots.push([x, y])
  const inst = [white, red].map((m, k) => { const s = spots.filter(([x]) => (Math.abs(x) > 5.5) === !!k); const im = new THREE.InstancedMesh(tuft, m, s.length); s.forEach(([x, y], i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, 0))); g.add(im); return im })
  void inst
  const cv = document.createElement('canvas'); cv.width = MW; cv.height = MH
  const cx = cv.getContext('2d'); const tex = new THREE.CanvasTexture(cv); tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; plaqueMask.value = tex
  let cells = null, cover = new Float32Array(GW * GH), last = 0, P = null, sweepT = 0
  const at = new THREE.Vector3(0, -2, 6), want = new THREE.Vector3(0, 0, 14), nrm = new THREE.Vector3(0, 0, 1), wn = new THREE.Vector3(0, 0, 1)
  const reset = () => { cx.fillStyle = '#000'; cx.fillRect(0, 0, MW, MH); cover.fill(0); tex.needsUpdate = true; set({ clean: 0 }) }
  reset()
  const buildCells = () => {
    cells = new Set(); const p = new THREE.Vector3()
    for (const t of jaws.teeth) { if (t.i > 3) continue; const a = t.mesh.geometry.attributes.position; for (let i = 0; i < a.count; i += 3) { p.fromBufferAttribute(a, i); if (p.z < .5 || p.y < 1.2) continue; p.applyMatrix4(t.mesh.matrixWorld); const u = Math.floor((p.x / 64 + .5) * GW), w = Math.floor((p.y + 14) / 28 * GH); if (u >= 0 && w >= 0 && u < GW && w < GH) cells.add(w * GW + u) } }
  }
  const dab = (x, y, r = 5.2) => {
    const u = (x / 64 + .5) * MW, w = (1 - (y + 14) / 28) * MH, R = r / 64 * MW
    const gr = cx.createRadialGradient(u, w, 0, u, w, R); gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(.6, 'rgba(255,255,255,.32)'); gr.addColorStop(1, 'rgba(255,255,255,0)')
    cx.fillStyle = gr; cx.save(); cx.translate(u, w); cx.scale(1.7, 1); cx.translate(-u, -w); cx.fillRect(u - R, w - R, R * 2, R * 2); cx.restore(); tex.needsUpdate = true
    for (const c of cells) { const gx = ((c % GW) + .5) / GW * 64 - 32, gy = (Math.floor(c / GW) + .5) / GH * 28 - 14, d = Math.hypot((gx - x) / 1.7, gy - y); if (d < r) cover[c] = Math.min(1, cover[c] + .4 * (1 - d / r)) }
  }
  return {
    object: g, reset,
    update(v, dt, cam) {
      g.visible = v.brush > .02
      if (!g.visible) return
      if (!cells) buildCells()
      let on = false, speed = 0
      if (live.sweep > 0) { // hands-free run
        sweepT += dt; const k = sweepT / 5.5; if (k >= 1) { live.sweep = 0; sweepT = 0 }
        want.set(Math.sin(k * Math.PI * 9) * 22, 6 - k * 14, 0); const zz = -Math.pow(Math.abs(want.x) / 24, 2.4) * 16; want.z = zz + 1; wn.set(want.x * .03, 0, 1).normalize(); on = true
      } else if (live.ptrOn && !live.ptrUi && v.brush > .9) {
        const h = jaws.pick(cam)
        if (h) { want.copy(h.point); wn.copy(h.normal); wn.y *= .25; wn.x *= .7; wn.normalize(); on = true }
        else { want.set(live.ptr.x, live.ptr.y, .5).unproject(cam).sub(cam.position).normalize(); const k = (12 - cam.position.z) / want.z; want.multiplyScalar(k).add(cam.position); wn.set(0, 0, 1) }
      } else { want.set(17 + Math.sin(live.now) * 1.2, -13 + Math.cos(live.now * .8) * .8, 11); wn.set(-.62, -.5, .62).normalize() }
      const k = 1 - Math.exp(-dt * 16), bx = at.x, by = at.y
      at.lerp(want, k); nrm.lerp(wn, k).normalize()
      speed = Math.hypot(at.x - bx, at.y - by) / Math.max(dt, .001)
      g.position.copy(at).addScaledVector(nrm, on ? -.6 : 3); g.position.y += (1 - v.brush) * -70
      if (on) { g.position.x += Math.sin(live.now * 34) * .5; g.position.y += Math.cos(live.now * 29) * .35 }
      g.lookAt(g.position.x + nrm.x, g.position.y + nrm.y, g.position.z + nrm.z); g.rotateZ(-.42 + at.x * .006); g.scale.setScalar(.86)
      live.scrub = on ? Math.min(1, speed / 60 + (live.sweep ? .6 : 0)) : 0
      if (on && (speed > 2 || live.sweep)) {
        const n = Math.max(1, Math.ceil(Math.hypot(at.x - bx, at.y - by) / 2))
        for (let i = 1; i <= n; i++) dab(bx + (at.x - bx) * i / n, by + (at.y - by) * i / n)
        if (live.now - last > .12) { last = live.now; let s = 0; for (const c of cells) s += Math.min(1, cover[c] * 1.6); set({ clean: Math.min(1, s / cells.size * 1.04) }) }
      }
      P = v
    },
  }
}

