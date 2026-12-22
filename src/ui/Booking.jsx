import { useEffect, useMemo, useState } from 'react'
import { useApp, set, toothName, ALL_TEETH } from '../store.js'
import { clinic } from '../config.js'

const FEEL = [
  ['cold', 'Hurts with cold or sweets', 'it hurts with cold or sweet things'],
  ['bite', 'Hurts when I bite', 'it hurts when I bite'],
  ['throb', 'Throbs on its own', 'it throbs on its own'],
  ['chip', 'Chipped or broken', 'it is chipped or broken'],
  ['none', 'No pain, just a check-up', ''],
]
const fmt = d => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
function openDays() {
  const out = [], d = new Date(); d.setHours(12, 0, 0, 0)
  while (out.length < 6) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0) out.push(new Date(d)) }
  return out
}

export default function Booking() {
  const tooth = useApp(s => s.tooth)
  const [days, setDays] = useState([])
  const [f, setF] = useState({ feel: '', day: 0, time: '', name: '' })
  const [copied, setCopied] = useState(false)
  const up = ch => { setF(p => ({ ...p, ...ch })); setCopied(false) }
  useEffect(() => {
    setDays(openDays())
    const hot = window.claude?.hot, back = d => { if (d?.f) { setF(d.f); set({ tooth: d.tooth ?? null }) } }
    if (hot?.ready) hot.ready(back); else back(hot?.data)
  }, [])
  useEffect(() => { window.claude?.hot?.snapshot?.(() => ({ f, tooth })) }, [f, tooth])
  const day = days[f.day], slots = day?.getDay() === 6 ? clinic.slots.saturday : clinic.slots.weekday
  const time = slots.includes(f.time) ? f.time : ''
  const text = useMemo(() => {
    const feel = FEEL.find(x => x[0] === f.feel)
    let s = `Hi ${clinic.name}, `
    if (f.name.trim()) s += `this is ${f.name.trim()}. `
    if (tooth) s += `It's about my ${toothName(tooth)} (tooth ${tooth})${feel?.[2] ? `: ${feel[2]}` : ''}. `
    else if (feel?.[2]) s += `One of my teeth is bothering me: ${feel[2]}. `
    s += f.feel === 'none' || (!tooth && !f.feel) ? 'I\'d like a check-up' : 'I\'d like to come in'
    if (day) s += ` on ${fmt(day)}${time ? ` at ${time}` : ''}`
    return s + '. Does that work?'
  }, [f, tooth, day, time])
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true) } catch { setCopied('no') } }
  return (
    <section id="book" className="book">
      <div className="chart" />
      <form className="panel ui" onSubmit={e => e.preventDefault()}>
        <h2>Point to where it hurts</h2>
        <p><span className="only-tall">Tap a tooth above, or pick it from the list. </span>This is how we see your mouth: your right side is on our left.</p>
        <label className="field" htmlFor="tooth"><span>Tooth</span>
          <select id="tooth" value={tooth || ''} onChange={e => set({ tooth: +e.target.value || null })}>
            <option value="">Not sure, or all of them</option>
            {ALL_TEETH.map(n => <option key={n} value={n}>{n}, {toothName(n)}</option>)}
          </select></label>
        <fieldset className="chips"><legend>What's going on?</legend>
          {FEEL.map(([id, t]) => <label key={id}><input type="radio" name="feel" id={'feel-' + id} checked={f.feel === id} onChange={() => up({ feel: id })} /><span>{t}</span></label>)}
        </fieldset>
        {f.feel === 'throb' && <p className="urgent">A swollen face, a fever, or trouble swallowing can't wait. Call {clinic.phone} now, or go to a hospital.</p>}
        <fieldset className="chips"><legend>Day</legend>
          {days.map((d, i) => <label key={i}><input type="radio" name="day" id={'day-' + i} checked={f.day === i} onChange={() => up({ day: i })} /><span>{fmt(d)}</span></label>)}
        </fieldset>
        <fieldset className="chips"><legend>Time</legend>
          {slots.map((t, i) => <label key={t}><input type="radio" name="time" id={'time-' + i} checked={time === t} onChange={() => up({ time: t })} /><span>{t}</span></label>)}
        </fieldset>
        <label className="field" htmlFor="name"><span>Your name</span><input id="name" autoComplete="name" value={f.name} onChange={e => up({ name: e.target.value })} /></label>
        <div className="msg"><p>{text}</p></div>
        <div className="row">
          <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/${clinic.whatsapp}?text=${encodeURIComponent(text)}`}>Send on WhatsApp</a>
          <button type="button" className="plain" onClick={copy}>{copied === true ? 'Copied' : copied === 'no' ? 'Select the text to copy it' : 'Copy message'}</button>
        </div>
        <p className="fine">Nothing is booked until we reply. Times shown are samples.</p>
      </form>
    </section>
  )
}
