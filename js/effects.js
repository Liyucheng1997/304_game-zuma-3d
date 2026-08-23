import * as THREE from 'three';
import { BALL_COLORS } from './levels.js';

const partGeo = new THREE.SphereGeometry(0.12, 6, 5);
const partMats = BALL_COLORS.map(
  (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true })
);

export class Effects {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.particles = [];
    this._v = new THREE.Vector3();
  }

  burst(pos, colors) {
    const count = 10 * colors.length;
    for (let i = 0; i < count; i++) {
      const color = colors[i % colors.length];
      const m = new THREE.Mesh(partGeo, partMats[color].clone());
      m.position.copy(pos);
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 5;
      const vel = new THREE.Vector3(Math.cos(a) * sp, 3 + Math.random() * 5, Math.sin(a) * sp);
      this.scene.add(m);
      this.particles.push({ mesh: m, vel, life: 0.7 + Math.random() * 0.4, age: 0 });
    }
  }

  scorePopup(worldPos, text) {
    this._v.copy(worldPos).project(this.camera);
    const x = (this._v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-this._v.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.className = 'score-pop';
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 950);
  }

  update(dt) {
    for (const p of this.particles) {
      p.age += dt;
      p.vel.y -= 18 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.1) { p.mesh.position.y = 0.1; p.vel.y *= -0.4; p.vel.x *= 0.7; p.vel.z *= 0.7; }
      const k = 1 - p.age / p.life;
      p.mesh.material.opacity = Math.max(0, k);
      p.mesh.scale.setScalar(0.5 + k);
    }
    this.particles = this.particles.filter((p) => {
      if (p.age >= p.life) { this.scene.remove(p.mesh); p.mesh.material.dispose(); return false; }
      return true;
    });
  }

  clear() {
    for (const p of this.particles) { this.scene.remove(p.mesh); p.mesh.material.dispose(); }
    this.particles = [];
  }
}
