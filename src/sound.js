// Small synthesised sounds. Nothing plays until the visitor turns sound on.
import { get, live } from './store.js'
let ac, out, scrub
const ctx = () => {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)()
    out = ac.createGain(); out.gain.value = .5; out.connect(ac.destination)
    const n = ac.createBufferSource(), b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    n.buffer = b; n.loop = true
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 5200; f.Q.value = .8
    scrub = ac.createGain(); scrub.gain.value = 0; n.connect(f).connect(scrub).connect(out); n.start()
    ctx.noise = b
  }
  return ac
}
export const wake = () => { try { ctx().resume() } catch { /* no audio here */ } }
const ok = () => get().sound && ac?.state === 'running'
export function clack(v = 1) {
  if (!ok()) return
  const t = ac.currentTime
  for (const [dt, f, g] of [[0, 2300, .9], [.012, 3400, .5]]) {
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), a = ac.createGain()
    s.buffer = ctx.noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 5
    a.gain.setValueAtTime(g * v, t + dt); a.gain.exponentialRampToValueAtTime(.001, t + dt + .06)
    s.connect(b).connect(a).connect(out); s.start(t + dt, Math.random()); s.stop(t + dt + .08)
  }
  tone(170, .09, .5 * v, 'sine')
}
export function tone(f, len = .3, g = .2, type = 'triangle') {
  if (!ok()) return
  const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime
  o.type = type; o.frequency.value = f; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .005); a.gain.exponentialRampToValueAtTime(.001, t + len)
  o.connect(a).connect(out); o.start(t); o.stop(t + len + .02)
}
const SCALE = [0, 2, 4, 7, 9]
export function pluck(fdi) { // every tooth has a note, low at the back right, high at the back left
  const q = Math.floor(fdi / 10), i = fdi % 10, k = q === 1 || q === 4 ? 7 - i : 6 + i, up = q < 3 ? 12 : 0
  const n = SCALE[k % 5] + 12 * Math.floor(k / 5) + up
  tone(196 * 2 ** (n / 12), .5, .22); tone(392 * 2 ** (n / 12), .22, .06, 'sine')
}
export function found() { tone(740, .12, .16, 'sine'); setTimeout(() => tone(988, .25, .16, 'sine'), 110) }
export function tick() { if (ac && scrub) scrub.gain.setTargetAtTime(ok() ? (live.scrub || 0) * .16 : 0, ac.currentTime, .04) }
