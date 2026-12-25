import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 叶片类几何都带 uv.y（0 根 → 1 尖），风的摆动按它加权
const prng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export { prng };

/** 一片沿 +z 伸展、弯曲下垂的叶子 */
export function bladeGeo({ len = 2, width = 0.5, fold = 0.25, up = 0.9, droop = 1.4, segs = 10, color = [0.05, 0.25, 0.03], tip = null, vein = 1.5, shape = 0.9, notch = 0 }) {
  tip = tip || color;
  const pos = [], uv = [], col = [], idx = [];
  let y = 0, z = 0;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, a = up - droop * t;
    if (i) { y += (Math.sin(a) * len) / segs; z += (Math.cos(a) * len) / segs; }
    let w = width * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.06)), shape);
    if (notch && i % 2) w *= 1 - notch;
    for (let s = -1; s <= 1; s++) {
      pos.push(s * w, y + Math.abs(s) * w * fold, z);
      uv.push(s * 0.5 + 0.5, t);
      const k = s === 0 ? vein : 1;
      for (let c = 0; c < 3; c++) col.push((color[c] + (tip[c] - color[c]) * t) * k * (0.45 + 0.55 * Math.min(1, t * 2.5)));
    }
    if (i) { const b = i * 3, p = b - 3; idx.push(p, p + 1, b, p + 1, b + 1, b, p + 1, p + 2, b + 1, p + 2, b + 2, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** 羽毛：羽轴 + 锯齿羽片 + 眼斑 */
export function featherGeo({ len = 1.5, width = 0.25, color, tip, bend = 0.3 }) {
  const g = bladeGeo({ len, width, fold: 0.18, up: bend, droop: bend * 1.8, segs: 16, color, tip, vein: 1.6, shape: 0.55, notch: 0.1 });
  const c = g.attributes.color, u = g.attributes.uv;
  for (let i = 0; i < c.count; i++) { const t = u.getY(i); if (t > 0.74 && t < 0.86) c.setXYZ(i, 0.95, 0.75, 0.2); }
  return g;
}

/** 羽状复叶（蕨、棕榈） */
function frondGeo({ len = 2.4, leaf = 0.55, pairs = 12, up = 1, droop = 1.7, color, tip, lw = 0.07, hang = 0.25 }) {
  const parts = [bladeGeo({ len, width: 0.035, up, droop, segs: 8, color: [0.12, 0.14, 0.04] })];
  let y = 0, z = 0; const n = pairs;
  for (let i = 1; i <= n; i++) {
    const t = i / n, a = up - droop * t; y += (Math.sin(a) * len) / n; z += (Math.cos(a) * len) / n;
    const L = leaf * Math.sin(Math.PI * (t * 0.85 + 0.13));
    for (const s of [-1, 1]) {
      const b = bladeGeo({ len: L, width: lw, up: 0.1, droop: hang * 3, segs: 3, color, tip, fold: 0.3 });
      const uv = b.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, t);
      b.rotateY(s * (1.25 - t * 0.6)); b.rotateX(-a * 0.5); b.translate(0, y, z); parts.push(b);
    }
  }
  return mergeGeometries(parts);
}

const radial = (n, make, r) => { const ps = []; for (let i = 0; i < n; i++) { const g = make(i, r); g.rotateY((i / n) * Math.PI * 2 + (r() - 0.5) * 0.5); ps.push(g); } return mergeGeometries(ps); };

export const PLANTS = {
  banana: (c = [0.05, 0.3, 0.03]) => { const r = prng(3); return radial(9, (i) => bladeGeo({ len: 2.2 + r() * 1, width: 0.42 + r() * 0.12, up: 1.25 - (i % 3) * 0.3, droop: 1.7, segs: 14, color: c, tip: [c[0] * 2.4, c[1] * 1.5, c[2]], notch: 0.16 }), r); },
  fern: (c = [0.05, 0.26, 0.04]) => { const r = prng(5); return radial(9, () => frondGeo({ len: 1.9 + r() * 0.6, up: 0.95 + r() * 0.25, droop: 1.6, color: c, tip: [c[0] * 2.5, c[1] * 1.6, c[2]] }), r); },
  brom: (c = [0.05, 0.25, 0.06], t = [0.9, 0.08, 0.06]) => { const r = prng(8); return mergeGeometries([
    radial(12, () => bladeGeo({ len: 1.2 + r() * 0.3, width: 0.13, up: 0.75 + r() * 0.2, droop: 1.1, segs: 7, color: c, tip: [c[0] * 2, c[1] * 1.4, c[2]] }), r),
    radial(9, () => bladeGeo({ len: 0.75, width: 0.12, up: 1.25, droop: 0.9, segs: 6, color: t, tip: [t[0], t[1] * 4, t[2]] }), r)]); },
  grass: (c = [0.08, 0.27, 0.03]) => { const r = prng(9); return radial(11, () => bladeGeo({ len: 0.4 + r() * 0.35, width: 0.035, up: 1.2 + r() * 0.3, droop: 0.9, segs: 4, color: c, tip: [c[0] * 2.6, c[1] * 1.7, c[2]] }), r); },
  flower: (c = [0.9, 0.25, 0.5]) => { const r = prng(11); const ps = []; for (let k = 0; k < 4; k++) { const f = radial(6, () => bladeGeo({ len: 0.26, width: 0.1, up: 0.6, droop: 0.8, segs: 4, color: [0.95, 0.7, 0.1], tip: c, shape: 0.7 }), r); f.translate((r() - 0.5) * 0.7, 0.28 + r() * 0.25, (r() - 0.5) * 0.7); ps.push(f); } ps.push(PLANTS.grass()); return mergeGeometries(ps); },
  agave: (c = [0.12, 0.26, 0.17]) => { const r = prng(13); return radial(16, (i) => bladeGeo({ len: 1.2 + r() * 0.35, width: 0.17, fold: 0.5, up: 1.35 - (i % 4) * 0.28, droop: 0.15, segs: 6, color: c, tip: [0.45, 0.3, 0.1], shape: 0.7 }), r); },
  palmTop: (c = [0.05, 0.24, 0.03]) => { const r = prng(17); return radial(12, (i) => frondGeo({ len: 3.6 + r() * 0.8, leaf: 1.25, pairs: 18, up: 0.75 - (i % 3) * 0.25, droop: 1.35, color: c, tip: [c[0] * 2.4, c[1] * 1.5, c[2]], lw: 0.085, hang: 0.4 }), r); },
  lily: () => { const g = new THREE.CircleGeometry(0.7, 22, 0.25, Math.PI * 2 - 0.5); g.rotateX(-Math.PI / 2); const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = i ? 1 : 1.8; c.set([0.03 * k, 0.2 * k, 0.06 * k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const uv = g.attributes.uv; for (let i = 0; i < n; i++) uv.setY(i, 0.2); return g; },
};

/** 六棱晶簇 */
export function crystalGeo(seed = 1) {
  const r = prng(seed), ps = [];
  for (let i = 0; i < 7; i++) {
    const h = (i ? 0.6 : 1.7) + r() * 0.9, w = 0.14 + r() * 0.14;
    const a = new THREE.CylinderGeometry(w * 0.9, w, h, 6, 1); a.translate(0, h / 2, 0);
    const b = new THREE.ConeGeometry(w * 0.9, w * 2, 6); b.translate(0, h + w, 0);
    const m = mergeGeometries([a, b]); m.rotateX(i ? 0.25 + r() * 0.5 : 0.06); m.rotateY((i / 6) * Math.PI * 2 + r()); ps.push(m);
  }
  const g = mergeGeometries(ps).toNonIndexed(); g.computeVertexNormals(); return g;
}

/** 分棱仙人掌 */
export function cactusGeo() {
  const col = (h, rad) => {
    const g = new THREE.CapsuleGeometry(rad, h, 10, 44); const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = Math.atan2(v.z, v.x), k = 0.86 + 0.14 * Math.abs(Math.cos(a * 5.5)); p.setXYZ(i, v.x * k, v.y, v.z * k); }
    g.translate(0, h / 2 + rad * 0.5, 0); return g;
  };
  const m = col(2.6, 0.42), a1 = col(0.95, 0.26), a2 = col(0.7, 0.24);
  const b1 = col(0.5, 0.24); b1.rotateZ(-Math.PI / 2); b1.translate(0.15, 1.3, 0); a1.translate(0.95, 1.25, 0);
  const b2 = col(0.4, 0.22); b2.rotateZ(Math.PI / 2); b2.translate(-0.15, 1.75, 0); a2.translate(-0.88, 1.7, 0);
  const g = mergeGeometries([m, a1, b1, a2, b2]); g.computeVertexNormals(); return g;
}
