import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { loadPack } from './assets.js'
import { studio, time, shade, plaqueAmt } from './materials.js'
import { makeJaws, makeHeadline, makeBrush, makeCavity } from './jaws.js'
import { makeMolar } from './molar.js'
import { makeXray, FINDINGS } from './xray.js'
import { measure, sample, seen, progress } from './journey.js'
import { live, set, get, reduced, SHADES } from '../store.js'
import { clack, pluck, tick, wake } from '../sound.js'
import letters from './letters.json'
import sizes from './sizes.json'

const base = import.meta.env.BASE_URL
const COST = [0, 1200, 2000, 22000, 48000]
live.par = new THREE.Vector2(); live.ptr = new THREE.Vector2(); live.ptrPx = new THREE.Vector2(-1, -1)
const chomp = { t: 9, open: true }
export const bite = () => { chomp.t = 0; chomp.open = false }

function pointer() {
  const ui = e => !!e.target?.closest?.('.ui')
  const move = e => {
    live.ptrPx.set(e.clientX, e.clientY); live.ptr.set(e.clientX / (live.cw || innerWidth) * 2 - 1, 1 - e.clientY / (live.ch || innerHeight) * 2)
    live.ptrOn = true; live.ptrUi = ui(e); live.touch = e.pointerType === 'touch'; live.lastMove = live.now
  }
  let x = 0, y = 0
  const down = e => { x = e.clientX; y = e.clientY; move(e); if (get().sound) wake() }
  const up = e => { if (e.pointerType === 'touch') { setTimeout(() => { live.ptrOn = false }, 60) } }
  const click = e => {
    if (Math.hypot(e.clientX - x, e.clientY - y) > 9 || ui(e)) return
    move(e)
    if (live.v.pick > .9) { const n = live.jaws?.pick(live.cam)?.t.fdi ?? live.jaws?.near(live.cam, live.cw, live.ch, 24); if (n) { set({ tooth: n }); pluck(n) } }
    else if (live.v.words > .5 || seen('foot', .5)) bite()
  }
  const leave = () => { live.ptrOn = false }
  const o = { passive: true }
  addEventListener('pointermove', move, o); addEventListener('pointerdown', down, o); addEventListener('pointerup', up, o); addEventListener('pointercancel', up, o); addEventListener('click', click); document.addEventListener('mouseleave', leave)
  return () => { removeEventListener('pointermove', move); removeEventListener('pointerdown', down); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('click', click); document.removeEventListener('mouseleave', leave) }
}

function Rig() {
  const { gl, scene, camera, size, setDpr } = useThree()
  const [first, setFirst] = useState(null), [rest, setRest] = useState(null)
  const spot = useRef(), key = useRef()
  const env = useMemo(() => studio(gl), [gl])
  const headline = useMemo(() => makeHeadline(letters), [])
  const cavity = useMemo(() => makeCavity(), [])
  const jaws = useMemo(() => first && makeJaws(first), [first])
  const brush = useMemo(() => jaws && makeBrush(jaws), [jaws])
  const molar = useMemo(() => rest && makeMolar({ ...rest, places: first.places }), [rest])
  const xray = useMemo(() => rest && makeXray(jaws, { ...rest, places: first.places }, first, env), [rest])
  const target = useMemo(() => new THREE.Object3D(), [])
  const pace = useRef({ t: 0, n: 0, slow: 0, fast: 0, ups: 0, sig: 0, changed: 0, flip: false })

  useEffect(() => {
    scene.environment = env; scene.background = new THREE.Color(); scene.fog = new THREE.Fog('#000', 60, 150)
    live.cam = camera; live.brushReset = () => brush?.reset()
    const off = pointer(); measure()
    const ro = new ResizeObserver(measure); ro.observe(document.body); addEventListener('resize', measure)
    let dead = false; // small screens get the lighter models
    const kind = Math.min(screen.width, screen.height) < 600 ? '-phone' : ''
    loadPack(`${base}mouth${kind}.json`, sizes['mouth' + kind], k => set({ loaded: k * .98 }))
      .then(a => { if (dead) return; setFirst(a); return loadPack(`${base}rest${kind}.json`, sizes['rest' + kind]).then(b => { if (!dead) setRest(b) }) })
      .catch(e => { console.error(e); set({ no3d: true }) })
    return () => { dead = true; off(); ro.disconnect(); removeEventListener('resize', measure) }
  }, [])
  useEffect(() => { live.brushReset = () => brush?.reset() }, [brush])
  useEffect(() => {
    if (!jaws) return
    live.jaws = jaws
    const go = () => { set({ loaded: 1, ready: true }); live.introAt = live.now }
    gl.compileAsync(scene, camera).then(go, go)
  }, [jaws])
  useEffect(() => { if (rest) { jaws.addRest(rest.geo); gl.compileAsync(scene, camera).finally(() => set({ full: true })) } }, [rest])

  useFrame((_, raw) => {
    const dt = Math.min(raw, .05), v = live.v, app = get(), W = size.width, H = size.height
    live.cw = W; live.ch = H; live.now += dt; time.value = reduced ? 0 : live.now
    // scroll, smoothed; a long jump lands at once
    const y = window.scrollY
    if (reduced || Math.abs(y - live.scroll) > live.vh * 4) live.scroll = y; else live.scroll += (y - live.scroll) * (1 - Math.exp(-dt * 7))
    sample(live.scroll, v); if (live.ov) Object.assign(v, live.ov)
    const still = reduced || live.touch || !live.ptrOn, kp = 1 - Math.exp(-dt * 4)
    live.par.x += ((still ? 0 : live.ptr.x) - live.par.x) * kp; live.par.y += ((still ? 0 : -live.ptr.y) - live.par.y) * kp

    // jaws: closed while loading, then open; a click makes them bite
    if (app.ready) live.intro = Math.min(1, live.intro + dt / .25)
    chomp.t += dt
    const c = chomp.t
    if (!chomp.open && c > .075) { chomp.open = true; clack() }
    const since = live.now - (live.introAt ?? live.now)
    const opening = reduced ? 0 : 1 - THREE.MathUtils.smootherstep(since, .15, 1.25)
    live.bite = Math.max(opening, c < .08 ? c / .08 : c < .15 ? 1 : 1 - THREE.MathUtils.smootherstep(c, .15, .62))
    if (seen('hero') && live.scroll < live.vh * .6) v.open += reduced ? 0 : (-live.par.y * 2.2 + Math.sin(live.now * .8) * .5)
    if (progress('foot') > .85 && !live.shut) { live.shut = true; clack(.8) } else if (progress('foot') < .6) live.shut = false

    // sliders win over scroll while their section is on screen
    if (app.tray !== null) { if (seen('align', .2)) v.crook = 1 - app.tray / 14; else set({ tray: null }) }
    if (app.cutAt !== null) { if (seen('cut', .2) && v.burst < .02) v.cut = app.cutAt; else set({ cutAt: null }) }
    if (live.yawTo && live.now < live.yawTo.until) { live.yawMix = Math.min(1, (live.yawMix || 0) + dt * 2) } else live.yawMix = Math.max(0, (live.yawMix || 0) - dt * 1.2)
    if (live.yawMix > 0 && v.lens > .3) v.yaw += (live.yawTo.yaw - v.yaw) * THREE.MathUtils.smoothstep(live.yawMix, 0, 1)
    if (v.lens > .3) { v.yaw += live.par.x * 5; v.pitch += live.par.y * 3 }

    // camera
    const px = live.par.x, py = live.par.y, amp = v.dark > .3 ? 1.1 : v.brush > .5 || v.pick > .5 ? 2.5 : 3.5
    camera.position.set(v.cx + px * amp, v.cy - py * amp * .7, v.cz); camera.up.set(0, 1, 0)
    camera.lookAt(v.tx + px * amp * .3, v.ty - py * amp * .2, v.tz)
    let fov = v.fov
    if (!live.phone && live.aspect < 1.5) fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.5 / live.aspect) * 180 / Math.PI
    if (v.lip > .5 && live.aspect > 1.8) fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.8 / live.aspect) * 180 / Math.PI
    camera.fov = fov; camera.aspect = W / H; camera.near = .6; camera.far = 900
    camera.setViewOffset(W, H, -v.sx * W, v.sy * H, W, H); camera.updateMatrixWorld()

    // air and light
    scene.background.setRGB(v.r, v.g, v.b, THREE.SRGBColorSpace); scene.fog.color.copy(scene.background); scene.fog.near = v.fn; scene.fog.far = v.ff
    scene.environmentIntensity = .86 * (1 - v.dark * .87)
    key.current.intensity = 1.5 * (1 - v.dark * .95)
    spot.current.intensity = v.dark * 900 + v.lamp * 1500; spot.current.position.copy(camera.position)
    target.position.set(still ? Math.sin(live.now * .7) * .3 : live.ptr.x, still ? Math.sin(live.now * .5) * .2 : live.ptr.y, .5).unproject(camera).sub(camera.position).normalize().multiplyScalar(30).add(camera.position); target.updateMatrixWorld()
    shade.value.lerp(shade.to ||= new THREE.Color(SHADES[1][1]), 1 - Math.exp(-dt * 5)); shade.to.set(v.brush > .3 || seen('polish') ? SHADES[app.shade][1] : v.pick > .5 || seen('foot') ? SHADES[app.shade][1] : SHADES[1][1])

    jaws?.update(v, dt); headline.update(v); cavity.update(v); brush?.update(v, dt, camera); molar?.update(v, dt, jaws.lower.matrixWorld)
    tick(); plaqueAmt.value = v.plaque

    if (v.pick > .9 && jaws) {
      if (live.ptrOn && !live.touch && !live.ptrUi && !seenInfo()) { const h = jaws.pick(camera), n = h ? h.t.fdi : null; if (n !== app.hover) { set({ hover: n }); if (n) pluck(n) } document.documentElement.style.setProperty('--cursor', h ? 'pointer' : 'auto') }
      else if (app.hover) set({ hover: null })
    } else if (app.hover) set({ hover: null })

    dom(v, molar, camera, W, H)
    if (seenInfo()) return // fully covered by the page, nothing to draw
    if (live.skip) { scene.updateMatrixWorld(); return }

    const f = pace.current
    // nothing moving and nothing touched: keep the last picture and let the battery rest
    let sig = W * 7 + H + gl.getPixelRatio() * 1e4 + px * 311 + py * 173 + (app.tooth || 0) + (app.hover || 0) * 3 + app.shade * 5 + (app.full ? 9 : 0)
    for (const k in v) sig = (sig * 31 + v[k] * 1000) % 1e9
    if (sig !== f.sig) { f.sig = sig; f.changed = live.now }
    const calm = live.now - f.changed, alive = v.tongue > .5 || v.words > .01 || v.lens > .01 || v.brush > .02 || v.bur > .002 || v.file > .002 || v.cure > .002 || !app.full
    if (!live.fixed && calm > 1.5) { if (!alive) return; if (live.phone && calm > 4 && (f.flip = !f.flip)) return }

    // stay sharp: resolution only steps down after two slow spells, and never below what looks clean
    if (raw < .25 && calm < 1.5) { f.t += raw; f.n++ }
    if (f.t > 1.4 && !live.fixed) {
      const r = f.n / f.t, d = gl.getPixelRatio(), max = Math.min(devicePixelRatio, 2), min = Math.min(max, max > 1 ? 1.3 : 1)
      f.t = f.n = 0
      f.slow = r < 36 ? f.slow + 1 : 0; f.fast = r > 56 ? f.fast + 1 : 0
      if (f.slow > 1 && d > min) { f.slow = 0; setDpr(Math.max(min, d * .86)) } else if (f.fast > 4 && d < max && f.ups < 2) { f.fast = 0; f.ups++; setDpr(Math.min(max, d * 1.12)) }
    }
    gl.render(scene, camera)
    xray?.render(gl, v, dt, camera, W, H)
  }, 1)

  return <>
    <directionalLight ref={key} position={[-40, 60, 80]} color="#fff3e6" />
    <spotLight ref={spot} target={target} angle={.56} penumbra={.85} decay={1.25} distance={150} color="#fff4e4" />
    <primitive object={target} />
    <primitive object={headline.object} />
    {jaws && <primitive object={cavity.object} />}
    {jaws && <primitive object={jaws.object} />}
    {brush && <primitive object={brush.object} />}
    {molar && <primitive object={molar.object} />}
  </>
}

const seenInfo = () => { const e = document.getElementById('info'); if (!e) return false; const r = e.getBoundingClientRect(); return r.top <= 0 && r.bottom >= innerHeight }

// The few page elements that follow the 3D every frame.
const A = new THREE.Vector3(), last = {}
function dom(v, molar, camera, W, H) {
  const root = document.documentElement, d = live.dom ||= { q: s => document.querySelector(s) }
  const bg = `rgb(${Math.round(v.r * 255)} ${Math.round(v.g * 255)} ${Math.round(v.b * 255)})`
  if (last.bg !== bg) { root.style.setProperty('--bg', last.bg = bg); if (live.phone) document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg) } // the phone's own bars follow the scene
  const ink = v.ink > .5 ? 'light' : 'dark'; if (last.ink !== ink) root.dataset.ink = last.ink = ink
  const lip = get().ready && seen('hero') && live.scroll < live.vh * .55 || get().ready && seen('foot', .5); if (last.lip !== lip) { last.lip = lip; root.toggleAttribute('data-lip', lip) }
  const over = progress('info') > -.35 && seen('info', .02) ? 'white' : seen('book', .1) && progress('book') > .02 ? 'blush' : ''; if (last.over !== over) { last.over = over; if (over) root.dataset.over = over; else delete root.dataset.over }
  const k = v.crook.toFixed(3); if (last.k !== k) root.style.setProperty('--crook', last.k = k)
  const sill = live.labels.sill; if (sill) { const o = Math.max(0, 1 - live.scroll / (live.vh * .32)).toFixed(2); if (last.sill !== o) { sill.style.opacity = last.sill = o; sill.style.visibility = o === '0.00' ? 'hidden' : '' } }
  // layer labels
  const show = v.burst > .55 && molar?.object.visible
  for (const [id, o, p] of [['enamel', 'E', [-4.2, 6.4, 0]], ['dentine', 'D', [-4.0, -3, 0]], ['pulp', 'pulp', [2.6, .6, 0]]]) {
    const el = live.labels[id]; if (!el) continue
    if (show) { A.set(...p).applyMatrix4(molar.parts[o].matrixWorld).project(camera); el.style.transform = `translate(${((A.x * .5 + .5) * W).toFixed(1)}px,${((.5 - A.y * .5) * H).toFixed(1)}px)` }
    el.style.opacity = show ? Math.min(1, (v.burst - .55) * 4) : 0
  }
  for (const id in FINDINGS) { const el = live.labels[id], a = live.anchors[id]; if (!el) continue; const on = v.lens > .8 && a && get().found.includes(id); el.style.opacity = on ? 1 : 0; if (on) { el.style.transform = `translate(${a[0].toFixed(1)}px,${a[1].toFixed(1)}px)`; el.toggleAttribute('data-near', a[2]) } }
  const pk = live.labels.picked
  if (pk) { const on = v.pick > .9 && v.spread > .95; pk.style.opacity = on ? 1 : 0; if (on) { A.set(0, -24, 0).project(camera); pk.style.transform = `translate(${((A.x * .5 + .5) * W).toFixed(1)}px,${((.5 - A.y * .5) * H).toFixed(1)}px) translate(-50%,-50%)` } }
  // running cost of leaving it
  const m = live.labels.meter
  if (m) {
    const on = progress('d1') > -.12 && progress('d4') < 1.02; m.style.opacity = on ? 1 : 0
    if (on) { const t = Math.min(Math.max(v.decay, 0), 4), i = Math.min(3, Math.floor(t)), n = Math.round((COST[i] + (COST[i + 1] - COST[i]) * (t - i)) / 100) * 100; if (last.cost !== n) { last.cost = n; m.querySelector('b').textContent = '₹' + n.toLocaleString('en-IN') } }
  }
  const s = live.labels.traySlider; if (s && get().tray === null && seen('align')) { const x = ((1 - v.crook) * 14).toFixed(1); if (s.value !== x) { s.value = x; live.labels.trayOut?.(+x) } }
  const cs = live.labels.cutSlider; if (cs && get().cutAt === null && seen('cut')) cs.value = (7.4 - v.cut).toFixed(2)
  const now = ['hero', 'inside', 'xray', 'cut', 'd1', 'align', 'polish', 'book', 'info'].filter(id => progress(id) > -.18 || id === 'hero').pop()
  if (last.now !== now) { last.now = now; document.querySelectorAll('.arch a').forEach(a => a.toggleAttribute('data-on', a.hash === '#' + now)) }
}

export default function Stage() {
  const test = new URLSearchParams(location.search).has('still')
  useEffect(() => { if (test) { window.__live = live; window.__app = { set, get }; live.fixed = true } }, [])
  return (
    <Canvas className="stage" aria-hidden="true" frameloop={test ? 'never' : 'always'} dpr={test ? devicePixelRatio : Math.min(devicePixelRatio, 2)}
      gl={d => { // an opaque canvas, so soft edges blend with the scene and never with the page behind it
        const o = { alpha: false, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: test }
        return new THREE.WebGLRenderer({ ...d, ...o, context: d.canvas.getContext('webgl2', { ...o, stencil: false }) })
      }} camera={{ fov: 46, position: [0, -7, 62] }}
      onCreated={({ gl, advance }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1; if (test) { let t = 0; window.__step = (n = 1, dt = .05) => { for (let i = 0; i < n; i++) { live.skip = i < n - 1; advance(t += dt, true) } } } }}>
      <Rig />
    </Canvas>
  )
}
