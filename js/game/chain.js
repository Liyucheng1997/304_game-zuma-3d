import * as THREE from 'three';
import { BALL_RADIUS, D, BALL_Y } from './levels.js';
import { makeBall, freeBall, powerSprite } from '../models/balls.js';
import { EMERGE } from './track.js';

const EPS = 0.05;
const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _a = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0);

/**
 * 一条球链。balls 从链头（离终点最近）排到链尾。
 * 每颗球：dist 逻辑弧长；off 视觉偏移（逐渐归零，让插入/顶开是滑动而不是瞬移）。
 */
export class Chain {
  constructor(scene, track, cfg, cb) {
    this.scene = scene; this.track = track; this.cb = cb;
    this.colors = cfg.colors; this.speed = cfg.speed; this.startAt = cfg.startAt ?? 0.34;
    this.balls = []; this.feeding = true; this.combo = 0; this.rush = true;
    this.slowT = 0; this.reverseT = 0; this.push = 0; this.kick = 0; this.ended = false; this.maxHead = 0; this.pending = [];
  }

  danger() { return this.balls.length ? THREE.MathUtils.clamp(this.balls[0].dist / this.track.length, 0, 1) : 0; }
  get visibleBalls() { return this.balls.filter((b) => b.dist > EMERGE); }
  hittable(b) { return b.dist > EMERGE - 0.6 && !b.dead && !this.track.inTunnel(b.dist); }

  #make(color, dist) { const b = { color, dist, off: 0, mesh: makeBall(color), ins: 1, from: null, power: null, pv: 0 }; this.scene.add(b.mesh); return b; }

  #spawn() {
    const n = this.balls.length, last = this.balls[n - 1], prev = this.balls[n - 2];
    let c;
    // 约 42% 的概率延续上一颗的颜色，形成更爽快的成对珠子；但不自然出现三连
    if (last && Math.random() < 0.42 && !(prev && prev.color === last.color)) c = last.color;
    else do c = Math.floor(Math.random() * this.colors); while (last && c === last.color && prev && prev.color === c);
    this.balls.push(this.#make(c, last ? last.dist - D : -0.5));
  }

  /** 把颜色 color 的球插在第 j 颗旁边；wild 时自动选最有利的颜色 */
  insert(j, proj) {
    const b = this.balls, tg = b[j];
    this.track.at(tg.dist, _p); this.track.tan(tg.dist, _t);
    const front = (proj.pos.x - _p.x) * _t.x + (proj.pos.z - _p.z) * _t.z > 0;
    const k = front ? j : j + 1;
    let color = proj.color;
    if (proj.kind === 'wild') {
      const run = (i, s) => { const c = b[i]?.color; let n = 0; while (b[i] && b[i].color === c) { n++; i += s; } return [n, c]; };
      const [na, ca] = run(k - 1, -1), [nb, cb] = run(k, 1); color = nb > na || ca === undefined ? cb : ca;
    }
    const behind = b[k];
    const dist = front ? tg.dist + D : behind ? Math.max(tg.dist - D, behind.dist + D) : tg.dist - D;
    const ball = this.#make(color, dist); ball.ins = 0; ball.from = proj.pos.clone();
    b.splice(k, 0, ball);
    for (let i = k - 1; i >= 0; i--) { const need = b[i + 1].dist + D; if (b[i].dist < need) { b[i].off -= need - b[i].dist; b[i].dist = need; } else break; }
    this.combo = 0; this.pending.push({ ball, t: 0.11, shot: proj }); this.#sync(0);
    return ball;
  }

  #run(ball) {
    const b = this.balls, k = b.indexOf(ball); if (k < 0) return null; let lo = k, hi = k;
    while (lo > 0 && b[lo - 1].color === ball.color && b[lo - 1].dist - b[lo].dist <= D + EPS) lo--;
    while (hi < b.length - 1 && b[hi + 1].color === ball.color && b[hi].dist - b[hi + 1].dist <= D + EPS) hi++;
    return [lo, hi];
  }

  #match(ball, shot) {
    const r = this.#run(ball); if (!r || r[1] - r[0] < 2) return false;
    this.combo++; const rem = this.balls.slice(r[0], r[1] + 1);
    const mid = rem[rem.length >> 1]; const pos = mid.mesh.position.clone();
    this.remove(rem); this.cb.onMatch(this, { count: rem.length, combo: this.combo, pos, color: ball.color, balls: rem, shot });
    return true;
  }

  /** 移除一批球并碎裂 */
  remove(list) {
    const set = new Set(list); this.balls = this.balls.filter((b) => !set.has(b));
    for (const b of list) { if (b.dead) continue; b.dead = true; if (b.dist > EMERGE - 1.5) this.cb.onBreak(b); if (b.icon) this.scene.remove(b.icon); freeBall(b.mesh); }
  }

  /** 给链上随机一颗可见的球附上道具 */
  addPower(id) {
    const c = this.balls.filter((b) => this.hittable(b) && !b.power && b.dist < this.track.length * 0.9); if (!c.length) return null;
    const b = c[Math.floor(Math.random() * c.length)]; b.power = id; b.powerT = 16; b.icon = powerSprite(id); this.scene.add(b.icon); return b;
  }

  update(dt, factor = 1) {
    const b = this.balls, len = this.track.length;
    this.slowT = Math.max(0, this.slowT - dt); this.reverseT = Math.max(0, this.reverseT - dt);
    if (this.feeding && (!b.length || b[b.length - 1].dist >= D - 0.5)) { let g = 0; while ((!b.length || b[b.length - 1].dist >= D - 0.5) && g++ < 6) this.#spawn(); }
    const n = b.length; if (!n) { this.rush = true; return; }

    // 开局（或被清空后）快速涌入，之后匀速
    if (this.rush && b[0].dist > len * this.startAt) { this.rush = false; this.startAt = Math.min(this.startAt, 0.26); }
    if (!this.rush && this.feeding && b[0].dist < EMERGE) this.rush = true;
    let v = this.speed * factor * (this.slowT > 0 ? 0.35 : 1);
    if (b[0].dist > len * 0.86) v *= 0.62; // 临近终点略微放慢，给玩家翻盘的机会
    if (this.rush) { const rem = len * this.startAt - b[0].dist; v = Math.max(v, Math.min(26, 3 + rem * 1.5)); }
    if (this.kick > 0) { v = -this.kick; this.kick = Math.max(0, this.kick - dt * 22); }
    if (this.reverseT > 0) v = -8.5;

    // 分段
    const segs = []; let st = 0; const seg = new Int16Array(n);
    for (let i = 0; i < n; i++) { seg[i] = segs.length; if (i === n - 1 || b[i].dist - b[i + 1].dist > D + 0.02) { segs.push([st, i]); st = i + 1; } }
    const L = segs.length - 1;
    for (let s = 0; s <= L; s++) {
      let vs = 0;
      if (this.push > 0) vs = -this.push;
      else if (s === L) vs = v;
      else if (this.reverseT > 0) vs = v;
      else { const a = b[segs[s][1]], c = b[segs[s + 1][0]]; if (a.color === c.color) { a.pv = Math.min(17, a.pv + 34 * dt); vs = -a.pv; } else a.pv = 0; }
      if (vs) for (let i = segs[s][0]; i <= segs[s][1]; i++) b[i].dist += vs * dt;
    }
    if (this.push > 0) this.push = Math.max(0, this.push - dt * 26);

    // 消除重叠，记下闭合处
    const joins = [];
    for (let i = n - 2; i >= 0; i--) if (b[i].dist < b[i + 1].dist + D) { if (seg[i] !== seg[i + 1]) joins.push([b[i], b[i + 1], b[i].pv]); b[i].dist = b[i + 1].dist + D; b[i].pv = 0; }
    for (const [a, c, pv] of joins) { if (a.dead) continue; this.cb.onJoin(a, pv); if (a.color === c.color) { if (this.#match(a) || pv > 5) this.kick = 3 + Math.min(4, pv * 0.25); } }
    // 插入动画结束后再判定消除
    for (const p of this.pending) { p.t -= dt; if (p.t <= 0 && !p.ball.dead) { const ok = this.#match(p.ball, p.shot); if (!ok) this.cb.onMiss?.(p.ball); } }
    this.pending = this.pending.filter((p) => p.t > 0 && !p.ball.dead);

    for (const x of this.balls) if (x.power && (x.powerT -= dt) <= 0) { x.power = null; this.scene.remove(x.icon); x.icon = null; }
    if (this.balls.length) { this.maxHead = this.balls[0].dist; if (this.balls[0].dist >= len - 0.35 && this.push <= 0) this.cb.onReachEnd(this); }
    this.#sync(dt);
  }

  #sync(dt) {
    const e = Math.exp(-dt * 16);
    for (const b of this.balls) {
      b.off *= e; if (b.ins < 1) b.ins = Math.min(1, b.ins + dt / 0.11);
      const d = b.dist + b.off, m = b.mesh; m.visible = d > 0.6; if (!m.visible) { if (b.icon) b.icon.visible = false; continue; }
      this.track.at(d, _p); this.track.tan(d, _t);
      m.position.set(_p.x, BALL_Y, _p.z);
      if (b.ins < 1 && b.from) m.position.lerpVectors(b.from, m.position, 1 - (1 - b.ins) ** 2);
      // 极轴对准轮轴，纹样沿前进方向滚动
      _a.crossVectors(_u, _t); _m.makeBasis(_u, _a, _t.negate()); m.quaternion.setFromRotationMatrix(_m).multiply(_q.setFromAxisAngle(_y, d / BALL_RADIUS));
      if (b.icon) { b.icon.visible = !this.track.inTunnel(d); b.icon.position.set(m.position.x, BALL_Y + 1.05, m.position.z + 0.3); const k = 1.3 + Math.sin(performance.now() * 0.006) * 0.1; b.icon.scale.setScalar(b.powerT < 4 && Math.sin(b.powerT * 12) > 0.3 ? k * 0.75 : k); }
    }
  }

  /** 失败时全体冲进骷髅嘴里；返回是否还有球 */
  drain(dt, sp) {
    const L = this.track.length + 1.6; const gone = this.balls.filter((b) => b.dist > L);
    for (const b of gone) { if (b.icon) this.scene.remove(b.icon); freeBall(b.mesh); } this.balls = this.balls.filter((b) => b.dist <= L);
    for (const b of this.balls) b.dist += sp * dt; this.#sync(dt); return this.balls.length > 0;
  }
  dispose() { for (const b of this.balls) { if (b.icon) this.scene.remove(b.icon); freeBall(b.mesh); } this.balls = []; }
}
