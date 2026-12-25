import * as THREE from 'three';
import { bakeSurface, surfaceParams } from '../core/bake.js';
import { M } from '../core/materials.js';
import { buildGate, buildGoal } from '../models/idols.js';
import { prng } from '../models/flora.js';

export const HALF_W = 1.25;
const GATE_AT = 3.0;       // 石门所在弧长
export const EMERGE = 5.3; // 珠子完全出洞、可以被击中的弧长

const TRACK_CODE = /* glsl */ `
uniform vec3 uA,uB,uIn;
float bx(vec2 p,vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
void surface(vec2 uv,out float h,out vec3 col,out float rough,out float metal,out float ao,out vec3 emis){
  float s=(uv.y*2.-1.)*1.25, as=abs(s), x=uv.x*5.12; metal=0.; ao=1.; emis=vec3(0.);
  vec2 q=vec2(x,s); float n=fbm(q*2.2+3.), n2=fbm(q*9.);
  if(as<.9){
    float id=floor(x/1.28), lx=fract(x/1.28)*1.28-.64; float r=zh11(id+3.7);
    float e=.64-abs(lx)+(.5-n2)*.05; float seam=smoothstep(.0,.07,e);
    h=.3*seam+n*.14+r*.08; col=mix(uB,uA,.35+r*.25)*(.55+n*.9)*mix(.35,1.,seam);
    float cr=abs(fbm(q*1.3+20.)-.5); float crack=smoothstep(.012,.0,cr); h-=crack*.12; col*=1.-crack*.5;
    float d=abs(lx+as*.62-.12)-.075; d=max(d,as-.52); float d2=max(abs(lx+as*.62+.16)-.028,as-.52); d=min(d,d2);
    float m=smoothstep(.015,-.015,d), rim=smoothstep(.05,.01,abs(d)); h-=m*.12+rim*.05; col=mix(col,uIn*(.5+n2*.8),m*.8); col*=1.-rim*(1.-m)*.5; emis=vec3(m);
    rough=.75-m*.3; float side=smoothstep(.55,.92,as); ao=1.-side*.55; col*=1.-side*.45;
  } else {
    float b=as-.9; float lx=mod(x,.64); vec2 p=vec2(lx-.32,b-.18);
    float d=bx(p-vec2(-.1,-.055),vec2(.18,.028)); d=min(d,bx(p-vec2(.055,.0),vec2(.028,.08))); d=min(d,bx(p-vec2(.13,.055),vec2(.1,.028))); d=min(d,bx(p-vec2(.21,.0),vec2(.026,.08)));
    float m=smoothstep(.012,-.012,d); float edge=smoothstep(.02,.05,b)*smoothstep(.36,.3,b);
    float js=smoothstep(.0,.04,.64-abs(mod(x,1.28)-.64)+(.5-n2)*.02);
    h=.55+edge*.1+m*.22+n*.1; h*=mix(.7,1.,js); col=uA*(.65+n*.75)*mix(.35,1.,js); col=mix(col*(.55+.45*edge),vec3(1.,.6,.18)*(.7+n2*.5),m*.85); metal=m*.8; rough=mix(.82,.38,m);
  }
}`;

// 横截面 [横向, 高度]
const PROFILE = [[-1.27, -0.05], [-1.25, 0.4], [-1.17, 0.48], [-0.97, 0.48], [-0.9, 0.4], [-0.84, 0.14], [-0.5, 0.06], [0, 0.04], [0.5, 0.06], [0.84, 0.14], [0.9, 0.4], [0.97, 0.48], [1.17, 0.48], [1.25, 0.4], [1.27, -0.05]];

export class Track {
  constructor(points, theme, tunnels = []) {
    this.theme = theme;
    const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    curve.arcLengthDivisions = 4000;
    this.length = curve.getLength();
    // 等弧长查找表，每帧取点只是一次线性插值
    this.step = 0.1; const n = (this.n = Math.ceil(this.length / this.step) + 1);
    this.lx = new Float32Array(n); this.lz = new Float32Array(n);
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { curve.getPointAt(Math.min(1, (i * this.step) / this.length), v); this.lx[i] = v.x; this.lz[i] = v.z; }
    // 隧道自动滑到附近最直的一段，避免石拱在急弯处散开
    const a0 = new THREE.Vector3(), a1 = new THREE.Vector3();
    this.tunnels = tunnels.map(([a, b]) => {
      const w = (b - a) * this.length; let best = a * this.length, bs = 1e9;
      for (let o = -0.09; o <= 0.09; o += 0.01) { const s = (a + o) * this.length; let turn = 0; this.tan(s - 1, a0); for (let d = s; d <= s + w + 1; d += 1) { this.tan(d, a1); turn += a0.angleTo(a1); a0.copy(a1); } turn += Math.abs(o) * 1.5; if (turn < bs) { bs = turn; best = s; } }
      return [best, best + w];
    });
    this.group = new THREE.Group();
    this.uDanger = { value: 0 }; this.uTime = { value: 0 };
    this.#build();
  }

  /** 弧长 → 世界坐标；两端沿切线外推 */
  at(d, out) {
    const f = d / this.step; let i = Math.floor(f); i = i < 0 ? 0 : i > this.n - 3 ? this.n - 3 : i;
    const t = f - i;
    return out.set(this.lx[i] + (this.lx[i + 1] - this.lx[i]) * t, 0, this.lz[i] + (this.lz[i + 1] - this.lz[i]) * t);
  }
  tan(d, out) {
    let i = Math.round(d / this.step); i = i < 2 ? 2 : i > this.n - 5 ? this.n - 5 : i;
    out.set(this.lx[i + 2] - this.lx[i - 2], 0, this.lz[i + 2] - this.lz[i - 2]);
    return out.normalize();
  }
  inTunnel(d) { for (const [a, b] of this.tunnels) if (d > a - 0.2 && d < b + 0.2) return true; return false; }
  /** 离 (x,z) 最近的弧长与距离 */
  nearest(x, z) {
    let b = 1e9, bi = 0;
    for (let i = 0; i < this.n; i += 3) { const dx = this.lx[i] - x, dz = this.lz[i] - z, q = dx * dx + dz * dz; if (q < b) { b = q; bi = i; } }
    return { d: bi * this.step, dist: Math.sqrt(b) };
  }
  polyline(step = 6) { const p = []; for (let i = 0; i < this.n; i += step) p.push([this.lx[i], this.lz[i]]); return p; }

  #build() {
    const th = this.theme, tp = new THREE.Vector3(), tt = new THREE.Vector3();
    // ---- 石槽 ----
    const pos = [], nor = [], uv = [], ad = [], idx = [];
    const ds = 0.22, rows = Math.ceil((this.length + 0.6) / ds) + 1, P = PROFILE.length - 1;
    for (let r = 0; r < rows; r++) {
      const d = Math.min(r * ds, this.length + 0.6);
      this.at(d, tp); this.tan(d, tt);
      const sx = tt.z, sz = -tt.x; // 左侧方向
      for (let p = 0; p < P; p++) {
        const [a0, y0] = PROFILE[p], [a1, y1] = PROFILE[p + 1];
        const L = Math.hypot(a1 - a0, y1 - y0), na = -(y1 - y0) / L, ny = (a1 - a0) / L;
        for (const [a, y] of [[a0, y0], [a1, y1]]) {
          pos.push(tp.x + sx * a, y, tp.z + sz * a); nor.push(sx * na, ny, sz * na); uv.push(d / 5.12, a / 2.5 + 0.5); ad.push(d / this.length);
        }
      }
      if (r) for (let p = 0; p < P; p++) { const w = P * 2, c = r * w + p * 2, o = c - w; idx.push(o, c, o + 1, o + 1, c, c + 1); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('aD', new THREE.Float32BufferAttribute(ad, 1));
    geo.setIndex(idx);
    const V = (a) => new THREE.Vector3(...a);
    this.bake = bakeSurface({ code: TRACK_CODE, uniforms: { uA: V(th.trackA), uB: V(th.trackB), uIn: V(th.inlay) }, w: 1024, h: 512, strength: 9, emissive: true });
    const mat = new THREE.MeshStandardMaterial({ ...surfaceParams(this.bake), side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uDanger = this.uDanger; s.uniforms.uTm = this.uTime; s.uniforms.uInl = { value: V(th.inlay) };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aD; varying float vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD=aD;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vD; uniform float uDanger,uTm; uniform vec3 uInl;')
        .replace('#include <emissivemap_fragment>', `float em=texture2D(emissiveMap,vEmissiveMapUv).r;
          float wave=pow(.5+.5*sin(vD*90.-uTm*3.),6.); float zone=smoothstep(.62,1.,vD);
          totalEmissiveRadiance=em*(uInl*(.25+wave*.9)*(1.-zone*uDanger)+vec3(3.,.18,.03)*zone*uDanger*(.4+.8*pow(.5+.5*sin(vD*90.-uTm*9.),2.)));`);
    };
    mat.customProgramCacheKey = () => 'track';
    const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = mesh.castShadow = true;
    this.group.add(mesh);

    // ---- 羽蛇神石门 ----
    const face = (o, d, back) => { this.at(d, tp); this.tan(d, tt); if (back) tt.negate(); o.position.set(tp.x, 0, tp.z); o.rotation.y = Math.atan2(tt.x, tt.z); };
    this.gate = buildGate(th); face(this.gate, GATE_AT); this.group.add(this.gate);
    // ---- 骷髅终点 ----
    this.goal = buildGoal(th); face(this.goal.group, this.length, true);
    this.tan(this.length, tt); this.goal.group.position.addScaledVector(tt, 1.35); this.group.add(this.goal.group);

    // ---- 隧道：一节节楔形石拱 ----
    const arch = new THREE.Shape(); arch.moveTo(-1.55, 0); arch.lineTo(-1.55, 0.95); arch.absarc(0, 0.95, 1.55, Math.PI, 0, true); arch.lineTo(1.55, 0); arch.lineTo(1.08, 0); arch.lineTo(1.08, 0.85); arch.absarc(0, 0.85, 1.08, 0, Math.PI, false); arch.lineTo(-1.08, 0);
    const rib = new THREE.ExtrudeGeometry(arch, { depth: 0.82, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 14 }); rib.translate(0, 0, -0.41);
    const rnd = prng(7);
    for (const [a, b] of this.tunnels) {
      const n = Math.max(2, Math.round((b - a) / 0.93));
      const im = new THREE.InstancedMesh(rib, M.stone(th.stone, { scale: 1.5, moss: th.moss, mossColor: th.mossC, bump: 0.1 }), n);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        const d = a + ((i + 0.5) / n) * (b - a); this.at(d, tp); this.tan(d, tt);
        const end = i === 0 || i === n - 1; const s = end ? 1.12 : 0.97 + rnd() * 0.06;
        q.setFromEuler(e.set((rnd() - 0.5) * 0.03, Math.atan2(tt.x, tt.z), (rnd() - 0.5) * 0.03));
        im.setMatrixAt(i, m.compose(tp, q, sc.set(s, s, 1)));
        im.setColorAt(i, new THREE.Color().setScalar(end ? 1.1 : 0.8 + rnd() * 0.25));
      }
      im.castShadow = im.receiveShadow = true; this.group.add(im);
    }
  }

  update(t, danger, dt, force) {
    this.uTime.value = t; this.uDanger.value += (THREE.MathUtils.smoothstep(danger, 0.5, 0.85) - this.uDanger.value) * Math.min(1, dt * 4);
    this.goal.update(t, danger, dt, force);
  }
  dispose() { this.group.parent?.remove(this.group); this.bake.dispose(); this.group.traverse((o) => { if (!o.isSprite) o.geometry?.dispose(); }); }
}
