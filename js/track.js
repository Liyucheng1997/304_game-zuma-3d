import * as THREE from 'three';

// 构建一条从屏幕外进入、向中心盘旋的螺旋轨道
export class Track {
  constructor(scene, { turns = 2.5, outer = 15, inner = 4.6 } = {}) {
    const pts = [];
    const startAngle = Math.PI * 0.15;

    // 入口段：从屏幕外沿切线进入
    const entryLen = 9;
    const p0 = new THREE.Vector3(Math.cos(startAngle) * outer, 0, Math.sin(startAngle) * outer);
    const tangent = new THREE.Vector3(Math.sin(startAngle), 0, -Math.cos(startAngle)).normalize();
    for (let s = 0; s < 1; s += 0.25) {
      pts.push(p0.clone().sub(tangent.clone().multiplyScalar(entryLen * (1 - s))));
    }

    // 螺旋段
    const N = 240;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const ang = startAngle - t * turns * Math.PI * 2;
      const r = outer - (outer - inner) * t;
      pts.push(new THREE.Vector3(Math.cos(ang) * r, 0, Math.sin(ang) * r));
    }

    this.curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
    this.curve.arcLengthDivisions = 2500;
    this.length = this.curve.getLength();
    this.endPoint = this.curve.getPointAt(1);

    this.group = new THREE.Group();
    scene.add(this.group);
    this.#buildVisuals();
  }

  #buildVisuals() {
    // 轨道：压扁的管道当作凹槽路径
    const tube = new THREE.TubeGeometry(this.curve, 600, 0.95, 10, false);
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x5a4a33, roughness: 0.9, metalness: 0.05 });
    const trackMesh = new THREE.Mesh(tube, trackMat);
    trackMesh.scale.y = 0.18;
    trackMesh.position.y = 0.02;
    trackMesh.receiveShadow = true;
    this.group.add(trackMesh);

    // 轨道边沿装饰线
    const edge = new THREE.TubeGeometry(this.curve, 600, 1.05, 8, false);
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0xb59a5b, roughness: 0.7, metalness: 0.2 });
    const edgeMesh = new THREE.Mesh(edge, edgeMat);
    edgeMesh.scale.y = 0.08;
    edgeMesh.position.y = 0.0;
    edgeMesh.receiveShadow = true;
    this.group.add(edgeMesh);

    // 终点骷髅洞
    const hole = new THREE.Group();
    hole.position.copy(this.endPoint);
    const pit = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.2, 0.6, 32),
      new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1 })
    );
    pit.position.y = -0.1;
    hole.add(pit);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.5, 0.22, 12, 40),
      new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.4, metalness: 0.6, emissive: 0x4a2a00, emissiveIntensity: 0.4 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.2;
    hole.add(ring);
    // 骷髅：简单几何拼接
    const skull = new THREE.Group();
    const bone = new THREE.MeshStandardMaterial({ color: 0xe8e2cf, roughness: 0.6 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 16), bone);
    head.scale.set(1, 1.05, 0.95);
    skull.add(head);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 0.45), bone);
    jaw.position.set(0, -0.45, 0.1);
    skull.add(jaw);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2200, emissiveIntensity: 1.2 });
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), eyeMat);
      eye.position.set(sx * 0.2, 0.05, 0.45);
      skull.add(eye);
    }
    skull.position.set(0, 1.0, 0);
    // 让骷髅面向中心
    skull.lookAt(new THREE.Vector3(0, 1.0, 0));
    hole.add(skull);
    this.skull = skull;
    this.eyeMat = eyeMat;
    this.group.add(hole);

    // 起点：石头隧道拱门，球从这里滚出
    const startPt = this.curve.getPointAt(0.02);
    const startTan = this.curve.getTangentAt(0.02);
    const tunnel = new THREE.Group();
    tunnel.position.copy(startPt);
    tunnel.lookAt(startPt.clone().add(startTan));
    const stone = new THREE.MeshStandardMaterial({ color: 0x7a7265, roughness: 0.9 });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.45, 10, 24, Math.PI), stone);
    arch.position.y = 0.1;
    arch.castShadow = true;
    tunnel.add(arch);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.5, 3.0), stone);
    roof.position.set(0, 1.45, -1.1);
    roof.castShadow = true;
    tunnel.add(roof);
    for (const sx of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.5, 3.0), stone);
      wall.position.set(sx * 1.6, 0.75, -1.1);
      wall.castShadow = true;
      tunnel.add(wall);
    }
    const dark = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 1.8),
      new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide })
    );
    dark.position.set(0, 0.9, -2.7);
    tunnel.add(dark);
    this.group.add(tunnel);
  }

  pointAt(dist, target) {
    const u = THREE.MathUtils.clamp(dist / this.length, 0, 1);
    return this.curve.getPointAt(u, target);
  }

  tangentAt(dist, target) {
    const u = THREE.MathUtils.clamp(dist / this.length, 0.0005, 0.9995);
    return this.curve.getTangentAt(u, target);
  }

  update(t, danger) {
    this.skull.position.y = 1.0 + Math.sin(t * 2) * 0.08;
    this.skull.rotation.y = Math.sin(t * 0.8) * 0.3;
    this.eyeMat.emissiveIntensity = 0.8 + danger * 2.5 + Math.sin(t * 8) * 0.3 * danger;
  }

  dispose() {
    this.group.parent?.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }
}
