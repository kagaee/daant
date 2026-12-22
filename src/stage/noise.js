// Surface detail comes from two small textures baked once at start-up. Because
// they carry mipmaps, detail finer than a pixel blurs away and never sparkles,
// and one lookup replaces dozens of sums, which is what keeps phones fast.
import * as THREE from 'three'

const rnd = seed => () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }

function volume() { // rgb: slope, a: height. 20 cells, 4 texels each, repeats
  const P = 20, R = 4, N = P * R, r = rnd(7), L = new Float32Array(P * P * P).map(() => r()), d = new Uint8Array(N * N * N * 4)
  const at = (x, y, z) => L[(z % P) * P * P + (y % P) * P + (x % P)]
  const w = [], dw = []; for (let i = 0; i < R; i++) { const f = (i + .5) / R; w[i] = f * f * (3 - 2 * f); dw[i] = 6 * f * (1 - f) }
  for (let cz = 0; cz < P; cz++) for (let cy = 0; cy < P; cy++) for (let cx = 0; cx < P; cx++) {
    const a = at(cx, cy, cz), b = at(cx + 1, cy, cz), c = at(cx, cy + 1, cz), e = at(cx + 1, cy + 1, cz), f = at(cx, cy, cz + 1), g = at(cx + 1, cy, cz + 1), h = at(cx, cy + 1, cz + 1), k = at(cx + 1, cy + 1, cz + 1)
    const k1 = b - a, k2 = c - a, k3 = f - a, k4 = a - b - c + e, k5 = a - c - f + h, k6 = a - b - f + g, k7 = -a + b + c - e + f - g - h + k
    for (let z = 0; z < R; z++) for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) {
      const u = w[x], v = w[y], t = w[z], o = (((cz * R + z) * N + cy * R + y) * N + cx * R + x) * 4
      d[o] = (dw[x] * (k1 + k4 * v + k6 * t + k7 * v * t) / 3 + .5) * 255 + .5
      d[o + 1] = (dw[y] * (k2 + k5 * t + k4 * u + k7 * t * u) / 3 + .5) * 255 + .5
      d[o + 2] = (dw[z] * (k3 + k6 * u + k5 * v + k7 * u * v) / 3 + .5) * 255 + .5
      d[o + 3] = (a + k1 * u + k2 * v + k3 * t + k4 * u * v + k5 * v * t + k6 * t * u + k7 * u * v * t) * 255 + .5
    }
  }
  const t = new THREE.Data3DTexture(d, N, N, N)
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping
  return finish(t)
}

function cells() { // r: distance to the nearest dot, gb: slope, a: distance to the wall between two dots. 16 x 16 dots, repeats
  const P = 16, N = 256, r = rnd(21), X = [], Y = [], d = new Uint8Array(N * N * 4)
  for (let i = 0; i < P * P; i++) { X[i] = .5 + (r() - .5) * .74; Y[i] = .5 + (r() - .5) * .74 }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const px = (i + .5) / N * P, py = (j + .5) / N * P, cx = Math.floor(px), cy = Math.floor(py)
    let m = 9, m2 = 9, gx = 0, gy = 0
    for (let v = -2; v < 3; v++) for (let u = -2; u < 3; u++) {
      const k = ((cy + v + P * 2) % P) * P + (cx + u + P * 2) % P, dx = px - (cx + u + X[k]), dy = py - (cy + v + Y[k]), s = Math.hypot(dx, dy)
      if (s < m) { m2 = m; m = s; gx = dx / (s + 1e-4); gy = dy / (s + 1e-4) } else if (s < m2) m2 = s
    }
    const o = (j * N + i) * 4
    d[o] = Math.min(m, 1) * 255; d[o + 1] = (gx * .5 + .5) * 255; d[o + 2] = (gy * .5 + .5) * 255; d[o + 3] = Math.min(m2 - m, 1) * 255
  }
  const t = new THREE.DataTexture(d, N, N)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  return finish(t)
}
function finish(t) {
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.unpackAlignment = 4; t.needsUpdate = true
  return t
}

export const noiseU = { uN3: { value: volume() }, uC2: { value: cells() } }
export const NOISE = /* glsl */`
uniform highp sampler3D uN3;uniform sampler2D uC2;
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){return texture(uN3,p*.05).a;}
vec3 gvn(vec3 p){return texture(uN3,p*.05).rgb*3.-1.5;}
float fbm(vec3 p){return .55*vn(p)+.29*vn(p*2.03+7.1)+.16*vn(p*4.1+3.3);}
float fbm0(vec3 p){return .6*textureLod(uN3,p*.05,0.).a+.27*textureLod(uN3,(p*2.03+7.1)*.05,0.).a+.13*textureLod(uN3,(p*4.1+3.3)*.05,0.).a;}
vec4 cell(vec2 p){return texture(uC2,p*.0625);}
float line(float v,float w){float a=max(fwidth(v),1e-5);return (1.-smoothstep(max(w-a,0.),w+a,v))*min(1.,w/a*1.2);}
`
