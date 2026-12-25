import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { S, sculpt, noise3, fbm3, mixC, sstep } from '../core/sculpt.js';
import { M, detail } from '../core/materials.js';
import { featherGeo } from './flora.js';
import { BALL_Y } from '../game/levels.js';

export const MOUTH = new THREE.Vector3(0, BALL_Y + 0.1, 1.72);
export const BACK = new THREE.Vector3(0, 2.42, -1.0);

/** 翡翠神蛙：SDF 雕刻的身体 + 金饰 + 可动的眼睛与喉囊。面朝 +z。 */
export function buildFrog() {
  const { sphere, ell, cone, torus, u, sub, mir, disp } = S;
  const g = new THREE.Group();

  // ---- 身体 ----
  const toes = (x, y, z, dirs, r) => dirs.map(([dx, dz]) => u(0.06, cone(x, y, z, x + dx, y - 0.06, z + dz, r, r * 0.62), sphere(x + dx, y - 0.03, z + dz, r * 1.25)));
  const legs = mir(u(0.16,
    cone(1.05, 0.95, -1.35, 2.0, 0.98, -0.45, 0.72, 0.5),
    cone(2.0, 0.95, -0.45, 2.02, 0.42, -1.75, 0.44, 0.27),
    cone(2.02, 0.36, -1.7, 2.25, 0.2, -0.95, 0.24, 0.2),
    ...toes(2.25, 0.18, -0.95, [[0.62, 0.35], [0.4, 0.62], [0.05, 0.72]], 0.13),
    cone(1.05, 1.15, 0.35, 1.72, 0.72, 0.75, 0.46, 0.32),
    cone(1.72, 0.72, 0.75, 1.42, 0.25, 1.35, 0.31, 0.2),
    ...toes(1.42, 0.18, 1.38, [[0.55, 0.08], [0.42, 0.42], [0.05, 0.55], [-0.22, 0.4]], 0.115),
  ));
  const warts = mir(u(0.08, sphere(0.62, 2.0, -0.35, 0.15), sphere(0.95, 1.83, -0.8, 0.17), sphere(0.72, 1.78, -1.75, 0.15), sphere(1.15, 1.55, -1.4, 0.16), sphere(1.2, 1.62, -0.25, 0.12), sphere(0.4, 1.72, -2.05, 0.12)));
  let body = u(0.45,
    ell(0, 1.12, -0.95, 1.62, 1.02, 1.72),
    ell(0, 1.42, 0.55, 1.55, 0.86, 1.28),
    mir(sphere(0.82, 2.02, 0.62, 0.52)),
  );
  const torso = body;
  body = u(0.22, body, legs);
  body = u(0.14, body, warts, mir(cone(0.95, 1.78, 0.1, 0.75, 1.75, -1.9, 0.12, 0.05))); // 背侧褶
  body = u(0.1, body, mir(ell(0.2, 1.9, 1.62, 0.1, 0.07, 0.1))); // 鼻
  // 张开的嘴：挖出容纳珠子的口腔，再加一圈嘴唇
  body = sub(0.12, body, sphere(MOUTH.x, MOUTH.y + 0.03, MOUTH.z + 0.1, 0.9));
  const lip = (x, y, z) => { const dx = x, dy = y - MOUTH.y, dz = z - (MOUTH.z + 0.1); const a = Math.hypot(dx * 0.92, dy * 1.05) - 0.9; return Math.hypot(a, dz + 0.32 + dx * dx * 0.12) - 0.12; };
  body = u(0.12, body, lip);
  body = sub(0.03, body, mir(sphere(0.2, 1.97, 1.72, 0.045)));
  const skinF = disp(body, (x, y, z) => (noise3(x * 5, y * 5, z * 5) - 0.5) * 0.035);
  const geo = sculpt(skinF, {
    min: [-3.3, -0.1, -3], max: [3.3, 2.9, 2.6], cell: 0.062, aoStep: 0.16, aoK: 0.9,
    color: (x, y, z, nx, ny, nz) => {
      const ax = Math.abs(x);
      let c = mixC([0.01, 0.1, 0.025], [0.04, 0.3, 0.03], fbm3(x * 1.4, y * 1.4, z * 1.4) * 1.3 - 0.1);
      c = mixC(c, [0.2, 0.5, 0.03], sstep(1.2, 2.3, y) * 0.5);
      const sp = noise3(x * 2.3 + 9, y * 2.3, z * 2.3); // 斑点，外圈发亮
      c = mixC(c, [0.5, 0.75, 0.1], sstep(0.62, 0.67, sp) * (ny > 0.1 ? 0.8 : 0));
      c = mixC(c, [0.008, 0.07, 0.03], sstep(0.68, 0.73, sp) * (ny > 0.1 ? 1 : 0));
      const belly = sstep(0.15, -0.55, ny) * sstep(2.0, 1.0, y);
      c = mixC(c, [0.78, 0.72, 0.32], belly * 0.85);
      const eye = Math.hypot(ax - 0.82, y - 2.02, z - 0.62); c = mixC(c, [0.45, 0.72, 0.08], sstep(0.72, 0.5, eye) * 0.7);
      const m = Math.hypot(x, y - MOUTH.y, z - MOUTH.z - 0.1);
      if (m < 0.96 && z > 0.5) c = mixC([0.35, 0.02, 0.03], c, sstep(0.9, 0.96, m));
      const lp = lip(x, y, z); c = mixC([0.75, 0.72, 0.2], c, sstep(0.0, 0.06, lp));
      if (y < 0.36 && ax > 1.2) c = mixC([0.85, 0.42, 0.04], c, sstep(0.16, 0.36, y)); // 橙色脚趾
      return c;
    },
  });
  const skin = detail(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.22 }), { scale: 4, bump: 0.05, vary: 0.22, rough: 0.12, glow: 0.12, rim: 0.06, rimColor: 0xb6ff7a });
  const bodyMesh = new THREE.Mesh(geo, skin);
  bodyMesh.castShadow = bodyMesh.receiveShadow = true;
  g.add(bodyMesh);

  // ---- 金饰：项圈、背盘、臂环 ----
  const gold = M.gold({ vc: true });
  const add = (geom, mat, x = 0, y = 0, z = 0, p = g) => { const m = new THREE.Mesh(geom, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
  const collarBase = (x, y, z) => { // 贴着身体的项圈：身体外扩与斜切薄板求交
    const s = z + 0.42 - (y - 1.4) * 0.12;
    return Math.max(torso(x, y, z) - 0.09, Math.abs(s) - 0.15, 0.75 - y);
  };
  const collar = sculpt(u(0.05, collarBase, (x, y, z) => { const s = Math.abs(z + 0.42 - (y - 1.4) * 0.12) - 0.15; return Math.max(Math.hypot(torso(x, y, z) - 0.08, s) - 0.05, 0.75 - y); }),
    { min: [-2.1, 0.6, -0.9], max: [2.1, 2.7, 0.6], cell: 0.05, aoStep: 0.06 });
  add(collar, gold);
  const gemG = new THREE.OctahedronGeometry(0.17, 2), tur = M.gem(0x12c9b8, 0.5), ruby = M.gem(0xff2418, 0.7);
  for (let i = -3; i <= 3; i++) { // 项圈上的宝石，向外求表面点
    const a = i * 0.36; let r = 0.6; const cy = 1.25; let x, y, z;
    for (let k = 0; k < 40; k++) { x = Math.sin(a) * r; y = cy + Math.cos(a) * r; z = -0.42 + (y - 1.4) * 0.12; const d = torso(x, y, z) - 0.17; r -= d * 0.8; if (Math.abs(d) < 0.004) break; }
    const gm = add(gemG, i % 2 ? tur : ruby, x, y, z); gm.scale.set(1, 0.8, 1); gm.rotation.z = -a;
  }
  // 背上的太阳金盘：托着下一颗珠子
  const sun = new THREE.Group(); sun.position.set(0, 1.98, -1.0); sun.rotation.x = -0.12; g.add(sun);
  add(new THREE.CylinderGeometry(0.72, 0.8, 0.16, 40), gold, 0, 0, 0, sun);
  const rg = new THREE.TorusGeometry(0.6, 0.09, 12, 40); rg.rotateX(Math.PI / 2); add(rg, gold, 0, 0.14, 0, sun);
  const rays = [];
  for (let i = 0; i < 16; i++) { const c = new THREE.ConeGeometry(0.11, i % 2 ? 0.26 : 0.42, 4); c.rotateX(Math.PI / 2); c.scale(1, 0.5, 1); c.translate(0, 0, 0.72 + (i % 2 ? 0.1 : 0.17)); c.rotateY((i / 16) * Math.PI * 2); rays.push(c); }
  const rm = mergeGeometries(rays); add(rm, M.gold(), 0, 0, 0, sun);
  gold.vertexColors = true;
  // 没有顶点颜色的几何体补白，避免变黑
  g.traverse((o) => { if (o.material === gold && !o.geometry.attributes.color) o.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 3).fill(1), 3)); });

  // 额饰 + 羽毛尾饰
  const brow = new THREE.Group(); brow.position.set(0, 2.37, 0.5); brow.rotation.x = 0.35; g.add(brow);
  const bs = new THREE.TorusGeometry(0.2, 0.06, 10, 28); bs.rotateX(Math.PI / 2); add(bs, M.gold(), 0, 0, 0, brow);
  const bg = add(new THREE.SphereGeometry(0.18, 20, 14), ruby, 0, 0.02, 0, brow); bg.scale.y = 0.6;
  const feathers = [];
  const pal = [[0.02, 0.5, 0.42], [0.75, 0.05, 0.03], [0.02, 0.22, 0.75], [0.95, 0.55, 0.03]];
  for (let i = -4; i <= 4; i++) {
    const f = featherGeo({ len: 1.55 - Math.abs(i) * 0.09, width: 0.3, color: pal[(i + 8) % 4], tip: pal[(i + 9) % 4], bend: 0.35 });
    f.rotateX(0.45); f.rotateY(Math.PI + i * 0.2); f.translate(Math.sin(Math.PI + i * 0.2) * 0.35, 1.35 - Math.abs(i) * 0.03, -2.05); feathers.push(f);
  }
  const fm = add(mergeGeometries(feathers), M.leaf({ wind: 0.05, glow: 0.12 }));

  // ---- 眼睛 ----
  const eyes = [];
  const eyeMat = new THREE.MeshPhysicalMaterial({ roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, color: 0xffffff });
  eyeMat.onBeforeCompile = (s) => { // 金色虹膜 + 横瞳
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP=normalize(position);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 e=vOP.xy; float r=length(e); float a=atan(e.y,e.x); float f=vOP.z>0.?1.:0.;
        float streak=.86+.14*sin(a*46.+sin(a*13.)*2.);
        vec3 iris=mix(vec3(1.,.62,.03),vec3(.75,.12,.0),smoothstep(.3,.78,r))*streak;
        vec3 c=mix(iris,vec3(.02,.025,.01),smoothstep(.74,.82,r));
        float pup=length(e*vec2(1.,1.75)); c=mix(vec3(.002),c,smoothstep(.40,.45,pup));
        diffuseColor.rgb=mix(vec3(.02,.025,.01),c,f); float irisA=f*(1.-smoothstep(.72,.8,r))*smoothstep(.40,.45,pup);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*.35*irisA;');
  };
  const lidMat = skin.clone(); detail(lidMat, { scale: 4, bump: 0.05, vary: 0.2, rough: 0.1, glow: 0.12 }); lidMat.vertexColors = false; lidMat.color.setRGB(0.16, 0.45, 0.06); lidMat.side = THREE.DoubleSide;
  for (const sx of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(sx * 0.86, 2.13, 0.72); e.rotation.set(-0.42, sx * 0.42, 0); g.add(e);
    const ball = add(new THREE.SphereGeometry(0.46, 40, 28), eyeMat, 0, 0, 0, e);
    const lid = add(new THREE.SphereGeometry(0.5, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), lidMat, 0, 0, 0, e);
    lid.rotation.x = -1.2;
    eyes.push({ g: e, ball, lid, sx });
  }

  // ---- 喉囊 ----
  const throat = add(new THREE.SphereGeometry(0.62, 28, 18), detail(new THREE.MeshPhysicalMaterial({ color: 0xe8d36a, roughness: 0.4, clearcoat: 0.6 }), { scale: 3, vary: 0.2 }), 0, 0.72, 0.75);
  throat.scale.set(1.3, 0.5, 0.8);

  let blink = 2, blinkT = 0, squash = 0, stun = 0;
  return {
    group: g, sun, feathers: fm,
    fire() { squash = 1; },
    setStun(v) { stun = v; },
    update(t, dt, aimLocal) {
      squash = Math.max(0, squash - dt * 4.5);
      const s = Math.sin(squash * Math.PI) * 0.16;
      const br = Math.sin(t * 2.4) * 0.012;
      g.scale.set(1 + s * 0.7, 1 - s + br, 1 - s * 0.5);
      g.position.y = 0;
      throat.scale.set(1.3 + br * 4, 0.5 + Math.max(0, Math.sin(t * 5)) * 0.12 + s, 0.8 + s * 2);
      blink -= dt; if (blink < 0) { blink = 1.6 + Math.random() * 3.5; blinkT = 1; }
      blinkT = Math.max(0, blinkT - dt * 6);
      const close = stun > 0 ? 0.75 : Math.sin(blinkT * Math.PI);
      for (const e of eyes) {
        e.lid.rotation.x = -1.2 + close * 2.2;
        const lk = stun > 0 ? Math.sin(t * 14 + e.sx) * 0.5 : Math.sin(t * 0.7) * 0.06;
        e.ball.rotation.y = lk - e.sx * 0.3; e.ball.rotation.x = 0.08 + (aimLocal || 0) + (stun > 0 ? Math.cos(t * 14) * 0.4 : 0);
      }
    },
  };
}

/** 神蛙祭坛：不随青蛙转动 */
export function buildPedestal(theme) {
  const g = new THREE.Group();
  const stone = M.stone(theme.stone, { scale: 1.2, moss: theme.moss * 0.7, mossColor: theme.mossC });
  const prof = [[0, 0.02], [3.05, 0.02], [3.05, 0.1], [2.95, 0.16], [2.95, 0.2], [2.72, 0.2], [2.68, 0.1], [2.5, 0.1], [2.46, 0.17], [0, 0.17]].map((p) => new THREE.Vector2(p[0], p[1]));
  const base = new THREE.Mesh(new THREE.LatheGeometry(prof, 72), stone); base.receiveShadow = base.castShadow = true; g.add(base);
  const ringG = new THREE.TorusGeometry(2.6, 0.075, 10, 80); ringG.rotateX(Math.PI / 2);
  const ring = new THREE.Mesh(ringG, M.gold()); ring.position.y = 0.13; g.add(ring);
  const studs = [];
  for (let i = 0; i < 24; i++) { const b = new THREE.BoxGeometry(0.2, 0.09, i % 3 ? 0.14 : 0.24); b.translate(0, 0.2, 2.84); b.rotateY((i / 24) * Math.PI * 2); studs.push(b); }
  const st = new THREE.Mesh(mergeGeometries(studs), M.gold({ color: 0xd9973a })); st.castShadow = true; g.add(st);
  return g;
}
