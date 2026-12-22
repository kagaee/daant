// Simplifies, quantises and compresses the sculpted meshes into text files the
// site can fetch: mouth.json (needed for the first screen) and rest.json, plus a
// lighter pair ending in -phone for small screens.
import fs from 'node:fs'
import { MeshoptSimplifier as S, MeshoptEncoder as E } from 'meshoptimizer'
import { deflateSync } from 'fflate'
await S.ready; await E.ready
const dir = new URL('./out/', import.meta.url).pathname, pub = new URL('../public/', import.meta.url).pathname
fs.mkdirSync(pub, { recursive: true })
const idx = fs.readFileSync(dir + 'index.jsonl', 'utf8').trim().split('\n').map(JSON.parse)
const first = n => /^(u|l)[1-7]$/.test(n) || /^hero/.test(n) || n === 'tongue'
for (const [suffix, keep] of [['', 1], ['-phone', .4]]) {
const packs = { mouth: { head: [], parts: [] }, rest: { head: [], parts: [] } }
const oct = (x, y, z) => { const s = Math.abs(x) + Math.abs(y) + Math.abs(z); x /= s; y /= s; z /= s
  if (z < 0) { const a = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1), b = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = a; y = b } return [x, y] }
const planes16 = (arr, stride) => { // delta per component, zigzag, split to low/high byte planes
  const n = arr.length / stride, out = new Uint8Array(arr.length * 2); let o = 0
  for (let c = 0; c < stride; c++) { let p = 0; const lo = o, hi = o + n
    for (let i = 0; i < n; i++) { const v = arr[i * stride + c]; let d = (v - p) << 16 >> 16; p = v; d = ((d << 1) ^ (d >> 31)) & 65535; out[lo + i] = d & 255; out[hi + i] = d >> 8 } o += n * 2 }
  return out }
let tv = 0, tt = 0
for (const { name, target, err } of idx) {
  const b = fs.readFileSync(dir + name + '.bin'), nv = b.readInt32LE(0), nt = b.readInt32LE(4)
  const all = new Float32Array(b.buffer.slice(b.byteOffset + 8, b.byteOffset + 8 + nv * 48)), tri = new Uint32Array(b.buffer.slice(b.byteOffset + 8 + nv * 48, b.byteOffset + 8 + nv * 48 + nt * 12))
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 4)
  for (let i = 0; i < nv; i++) { pos.set(all.subarray(i * 12, i * 12 + 3), i * 3); nrm.set(all.subarray(i * 12 + 3, i * 12 + 7), i * 4) }
  let [t2, e] = S.simplifyWithAttributes(tri, pos, 3, nrm, 4, [.6, .6, .6, .25], null, Math.round(target > 5000 ? target * keep : target) * 3, keep < 1 ? .02 : err, [])
  const used = new Uint8Array(nv); for (const i of t2) used[i] = 1
  const [remap, uniq] = E.reorderMesh(t2, true, true)
  const P = new Float32Array(uniq * 12); for (let i = 0; i < nv; i++) if (used[i]) P.set(all.subarray(i * 12, i * 12 + 12), remap[i] * 12)
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  for (let i = 0; i < uniq; i++) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], P[i * 12 + c]); hi[c] = Math.max(hi[c], P[i * 12 + c]) }
  const ext = Math.max(...hi.map((h, c) => h - lo[c])), Q = ext > 60 ? 16383 : 8191
  const p16 = new Uint16Array(uniq * 3), n16 = new Uint16Array(uniq * 2), gum = /^(gum|hero[UL])/.test(name), ex = new Uint8Array(uniq * (gum ? 6 : 2))
  for (let i = 0; i < uniq; i++) {
    for (let c = 0; c < 3; c++) p16[i * 3 + c] = Math.round((P[i * 12 + c] - lo[c]) / ext * Q)
    const [ox, oy] = oct(P[i * 12 + 3], P[i * 12 + 4], P[i * 12 + 5]); n16[i * 2] = Math.round((ox * .5 + .5) * 2047); n16[i * 2 + 1] = Math.round((oy * .5 + .5) * 2047)
    ex[i] = Math.round(Math.min(P[i * 12 + 6], 1) * 63) * 4; ex[uniq + i] = Math.round(Math.min(P[i * 12 + 7], 1) * 63) * 4
    if (gum) { ex[uniq * 2 + i] = P[i * 12 + 8]; ex[uniq * 3 + i] = P[i * 12 + 9]; ex[uniq * 4 + i] = Math.round(P[i * 12 + 10] * 63) * 4; ex[uniq * 5 + i] = Math.round(P[i * 12 + 11] * 63) * 4 }
  }
  const ix = new Uint8Array(t2.length * 3); let hw = 0
  for (let i = 0; i < t2.length; i++) { const d = hw - t2[i]; if (d === 0) hw++; ix[i] = d & 255; ix[t2.length + i] = d >> 8 & 255; ix[t2.length * 2 + i] = d >> 16 }
  const pk = packs[first(name) ? 'mouth' : 'rest']
  pk.head.push({ n: name, v: uniq, i: t2.length, lo: lo.map(x => +x.toFixed(4)), s: ext / Q, g: gum ? 1 : 0 })
  pk.parts.push(planes16(p16, 3), planes16(n16, 2), ex, ix)
  tv += uniq; tt += t2.length / 3
  if (keep === 1) console.log(name.padEnd(8), String(t2.length / 3).padStart(7), 'tris', String(uniq).padStart(6), 'verts  err', e.toFixed(4))
}
const vol = JSON.parse(fs.readFileSync(dir + 'volume.json')), rawb = fs.readFileSync(dir + 'volume.raw'), vn = rawb.length / 2, dv = new Uint8Array(vn * 2)
for (let i = 0, a = 0, b = 0; i < vn; i++) { const v = rawb.readUInt16LE(i * 2); let d = (v - (2 * a - b)) << 16 >> 16; b = a; a = v; d = ((d << 1) ^ (d >> 31)) & 65535; dv[i] = d & 255; dv[vn + i] = d >> 8 } // slope of the slope
packs.rest.vol = vol; packs.rest.parts.push(dv)
packs.mouth.places = JSON.parse(fs.readFileSync(dir + 'places.json'))
for (const [k, p] of Object.entries(packs)) {
  const total = p.parts.reduce((a, b) => a + b.length, 0), buf = new Uint8Array(total); let o = 0; for (const q of p.parts) { buf.set(q, o); o += q.length }
  const z = Buffer.from(deflateSync(buf, { level: 9 })).toString('base64')
  const { parts, ...rest } = p; fs.writeFileSync(pub + k + suffix + '.json', JSON.stringify({ ...rest, raw: total, data: z }))
  console.log(k + suffix, (total / 1e6).toFixed(2), 'MB raw', (z.length / 1e6).toFixed(2), 'MB packed')
}
console.log('total', tv, 'verts', tt, 'tris')
}
fs.writeFileSync(new URL('../src/stage/sizes.json', import.meta.url), JSON.stringify(Object.fromEntries(['mouth', 'rest', 'mouth-phone', 'rest-phone'].map(k => [k, fs.statSync(pub + k + '.json').size]))))
