import * as THREE from 'three';
import { BALL_COLORS, BALL_RADIUS, BALL_DIAMETER as D } from './levels.js';

const PULL_SPEED = 7;       // 同色相吸时前段向后回拉的速度
const BALL_Y = 0.55;

const sphereGeo = new THREE.SphereGeometry(BALL_RADIUS, 28, 20);
const materials = BALL_COLORS.map((c) =>
  new THREE.MeshStandardMaterial({ color: c, roughness: 0.25, metalness: 0.15 })
);
// 球上的条纹环，帮助看清滚动
const stripeGeo = new THREE.TorusGeometry(BALL_RADIUS * 0.92, 0.06, 8, 32);
const stripeMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 });

export function makeBallMesh(color) {
  const m = new THREE.Mesh(sphereGeo, materials[color]);
  m.castShadow = true;
  const stripe = new THREE.Mesh(stripeGeo, stripeMat);
  stripe.rotation.x = Math.PI / 2;
  m.add(stripe);
  return m;
}

/**
 * 球链：balls 数组从链头（dist 最大，最靠近终点）到链尾排序。
 */
export class Chain {
  constructor(scene, track, level, callbacks) {
    this.scene = scene;
    this.track = track;
    this.colors = level.colors;
    this.total = level.total;
    this.speed = level.speed;
    this.spawned = 0;
    this.balls = [];
    this.cb = callbacks; // { onMatch(count, combo, pos, colors), onLose() }
    this.combo = 0;
    this.lost = false;
    this._p = new THREE.Vector3();
    this._t = new THREE.Vector3();
    this._axis = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
  }

  get head() { return this.balls[0]; }
  get remaining() { return this.total - this.spawned + this.balls.length; }
  get cleared() { return this.spawned >= this.total && this.balls.length === 0; }

  /** 链上存在的颜色集合（用于发射器选色） */
  presentColors() {
    const set = new Set(this.balls.map((b) => b.color));
    if (set.size === 0) for (let i = 0; i < this.colors; i++) set.add(i);
    return [...set];
  }

  #spawn() {
    const last = this.balls[this.balls.length - 1];
    // 避免一开始就自然出现三连
    let color = Math.floor(Math.random() * this.colors);
    if (last && this.balls.length >= 2) {
      const prev = this.balls[this.balls.length - 2];
      if (last.color === prev.color && color === last.color) {
        color = (color + 1 + Math.floor(Math.random() * (this.colors - 1))) % this.colors;
      }
    }
    const ball = { color, dist: last ? last.dist - D : 0, mesh: makeBallMesh(color) };
    ball.mesh.visible = false;
    this.scene.add(ball.mesh);
    this.balls.push(ball);
    this.spawned++;
  }

  /** 将一颗颜色为 color 的球插入到与链上第 j 颗球相邻的位置 */
  insert(j, color, worldPos) {
    const b = this.balls;
    const target = b[j];
    this.track.pointAt(target.dist, this._p);
    this.track.tangentAt(target.dist, this._t);
    const rel = worldPos.clone().sub(this._p);
    const inFront = rel.dot(this._t) > 0;

    const k = inFront ? j : j + 1;
    const ball = { color, dist: target.dist + (inFront ? D : 0), mesh: makeBallMesh(color) };
    this.scene.add(ball.mesh);
    b.splice(k, 0, ball);
    // 前方的球被顶开
    for (let i = k - 1; i >= 0; i--) {
      if (b[i].dist < b[i + 1].dist + D) b[i].dist = b[i + 1].dist + D;
    }
    this.combo = 0;
    const matched = this.#checkMatchAt(ball);
    this.#syncMeshes();
    return matched;
  }

  #checkMatchAt(ball) {
    const b = this.balls;
    const k = b.indexOf(ball);
    if (k < 0) return false;
    let lo = k, hi = k;
    while (lo > 0 && b[lo - 1].color === ball.color && b[lo - 1].dist - b[lo].dist <= D + 0.05) lo--;
    while (hi < b.length - 1 && b[hi + 1].color === ball.color && b[hi].dist - b[hi + 1].dist <= D + 0.05) hi++;
    if (hi - lo + 1 >= 3) {
      this.combo++;
      const mid = b[Math.floor((lo + hi) / 2)];
      this.track.pointAt(mid.dist, this._p);
      const pos = this._p.clone();
      pos.y = BALL_Y;
      const removed = b.splice(lo, hi - lo + 1);
      for (const r of removed) this.#removeMesh(r);
      this.cb.onMatch(removed.length, this.combo, pos, removed.map((r) => r.color));
      return true;
    }
    return false;
  }

  #removeMesh(ball) {
    this.scene.remove(ball.mesh);
  }

  update(dt) {
    if (this.lost) return;
    const b = this.balls;

    // 开局冲刺：先快速把球送上轨道
    const len = this.track.length;
    let speed = this.speed;
    if (this.spawned < this.total && (b.length === 0 || b[0].dist < len * 0.42)) speed = this.speed * 7;

    // 喂球
    if (this.spawned < this.total) {
      if (b.length === 0 || b[b.length - 1].dist >= D) this.#spawn();
    }
    const n = b.length;
    if (n === 0) return;

    // 分段：相邻间距 > D 即断开
    const segOf = new Int32Array(n);
    const segs = [];
    let start = 0;
    for (let i = 0; i < n - 1; i++) {
      segOf[i] = segs.length;
      if (b[i].dist - b[i + 1].dist > D + 0.02) { segs.push([start, i]); start = i + 1; }
    }
    segOf[n - 1] = segs.length;
    segs.push([start, n - 1]);

    // 各段速度：最后一段被推进，前面的段若与后段同色则回拉
    const last = segs.length - 1;
    const vel = new Float32Array(segs.length);
    vel[last] = speed;
    for (let s = 0; s < last; s++) {
      const frontEnd = b[segs[s][1]];
      const backStart = b[segs[s + 1][0]];
      if (frontEnd.color === backStart.color) vel[s] = -PULL_SPEED;
    }
    for (let s = 0; s <= last; s++) {
      const v = vel[s] * dt;
      if (v === 0) continue;
      for (let i = segs[s][0]; i <= segs[s][1]; i++) b[i].dist += v;
    }

    // 解决重叠，记录闭合的缺口
    const junctions = [];
    for (let i = n - 2; i >= 0; i--) {
      if (b[i].dist < b[i + 1].dist + D) {
        if (segOf[i] !== segOf[i + 1]) junctions.push(b[i]);
        b[i].dist = b[i + 1].dist + D;
      }
    }
    for (const jb of junctions) this.#checkMatchAt(jb);

    // 失败判定
    if (b.length && b[0].dist >= len - 0.3) {
      this.lost = true;
      this.cb.onLose();
    }

    this.#syncMeshes();
  }

  #syncMeshes() {
    for (const ball of this.balls) {
      if (ball.dist < this.track.length * 0.012) { ball.mesh.visible = false; continue; }
      ball.mesh.visible = true;
      this.track.pointAt(ball.dist, this._p);
      ball.mesh.position.set(this._p.x, BALL_Y, this._p.z);
      this.track.tangentAt(ball.dist, this._t);
      this._axis.crossVectors(this._up, this._t).normalize();
      ball.mesh.quaternion.setFromAxisAngle(this._axis, -ball.dist / BALL_RADIUS);
    }
  }

  /** 链头到终点的危险程度 0~1 */
  danger() {
    if (!this.balls.length) return 0;
    return THREE.MathUtils.clamp(this.balls[0].dist / this.track.length, 0, 1);
  }

  /** 失败动画：所有球飞速冲向洞口，返回是否还有球在滚 */
  drainStep(dt) {
    let any = false;
    for (const ball of this.balls) {
      if (ball.dist < this.track.length) { ball.dist += 18 * dt; any = true; }
    }
    this.balls = this.balls.filter((ball) => {
      if (ball.dist >= this.track.length) { this.#removeMesh(ball); return false; }
      return true;
    });
    this.#syncMeshes();
    return any;
  }

  dispose() {
    for (const ball of this.balls) this.#removeMesh(ball);
    this.balls = [];
  }
}
