import * as THREE from 'three';
import { BALL_CSS, BALL_LINEAR, BALL_Y } from './levels.js';
import { prng } from '../models/flora.js';

const MAX_P = 2600, MAX_S = 420;
const rand = (a, b) => a + Math.random() * (b - a);

/** 粒子、碎片、冲击波、闪电、神光柱、飘字 */
export class Effects {
  constructor(stage) {
    this.stage = stage; const scene = stage.scene;
    // ---- 发光粒子（单个 Points，循环复用） ----
    this.pi = 0; this.P = new Float32Array(MAX_P * 3); this.C = new Float32Array(MAX_P * 4); this.Z = new Float32Array(MAX_P);
    this.V = new Float32Array(MAX_P * 3); this.L = new Float32Array(MAX_P); this.A = new Float32Array(MAX_P); this.G = new Float32Array(MAX_P); this.S0 = new Float32Array(MAX_P); this.DR = new Float32Array(MAX_P);
    const g = (this.pg = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('aC', new THREE.BufferAttribute(this.C, 4)); g.setAttribute('aZ', new THREE.BufferAttribute(this.Z, 1));
    this.pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH: { value: innerHeight } },
      vertexShader: 'attribute vec4 aC; attribute float aZ; varying vec4 vC; uniform float uH; void main(){ vC=aC; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=aZ*uH*1.65/-mv.z; }',
      fragmentShader: 'varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=pow(max(0.,1.-d),1.7); float core=smoothstep(.45,.0,d); gl_FragColor=vec4((vC.rgb+core*vC.rgb*1.5+core*.25)*a*vC.a,a*vC.a); }' });
    const pts = new THREE.Points(g, this.pm); pts.frustumCulled = false; pts.renderOrder = 6; scene.add(pts);
    // ---- 珠子碎片（实体，带物理） ----
    const sg = new THREE.TetrahedronGeometry(0.24, 0); sg.scale(1, 0.6, 1.2);
    this.shards = new THREE.InstancedMesh(sg, new THREE.MeshPhysicalMaterial({ roughness: 0.1, clearcoat: 1, flatShading: true, emissive: 0x111111 }), MAX_S);
    this.shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.shards.frustumCulled = false; this.shards.castShadow = true;
    this.sd = Array.from({ length: MAX_S }, () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), t: 0, s: 0 })); this.si = 0;
    const z = new THREE.Matrix4().makeScale(0, 0, 0), c = new THREE.Color(); for (let i = 0; i < MAX_S; i++) { this.shards.setMatrixAt(i, z); this.shards.setColorAt(i, c); }
    scene.add(this.shards);
    // ---- 冲击波 ----
    const rg = new THREE.PlaneGeometry(2, 2); rg.rotateX(-Math.PI / 2);
    this.rings = Array.from({ length: 14 }, () => { const m = new THREE.Mesh(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, c: { value: new THREE.Color() } },
      vertexShader: 'varying vec2 v; void main(){ v=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 v; uniform float k; uniform vec3 c; void main(){ float r=length(v); float w=.22*(1.-k)+.02; float a=smoothstep(w,0.,abs(r-.94+w*.5))+smoothstep(1.,.2,r)*.12; gl_FragColor=vec4(c*a*(1.-k)*(1.-k)*2.2,a*(1.-k)); }' })); m.visible = false; m.renderOrder = 4; scene.add(m); return { m, t: 1, d: 1, R: 1 }; }); this.ri = 0;
    // ---- 闪电 ----
    this.bolts = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.2, 6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide })); m.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(26 * 3), 3)); const ix = []; for (let i = 0; i < 12; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); m.geometry.setIndex(ix); m.visible = false; m.frustumCulled = false; m.renderOrder = 7; scene.add(m); return { m, t: 0 }; }); this.bi = 0;
    // ---- 太阳神光柱 ----
    const bg = new THREE.PlaneGeometry(1, 1, 1, 1); bg.rotateX(-Math.PI / 2); bg.translate(0, 0, 0.5);
    this.beam = new THREE.Mesh(bg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uA: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v=vec2(position.x*2.,position.z); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 v; uniform float uT,uA; void main(){ float x=abs(v.x); float w=.42+.07*sin(v.y*60.-uT*50.)+.05*sin(v.y*23.-uT*31.); float core=smoothstep(w*.55,0.,x); float halo=pow(max(0.,1.-x),2.6); float spir=smoothstep(.16,.0,abs(v.x-sin(v.y*34.-uT*26.)*.5))+smoothstep(.16,.0,abs(v.x+sin(v.y*34.-uT*26.)*.5)); vec3 c=vec3(1.,.55,.12)*halo*1.7+vec3(5.,4.,2.2)*core+vec3(2.4,1.1,.2)*spir*.8; float end=smoothstep(0.,.03,v.y); gl_FragColor=vec4(c*uA*end,1.); }' }));
    this.beam.visible = false; this.beam.frustumCulled = false; this.beam.renderOrder = 8; scene.add(this.beam); this.beamA = 0;
    this._v = new THREE.Vector3(); this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._c = new THREE.Color();
    this.layer = document.getElementById('pops'); this.orbs = [];
  }

  p(x, y, z, vx, vy, vz, life, size, c, grav = 0, drag = 1.5, a = 1) {
    const i = this.pi; this.pi = (i + 1) % MAX_P;
    this.P.set([x, y, z], i * 3); this.V.set([vx, vy, vz], i * 3); this.C.set([c[0], c[1], c[2], a], i * 4);
    this.L[i] = life; this.A[i] = 0; this.S0[i] = size; this.G[i] = grav; this.DR[i] = drag;
  }

  /** 珠子碎裂 */
  shatter(pos, color, power = 1) {
    const c = BALL_LINEAR[color] || [1, 0.6, 0.2]; const g = c.map((k) => k * 1.8 + 0.08);
    for (let i = 0; i < 12; i++) { const a = rand(0, 6.28), s = rand(2, 7) * power; this.p(pos.x, BALL_Y + 0.2, pos.z, Math.cos(a) * s, rand(1, 6) * power, Math.sin(a) * s, rand(0.35, 0.8), rand(0.16, 0.42), g, -9); }
    this.p(pos.x, BALL_Y, pos.z, 0, 0.5, 0, 0.3, 3.2, g, 0, 0, 0.75);
    for (let i = 0; i < 6; i++) {
      const k = this.si; this.si = (k + 1) % MAX_S; const s = this.sd[k], a = rand(0, 6.28), v = rand(2, 6) * power;
      s.p.set(pos.x + Math.cos(a) * 0.3, BALL_Y + rand(-0.2, 0.4), pos.z + Math.sin(a) * 0.3); s.v.set(Math.cos(a) * v, rand(4, 9) * power, Math.sin(a) * v); s.w.set(rand(-14, 14), rand(-14, 14), rand(-14, 14)); s.t = rand(0.9, 1.5); s.s = rand(0.6, 1.35);
      this.shards.setColorAt(k, this._c.setRGB(...c)); this.shards.instanceColor.needsUpdate = true;
    }
  }
  sparks(pos, col, n = 14, sp = 6, size = 0.25, y = BALL_Y) { const c = Array.isArray(col) ? col : (this._c.set(col), [this._c.r * 2, this._c.g * 2, this._c.b * 2]); for (let i = 0; i < n; i++) { const a = rand(0, 6.28), s = rand(0.3, 1) * sp; this.p(pos.x, y, pos.z, Math.cos(a) * s, rand(0.5, 1) * sp * 0.7, Math.sin(a) * s, rand(0.3, 0.9), rand(0.5, 1) * size, c, -8); } }
  ring(pos, col, R = 4, d = 0.5) { const r = this.rings[this.ri]; this.ri = (this.ri + 1) % this.rings.length; r.t = 0; r.d = d; r.R = R; r.m.position.set(pos.x, 0.9, pos.z); r.m.material.uniforms.c.value.set(col); r.m.visible = true; }
  bolt(a, b) {
    const o = this.bolts[this.bi]; this.bi = (this.bi + 1) % this.bolts.length; const p = o.m.geometry.attributes.position, dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
    const y0 = a.y ?? 1.5, y1 = b.y ?? BALL_Y;
    for (let i = 0; i <= 12; i++) { const t = i / 12, j = i && i < 12 ? rand(-0.7, 0.7) : 0, w = 0.13 * (1 - Math.abs(t - 0.5)); const x = a.x + dx * t + nx * j, z = a.z + dz * t + nz * j, y = y0 + (y1 - y0) * t + 0.4; p.setXYZ(i * 2, x + nx * w, y, z + nz * w); p.setXYZ(i * 2 + 1, x - nx * w, y, z - nz * w); }
    p.needsUpdate = true; o.t = 0.28; o.m.visible = true;
  }
  /** 收魂光球：从消除处飞向目标（怒气条或首领） */
  orb(from, target, col, done) { this.orbs.push({ p: new THREE.Vector3(from.x, 1.2, from.z), s: new THREE.Vector3(from.x, 1.2, from.z), target, t: 0, d: rand(0.5, 0.75), h: rand(3, 6), side: rand(-4, 4), col, done }); }

  setBeam(on, origin, ang) { this.beamOn = on; if (on) { this.beam.visible = true; this.beam.position.set(origin.x, 1.5, origin.z); this.beam.rotation.y = ang; this.beam.scale.set(3.6, 1, 46); } }

  pop(pos, html, cls = '') {
    this._v.set(pos.x, 1.4, pos.z).project(this.stage.camera);
    const e = document.createElement('div'); e.className = `pop ${cls}`; e.innerHTML = html;
    e.style.left = `${(this._v.x * 0.5 + 0.5) * innerWidth}px`; e.style.top = `${(-this._v.y * 0.5 + 0.5) * innerHeight}px`;
    this.layer.appendChild(e); setTimeout(() => e.remove(), 1200);
  }

  update(dt) {
    const { P, V, C, Z, L, A, G, S0, DR } = this;
    for (let i = 0; i < MAX_P; i++) {
      if (L[i] <= 0) continue; A[i] += dt; const k = A[i] / L[i]; if (k >= 1) { L[i] = 0; Z[i] = 0; continue; }
      const j = i * 3, f = Math.exp(-DR[i] * dt); V[j] *= f; V[j + 2] *= f; V[j + 1] = V[j + 1] * f + G[i] * dt;
      P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt; if (P[j + 1] < 0.08 && G[i] < 0) { P[j + 1] = 0.08; V[j + 1] *= -0.45; }
      Z[i] = S0[i] * (1 - k * k); C[i * 4 + 3] = Math.min(1, (1 - k) * 1.6);
    }
    this.pm.uniforms.uH.value = this.stage.renderer.domElement.height;
    this.pg.attributes.position.needsUpdate = this.pg.attributes.aC.needsUpdate = this.pg.attributes.aZ.needsUpdate = true;
    let any = false;
    for (let i = 0; i < MAX_S; i++) { const s = this.sd[i]; if (s.t <= 0) continue; any = true; s.t -= dt; s.v.y -= 22 * dt; s.p.addScaledVector(s.v, dt); if (s.p.y < 0.12) { s.p.y = 0.12; s.v.y *= -0.38; s.v.x *= 0.7; s.v.z *= 0.7; s.w.multiplyScalar(0.7); } s.r.x += s.w.x * dt; s.r.y += s.w.y * dt; s.r.z += s.w.z * dt; const k = s.t <= 0 ? 0 : Math.min(1, s.t * 2.5) * s.s; this.shards.setMatrixAt(i, this._m.compose(s.p, this._q.setFromEuler(s.r), this._s.setScalar(k))); }
    if (any) this.shards.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) if (r.m.visible) { r.t += dt / r.d; if (r.t >= 1) { r.m.visible = false; continue; } const e = 1 - (1 - r.t) ** 3; r.m.scale.setScalar(Math.max(0.01, r.R * e)); r.m.material.uniforms.k.value = r.t; }
    for (const b of this.bolts) if (b.m.visible) { b.t -= dt; b.m.material.opacity = Math.max(0, b.t / 0.28) * (Math.random() * 0.5 + 0.5); if (b.t <= 0) b.m.visible = false; }
    this.beamA += ((this.beamOn ? 1 : 0) - this.beamA) * Math.min(1, dt * 12); const u = this.beam.material.uniforms; u.uT.value += dt; u.uA.value = this.beamA; if (!this.beamOn && this.beamA < 0.02) this.beam.visible = false;
    this.orbs = this.orbs.filter((o) => { o.t += dt / o.d; const k = Math.min(1, o.t), e = k * k, g = o.target; o.p.lerpVectors(o.s, g, e); o.p.y += Math.sin(k * Math.PI) * o.h; o.p.x += Math.sin(k * Math.PI) * o.side; this.p(o.p.x, o.p.y, o.p.z, 0, 0, 0, 0.35, 0.7, o.col, 0, 0, 0.8); if (o.t >= 1) { o.done?.(); return false; } return true; });
  }
  clear() { this.L.fill(0); this.Z.fill(0); this.sd.forEach((s, i) => { if (s.t > 0) s.t = 0.01; }); this.orbs = []; this.beamOn = false; }
}
