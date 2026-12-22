import { useEffect, useState } from 'react'
import { live, reduced } from '../store.js'
import { clack } from '../sound.js'

// Long jumps through the page: a mouth closes over the screen, we move, it opens.
let run = null
export function chompTo(id) {
  const el = document.getElementById(id); if (!el) return
  const go = () => { el.scrollIntoView({ behavior: 'instant', block: 'start' }); live.scroll = scrollY; el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }) }
  if (reduced || !run || Math.abs(el.getBoundingClientRect().top) < innerHeight * 1.2) { el.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth' }); return }
  run(go)
}
const TEETH = [70, 78, 84, 96, 112, 112, 96, 84, 78, 70]
const Row = ({ up }) => {
  let x = 0; const all = TEETH.reduce((a, b) => a + b, 0)
  return <svg viewBox={`0 0 ${all} 170`} preserveAspectRatio="none" aria-hidden="true">
    <rect width={all} height="80" fill="#ee8795" />
    {TEETH.map((w, i) => { const h = 78 + (4.5 - Math.abs(i - 4.5)) * 13, l = x + 2; x += w; const r = l + w - 4
      return <g key={i}><path d={`M${l + 6} 0V40Q${l} 70 ${l} ${h - 22}Q${l} ${h} ${l + 20} ${h}H${r - 20}Q${r} ${h} ${r} ${h - 22}Q${r} 70 ${r - 6} 40V0Z`} fill="#fbf1dd" /><path d={`M${l} 0H${r}V52Q${(l + r) / 2} 12 ${l} 52Z`} fill="#ee8795" /></g> })}
  </svg>
}
export function Bite() {
  const [s, setS] = useState('open')
  useEffect(() => { run = go => { setS('shut'); setTimeout(() => clack(), 250); setTimeout(() => { go(); requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => setS('open'), 90))) }, 330) }; return () => { run = null } }, [])
  return <div className="bite" data-s={s} aria-hidden="true"><div><Row up /></div><div><Row /></div></div>
}
