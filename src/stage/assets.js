import * as THREE from 'three'
import { inflateSync } from 'fflate'

// Mirrors tools/pack.mjs: byte planes, delta coded, deflated, base64.
const un16 = (buf, o, n, stride) => {
  const out = new Uint16Array(n * stride)
  for (let c = 0; c < stride; c++) {
    let p = 0
    for (let i = 0; i < n; i++) {
      const z = buf[o + i] | (buf[o + n + i] << 8)
      p = (p + ((z >>> 1) ^ -(z & 1))) & 65535
      out[i * stride + c] = p
    }
    o += n * 2
  }
  return out
}

function geometry(h, buf, o) {
  const { v, i: ni, lo, s, g } = h
  const p16 = un16(buf, o, v, 3); o += v * 6
  const n16 = un16(buf, o, v, 2); o += v * 4
  const pos = new Float32Array(v * 3), nrm = new Float32Array(v * 3), aux = new Uint8Array(v * 4)
  for (let i = 0; i < v; i++) {
    for (let c = 0; c < 3; c++) pos[i * 3 + c] = lo[c] + p16[i * 3 + c] * s
    let x = n16[i * 2] / 1023.5 - 1, y = n16[i * 2 + 1] / 1023.5 - 1
    const z = 1 - Math.abs(x) - Math.abs(y), t = Math.max(-z, 0)
    x += x >= 0 ? -t : t; y += y >= 0 ? -t : t
    const l = Math.hypot(x, y, z) || 1
    nrm[i * 3] = x / l; nrm[i * 3 + 1] = y / l; nrm[i * 3 + 2] = z / l
    aux[i * 4] = buf[o + i]; aux[i * 4 + 1] = buf[o + v + i]
  }
  const geo = new THREE.BufferGeometry()
  if (g) {
    const sk = new Uint8Array(v * 4)
    for (let i = 0; i < v; i++) for (let c = 0; c < 4; c++) sk[i * 4 + c] = buf[o + v * (2 + c) + i]
    geo.setAttribute('aSkin', new THREE.BufferAttribute(sk, 4))
  }
  o += v * (g ? 6 : 2)
  const idx = new (v > 65535 ? Uint32Array : Uint16Array)(ni)
  let hw = 0
  for (let i = 0; i < ni; i++) {
    const d = (buf[o + i] | (buf[o + ni + i] << 8) | (buf[o + ni * 2 + i] << 16)) << 8 >> 8
    idx[i] = hw - d
    if (d === 0) hw++
  }
  o += ni * 3
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  geo.setAttribute('aAux', new THREE.BufferAttribute(aux, 4, true))
  geo.setIndex(new THREE.BufferAttribute(idx, 1))
  geo.computeBoundingSphere(); geo.computeBoundingBox()
  return [geo, o]
}

async function readJson(url, bytes, onBytes) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${url}: ${r.status}`)
  if (!r.body) return r.json()
  const rd = r.body.getReader(), dec = new TextDecoder(), out = []
  let got = 0
  for (;;) {
    const { done, value } = await rd.read()
    if (done) break
    got += value.length
    onBytes?.(Math.min(got / bytes, 1))
    out.push(dec.decode(value, { stream: true }))
  }
  return JSON.parse(out.join(''))
}

export async function loadPack(url, bytes, onBytes) {
  const j = await readJson(url, bytes, onBytes)
  const bin = Uint8Array.from(atob(j.data), c => c.charCodeAt(0))
  const buf = inflateSync(bin, { out: new Uint8Array(j.raw) })
  const geo = {}
  let o = 0
  for (const h of j.head) [geo[h.n], o] = geometry(h, buf, o)
  const res = { geo }
  if (j.places) res.places = Object.fromEntries(j.places.map(p => [p.name, { ...p, m: new THREE.Matrix4().fromArray(p.m) }]))
  if (j.vol) {
    const { dim: [x, y, z], range } = j.vol, n = x * y * z, m = n * 3, half = new Uint16Array(n * 4)
    const lut = new Uint16Array(4096).map((_, i) => THREE.DataUtils.toHalfFloat((i / 4095 * 2 - 1) * range))
    let a = 0, b = 0
    for (let i = 0; i < m; i++) {
      const q = buf[o + i] | (buf[o + m + i] << 8), v = (2 * a - b + ((q >>> 1) ^ -(q & 1))) & 65535
      b = a; a = v; half[(i % n) * 4 + Math.floor(i / n)] = lut[v]
    }
    const tex = new THREE.Data3DTexture(half, x, y, z)
    tex.format = THREE.RGBAFormat; tex.type = THREE.HalfFloatType
    tex.minFilter = tex.magFilter = THREE.LinearFilter
    tex.unpackAlignment = 1; tex.needsUpdate = true
    res.vol = { ...j.vol, tex }
  }
  return res
}
