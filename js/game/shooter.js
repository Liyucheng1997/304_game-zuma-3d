import * as THREE from 'three';
import { buildFrog, buildPedestal, MOUTH, BACK } from '../models/frog.js';
import { makeBall, freeBall } from '../models/balls.js';
import { BALL_CSS, BALL_RADIUS, BALL_Y, D } from './levels.js';

const SPEED = 44, HIT = D * 0.93;
const _d = new THREE.Vector3();

/** 神蛙炮台：瞄准、装填、飞行球、瞄准线 */
export class Shooter {
  constructor(scene, effects) {
    this.scene = scene; this.fx = effects;
    this.root = new THREE.Group(); scene.add(this.root);
    this.frog = buildFrog(); this.root.add(this.frog.group);
    this.angle = 0; this.target = 0; this.shots = []; this.cool = 0; this.cur = null; this.next = null; this.stun = 0; this.beaming = 0; this.pitch = 0;
    // 瞄准线：流动的光点 + 落点光环
    const g = new THREE.PlaneGeometry(0.34, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0, 0.5);
    this.aimMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uL: { value: 10 }, uC: { value: new THREE.Color() } },
      vertexShader: 'varying vec2 v; uniform float uL; void main(){ v=vec2(position.x/.17,position.z*uL); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 v; uniform float uT,uL; uniform vec3 uC; void main(){ float y=fract(v.y/1.15-uT*1.6)-.5; float d=length(vec2(v.x*.17,y*1.15)); float a=smoothstep(.15,.05,d)*smoothstep(0.,1.5,v.y)*mix(.95,.55,v.y/uL); gl_FragColor=vec4((uC*1.5+.25)*a,a); }' });
    this.aim = new THREE.Mesh(g, this.aimMat); this.aim.frustumCulled = false; this.aim.renderOrder = 4; scene.add(this.aim);
    const rg = new THREE.RingGeometry(BALL_RADIUS * 0.86, BALL_RADIUS * 1.02, 40); rg.rotateX(-Math.PI / 2);
    this.spot = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthTest: false, blending: THREE.AdditiveBlending })); this.spot.renderOrder = 5; scene.add(this.spot);
    this.showAim(false);
  }

  setup(theme, x, z) {
    if (this.ped) { this.scene.remove(this.ped); this.ped.traverse((o) => o.geometry?.dispose()); }
    this.pos = new THREE.Vector3(x, 0, z); this.ped = buildPedestal(theme); this.ped.position.copy(this.pos); this.scene.add(this.ped);
    this.root.position.set(x, 0.17, z); this.stun = 0; this.beaming = 0;
  }
  showAim(v) { this.aim.visible = this.spot.visible = v; }

  #slot(cur, ball) { const m = makeBall(Math.max(0, ball.color), ball.kind); const p = cur ? MOUTH : BACK; m.position.copy(p); m.rotation.set(cur ? 0.5 : 0.9, 0.4, Math.PI / 2); this.frog.group.add(m); return { ...ball, mesh: m, t: 0 }; }
  #drop(s) { if (s) freeBall(s.mesh); }

  load(pick) {
    if (!this.cur) { if (this.next) { this.#drop(this.next); this.cur = this.#slot(true, { color: this.next.color, kind: this.next.kind }); this.next = null; } else this.cur = this.#slot(true, { color: pick(), kind: 'normal' }); }
    if (!this.next) this.next = this.#slot(false, { color: pick(), kind: 'normal' });
  }
  /** 道具：立刻把特殊球塞进嘴里，当前球退到背上 */
  give(kind) {
    const c = this.cur; this.#drop(this.next); this.next = null;
    if (c) { this.#drop(c); this.next = this.#slot(false, { color: c.color, kind: c.kind }); }
    this.cur = this.#slot(true, { color: 0, kind });
  }
  revalidate(present) { if (!present.length) return; for (const k of ['cur', 'next']) { const s = this[k]; if (s && s.kind === 'normal' && !present.includes(s.color)) { this.#drop(s); this[k] = this.#slot(k === 'cur', { color: present[Math.floor(Math.random() * present.length)], kind: 'normal' }); this[k].t = 0; } } }
  swap() { if (!this.cur || !this.next || this.stun > 0) return false; const a = this.cur, b = this.next; this.#drop(a); this.#drop(b); this.cur = this.#slot(true, { color: b.color, kind: b.kind }); this.next = this.#slot(false, { color: a.color, kind: a.kind }); return true; }
  unload() { this.#drop(this.cur); this.#drop(this.next); this.cur = this.next = null; for (const s of this.shots) freeBall(s.mesh); this.shots = []; }

  aimAt(p) { const dx = p.x - this.pos.x, dz = p.z - this.pos.z; if (dx * dx + dz * dz > 0.6) this.target = Math.atan2(dx, dz); }
  dir(out) { return out.set(Math.sin(this.angle), 0, Math.cos(this.angle)); }

  fire() {
    if (!this.cur || this.cool > 0 || this.stun > 0 || this.beaming > 0) return null;
    this.angle = this.target; // 出手瞬间严格对准鼠标
    const c = this.cur; this.#drop(c); this.cur = null; this.cool = 0.16; this.frog.fire();
    const dir = this.dir(new THREE.Vector3()), pos = this.pos.clone().addScaledVector(dir, 1.75); pos.y = BALL_Y;
    const mesh = makeBall(Math.max(0, c.color), c.kind); mesh.position.copy(pos); this.scene.add(mesh);
    const s = { color: c.color, kind: c.kind, mesh, pos, dir, alive: true, gaps: 0, gapAt: [], burned: 0, spin: 0, trav: 0 };
    this.shots.push(s); return s;
  }

  /** 沿当前方向求第一颗会被撞到的球的距离 */
  raycast(chains) {
    const d = this.dir(_d); let best = 60;
    for (const c of chains) for (const b of c.balls) {
      if (!c.hittable(b)) continue; const x = b.mesh.position.x - this.pos.x, z = b.mesh.position.z - this.pos.z, t = x * d.x + z * d.z; if (t < 0) continue;
      const q = x * x + z * z - t * t, r = HIT * HIT; if (q < r) best = Math.min(best, t - Math.sqrt(r - q));
    }
    return best;
  }

  update(dt, t, chains, h) {
    this.cool -= dt; this.stun = Math.max(0, this.stun - dt); this.frog.setStun(this.stun);
    let da = this.target - this.angle; da = Math.atan2(Math.sin(da), Math.cos(da));
    const k = this.beaming > 0 ? Math.max(-1.5 * dt, Math.min(1.5 * dt, da)) : da * Math.min(1, dt * 26);
    if (this.stun <= 0) this.angle += k; else this.angle += Math.sin(t * 30) * 0.02;
    this.root.rotation.y = this.angle; this.frog.update(t, dt);
    for (const [s, base] of [[this.cur, 1], [this.next, 0.78]]) if (s) { s.t = Math.min(1, s.t + dt * 7); const e = 1 - (1 - s.t) ** 3; s.mesh.scale.setScalar(base * (0.35 + 0.65 * e)); s.mesh.rotateY(dt * (s.kind === 'normal' ? 0.5 : 3)); }

    if (this.aim.visible) {
      const L = Math.min(34, this.raycast(chains)), d = this.dir(_d), col = this.cur ? (this.cur.kind === 'fire' ? '#ff6a20' : this.cur.kind === 'wild' ? '#ffffff' : BALL_CSS[this.cur.color]) : '#888';
      this.aim.position.set(this.pos.x + d.x * 2.4, BALL_Y, this.pos.z + d.z * 2.4); this.aim.rotation.y = this.angle; const l = Math.max(0.1, L - 2.4); this.aim.scale.z = l; this.aimMat.uniforms.uL.value = l; this.aimMat.uniforms.uT.value = t; this.aimMat.uniforms.uC.value.set(col);
      this.spot.position.set(this.pos.x + d.x * L, BALL_Y + 0.1, this.pos.z + d.z * L); this.spot.material.color.set(col); this.spot.material.opacity = L < 33 ? 0.55 + Math.sin(t * 8) * 0.2 : 0; const sc = 1 + Math.sin(t * 8) * 0.05; this.spot.scale.set(sc, 1, sc);
    }

    for (const s of this.shots) {
      let rem = SPEED * dt;
      while (rem > 0 && s.alive) {
        const st = Math.min(0.3, rem); rem -= st; s.pos.addScaledVector(s.dir, st); s.trav += st;
        // 首领、诅咒弹、金币等由外部判定
        if (h.onStep(s)) { s.alive = false; break; }
        let hit = null, bd = HIT * HIT;
        for (const c of chains) {
          const near = c.track.nearest(s.pos.x, s.pos.z);
          // 穿缝判定：飞越轨道时此处没有球，但前后都有
          if (near.dist < 0.35 && s.trav > 2.5 && c.balls.length > 1 && !c.track.inTunnel(near.d) && near.d < c.balls[0].dist - D && near.d > EMERGE_MIN && !s.gapAt.some((g) => g[0] === c && Math.abs(g[1] - near.d) < 4)) { s.gapAt.push([c, near.d]); s.gaps++; }
          for (let i = 0; i < c.balls.length; i++) { const b = c.balls[i]; if (!c.hittable(b)) continue; const dx = b.mesh.position.x - s.pos.x, dz = b.mesh.position.z - s.pos.z, q = dx * dx + dz * dz; if (q < bd) { bd = q; hit = [c, i]; } }
        }
        if (hit) { if (s.kind === 'fire') { h.onBurn(s, hit[0], hit[0].balls[hit[1]]); if (++s.burned >= 7) s.alive = false; } else { s.alive = false; h.onHit(s, hit[0], hit[1]); } }
        if (Math.abs(s.pos.x) > 27 || Math.abs(s.pos.z) > 19) { s.alive = false; h.onOut(s); }
      }
      if (s.alive) {
        let over = false; for (const c of chains) for (const [a, b] of c.track.tunnels) { const n = c.track.nearest(s.pos.x, s.pos.z); if (n.dist < 2.3 && n.d > a - 1.2 && n.d < b + 1.2) over = true; }
        s.hop = (s.hop || 0) + ((over ? 2.1 : 0) - (s.hop || 0)) * Math.min(1, dt * 22);
        s.mesh.position.set(s.pos.x, s.pos.y + s.hop, s.pos.z); s.spin += dt * 26; s.mesh.rotation.set(0, this.angle, 0); s.mesh.rotateX(s.spin); h.onTrail(s);
      } else freeBall(s.mesh);
    }
    this.shots = this.shots.filter((s) => s.alive);
  }
}
const EMERGE_MIN = 5;
