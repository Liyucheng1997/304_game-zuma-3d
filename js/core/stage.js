import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { initBake } from './bake.js';

export const AREA = { x: 20.6, z: 12.6 }; // 石台半尺寸

/** 渲染器、灯光、后期和镜头 */
export class Stage {
  constructor() {
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }));
    this.ratio = Math.min(window.devicePixelRatio, 2);
    r.setPixelRatio(this.ratio);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.72;
    document.getElementById('stage').appendChild(r.domElement);
    initBake(r);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 1, 260);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    const s = this.sun.shadow; s.mapSize.set(4096, 4096); s.bias = -0.0004; s.normalBias = 0.035; s.radius = 3;
    Object.assign(s.camera, { left: -27, right: 27, top: 20, bottom: -20, near: 5, far: 90 });
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 0.6);
    this.scene.add(this.sun, this.sun.target, this.hemi);
    // 固定数量的闪光灯，避免运行中增减灯导致着色器重编译
    this.flashes = [0, 1].map(() => { const l = new THREE.PointLight(0xffffff, 0, 16, 1.6); this.scene.add(l); return l; });
    this.flashI = 0;

    this.pmrem = new THREE.PMREMGenerator(r);
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.55, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uHurt: { value: 0 }, uT: { value: 0 }, uFlash: { value: 0 }, uFade: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec3 uTint; uniform float uHurt,uT,uFlash,uFade;
        void main(){ vec2 c=vUv-.5; float r=dot(c,c); vec3 col;
          vec2 o=c*r*.006*(1.+uHurt*3.); col.r=texture2D(tDiffuse,vUv+o).r; col.g=texture2D(tDiffuse,vUv).g; col.b=texture2D(tDiffuse,vUv-o).b;
          float l=dot(col,vec3(.3,.59,.11)); col=mix(vec3(l),col,1.2); col=mix(col,col*col*(3.-2.*col),.22); col*=uTint;
          col*=1.-smoothstep(.16,.62,r)*.62; col=mix(col,vec3(.75,.03,.01),smoothstep(.1,.5,r)*uHurt*.6); col+=uFlash;
          col*=1.-uFade; gl_FragColor=vec4(col,1.); }`,
    });
    this.composer.addPass(this.grade);

    this.playPose = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
    this.from = null; this.mode = 'menu'; this.focus = new THREE.Vector3(); this.blend = 0;
    this.shakeAmt = 0; this.time = 0;
    this._p = new THREE.Vector3(); this._l = new THREE.Vector3(); this.look = new THREE.Vector3();
    addEventListener('resize', () => this.resize());
    this.resize();
    this.fpsT = 0; this.fpsN = 0;
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h);
    this.composer.setPixelRatio(this.ratio); this.composer.setSize(w, h);
    this.#fit();
  }

  /** 找到刚好装下整座石台的机位 */
  #fit() {
    const cam = this.camera.clone(), h = innerHeight, top = 1 - (2 * Math.min(112, h * 0.125)) / h;
    const phi = THREE.MathUtils.degToRad(63), v = new THREE.Vector3(), look = new THREE.Vector3();
    const corners = [[-AREA.x, -AREA.z], [AREA.x, -AREA.z], [-AREA.x, AREA.z], [AREA.x, AREA.z]];
    let best = null;
    for (let d = 30; d < 160 && !best; d += 0.4) for (let cz = -4; cz <= 3; cz += 0.25) {
      look.set(0, 0, cz); cam.position.set(0, Math.sin(phi) * d, cz + Math.cos(phi) * d); cam.lookAt(look); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      if (corners.every(([x, z]) => { v.set(x, 0, z).project(cam); return Math.abs(v.x) < 1 && v.y < top && v.y > -1; })) { best = [cam.position.clone(), look.clone()]; break; }
    }
    if (best) { this.playPose.pos.copy(best[0]); this.playPose.look.copy(best[1]); }
  }

  setTheme(th) {
    this.sun.color.set(th.sun); this.sun.intensity = th.sunI; this.sun.position.set(...th.sunPos);
    this.hemi.color.set(th.hemi[0]); this.hemi.groundColor.set(th.hemi[1]); this.hemi.intensity = th.hemi[2];
    this.fogBase = [th.fogNear, th.fogFar]; this.scene.fog = new THREE.Fog(th.fog, ...this.#fogRange()); this.scene.background = new THREE.Color(th.fog);
    this.bloom.strength = th.bloom; this.grade.uniforms.uTint.value.set(...th.grade);
    // 环境贴图：渐变天穹 + 太阳亮斑 + 几块柔光板
    const s = new THREE.Scene(), c = th.sky.map((k) => new THREE.Color(k));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: c[0] }, b: { value: c[1] }, c: { value: c[2] } },
      vertexShader: 'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 p; uniform vec3 a,b,c; void main(){ float y=normalize(p).y; gl_FragColor=vec4(y>0.?mix(b,a,pow(y,.6))*1.2:mix(b,c,pow(-y,.4)),1.); }' }));
    s.add(dome);
    const card = (x, y, z, w, h, col, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    const sp = new THREE.Vector3(...th.sunPos).normalize().multiplyScalar(30);
    card(sp.x, sp.y, sp.z, 9, 9, th.sun, 26); card(-sp.x * 1.2, 18, -22, 26, 7, th.sky[0], 3); card(sp.x > 0 ? -28 : 28, 8, 10, 6, 20, th.torch, 2.2);
    this.envRT?.dispose(); this.envRT = this.pmrem.fromScene(s, 0.02);
    this.scene.environment = this.envRT.texture; s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    this.envI = th.envI;
  }

  /** 雾的远近跟着机位走：窄屏时镜头会拉得很远，不能让雾吞掉场地 */
  #fogRange() { if (this.mode === 'menu') return [18, 78]; const d = Math.max(0, this.playPose.pos.distanceTo(this.playPose.look) - 46); return [this.fogBase[0] + d, this.fogBase[1] + d]; }

  setMode(mode, dur = 1.8) { this.from = { pos: this.camera.position.clone(), look: this.look.clone() }; this.mode = mode; this.blend = 0; this.dur = dur; }
  shake(a) { this.shakeAmt = Math.min(1.2, this.shakeAmt + a); }
  flash(pos, color, power = 120) { const l = this.flashes[(this.flashI = 1 - this.flashI)]; l.position.set(pos.x, 2.4, pos.z); l.color.set(color); l.intensity = power; }

  update(dt) {
    this.time += dt; const t = this.time;
    const p = this._p, l = this._l;
    if (this.mode === 'menu') {
      const a = Math.sin(t * 0.16) * 0.5 + 0.42;
      p.set(this.focus.x + Math.sin(a) * 11.5, 5.6 + Math.sin(t * 0.21) * 0.6, this.focus.z + Math.cos(a) * 11.5); l.set(this.focus.x - 3.1 * Math.cos(a), 1.7, this.focus.z + 3.1 * Math.sin(a));
      if (this.camera.aspect < 1) { p.sub(this.focus).multiplyScalar(1.5).add(this.focus); l.set(this.focus.x, 3, this.focus.z); }
    } else { p.copy(this.playPose.pos); l.copy(this.playPose.look); p.x += Math.sin(t * 0.25) * 0.25; }
    if (this.from) {
      this.blend = Math.min(1, this.blend + dt / this.dur); const k = this.blend < 0.5 ? 4 * this.blend ** 3 : 1 - (-2 * this.blend + 2) ** 3 / 2;
      this.camera.position.lerpVectors(this.from.pos, p, k); this.look.lerpVectors(this.from.look, l, k); if (this.blend >= 1) this.from = null;
    } else { this.camera.position.copy(p); this.look.copy(l); }
    if (this.shakeAmt > 0) { const s = this.shakeAmt ** 2 * 0.9; this.camera.position.x += Math.sin(t * 61) * s; this.camera.position.y += Math.sin(t * 53 + 1) * s; this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.9); }
    this.camera.lookAt(this.look);
    if (this.scene.fog) { const [n, f] = this.#fogRange(), k = Math.min(1, dt * 1.6); this.scene.fog.near += (n - this.scene.fog.near) * k; this.scene.fog.far += (f - this.scene.fog.far) * k; }
    for (const f of this.flashes) f.intensity *= Math.exp(-dt * 7);
    const u = this.grade.uniforms; u.uT.value = t; u.uFlash.value *= Math.exp(-dt * 6);
  }

  render(realDt) {
    this.composer.render();
    // 帧率不够时自动降低分辨率
    this.fpsT += realDt; this.fpsN++;
    if (this.fpsT > 2.5) { const fps = this.fpsN / this.fpsT; this.fpsT = this.fpsN = 0; if (!document.hidden && !window.__noAdapt && fps < 42 && this.ratio > 0.7) { this.ratio = Math.max(0.7, this.ratio * 0.82); if (this.ratio <= 1) this.sun.shadow.mapSize.set(2048, 2048), this.sun.shadow.map?.dispose(), (this.sun.shadow.map = null); this.resize(); } }
  }
}
