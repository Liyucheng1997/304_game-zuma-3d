import * as THREE from 'three';

// 「数字雕刻」：用有符号距离场（SDF）捏形体，再用 Surface Nets 提取光滑网格，
// 顺便从距离场算出环境光遮蔽，写进顶点颜色。

// ---------- JS 端噪声 ----------
const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
export function noise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w);
}
export const fbm3 = (x, y, z) => noise3(x, y, z) * 0.55 + noise3(x * 2.1 + 3, y * 2.1, z * 2.1) * 0.3 + noise3(x * 4.3, y * 4.3 + 7, z * 4.3) * 0.15;

// ---------- 距离场图元与运算 ----------
export const S = {
  sphere: (cx, cy, cz, r) => (x, y, z) => Math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) - r,
  ell: (cx, cy, cz, rx, ry, rz) => (x, y, z) => {
    x = (x - cx) / rx; y = (y - cy) / ry; z = (z - cz) / rz;
    const k0 = Math.sqrt(x * x + y * y + z * z);
    const a = x / rx, b = y / ry, c = z / rz;
    const k1 = Math.sqrt(a * a + b * b + c * c);
    return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
  },
  // 两端半径不同的胶囊
  cone: (ax, ay, az, bx, by, bz, ra, rb = ra) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = dx * dx + dy * dy + dz * dz;
    return (x, y, z) => {
      const px = x - ax, py = y - ay, pz = z - az;
      let h = (px * dx + py * dy + pz * dz) / L; h = h < 0 ? 0 : h > 1 ? 1 : h;
      return Math.sqrt((px - dx * h) ** 2 + (py - dy * h) ** 2 + (pz - dz * h) ** 2) - (ra + (rb - ra) * h);
    };
  },
  box: (cx, cy, cz, hx, hy, hz, r = 0.05) => (x, y, z) => {
    const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r, c = Math.abs(z - cz) - hz + r;
    const A = a > 0 ? a : 0, B = b > 0 ? b : 0, C = c > 0 ? c : 0;
    return Math.sqrt(A * A + B * B + C * C) + Math.min(Math.max(a, b, c), 0) - r;
  },
  // 绕 y 轴的圆环，可压扁
  torus: (cx, cy, cz, R, r, sx = 1, sz = 1) => (x, y, z) => {
    x = (x - cx) / sx; z = (z - cz) / sz; y -= cy;
    const q = Math.sqrt(x * x + z * z) - R;
    return Math.sqrt(q * q + y * y) - r;
  },
  u: (k, ...fs) => (x, y, z) => {
    let d = fs[0](x, y, z);
    for (let i = 1; i < fs.length; i++) {
      const e = fs[i](x, y, z);
      if (k > 0) { const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; } else d = Math.min(d, e);
    }
    return d;
  },
  sub: (k, a, ...bs) => (x, y, z) => {
    let d = a(x, y, z);
    for (const b of bs) {
      const e = -b(x, y, z);
      const h = k > 0 ? Math.max(k - Math.abs(d - e), 0) / k : 0;
      d = Math.max(d, e) + h * h * k * 0.25;
    }
    return d;
  },
  int: (a, b) => (x, y, z) => Math.max(a(x, y, z), b(x, y, z)),
  mir: (f) => (x, y, z) => f(x < 0 ? -x : x, y, z),
  disp: (f, g) => (x, y, z) => f(x, y, z) + g(x, y, z),
  at: (f, px, py, pz, rx = 0, ry = 0, rz = 0, s = 1) => {
    const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).transpose().elements;
    return (x, y, z) => {
      x = (x - px) / s; y = (y - py) / s; z = (z - pz) / s;
      return f(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z) * s;
    };
  },
};

// ---------- 网格提取 ----------
/**
 * @param f 距离场
 * @param opt.color (x,y,z,nx,ny,nz,ao)=>[r,g,b]  线性颜色，会再乘 AO
 */
export function sculpt(f, { min, max, cell = 0.08, color = null, aoStep = 0.14, aoK = 1 }) {
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1, ny = Math.ceil((max[1] - min[1]) / cell) + 1, nz = Math.ceil((max[2] - min[2]) / cell) + 1;
  const val = new Float32Array(nx * ny * nz);
  const B = 5, half = B * cell * 0.87;
  const id = (i, j, k) => i + nx * (j + ny * k);
  for (let c = 0; c < nz; c += B) for (let b = 0; b < ny; b += B) for (let a = 0; a < nx; a += B) {
    const d = f(min[0] + (a + B / 2) * cell, min[1] + (b + B / 2) * cell, min[2] + (c + B / 2) * cell);
    const skip = Math.abs(d) > half * 1.7 + cell; // 远离表面的整块直接跳过
    for (let k = c; k < Math.min(c + B, nz); k++) for (let j = b; j < Math.min(b + B, ny); j++) for (let i = a; i < Math.min(a + B, nx); i++)
      val[id(i, j, k)] = skip ? d : f(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
  }

  const vi = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [], idx = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0;
    for (let q = 0; q < 8; q++) { cv[q] = val[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (cv[q] < 0) m |= 1 << q; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [p, q] of E) {
      if ((cv[p] < 0) === (cv[q] < 0)) continue;
      const t = cv[p] / (cv[p] - cv[q]);
      sx += (p & 1) + ((q & 1) - (p & 1)) * t;
      sy += ((p >> 1) & 1) + (((q >> 1) & 1) - ((p >> 1) & 1)) * t;
      sz += (p >> 2) + ((q >> 2) - (p >> 2)) * t;
      n++;
    }
    vi[id(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + sx / n) * cell, min[1] + (j + sy / n) * cell, min[2] + (k + sz / n) * cell);
  }
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = val[id(i, j, k)] < 0;
    if (s !== (val[id(i + 1, j, k)] < 0)) quad(vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j, k)], vi[id(i, j - 1, k)], !s);
    if (s !== (val[id(i, j + 1, k)] < 0)) quad(vi[id(i - 1, j, k - 1)], vi[id(i - 1, j, k)], vi[id(i, j, k)], vi[id(i, j, k - 1)], !s);
    if (s !== (val[id(i, j, k + 1)] < 0)) quad(vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], vi[id(i, j, k)], vi[id(i - 1, j, k)], !s);
  }

  const N = pos.length / 3, nor = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const e = cell * 0.6;
  for (let v = 0; v < N; v++) {
    let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
    const L = Math.hypot(gx, gy, gz) || 1; gx /= L; gy /= L; gz /= L;
    const d = Math.max(-cell * 0.5, Math.min(cell * 0.5, f(x, y, z))); // 牛顿一步贴合真实表面
    pos[v * 3] = x -= gx * d; pos[v * 3 + 1] = y -= gy * d; pos[v * 3 + 2] = z -= gz * d;
    nor[v * 3] = gx; nor[v * 3 + 1] = gy; nor[v * 3 + 2] = gz;
    let occ = 0, w = 1;
    for (let s = 1; s <= 4; s++) { const h = aoStep * s * s * 0.5; occ += w * Math.max(0, h - f(x + gx * h, y + gy * h, z + gz * h)) / h; w *= 0.7; }
    const ao = Math.max(0.12, 1 - occ * 0.42 * aoK);
    const c = color ? color(x, y, z, gx, gy, gz, ao) : [1, 1, 1];
    col[v * 3] = c[0] * ao; col[v * 3 + 1] = c[1] * ao; col[v * 3 + 2] = c[2] * ao;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

export const mixC = (a, b, t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
export const sstep = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
