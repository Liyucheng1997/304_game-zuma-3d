import * as THREE from 'three';
import { makeBallMesh } from './chain.js';
import { BALL_RADIUS, BALL_DIAMETER as D } from './levels.js';

const SHOT_SPEED = 30;
const BALL_Y = 0.55;

export class Shooter {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.angle = 0;
    this.current = null; // { color, mesh }
    this.next = null;
    this.projectiles = [];
    this.recoil = 0;
    this.#buildFrog();

    // 瞄准线
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 1.6),
      new THREE.Vector3(0, 0, 40),
    ]);
    const lineMat = new THREE.LineDashedMaterial({
      color: 0xffffff, transparent: true, opacity: 0.22, dashSize: 0.6, gapSize: 0.5,
    });
    this.aimLine = new THREE.Line(lineGeo, lineMat);
    this.aimLine.computeLineDistances();
    this.aimLine.position.y = BALL_Y;
    this.group.add(this.aimLine);
  }

  #buildFrog() {
    const g = this.group;
    const skin = new THREE.MeshStandardMaterial({ color: 0x3f9d3f, roughness: 0.55 });
    const belly = new THREE.MeshStandardMaterial({ color: 0xcfe8a0, roughness: 0.7 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.35, metalness: 0.6 });

    // 底座
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, 0.3, 32), gold);
    base.position.y = 0.15;
    base.receiveShadow = true;
    g.add(base);

    // 身体
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.3, 24, 18), skin);
    body.scale.set(1.1, 0.8, 1.25);
    body.position.set(0, 0.9, -0.2);
    body.castShadow = true;
    g.add(body);
    const bellyMesh = new THREE.Mesh(new THREE.SphereGeometry(1.0, 20, 14), belly);
    bellyMesh.scale.set(0.9, 0.55, 1.0);
    bellyMesh.position.set(0, 0.75, 0.25);
    g.add(bellyMesh);

    // 头
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.95, 24, 18), skin);
    head.scale.set(1.15, 0.8, 1.0);
    head.position.set(0, 1.55, 0.7);
    head.castShadow = true;
    g.add(head);

    // 眼睛
    const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    const pupil = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 });
    for (const sx of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), eyeWhite);
      e.position.set(sx * 0.55, 2.2, 0.9);
      g.add(e);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), pupil);
      p.position.set(sx * 0.55, 2.22, 1.18);
      g.add(p);
    }

    // 嘴部发射口（当前球所在）
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.12, 10, 28), gold);
    mouth.position.set(0, BALL_Y, 1.55);
    g.add(mouth);

    // 背部下一颗球的托座
    const holder = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 8, 24), gold);
    holder.rotation.x = Math.PI / 2;
    holder.position.set(0, 1.9, -0.9);
    g.add(holder);

    // 腿
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), skin);
      leg.scale.set(1, 0.6, 1.4);
      leg.position.set(sx * 1.3, 0.5, -0.6);
      leg.castShadow = true;
      g.add(leg);
    }
  }

  #setBall(slot, color) {
    const mesh = makeBallMesh(color);
    if (slot === 'current') mesh.position.set(0, BALL_Y, 1.55);
    else { mesh.position.set(0, 2.05, -0.9); mesh.scale.setScalar(0.75); }
    this.group.add(mesh);
    return { color, mesh };
  }

  /** 准备当前/下一颗球，颜色从 pickColor() 取得 */
  reload(pickColor) {
    if (!this.current) {
      if (this.next) {
        this.group.remove(this.next.mesh);
        this.current = this.#setBall('current', this.next.color);
        this.next = null;
      } else {
        this.current = this.#setBall('current', pickColor());
      }
    }
    if (!this.next) this.next = this.#setBall('next', pickColor());
  }

  /** 确保当前和下一颗球的颜色仍存在于链上 */
  validateColors(present) {
    for (const slot of ['current', 'next']) {
      const s = this[slot];
      if (s && !present.includes(s.color)) {
        this.group.remove(s.mesh);
        this[slot] = this.#setBall(slot, present[Math.floor(Math.random() * present.length)]);
      }
    }
  }

  swap() {
    if (!this.current || !this.next) return false;
    const c = this.current.color, n = this.next.color;
    this.group.remove(this.current.mesh);
    this.group.remove(this.next.mesh);
    this.current = this.#setBall('current', n);
    this.next = this.#setBall('next', c);
    return true;
  }

  aimAt(worldPoint) {
    this.angle = Math.atan2(worldPoint.x, worldPoint.z);
    this.group.rotation.y = this.angle;
  }

  shoot() {
    if (!this.current) return null;
    const color = this.current.color;
    this.group.remove(this.current.mesh);
    this.current = null;
    const dir = new THREE.Vector3(Math.sin(this.angle), 0, Math.cos(this.angle));
    const mesh = makeBallMesh(color);
    const pos = dir.clone().multiplyScalar(1.55);
    pos.y = BALL_Y;
    mesh.position.copy(pos);
    this.scene.add(mesh);
    const p = { color, mesh, pos, dir, alive: true };
    this.projectiles.push(p);
    this.recoil = 0.25;
    return p;
  }

  /**
   * 推进所有飞行中的球，碰到链上球则回调 onHit(proj, ballIndex)。
   * 用细分步长避免穿透。
   */
  update(dt, chainBalls, onHit) {
    if (this.recoil > 0) {
      this.recoil -= dt;
      const s = 1 + Math.max(0, this.recoil) * 0.6;
      this.group.scale.set(s, 1 / s, s);
    } else this.group.scale.setScalar(1);

    const stepLen = BALL_RADIUS * 0.5;
    const hitDist = D * 0.92;
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      let remain = SHOT_SPEED * dt;
      while (remain > 0 && p.alive) {
        const s = Math.min(stepLen, remain);
        p.pos.addScaledVector(p.dir, s);
        remain -= s;
        // 碰撞检测
        let best = -1, bestD = Infinity;
        for (let i = 0; i < chainBalls.length; i++) {
          const m = chainBalls[i].mesh;
          if (!m.visible) continue;
          const dx = m.position.x - p.pos.x, dz = m.position.z - p.pos.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < hitDist * hitDist && d2 < bestD) { bestD = d2; best = i; }
        }
        if (best >= 0) {
          p.alive = false;
          this.scene.remove(p.mesh);
          onHit(p, best);
        } else if (p.pos.lengthSq() > 45 * 45) {
          p.alive = false;
          this.scene.remove(p.mesh);
        }
      }
      if (p.alive) {
        p.mesh.position.copy(p.pos);
        p.mesh.rotation.x += dt * 12;
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.alive);
  }

  clearProjectiles() {
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];
  }

  dispose() {
    this.clearProjectiles();
    this.scene.remove(this.group);
  }
}
