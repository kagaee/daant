import { Fragment, lazy, Suspense, useEffect, useState } from 'react'
import { useApp, set, live, toothName, SHADES } from './store.js'
import { clinic, fees, rupees } from './config.js'
import { clack, wake } from './sound.js'
import Booking from './ui/Booking.jsx'
import { Bite, chompTo } from './ui/Bite.jsx'

const Stage = lazy(() => import('./stage/Stage.jsx'))
const label = id => el => { live.labels[id] = el }

function Picked() { // sits in the middle of the lower arch while booking
  const { tooth, hover } = useApp(), n = hover || tooth
  return <p className="picked" ref={label('picked')} aria-live="polite">{n ? <><b>{n}</b><span>{toothName(n)}</span></> : <span>Tap a tooth</span>}</p>
}

const Link = ({ to, children, ...p }) => <a href={'#' + to} {...p} onClick={e => { e.preventDefault(); chompTo(to) }}>{children}</a>

function Nav() {
  const sound = useApp(s => s.sound)
  return (
    <header className="nav ui">
      <Link to="hero" className="logo" aria-label="Daant, back to the top">Daant</Link>
      <nav aria-label="Main">
        <Link to="d1">Treatments</Link>
        <Link to="info">Fees</Link>
        <Link to="find">Find us</Link>
      </nav>
      <button className="plain" aria-pressed={sound} onClick={() => { wake(); set({ sound: !sound }); if (!sound) setTimeout(() => clack(), 60) }}>{sound ? 'Sound on' : 'Sound off'}</button>
      <Link to="book" className="btn small">Book a visit</Link>
    </header>
  )
}

const STOPS = [['hero', 'Open wide'], ['inside', 'Inside'], ['xray', 'X-ray'], ['cut', 'Cut open'], ['d1', 'Decay and repair'], ['align', 'Straighten'], ['polish', 'Brush'], ['book', 'Book'], ['info', 'Fees and address']]
function Arch() { // the page drawn as an arch of teeth, one per stop
  return (
    <nav className="arch ui" aria-label="Page sections">
      {STOPS.map(([id, name], i) => {
        const t = (i / (STOPS.length - 1) - .5) * 2.5, big = Math.abs(i - 4)
        return <Link key={id} to={id} data-on={id === 'hero' ? '' : undefined} style={{ left: Math.cos(t) * 100 - 14 + '%', top: 50 + Math.sin(t) * 49 + '%', '--a': 1.57 + t * .8 + 'rad', '--w': 11 + big * 1.3 + 'px', '--h': 14 + big * .8 + 'px' }}><i /><span>{name}</span></Link>
      })}
    </nav>
  )
}

function Hero() {
  const { ready, loaded, no3d } = useApp()
  return (
    <section id="hero" style={{ '--len': 2.7 }}>
      <div className="stick hero">
        <h1 className={ready && !no3d ? 'gone' : ''}>Open wide</h1>
        {!ready && !no3d && <p className="load" role="status"><span style={{ width: loaded * 100 + '%' }} /><em>{loaded > 0 ? `Loading the teeth, ${Math.round(loaded * 100)}%` : 'Loading the teeth'}</em></p>}
      </div>
      <div className="first">
        <div className="sill" ref={label('sill')}>
          <div><p>{clinic.name} is a {clinic.kind} in {clinic.area}. Scroll and we'll show you what we see all day.</p>
            <div className="row ui"><Link to="book" className="btn">Book a visit</Link></div></div>
          <p className="aside">Click the teeth. They bite.</p>
        </div>
      </div>
    </section>
  )
}

function Inside() {
  return (
    <section id="inside" style={{ '--len': 4 }}>
      <div className="beat" style={{ top: '25%' }}>
        <h2>It's dark in here</h2>
        <p><span className="mouse">Your cursor is the headlamp. </span>These are the back teeth, where decay usually starts, because the grooves are deep and the brush is far from home.</p>
      </div>
      <div className="beat mid" style={{ top: '65.5%' }}>
        <h2>You use 28 of these</h2>
        <p>In a mirror you can see about ten. The rest is our job.</p>
      </div>
    </section>
  )
}

const FIND = [
  ['wisdom', 'A stuck wisdom tooth', 'It grew sideways and is leaning on the molar in front. If it hurts or damages its neighbour, it comes out.'],
  ['abscess', 'An infected root', 'The nerve died after an old knock. The dark patch at the tip is where the bone has pulled back.'],
  ['decay', 'Decay under the surface', 'The groove on top looks fine. Underneath, the tooth is hollowing out. Keep going and we\'ll open this one up.'],
]
const YAW = { wisdom: 34, abscess: -12, decay: -44 }
function Xray() {
  const found = useApp(s => s.found)
  const show = id => { live.lensTo = { id, until: live.now + 4.5 }; live.yawTo = { yaw: YAW[id], until: live.now + 4.5 } }
  return (
    <section id="xray" style={{ '--len': 4 }}>
      <div className="stick">
        <div className="pad pan" />
        <div className="panel ui">
          <h2>Three problems are hiding in this mouth</h2>
          <p>None of them hurts yet. Move the X-ray over the teeth and gums to find them.</p>
          <ol className="finds">
            {FIND.map(([id, t, d]) => { const f = found.includes(id); return (
              <li key={id} data-found={f || undefined}>
                <b>{f ? t : 'Not found yet'}</b>
                {f ? id === found[found.length - 1] && <p>{d}</p> : <button className="plain" onClick={() => show(id)}>Show me</button>}
              </li>) })}
          </ol>
          <p className="fine" role="status">{found.length} of 3 found</p>
        </div>
      </div>
    </section>
  )
}

function Cut() {
  return (
    <section id="cut" style={{ '--len': 5 }}>
      <div className="slot" style={{ '--span': 2.7 }}><div className="stick"><div className="panel ui">
        <h2>Take one out and cut it in half</h2>
        <p>A lower first molar. It came through when you were about six and it does more chewing than any other tooth you have.</p>
        <label className="slide" htmlFor="cut-at"><span>Drag to slice</span>
          <input id="cut-at" type="range" min="0" max="14" step=".02" defaultValue="0" ref={label('cutSlider')} onChange={e => set({ cutAt: 7.4 - +e.target.value })} /></label>
      </div></div></div>
      <div className="slot" style={{ '--span': 2.3 }}><div className="stick"><div className="panel ui">
        <h2>Three layers, and the hard one doesn't grow back</h2>
        <p>Decay moves slowly through the enamel. Once it reaches the softer layer below, it speeds up. That's the whole argument for regular check-ups.</p>
      </div></div></div>
    </section>
  )
}

const DECAY = [
  ['d1', 'Year one', 'A soft spot in the groove', 'Acid has started to pull minerals out of the enamel. You can\'t feel it. At this stage it can still be stopped, even reversed.', 'Fluoride, then a sealant painted into the groove and set with blue light. No drill, no injection.', '20 minutes', 1200],
  ['d2', 'Year three', 'It\'s through the enamel', 'Sweet or cold things give you a quick sting. The hole on top looks tiny. The damage under it is much wider.', 'We clean out the soft part and build the tooth back in layers of tooth-coloured filling.', '40 minutes', 2000],
  ['d3', 'Year four', 'It\'s in the nerve', 'This is toothache. It throbs, it wakes you up, and painkillers stop working.', 'Out comes the nerve. We clean the canals, seal them, and put a ceramic crown over the top.', '3 visits', 22000],
  ['d4', 'Year six', 'It can\'t be saved', 'The nerve has died and the infection has moved into the bone. The pain may even stop for a while, which fools people.', 'The tooth comes out. When the bone has healed we set a titanium root into it, and a crown on that.', '3 to 6 months', 48000],
]
function Decay() {
  return (<>
    {DECAY.map(([id, when, title, leave, fix, time, cost], i) => (
      <section id={id} key={id} style={{ '--len': i < 2 ? 3.4 : 4.4 }}>
        <div className="stick">
          <div className="panel ui">
            <p className="when">{when}{i === 0 && ', if nobody looks'}</p>
            <h2>{title}</h2>
            <p>{leave}</p>
            <div className="fix"><h3>How we fix it</h3><p>{fix}</p><p className="cost"><b>{rupees(cost)}</b><span>{time}</span></p></div>
          </div>
        </div>
      </section>
    ))}
    <div className="meter" ref={label('meter')} aria-hidden="true"><span>Cost of fixing it now</span><b>₹0</b></div>
  </>)
}

const CROOKED = [-9, 7, -5, 11, -8, 4, -12, 9, -6, 8, -10, 5, -7, 12, -9, 6, -4, 10, -8, 7, -11, 5, -6, 9]
function Crooked({ text }) {
  let n = 0
  return <h2 className="crooked" aria-label={text}>{text.split(' ').map((w, i) => <Fragment key={i}>{i > 0 && ' '}<span className="w" aria-hidden="true">{[...w].map((c, j) => { const r = CROOKED[n++ % CROOKED.length]; return <i key={j} style={{ '--r': r, '--y': (r * 7 % 5) - 2 }}>{c}</i> })}</span></Fragment>)}</h2>
}
function Align() {
  const [m, setM] = useState(0)
  useEffect(() => { live.labels.trayOut = setM }, [])
  return (
    <section id="align" style={{ '--len': 4.2 }}>
      <div className="stick"><div className="panel ui">
        <Crooked text="Teeth move if you ask slowly" />
        <p>Clear trays, a new one every two weeks. Each sits about a quarter of a millimetre ahead of where your teeth are now, and they follow.</p>
        <label className="slide" htmlFor="tray"><span>Month {Math.round(m)} <small>tray {Math.min(30, Math.round(m / 14 * 29) + 1)} of 30</small></span>
          <input id="tray" type="range" min="0" max="14" step=".1" defaultValue="0" ref={label('traySlider')} onChange={e => { set({ tray: +e.target.value }); setM(+e.target.value) }} /></label>
        <p className="fine">Mild crowding can take 6 months. This mouth takes 14.</p>
      </div></div>
    </section>
  )
}

function Polish() {
  const { clean, shade } = useApp()
  const pc = Math.round(clean * 100)
  return (
    <section id="polish" style={{ '--len': 2.4 }}>
      <div className="stick">
        <div className="pad scrub" />
        <div className="panel ui">
          <h2>Now you brush</h2>
          <p>{pc > 92 ? 'That\'s the part you can reach. A scale and polish also clears the hard tartar under the gum line, which no brush can.' : 'The yellow film is a day of plaque. Scrub it off.'}</p>
          <p className="big" role="status"><b>{pc}%</b> clean</p>
          <div className="row">
            <button className="btn" onClick={() => { live.sweep = 1 }}>Brush for me</button>
            <button className="plain" onClick={() => { live.brushReset?.() }}>Eat something</button>
          </div>
          <fieldset className="shades"><legend>Try a shade from our guide</legend>
            {SHADES.map(([n, c], i) => <label key={n}><input type="radio" name="shade" id={'shade-' + n} checked={shade === i} onChange={() => set({ shade: i })} /><i style={{ background: c }} /><span>{n}</span></label>)}
          </fieldset>
        </div>
      </div>
    </section>
  )
}

const VISIT = [['Talk', 5, 'What hurts, what worries you, what you take.'], ['X-rays', 5, 'Four small pictures, or one wide one.'], ['Look', 12, 'Every tooth, the gums, the bite. You watch on the screen.'], ['Plan', 8, 'What needs doing, what can wait, and the price in writing.']]
const ASK = [
  ['Does the injection hurt?', 'You feel a small pinch. We numb the gum with gel first, then go slowly, which makes most of the difference. If you\'re scared of needles, tell us when you book.'],
  ['Are dental X-rays safe?', 'Yes. A small one gives you about as much radiation as an ordinary day outdoors. We still take only the ones we need. Tell us if you\'re pregnant.'],
  ['When can I eat after a filling?', 'Tooth-coloured fillings are hard as soon as the blue light goes off. Wait until the numbness wears off so you don\'t bite your cheek, usually two to three hours.'],
]
function Info() {
  return (
    <section id="info" className="info ui">
      <div className="wide">
        <h2>What it costs</h2>
        <table><thead><tr><th>Treatment</th><th>Time</th><th>From</th></tr></thead><tbody>{fees.map(([n, t, c]) => <tr key={n}><td>{n}</td><td>{t}</td><td>{rupees(c)}</td></tr>)}</tbody></table>
        <p className="fine">Sample fees. You get a written price before anything starts.</p>
      </div>
      <div className="wide visit">
        <h2>Your first 30 minutes</h2>
        <ol>{VISIT.map(([n, m, d]) => <li key={n} style={{ '--m': m }}><i>{m} min</i><b>{n}</b><p>{d}</p></li>)}</ol>
      </div>
      <div className="two">
        <div>
          <h2>People ask</h2>
          {ASK.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </div>
        <div id="find">
          <h2>Find us</h2>
          <address>{clinic.address.map(l => <span key={l}>{l}</span>)}</address>
          <dl>{clinic.hours.map(([d, h]) => <div key={d}><dt>{d}</dt><dd>{h}</dd></div>)}</dl>
          <p><a href={'tel:' + clinic.phone.replace(/\s/g, '')}>{clinic.phone}</a><br /><a href={'mailto:' + clinic.email}>{clinic.email}</a></p>
          <p className="fine">Sample address and numbers.</p>
        </div>
      </div>
    </section>
  )
}

function Foot() {
  return (
    <section id="foot" style={{ '--len': 2.2 }}>
      <footer className="stick hero">
        <div className="sill">
          <div><p className="bye">See you in six months</p>
            <div className="row ui"><Link to="book" className="btn">Book a visit</Link><Link to="hero" className="plain">Back to the top</Link></div></div>
          <p className="aside">{clinic.name}, {clinic.area}</p>
        </div>
      </footer>
    </section>
  )
}

export default function App() {
  const [client, setClient] = useState(false)
  const no3d = useApp(s => s.no3d)
  useEffect(() => {
    let ok = false
    try { ok = !!document.createElement('canvas').getContext('webgl2') } catch { /* no WebGL */ }
    if (!ok || new URLSearchParams(location.search).has('no3d')) set({ no3d: true })
    setClient(true)
    if (location.hash) setTimeout(() => document.getElementById(location.hash.slice(1))?.scrollIntoView(), 50)
  }, [])
  return (
    <div className={no3d ? 'app flat' : 'app'}>
      {client && !no3d && <Suspense fallback={null}><Stage /></Suspense>}
      <Picked />
      <Nav /><Arch />
      <div className="tag" ref={label('enamel')}><b>Enamel</b><span>The hardest thing your body makes. No nerves, no repairs.</span></div>
      <div className="tag" ref={label('dentine')}><b>Dentine</b><span>Softer, full of tiny tubes that lead to the nerve. This is why ice cream stings.</span></div>
      <div className="tag flip" ref={label('pulp')}><b>Pulp</b><span>Nerve and blood supply. The part that wakes you at 3 am.</span></div>
      <div className="tag dot" ref={label('wisdom')}><b>Stuck wisdom tooth</b></div>
      <div className="tag dot" ref={label('abscess')}><b>Infected root</b></div>
      <div className="tag dot" ref={label('decay')}><b>Decay</b></div>
      <main>
        <Hero /><Inside /><Xray /><Cut /><Decay /><Align /><Polish /><Booking /><Info />
      </main>
      <Foot />
      <Bite />
    </div>
  )
}
