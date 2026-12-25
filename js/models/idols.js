import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { S, sculpt, fbm3, noise3, mixC, sstep } from '../core/sculpt.js';
import { M, detail } from '../core/materials.js';
import { featherGeo } from './flora.js';

const { sphere, ell, cone, box, torus, u, sub, mir, disp, at } = S;
const cache = {};
const once = (k, f) => (cache[k] ??= f());
const mesh = (g, m, shadow = true) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = shadow; return o; };

// ---------- 骷髅 ----------
const boneColor = (x, y, z, nx, ny, nz, ao) => {
  const n = fbm3(x * 2.2, y * 2.2, z * 2.2);
  let c = mixC([0.62, 0.5, 0.31], [0.34, 0.22, 0.1], n * 1.2 - 0.15);
  const crack = Math.abs(noise3(x * 1.7 + 4, y * 1.7, z * 1.7) - 0.5);
  c = mixC([0.16, 0.09, 0.04], c, sstep(0.0, 0.022, crack));
  return mixC([0.12, 0.05, 0.02], c, sstep(0.25, 0.75, ao));
};
function skullTopGeo() {
  return once('skullTop', () => {
    let f = u(0.4,
      ell(0, 1.75, -0.45, 1.62, 1.42, 1.75),
      ell(0, 1.45, 0.75, 1.28, 0.75, 0.75),
      mir(ell(1.12, 1.05, 0.72, 0.42, 0.34, 0.5)),
      box(0, 0.72, 0.95, 0.82, 0.34, 0.52, 0.28));
    f = u(0.18, f, mir(cone(0.25, 1.95, 1.32, 1.18, 2.08, 0.95, 0.17, 0.2)));           // 眉骨
    f = u(0.12, f, mir(cone(1.2, 1.05, 0.7, 1.45, 1.2, -0.5, 0.14, 0.13)));              // 颧弓
    f = sub(0.12, f, mir(at(ell(0, 0, 0, 0.46, 0.43, 0.6), 0.6, 1.52, 1.45, 0, 0.2, -0.18))); // 眼窝
    f = sub(0.08, f, mir(cone(0.07, 1.24, 1.5, 0.17, 0.97, 1.5, 0.1, 0.17)));           // 鼻孔
    f = sub(0.1, f, mir(ell(1.62, 1.45, 0.15, 0.3, 0.5, 0.55)));                         // 太阳穴
    f = sub(0.15, f, ell(0, 0.1, -0.1, 0.92, 0.95, 1.5));                                // 口腔
    const teeth = [];
    for (let i = 0; i < 4; i++) { const a = 0.13 + i * 0.27; teeth.push(at(box(0, 0, 0, 0.115, 0.25 - i * 0.015, 0.11, 0.07), Math.sin(a) * 1.02, 0.3, 0.42 + Math.cos(a) * 1.02, 0.05, a, 0)); }
    f = u(0.03, f, mir(u(0, ...teeth)));
    f = disp(f, (x, y, z) => (noise3(x * 3, y * 3, z * 3) - 0.5) * 0.05);
    return sculpt(f, { min: [-2, -0.2, -2.4], max: [2, 3.4, 2], cell: 0.062, aoStep: 0.17, color: (x, y, z, a, b, c, ao) => {
      const t = y < 0.52 && z > 0.6 ? 0.8 : 0; let k = mixC(boneColor(x, y, z, a, b, c, ao), [0.95, 0.85, 0.6], t);
      const ax = Math.abs(x), eye = Math.hypot((ax - 0.6) / 0.5, (y - 1.52) / 0.47); if (z > 0.7) k = mixC([0.05, 0.02, 0.012], k, sstep(0.72, 1.12, eye));
      if (z > 1.0 && Math.hypot(ax - 0.12, (y - 1.09) * 0.7) < 0.17) k = [0.05, 0.02, 0.012];
      // 额头与颧骨的仪式彩绘
      if (z > 0.2 && y > 2.02 && y < 2.12) k = mixC(k, [0.5, 0.04, 0.02], 0.75); if (z > 0.6 && Math.abs(ax - 1.02) < 0.035 && y > 0.75 && y < 1.2) k = mixC(k, [0.02, 0.3, 0.3], 0.8);
      return k;
    } });
  });
}
function skullJawGeo() {
  return once('skullJaw', () => {
    let f = mir(u(0.2, cone(1.32, 0.75, -0.85, 1.25, 0.18, -0.35, 0.22, 0.28), cone(1.25, 0.18, -0.35, 0.92, 0.08, 1.1, 0.28, 0.26), cone(0.92, 0.08, 1.1, 0, -0.06, 1.62, 0.26, 0.2)));
    const teeth = [];
    for (let i = 0; i < 3; i++) teeth.push(at(box(0, 0, 0, 0.1, 0.19 - i * 0.02, 0.1, 0.06), 0.9 - 0.02 * i + 0.1 * i, 0.38, 1.05 - i * 0.3, 0, 1, 0));
    f = u(0.03, f, mir(u(0, ...teeth)));
    return sculpt(f, { min: [-1.8, -0.4, -1.4], max: [1.8, 1.2, 2], cell: 0.062, color: boneColor });
  });
}
const flameTex = () => once('glowTex', () => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.25, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
});
export function glowSprite(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(size); return s;
}

/** 骷髅头（终点与首领共用）。原点在地面、面朝 +z。open: 0~1 张嘴 */
export function buildSkull({ eye = 0xff3a10, tint = 0xffffff, crown = true } = {}) {
  const g = new THREE.Group();
  const bone = detail(new THREE.MeshStandardMaterial({ vertexColors: true, color: tint, roughness: 0.62 }), { scale: 2.6, bump: 0.05, vary: 0.2 });
  const jaw = mesh(skullJawGeo(), bone); g.add(jaw);
  const hinge = new THREE.Group(); hinge.position.set(0, 0.75, -0.95); g.add(hinge);
  const top = new THREE.Group(); top.position.set(0, -0.75, 0.95); hinge.add(top);
  top.add(mesh(skullTopGeo(), bone));
  const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(eye).multiplyScalar(4) });
  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 12), eyeMat); e.position.set(sx * 0.57, 1.5, 1.18); top.add(e);
    const s = glowSprite(eye, 1); s.position.set(sx * 0.57, 1.52, 1.45); top.add(s); eyes.push(s);
  }
  if (crown) {
    const gold = M.gold();
    const band = new THREE.TorusGeometry(1.5, 0.12, 12, 60); band.rotateX(Math.PI / 2); band.scale(1.02, 1.5, 1.1);
    const b = mesh(band, gold); b.position.set(0, 2.3, -0.42); b.rotation.x = -0.16; top.add(b);
    const sp = [];
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.3; const c = new THREE.ConeGeometry(0.2, i % 2 ? 0.45 : 0.75, 4); c.scale(1, 1, 0.35); c.translate(0, i % 2 ? 0.25 : 0.4, 0); c.rotateX(0.35); c.rotateY(a); c.translate(Math.sin(a) * 1.5, 0.05, Math.cos(a) * 1.62); sp.push(c); }
    const cr = mesh(mergeGeometries(sp), gold); cr.position.copy(b.position); cr.rotation.copy(b.rotation); top.add(cr);
    const jewel = mesh(new THREE.OctahedronGeometry(0.24, 1), M.gem(0x18d8ff, 0.8)); jewel.position.set(0, 2.32, 1.36); jewel.scale.z = 0.6; top.add(jewel);
  }
  return {
    group: g, top, jaw, eyeMat, eyes, baseEye: new THREE.Color(eye),
    set(open, glow) {
      hinge.rotation.x = -(0.12 + open * 0.62);
      eyeMat.color.copy(this.baseEye).multiplyScalar(1.5 + glow * 5);
      for (const s of eyes) { s.scale.setScalar(0.5 + glow * 1.2); s.material.opacity = 0.2 + glow * 0.6; }
    },
  };
}

/** 终点：地面石坑 + 骷髅 */
export function buildGoal(theme) {
  const g = new THREE.Group();
  const stone = M.stone(theme.stone, { scale: 1.3, moss: theme.moss * 0.6, mossColor: theme.mossC });
  const plate = new THREE.CylinderGeometry(2.1, 2.3, 0.22, 10); const p = mesh(plate, stone); p.position.set(0, 0.08, -0.45); g.add(p);
  const pit = new THREE.Mesh(new THREE.CircleGeometry(1.0, 40), new THREE.MeshBasicMaterial({ color: 0x030101 })); pit.rotation.x = -Math.PI / 2; pit.position.set(0, 0.21, -0.35); pit.scale.y = 1.4; g.add(pit);
  const glow = glowSprite(0xff3a08, 3); glow.position.set(0, 0.6, -0.1); g.add(glow);
  const sk = buildSkull({ eye: theme.skullEye ?? 0xff3a10 }); sk.group.position.y = 0.12; g.add(sk.group);
  return {
    group: g, skull: sk, open: 0,
    update(t, danger, dt, force) {
      const target = force ? 1 : THREE.MathUtils.smoothstep(danger, 0.55, 0.92) * (0.9 + Math.sin(t * 7) * 0.1);
      this.open += (target - this.open) * Math.min(1, dt * 6);
      sk.set(0.28 + this.open * 0.72, 0.35 + danger * 0.65 + Math.sin(t * 6) * 0.15 * danger);
      sk.group.rotation.z = Math.sin(t * 1.1) * 0.02 + (danger > 0.8 ? Math.sin(t * 38) * 0.018 : 0);
      glow.material.opacity = 0.2 + this.open * 0.7;
    },
  };
}

// ---------- 羽蛇神石门 ----------
function serpentGeo() {
  return once('serpent', () => {
    let f = u(0.35,
      cone(0, 1.55, -1.6, 0, 1.75, 0.9, 1.25, 1.0),
      ell(0, 1.75, 1.5, 0.98, 0.72, 0.95),
      mir(box(1.12, 0.55, -0.9, 0.42, 0.7, 1.7, 0.18)));
    f = u(0.2, f,
      mir(ell(0.92, 2.42, 0.05, 0.5, 0.46, 0.6)),
      mir(cone(0.55, 2.75, 0.75, 1.3, 2.75, -0.45, 0.16, 0.24)),
      mir(cone(0.42, 2.25, 1.95, 0.6, 2.38, 1.55, 0.2, 0.22)),
      cone(0, 2.7, 0.6, 0, 2.75, -1.8, 0.2, 0.32));
    f = sub(0.08, f, mir(sphere(0.98, 2.42, 0.42, 0.3)));
    f = sub(0.12, f, cone(0, 0.72, 5, 0, 0.72, -4, 1.0), box(0, 0.1, 1, 0.98, 0.62, 5, 0.1));
    const fang = mir(u(0, cone(0.72, 1.45, 2.0, 0.78, 0.55, 2.14, 0.2, 0.03), cone(0.97, 1.4, 1.25, 1.0, 0.8, 1.32, 0.16, 0.03), cone(0.28, 1.5, 2.28, 0.28, 1.08, 2.36, 0.13, 0.05)));
    f = u(0.06, f, fang);
    f = sub(0.03, f, mir(sphere(0.4, 2.32, 2.16, 0.09)));
    // 鳞片刻线
    f = disp(f, (x, y, z) => { if (z > 0.6 || y < 1.4) return (noise3(x * 4, y * 4, z * 4) - 0.5) * 0.05; const a = Math.atan2(y - 1.5, x) * 4.2, b = z * 2.6; const r = Math.floor(b); const k = Math.abs(((a + (r & 1) * 0.5) % 1 + 1) % 1 - 0.5) + Math.abs((b - r) - 0.5) * 0.8; return 0.06 * sstep(0.45, 0.72, k) - 0.02; });
    return sculpt(f, { min: [-2, -0.15, -3.2], max: [2, 3.4, 2.8], cell: 0.07, aoStep: 0.17, color: (x, y, z, nx, ny, nz, ao) => {
      const ax = Math.abs(x), n = fbm3(x * 2, y * 2, z * 2);
      let c = [0.42, 0.4, 0.34];
      const worn = sstep(0.72, 0.56, n);
      if (y > 1.35) c = mixC(c, mixC([0.02, 0.3, 0.26], [0.03, 0.42, 0.2], sstep(1.6, 2.6, y)), worn * 0.92);
      if (z > 0.9 && y > 1.2) c = mixC(c, [0.55, 0.05, 0.025], worn * 0.9 * sstep(1.45, 1.55, z + (y - 1.9) * 0.5)); if (z > 0.6 && Math.abs(z + (y - 1.9) * 0.5 - 1.42) < 0.07) c = [0.85, 0.5, 0.06];
      if (Math.hypot(ax - 0.95, y - 2.5, z - 0.1) < 0.72) c = mixC(c, [0.85, 0.5, 0.08], 0.7 * worn);
      if (y < 1.25 && ax < 1.05 && z < 1.9) c = [0.05, 0.015, 0.012];
      if (y < 1.42 && fang(x, y, z) < 0.03) return [0.95 / ao, 0.88 / ao, 0.64 / ao];
      return mixC([0.06, 0.05, 0.04], c, sstep(0.2, 0.7, ao));
    } });
  });
}
export function buildGate(theme) {
  const g = new THREE.Group();
  g.add(mesh(serpentGeo(), detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), { scale: 1.8, bump: 0.05, vary: 0.35, moss: theme.moss * 0.12, mossColor: theme.mossC })));
  const eyeM = new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.accent).multiplyScalar(2.5) });
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 12), eyeM); e.position.set(sx * 0.98, 2.42, 0.34); g.add(e);
    const s = glowSprite(theme.accent, 0.9); s.material.opacity = 0.55; s.position.set(sx * 1.02, 2.5, 0.7); g.add(s);
  }
  // 颈后的石羽冠
  const pal = [[0.03, 0.4, 0.33], [0.6, 0.07, 0.03], [0.8, 0.45, 0.05]];
  const fs = [];
  for (let r = 0; r < 2; r++) for (let i = -5; i <= 5; i++) {
    const a = i * 0.27; const f = featherGeo({ len: 1.5 - r * 0.45, width: 0.3, color: pal[(i + 9 + r) % 3], tip: pal[(i + 10 + r) % 3], bend: 0.15 });
    f.rotateX(-1.05 + r * 0.12); f.rotateZ(-a); f.translate(Math.sin(a) * 1.15, 1.45 + Math.cos(a) * 1.0, -0.75 + r * 0.35); fs.push(f);
  }
  g.add(mesh(mergeGeometries(fs), M.leaf({ wind: 0.03, glow: 0.05 })));
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1.05, 30), new THREE.MeshBasicMaterial({ color: 0x000000 })); hole.position.set(0, 0.8, -2.2); g.add(hole);
  return g;
}

// ---------- 首领：骷髅祭司 ----------
export function buildBossModel(variant = 0) {
  const g = new THREE.Group();
  const sk = buildSkull({ eye: variant ? 0xb03cff : 0x2cff9a, tint: variant ? 0xcdb4ff : 0xffffff });
  sk.group.rotation.x = -0.32; g.add(sk.group);
  const pals = [[[0.02, 0.45, 0.38], [0.8, 0.06, 0.03], [0.95, 0.55, 0.04], [0.02, 0.2, 0.7]], [[0.3, 0.03, 0.6], [0.75, 0.04, 0.2], [0.95, 0.5, 0.05], [0.05, 0.1, 0.5]]][variant];
  const fs = [];
  for (let r = 0; r < 3; r++) { const n = 6 - r; for (let i = -n; i <= n; i++) {
    const a = i * (0.21 + r * 0.02); const f = featherGeo({ len: 3.4 - r * 0.85 - Math.abs(i) * 0.09, width: 0.34, color: pals[(i + 12 + r) % 4], tip: pals[(i + 13 + r) % 4], bend: 0.12 });
    f.rotateX(-1.2 + r * 0.12); f.rotateZ(-a); f.translate(Math.sin(a) * 1.35, 2.0 + Math.cos(a) * 0.7, -1.1 + r * 0.32); fs.push(f);
  } }
  const crest = mesh(mergeGeometries(fs), M.leaf({ wind: 0.12, glow: 0.12 })); sk.top.add(crest);
  const gold = M.gold();
  for (const sx of [-1, 1]) { // 耳饰
    const d = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 28), gold); d.rotation.z = Math.PI / 2; d.position.set(sx * 1.72, 1.25, -0.3); sk.top.add(d);
    const j = mesh(new THREE.SphereGeometry(0.2, 16, 12), M.gem(variant ? 0xff2a6a : 0x12d8b0, 0.7)); j.position.set(sx * 1.82, 1.25, -0.3); j.scale.x = 0.6; sk.top.add(j);
  }
  // 漂浮的骨手
  const handG = once('hand', () => {
    const parts = [ell(0, 0, 0, 0.42, 0.18, 0.45)];
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.25, k = 1 - Math.abs(i - 1.4) * 0.1; parts.push(cone(x, 0.02, 0.35, x * 1.35, 0.14, 0.35 + 0.42 * k, 0.09, 0.075), cone(x * 1.35, 0.14, 0.35 + 0.42 * k, x * 1.5, -0.06, 0.35 + 0.82 * k, 0.085, 0.045), sphere(x * 1.35, 0.14, 0.35 + 0.42 * k, 0.115)); }
    parts.push(cone(-0.35, 0, 0, -0.72, 0.05, 0.32, 0.1, 0.08), cone(-0.72, 0.05, 0.32, -0.72, -0.05, 0.65, 0.08, 0.045), cone(0, 0, -0.3, 0, 0.02, -0.85, 0.18, 0.2));
    return sculpt(u(0.06, ...parts), { min: [-1.1, -0.4, -1.2], max: [1, 0.5, 1.4], cell: 0.045, color: boneColor });
  });
  const hm = detail(new THREE.MeshStandardMaterial({ vertexColors: true, color: variant ? 0xcdb4ff : 0xffffff, roughness: 0.6 }), { scale: 3, vary: 0.2 });
  const hands = [-1, 1].map((sx) => { const h = mesh(handG, hm); h.scale.set(sx * 1.5, 1.5, 1.5); g.add(h); return h; });
  const aura = glowSprite(variant ? 0x8a20ff : 0x10c070, 9); aura.position.set(0, 1.5, -1.5); aura.material.opacity = 0.35; g.add(aura);
  return { group: g, skull: sk, hands, aura };
}

/** 黄金神像币 */
export function buildCoin() {
  const g = new THREE.Group();
  const gold = M.gold();
  const prof = [[0, -0.1], [0.62, -0.1], [0.72, -0.06], [0.72, 0.06], [0.62, 0.1], [0.56, 0.05], [0, 0.05]].map((p) => new THREE.Vector2(...p));
  const c = mesh(new THREE.LatheGeometry(prof, 40), gold); c.rotation.x = Math.PI / 2; g.add(c);
  for (const s of [-1, 1]) {
    const star = []; for (let i = 0; i < 8; i++) { const b = new THREE.ConeGeometry(0.09, 0.24, 4); b.translate(0, 0.36, 0); b.rotateZ((i / 8) * Math.PI * 2); star.push(b); }
    const m = mesh(mergeGeometries(star), gold); m.position.z = s * 0.08; m.scale.z = 0.5; g.add(m);
    const j = mesh(new THREE.SphereGeometry(0.2, 20, 14), M.gem(0xff2a18, 0.8)); j.position.z = s * 0.07; j.scale.z = 0.5; g.add(j);
  }
  g.add(glowSprite(0xffb020, 2.6));
  return g;
}

/** 首领吐出的诅咒骷髅弹 */
export function buildCurse(color) {
  const g = new THREE.Group();
  const m = mesh(skullTopGeo(), detail(new THREE.MeshStandardMaterial({ vertexColors: true, emissive: color, emissiveIntensity: 0.5 }), {}));
  m.scale.setScalar(0.42); m.position.y = -0.5; g.add(m);
  g.add(glowSprite(color, 3.2));
  return g;
}
