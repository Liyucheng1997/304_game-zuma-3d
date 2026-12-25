import * as THREE from 'three';
import { buildBossModel, buildCurse } from '../models/idols.js';

/** 首领：在石台上方来回飘，定时吐出诅咒弹；半血后狂暴 */
export class Boss {
  constructor(scene, cfg, frogPos, cb) {
    this.scene = scene; this.hp = this.max = cfg.hp; this.variant = cfg.variant; this.cb = cb; this.frog = frogPos;
    this.m = buildBossModel(cfg.variant); this.m.group.scale.setScalar(1); scene.add(this.m.group);
    this.pos = new THREE.Vector3(0, 1.0, -8.7); this.center = new THREE.Vector3(); this.color = cfg.variant ? 0xb050ff : 0x35ffa0;
    this.phase = 0; this.hurtT = 0; this.open = 0; this.charge = 0; this.timer = 7; this.curses = []; this.dead = false; this.dieT = 0; this.intro = 1; this.m.group.position.copy(this.pos);
  }
  get rage() { return this.hp < this.max * 0.5; }

  damage(n) {
    if (this.dead) return; const was = this.rage; this.hp = Math.max(0, this.hp - n); this.hurtT = 1;
    if (!was && this.rage && this.hp > 0) this.cb.onRage();
    if (this.hp <= 0) { this.dead = true; this.cb.onDead(); }
  }
  /** 飞行球是否撞上首领或诅咒弹 */
  test(s) {
    for (const c of this.curses) if (Math.hypot(c.p.x - s.pos.x, c.p.z - s.pos.z) < 1.5) { c.gone = true; this.cb.onDeflect(c.p); return s.kind !== 'fire'; }
    if (this.dead || this.intro > 0) return false;
    if (Math.hypot((this.pos.x - s.pos.x) * 0.95, this.pos.z + 0.4 - s.pos.z) < 2.1) { this.cb.onHit(s); return true; }
    return false;
  }

  update(dt, t, active) {
    const g = this.m.group; this.intro = Math.max(0, this.intro - dt * 0.7);
    if (this.dead) { this.dieT += dt; g.position.y = this.pos.y - this.dieT * 0.9; g.rotation.z = Math.sin(t * 40) * 0.08; g.scale.setScalar(Math.max(0.01, 1 - this.dieT * 0.4)); }
    else {
      if (active) this.phase += dt * (this.rage ? 0.62 : 0.4);
      this.pos.x = Math.sin(this.phase) * 11.5;
      g.position.set(this.pos.x, this.pos.y + Math.sin(t * 1.7) * 0.25 + this.intro * 9, this.pos.z); g.rotation.y = Math.cos(this.phase) * 0.22 + Math.atan2(this.frog.x - this.pos.x, 34); g.rotation.z = -Math.cos(this.phase) * 0.08 + (this.hurtT > 0 ? Math.sin(t * 60) * 0.06 * this.hurtT : 0);
      if (active) {
        this.timer -= dt;
        if (this.timer < 1.1) this.charge = 1 - Math.max(0, this.timer) / 1.1;
        if (this.timer <= 0) { this.timer = (this.rage ? 5.2 : 8) + Math.random() * 2.5; this.charge = 0; this.#spit(); }
      }
    }
    this.hurtT = Math.max(0, this.hurtT - dt * 2.6); this.open += (Math.max(this.charge, this.dead ? 1 : 0, this.hurtT * 0.5) - this.open) * Math.min(1, dt * 9);
    this.m.skull.set(0.08 + this.open * 0.8, 0.35 + this.charge * 0.6 + this.hurtT * 0.6 + (this.rage ? 0.25 : 0));
    this.m.aura.material.opacity = 0.28 + this.hurtT * 0.5 + (this.rage ? 0.18 : 0);
    this.m.hands.forEach((h, i) => { const s = i ? 1 : -1; h.position.set(s * (3.1 + Math.sin(t * 1.3 + i) * 0.2 - this.charge * 0.9), 0.9 + Math.sin(t * 2.1 + i * 2) * 0.3 + this.charge * 0.8, 1.6 + Math.cos(t * 1.5 + i) * 0.3); h.rotation.set(-0.25 + Math.sin(t * 2 + i) * 0.12, -s * 0.25, s * 0.2); });
    for (const c of this.curses) { c.p.addScaledVector(c.v, dt); c.g.position.copy(c.p); c.g.rotation.y = Math.atan2(c.v.x, c.v.z); c.g.rotation.x = Math.sin(t * 9) * 0.25; this.cb.onCurseTrail(c.p); if (Math.hypot(c.p.x - this.frog.x, c.p.z - this.frog.z) < 1.7) { c.gone = true; this.cb.onCurse(c.p); } }
    this.curses = this.curses.filter((c) => { if (c.gone) this.scene.remove(c.g); return !c.gone; });
    this.center.set(this.pos.x, 3, this.pos.z + 0.5);
  }
  #spit() { const g = buildCurse(this.color), p = new THREE.Vector3(this.pos.x, 2.1, this.pos.z + 2); const v = new THREE.Vector3(this.frog.x - p.x, 0, this.frog.z - p.z).normalize().multiplyScalar(this.rage ? 6.4 : 5); this.scene.add(g); this.curses.push({ g, p, v }); this.cb.onSpit(); }
  dispose() { this.scene.remove(this.m.group); for (const c of this.curses) this.scene.remove(c.g); this.curses = []; }
}
