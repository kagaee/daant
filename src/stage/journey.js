// The whole trip as one list of keyframes. Each names a section of the page and
// how far through it we are, and says only what changes from the one before.
import { live } from '../store.js'

export const COLORS = { blood: '#3a0713', cobalt: '#1c39d4', pink: '#ffa7b4', rose: '#ff7f8e', hot: '#f04a4f', mint: '#a9dfcb', yellow: '#ffcf45', blush: '#ffdbe0' }
const rgb = h => { const n = parseInt(h.slice(1), 16); return { r: (n >> 16) / 255, g: (n >> 8 & 255) / 255, b: (n & 255) / 255 } }

const START = {
  cx: 0, cy: -7, cz: 62, tx: 0, ty: -8, tz: -10, fov: 46, sx: 0, sy: 0, ...rgb(COLORS.blood), fn: 82, ff: 165, dark: 0, lamp: 0, ink: 1,
  open: 25, yaw: 0, pitch: 0, words: 1, lip: 1, tongue: 1, jaws: 1, crook: 0, spread: 0, trays: 0,
  lift: 0, up: 0, ry: 0, rx: 0, cut: 7.4, burst: 0, socket: 0,
  decay: 0, seal: 0, drill: 0, deep: 0, fill: 0, cure: 0, bur: 0, clean: 0, file: 0, gutta: 0, prep: 0, crown: 0,
  out: 0, heal: 0, implant: 0, post: 0, cap: 0,
  lens: 0, brush: 0, plaque: 0, pick: 0,
}

function script(m) { // m: portrait phone
  const K = []
  const k = (id, p, ch = {}) => { const c = { ...ch }; if (c.bg) { Object.assign(c, rgb(c.bg)); delete c.bg } K.push([id, p, c]) }
  const side = m ? { sx: 0, sy: .2 } : { sx: .15, sy: 0 }

  // in through the front door
  k('hero', 0, m ? { cz: 74, fov: 62, open: 31, cy: -12, ty: -12 } : {})
  k('hero', .5, { cz: 34, cy: -10, ty: -10, open: 33 })
  k('hero', 1, { cz: 2, cy: -11, ty: -10, tz: -60, words: 1, open: 35, fn: 40, ff: 105, fov: m ? 66 : 54, dark: .35 })
  k('inside', .12, { cz: -10, cy: -11, ty: -10, tz: -60, words: 0, lip: 0, dark: .9 })
  k('inside', .42, { cx: -9, cz: -20, cy: -9, tx: 22, ty: -12, tz: -46, dark: 1, sx: m ? 0 : .06, fn: 50, ff: 130 })
  k('inside', .72, { cx: 0, cy: -1.5, cz: -61, tx: 0, ty: -13.5, tz: 0, sx: 0, dark: .22, lamp: 1, fn: 90, ff: 190, bg: COLORS.cobalt, open: 31, fov: m ? 78 : 62 })
  k('inside', .9, { cx: 0, cy: -11, cz: -22, tx: 0, ty: -11, tz: 40, dark: .1, lamp: .3, open: 33 })
  k('inside', 1, { cz: 30, tz: 120 })
  // nothing but blue in front of us here, so the camera can turn round unseen
  k('inside', 1.0001, { cx: 0, cy: 0, cz: 330, tx: 0, ty: -1, tz: -20, fov: 28, fn: 120, ff: 230, open: 1.5, tongue: 0, yaw: 46, dark: 0, lamp: 0, ...side })
  k('xray', 0, { cz: m ? 215 : 182, fn: 260, ff: 480, lens: 1, sx: m ? 0 : .22 })
  k('xray', .3, { yaw: 34 })
  k('xray', .62, { yaw: 0 })
  k('xray', 1, { yaw: -40, lens: 1 })

  // one tooth comes out
  k('cut', 0, { lens: 0, yaw: -46, cx: 0, cy: 2, cz: m ? 160 : 122, tx: 0, ty: -2.5, tz: 60, fn: m ? 112 : 90, ff: m ? 175 : 150, bg: COLORS.pink, ink: 0, lift: 1, ry: -26, rx: 16, open: 6 })
  k('cut', .1, { fn: m ? 112 : 78, ff: m ? 145 : 105 })
  k('cut', .46, { cut: 0, ry: -10, rx: 12 })
  k('cut', .54, { jaws: 0 })
  k('cut', .56, { fn: 300, ff: 600 })
  k('cut', .74, { burst: 1, cz: m ? 212 : 148, sx: m ? -.1 : .13, ty: -1, ry: -14, rx: 10 })
  k('cut', .94, { burst: 1 })
  k('cut', 1, { burst: .85 })

  // the same hole, left alone
  const near = m ? { cz: 160 } : { cz: 116 }
  k('d1', 0, { burst: 0, ...side, socket: 1, ...near, ry: -8, rx: 13, ty: 1 })
  k('d1', .45, { decay: 1, cz: m ? 142 : 98, ty: m ? 1.5 : 3.4 })
  k('d1', .72, { seal: 1, cure: 1 })
  k('d1', .95, { cure: 0 })
  k('d2', 0, { seal: 0, decay: 1.05, bg: COLORS.rose, ty: 2.6 })
  k('d2', .4, { decay: 2, cz: m ? 150 : 104, ty: m ? 0 : 2 })
  k('d2', .52, { bur: 1 })
  k('d2', .68, { drill: 1 })
  k('d2', .75, { bur: 0 })
  k('d2', .9, { fill: 1, cure: 1 })
  k('d2', 1, { cure: 0 })
  k('d3', 0, { fill: 0, drill: 0, decay: 2.1, bg: COLORS.hot, cz: m ? 172 : 128, ty: m ? -3 : -1.6 })
  k('d3', .32, { decay: 3 })
  k('d3', .4, { bur: 1 })
  k('d3', .48, { drill: 1, deep: 1 })
  k('d3', .53, { bur: 0, file: .1 })
  k('d3', .64, { file: 1, clean: 1 })
  k('d3', .7, { file: 0 })
  k('d3', .78, { gutta: 1, fill: 1 })
  k('d3', .86, { prep: 1 })
  k('d3', .97, { crown: 1 })
  k('d4', 0, { decay: 3.1, crown: 0, prep: 0, gutta: 0, clean: 0, fill: 0, drill: 0, deep: 0 })
  k('d4', .3, { decay: 4 })
  k('d4', .46, { out: 1, bg: COLORS.pink })
  k('d4', .56, { heal: 1 })
  k('d4', .78, { implant: 1 })
  k('d4', .86, { post: 1 })
  k('d4', .98, { cap: 1 })

  // back to the whole mouth
  k('align', 0, { up: 1, bg: COLORS.mint, jaws: 1, cx: 0, cy: 6, cz: m ? 240 : 156, tx: 0, ty: -1, tz: -20, fn: 210, ff: 420, open: 7, yaw: -16, crook: 1, trays: 0 })
  k('align', .12, { trays: 1, lift: 0 })
  k('align', .88, { crook: 0, yaw: 12, trays: 1 })
  k('align', 1, { trays: 0 })
  k('polish', 0, { bg: COLORS.yellow, open: 0, yaw: 0, cy: 0, ty: -1, cz: m ? 158 : 128, tz: -10, plaque: 1, brush: 1, sx: m ? 0 : .165 })
  k('polish', 1, {})
  k('book', 0, { bg: COLORS.blush, brush: 0, plaque: 0, spread: 1, pick: 1, cy: 0, ty: 0, tz: 0, cz: m ? 486 : 272, sx: m ? 0 : -.2, sy: m ? .155 : -.025, fn: m ? 700 : 400, ff: m ? 1400 : 700 })
  k('book', 1, {})
  // the page closes its mouth
  k('foot', 0, { ...START, words: 0, pick: 0, ...(m ? { cz: 74, fov: 62, open: 31, cy: -12, ty: -12 } : { cz: 64 }), sx: 0, sy: 0 })
  k('foot', .25, {})
  k('foot', .9, { open: 0, cy: -2, ty: -3 })
  return K
}

let track = [], marks = {}
export function measure() {
  live.vh = innerHeight; live.aspect = innerWidth / innerHeight; live.phone = live.aspect < 1.25 // same line the stylesheet draws
  const vh = live.vh
  marks = {}
  const info = document.getElementById('info')?.getBoundingClientRect()
  if (info) marks.info = { top: info.top + scrollY, h: info.height }
  let cur = { ...START }
  track = []
  for (const [id, p, ch] of script(live.phone)) {
    if (!marks[id]) {
      const el = document.getElementById(id)
      if (!el) continue
      const r = el.getBoundingClientRect()
      marks[id] = { top: r.top + scrollY, h: r.height }
    }
    const s = marks[id]
    cur = { ...cur, ...ch }
    track.push([s.top + p * Math.max(s.h - vh, 1), cur])
  }
  track.sort((a, b) => a[0] - b[0])
}
export const progress = id => { const s = marks[id]; return s ? (live.scroll - s.top) / Math.max(s.h - live.vh, 1) : -1 }
export const seen = (id, pad = 0) => { const s = marks[id]; return !!s && live.scroll > s.top - live.vh * (1 - pad) && live.scroll < s.top + s.h - live.vh * pad }

export function sample(s, out) {
  if (!track.length) return Object.assign(out, START)
  let i = 0
  while (i < track.length - 1 && track[i + 1][0] <= s) i++
  const [a, A] = track[i], [b, B] = track[Math.min(i + 1, track.length - 1)]
  let t = b > a ? Math.min(Math.max((s - a) / (b - a), 0), 1) : 0
  t = t * t * (3 - 2 * t)
  for (const key in A) out[key] = A[key] + (B[key] - A[key]) * t
  return out
}
