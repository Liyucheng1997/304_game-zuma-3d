import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { bakeSurface, surfaceParams } from '../core/bake.js';
import { M, detail, windTime } from '../core/materials.js';
import { fbm3 } from '../core/sculpt.js';
import { NOISE } from '../core/glsl.js';
import { AREA } from '../core/stage.js';
import { PLANTS, crystalGeo, cactusGeo, prng } from '../models/flora.js';

const W = AREA.x * 2, H = AREA.z * 2;

// ---------- 石台地面：错缝石板 + 裂缝 + 青苔/积沙 + 神蛙脚下的太阳历石盘 ----------
const GROUND_CODE = /* glsl */ `
uniform vec2 uSize,uFrog; uniform vec3 uA,uB,uSeam,uMoss,uGlow; uniform float uMossAmt; uniform sampler2D uPath;
#define PI 3.14159265
float bx(vec2 p,vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
void slab(vec2 p,out float e,out float id){
  float ry=2.15, row=floor(p.y/ry), w=2.5+zh11(row*1.7+3.)*1.3; float x=p.x+zh11(row+9.)*7.; float ix=floor(x/w); vec2 f=vec2(fract(x/w)*w,fract(p.y/ry)*ry);
  id=zh21(vec2(ix,row)); e=min(min(f.x,w-f.x),min(f.y,ry-f.y));
  if(id>.62){ float c=w*(.35+.3*zh21(vec2(row,ix))); e=min(e,abs(f.x-c)); id=fract(id*7.+step(c,f.x)*.37); }
  else if(id<.2){ e=min(e,abs(f.y-ry*.5)); id=fract(id*11.+step(ry*.5,f.y)*.41); }
}
void surface(vec2 uv,out float h,out vec3 col,out float rough,out float metal,out float ao,out vec3 emis){
  vec2 p=vec2((uv.x-.5)*uSize.x,(.5-uv.y)*uSize.y); metal=0.; ao=1.; emis=vec3(0.);
  float n=fbm(p*1.1+4.),n2=fbm(p*5.),n3=vnoise(p*24.);
  vec2 wp=p+(vec2(fbm(p*2.),fbm(p*2.+9.))-.5)*.22; float e,id; slab(wp,e,id);
  float seam=smoothstep(.02,.13,e), bevel=smoothstep(.05,.32,e);
  h=seam*.45+bevel*.2+id*.22+n2*.24+n3*.03; col=mix(uB,uA,clamp(id*.7+n*.7-.15,0.,1.))*(.62+n2*.6+n3*.12);
  // 太阳历石盘
  vec2 q=p-uFrog; float r=length(q),a=atan(q.y,q.x); float R=5.5;
  if(r<R+.3){ float dh=.55+n2*.16; vec3 dc=mix(uB,uA,.75)*(.6+n2*.6); float g=0.;
    float lines=min(min(abs(r-3.25),abs(r-4.25)),abs(r-5.05)); g=max(g,smoothstep(.075,.035,lines)); g=max(g,smoothstep(.06,.03,abs(r-R))*1.);
    float k=20.; float t=a/(2.*PI)*k; float ci=floor(t); vec2 c=vec2((fract(t)-.5)*2.*PI*3.75/k,r-3.75); float rr=zh11(mod(ci,k)+5.);
    g=max(g,smoothstep(.03,.0,abs(abs(c.x)-.55)-.0)*step(3.25,r)*step(r,4.25));
    float gl; float ty=floor(rr*4.); if(ty<1.) gl=abs(length(c)-.24)-.05; else if(ty<2.) gl=max(bx(c,vec2(.28)),-bx(c,vec2(.15))); else if(ty<3.) gl=min(bx(c-vec2(0.,.14),vec2(.28,.06)),bx(c+vec2(0.,.14),vec2(.28,.06))); else gl=min(length(c)-.13,abs(length(c)-.3)-.035);
    if(r>3.3&&r<4.2) g=max(g,smoothstep(.03,-.01,gl));
    float k2=32.; float t2=abs(fract(a/(2.*PI)*k2)-.5)*2.; if(r>4.25&&r<5.05) g=max(g,smoothstep(.12,.0,abs((r-4.3)/.7-(1.-t2))-.08));
    float t3=fract(a/(2.*PI)*64.); if(r>5.08&&r<R) g=max(g,smoothstep(.3,.15,length(vec2(t3-.5,(r-5.27)*1.9))));
    dh-=g*.4; dc*=1.-g*.55; dc=mix(dc,uA*1.15,smoothstep(.12,.0,abs(lines-.1))*.35);
    float in_=smoothstep(R+.12,R-.02,r); h=mix(h,dh,in_); col=mix(col,dc,in_); seam=mix(seam,1.,in_); emis+=uGlow*g*.0; }
  // 裂缝
  vec3 v=voro(p*.33+n*.7); float cw=smoothstep(.34,.7,vnoise(p*.21+2.)); float cr=smoothstep(.028,.0,v.y-.004)*cw; h-=cr*.55; col*=1.-cr*.75;
  float hot=smoothstep(.09,.0,v.y)*cw; emis+=uGlow*(cr*1.1+hot*hot*.12)*(.4+n2);
  col=mix(uSeam,col,seam);
  // 青苔 / 积沙
  float ms=smoothstep(1.-uMossAmt,1.-uMossAmt+.22,n*.62+(1.-bevel)*.3+n2*.22); h+=ms*(.12+n3*.14); col=mix(col,uMoss*(.45+n2*.8+n3*.35),ms*.92);
  // 石槽投下的接触阴影 + 边缘压暗
  float pt=texture2D(uPath,uv).r; ao=1.-pt*.75; col*=1.-pt*.55;
  col*=.62;
  float ed=min(uSize.x*.5-abs(p.x),uSize.y*.5-abs(p.y)); col*=.55+.45*smoothstep(0.,2.2,ed);
  rough=mix(.82,.95,ms)-n2*.18+n3*.05;
}`;

function pathShadow(tracks) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round((1024 * H) / W);
  const g = c.getContext('2d'), k = 1024 / W; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.lineJoin = g.lineCap = 'round'; g.filter = 'blur(9px)'; g.strokeStyle = '#fff'; g.lineWidth = 3.1 * k;
  for (const t of tracks) { g.beginPath(); t.polyline().forEach(([x, z], i) => (i ? g.lineTo((x + W / 2) * k, (z + H / 2) * k) : g.moveTo((x + W / 2) * k, (z + H / 2) * k))); g.stroke(); }
  const t = new THREE.CanvasTexture(c); return t;
}

// ---------- 石台外的世界 ----------
const SUR = {
  grass: `float n=fbm(p*.35),b=fbm(p*2.6); vec3 v=voro(p*1.4); col=mix(uA,uB,n*b*2.2+v.z*.25)*(.35+v.y*1.3); col*=.6+.6*vnoise(p*9.);`,
  sand: `float dn=fbm(p*.07)*7.; float rp=sin((p.x*.55+p.y*1.1+dn*3.+fbm(p*.5)*2.)*3.2); float n=fbm(p*.13); col=mix(uA,uB,n*1.1+.12*rp)*(.72+.28*smoothstep(-.2,.9,rp*.35+n))*(.95+.1*vnoise(p*20.));`,
  water: `float t=uT*.35; vec2 e=vec2(.05,0.); 
    #define HH(q) (fbm((q)*.55+vec2(t,t*.6))+fbm((q)*1.1-vec2(t*.8,-t*.3))*.5)
    float h=HH(p); vec3 N=normalize(vec3((h-HH(p+e.xy))*3.2,1.,(h-HH(p+e.yx))*3.2)); vec3 V=normalize(cameraPosition-vW); vec3 L=normalize(uSun);
    float F=pow(1.-max(dot(N,V),0.),3.); col=mix(uA,uB,smoothstep(.45,.95,h))+uSky*F*.7; vec3 R=reflect(-V,N); col+=uSunC*(pow(max(dot(R,L),0.),160.)*2.5+pow(max(dot(R,L),0.),18.)*.1);
    float cau=1.-abs(fbm(p*1.6+t)-.5)*9.; col+=uB*max(cau,0.)*.35;`,
  lava: `float t=uT*.06; vec2 q=p*.22; vec2 w=vec2(fbm(q+t),fbm(q-t+5.)); float f=fbm(q*1.6+w*2.2+vec2(0.,t*2.)); vec3 v=voro(p*.32+w*1.6); float k=smoothstep(.16,.0,v.y)+smoothstep(.52,.72,f)*.9; k*=.75+.25*sin(uT*1.3+f*20.);
    col=mix(uA*(.5+f*1.6),uB,clamp(k,0.,1.)); col+=vec3(.5,.05,.0)*smoothstep(.45,.0,v.y)*.6; col=mix(col,vec3(3.6,1.5,.2),smoothstep(.95,1.45,k)*.7);`,
  void: `float t=uT*.03; vec2 q=p*.055; vec2 w=vec2(fbm(q*2.+t),fbm(q*2.-t+3.)); float f=fbm(q*2.4+w*2.4); col=mix(uA,uB,pow(f,2.6)*2.4); col+=vec3(.02,.16,.3)*pow(fbm(q*3.+w+9.),4.)*3.;
    vec2 s=p*1.7; vec2 i=floor(s); float r=zh21(i); vec2 o=fract(s)-.5-(zh22(i)-.5)*.6; col+=vec3(.9,.8,1.)*step(.9,r)*smoothstep(.09,.0,length(o))*(1.+sin(uT*2.+r*90.))*1.3;`,
};

const FLAME_FRAG = `varying vec2 vUv; varying float vS; uniform float uT; uniform vec3 uC; ${NOISE}
void main(){ vec2 p=vUv; p.x=(p.x-.5)*2.; float t=uT*1.7+vS; float n=fbm(vec2(p.x*1.5+vS,p.y*2.-t*1.4)); p.x+=(n-.5)*p.y*1.3; float w=(.62-.52*p.y)*smoothstep(0.,.14,p.y+.03); float d=1.-smoothstep(w*.35,w,abs(p.x)); d*=smoothstep(1.,.45,p.y+n*.45-.1);
 vec3 c=mix(uC*1.5,vec3(5.,4.2,2.6)*mix(vec3(1.),uC,.35),smoothstep(.45,1.,d)); gl_FragColor=vec4(c*d,d*.9); }`;

export class World {
  constructor(theme, tracks, frog, sceneSeed = 1) {
    this.theme = theme; this.group = new THREE.Group(); this.bakes = []; this.torches = []; this.uT = { value: 0 };
    this.rnd = prng(sceneSeed * 977 + 13);
    this.tracks = tracks; this.frog = frog;
    this.#ground(); this.#rim(); this.#surround(); this.#braziers(); this.#columns(); this.#nature(); this.#horizon(); this.#ambient();
  }

  /** 该点是否空着（离轨道、青蛙、终点足够远） */
  free(x, z, m = 2.1) {
    if (Math.abs(x) > AREA.x - 0.7 || Math.abs(z) > AREA.z - 0.6) return false;
    if (Math.hypot(x - this.frog.x, z - this.frog.z) < 3.6 + m * 0.3) return false;
    for (const t of this.tracks) { if (t.nearest(x, z).dist < m) return false; const g = t.goal.group.position; if (Math.hypot(x - g.x, z - g.z) < 2.6 + m * 0.4) return false; const e = t.gate.position; if (Math.hypot(x - e.x, z - e.z) < 3) return false; }
    return true;
  }

  #ground() {
    const th = this.theme, V = (a) => new THREE.Vector3(...a);
    const path = pathShadow(this.tracks);
    const b = bakeSurface({ code: GROUND_CODE, w: 3072, h: Math.round((3072 * H) / W), strength: 13, repeat: false, emissive: true,
      uniforms: { uSize: new THREE.Vector2(W, H), uFrog: new THREE.Vector2(this.frog.x, this.frog.z), uA: V(th.tileA), uB: V(th.tileB), uSeam: V(th.seam), uMoss: V(th.mossRGB), uGlow: V(th.glowRGB), uMossAmt: th.mossAmt, uPath: path } });
    path.dispose(); this.bakes.push(b);
    const g = new THREE.PlaneGeometry(W, H); g.rotateX(-Math.PI / 2);
    this.groundMat = new THREE.MeshStandardMaterial({ ...surfaceParams(b), aoMap: b.orm, aoMapIntensity: 0.9 });
    const m = new THREE.Mesh(g, this.groundMat); m.receiveShadow = true; this.group.add(m);
  }

  inst(geo, mat, items, shadow = true) {
    if (!items.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, items.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    items.forEach((o, i) => { im.setMatrixAt(i, m.compose(p.set(o.x, o.y || 0, o.z), q.setFromEuler(e.set(o.rx || 0, o.ry || 0, o.rz || 0)), Array.isArray(o.s) ? s.set(...o.s) : s.setScalar(o.s ?? 1))); im.setColorAt(i, c.setScalar(o.c ?? 0.8 + this.rnd() * 0.35)); });
    im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; this.group.add(im); return im;
  }

  /** 石台边沿：上下几层大小不一的石块，有缺口、有错位 */
  #rim() {
    const r = this.rnd, th = this.theme;
    const block = new THREE.BoxGeometry(1, 1, 1, 4, 3, 4);
    { const p = block.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const o = v.clone(); const k = 0.43; const c = new THREE.Vector3(THREE.MathUtils.clamp(v.x, -k, k), THREE.MathUtils.clamp(v.y, -k, k), THREE.MathUtils.clamp(v.z, -k, k)); v.sub(c); if (v.lengthSq() > 1e-6) v.normalize().multiplyScalar(0.07); v.add(c); v.addScalar((fbm3(o.x * 3 + 5, o.y * 3, o.z * 3) - 0.5) * 0.07); p.setXYZ(i, v.x, v.y, v.z); } block.computeVertexNormals(); }
    const items = [];
    const side = (len, put) => { let a = -len / 2; while (a < len / 2 - 0.2) { const w = Math.min(1.3 + r() * 1.5, len / 2 - a); put(a + w / 2, w); a += w; } };
    for (const s of [-1, 1]) {
      for (const [ly, y, hh, out] of [[0, 0.02, 0.5, 0.35], [1, -0.55, 0.75, 0.55], [2, -1.35, 0.95, 0.85]]) {
        side(W + 1.4, (c, w) => { const miss = ly === 0 && r() < 0.13; items.push({ x: c, y: y - (miss ? 0.3 : 0) + (r() - 0.5) * 0.07, z: s * (AREA.z + out - 0.15 + (r() - 0.5) * 0.08), s: [w * 0.97, hh, 1.05], ry: (r() - 0.5) * 0.04, rz: (r() - 0.5) * 0.02 }); });
        side(H, (c, w) => { const miss = ly === 0 && r() < 0.13; items.push({ x: s * (AREA.x + out - 0.15), y: y - (miss ? 0.3 : 0) + (r() - 0.5) * 0.07, z: c, s: [1.05, hh, w * 0.97], ry: (r() - 0.5) * 0.04 }); });
      }
    }
    this.inst(block, M.stone(th.stone, { scale: 0.9, moss: th.moss, mossColor: th.mossC, bump: 0.12, vary: 0.6 }), items);
    this.block = block;
  }

  #surround() {
    const th = this.theme, V = (a) => new THREE.Vector3(...a), g = new THREE.PlaneGeometry(260, 220); g.rotateX(-Math.PI / 2);
    this.surMat = new THREE.ShaderMaterial({
      uniforms: { uT: this.uT, uA: { value: V(th.surA) }, uB: { value: V(th.surB) }, uSun: { value: V(th.sunPos) }, uSunC: { value: new THREE.Color(th.sun) }, uSky: { value: new THREE.Color(th.sky[1]) }, uFog: { value: new THREE.Color(th.fog) }, uN: { value: th.fogNear }, uF: { value: th.fogFar } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec3 vW; uniform float uT,uN,uF; uniform vec3 uA,uB,uSun,uSunC,uSky,uFog; ${NOISE}
        void main(){ vec2 p=vW.xz; vec3 col; ${SUR[th.surround]}
          vec2 oq=abs(p)-vec2(${AREA.x.toFixed(1)},${AREA.z.toFixed(1)}); float od=length(max(oq,0.)); col*=mix(.3,1.,smoothstep(.2,4.,od)*${th.surround === 'lava' ? '.4+.6' : '1.'});
          col=mix(col,uFog,smoothstep(uN,uF,length(cameraPosition-vW))); gl_FragColor=vec4(col,1.); }`,
    });
    const m = new THREE.Mesh(g, this.surMat); m.position.y = -1.85; this.group.add(m);
  }

  #braziers() {
    const th = this.theme;
    const bowl = mergeGeometries([
      new THREE.LatheGeometry([[0, 0], [0.62, 0], [0.62, 0.18], [0.36, 0.32], [0.3, 0.75], [0.42, 0.95], [0.72, 1.12], [0.8, 1.4], [0.7, 1.42], [0.6, 1.2], [0, 1.15]].map((p) => new THREE.Vector2(...p)), 28),
      ...[0, 1, 2, 3].map((i) => { const b = new THREE.BoxGeometry(0.22, 0.3, 0.16); b.translate(0, 1.25, 0.78); b.rotateY((i * Math.PI) / 2 + 0.78); return b; }),
    ]);
    const spots = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => ({ x: a * (AREA.x - 0.75), z: b * (AREA.z - 0.75), s: 1 }));
    this.inst(bowl, M.stone(th.stone, { moss: th.moss * 0.5, mossColor: th.mossC, scale: 2 }), spots);
    const q = new THREE.PlaneGeometry(1.7, 2.5); q.translate(0, 1.1, 0);
    this.flameMat = new THREE.ShaderMaterial({ uniforms: { uT: this.uT, uC: { value: new THREE.Color(th.torch).multiplyScalar(1.6) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; varying float vS; void main(){ vUv=uv; vec4 c=modelMatrix*vec4(0.,0.,0.,1.); vS=c.x*1.7+c.z; vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); vec3 u=normalize(vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])+vec3(0.,.6,0.)); gl_Position=projectionMatrix*viewMatrix*vec4(c.xyz+r*position.x+u*position.y,1.); }`,
      fragmentShader: FLAME_FRAG });
    for (const s of spots) {
      const f = new THREE.Mesh(q, this.flameMat); f.position.set(s.x, 1.15, s.z); f.frustumCulled = false; f.renderOrder = 3; this.group.add(f);
      const l = new THREE.PointLight(th.torch, 60, 15, 1.7); l.position.set(s.x * 0.96, 2.6, s.z * 0.95); this.group.add(l); this.torches.push(l);
    }
  }

  #columns() {
    const th = this.theme, r = this.rnd;
    const col = (h, broken) => {
      const ps = []; const add = (g, y) => { g.translate(0, y, 0); ps.push(g.index ? g.toNonIndexed() : g); };
      add(new THREE.BoxGeometry(1.7, 0.4, 1.7), 0.2); add(new THREE.CylinderGeometry(0.72, 0.8, 0.22, 20), 0.5);
      const n = Math.round(h / 0.85);
      for (let i = 0; i < n; i++) { const c = new THREE.CylinderGeometry(0.6 - i * 0.012, 0.62 - i * 0.012, 0.8, 20, 1); if (broken && i === n - 1) { const p = c.attributes.position; for (let k = 0; k < p.count; k++) if (p.getY(k) > 0) p.setY(k, 0.1 + 0.35 * Math.sin(p.getX(k) * 4 + p.getZ(k) * 3)); c.computeVertexNormals(); } c.rotateY(i); add(c, 1.02 + i * 0.85);
        if (i % 2) for (let k = 0; k < 8; k++) { const b = new THREE.BoxGeometry(0.2, k % 2 ? 0.45 : 0.28, 0.1); b.translate(0, 1.02 + i * 0.85, 0.62); b.rotateY((k / 8) * Math.PI * 2); ps.push(b.toNonIndexed()); } }
      if (!broken) { const y = 0.6 + n * 0.85; add(new THREE.CylinderGeometry(0.92, 0.62, 0.35, 20), y + 0.2); add(new THREE.BoxGeometry(1.9, 0.35, 1.9), y + 0.55); }
      return mergeGeometries(ps);
    };
    const mat = M.stone(th.stone, { scale: 1.1, moss: th.moss * 0.9, mossColor: th.mossC, bump: 0.12, vary: 0.55 });
    const z = -AREA.z - 1.35;
    this.inst(col(3.4), mat, [-11.5, -4.2, 4.2, 11.5].map((x) => ({ x, z, y: -0.3 })));
    this.inst(col(1.8, true), mat, [-7.9, 7.9].map((x) => ({ x, z: z - 0.4, y: -0.3, ry: r() * 6 })));
    const lintel = new THREE.BoxGeometry(9.3, 0.7, 1.5, 20, 2, 3); { const p = lintel.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (fbm3(p.getX(i) * 1.3, p.getY(i), p.getZ(i) * 2) - 0.5) * 0.12); lintel.computeVertexNormals(); }
    this.inst(lintel, mat, [{ x: 0, y: 4.35, z }]);
    // 倒塌的石块
    const items = [];
    for (let i = 0; i < 16; i++) { const s = r() < 0.5 ? -1 : 1; items.push({ x: s * (AREA.x + 1.8 + r() * 3.5), z: (r() - 0.5) * H, y: -1.5, s: 0.6 + r() * 1.1, ry: r() * 6, rx: r() - 0.5, rz: r() - 0.5 }); }
    this.inst(this.block, mat, items);
  }

  #nature() {
    const th = this.theme, r = this.rnd, T = th.surround;
    // 石台四周一圈的落点；front 边只放矮的
    const ring = (n, dmin, dmax) => { const o = []; for (let i = 0; i < n; i++) { const per = r() * (2 * W + 2 * H), d = dmin + r() * (dmax - dmin); let x, z; if (per < W) { x = per - W / 2; z = -AREA.z - d - 0.8; } else if (per < 2 * W) { x = per - W - W / 2; z = AREA.z + d; } else if (per < 2 * W + H) { x = -AREA.x - d; z = per - 2 * W - H / 2; } else { x = AREA.x + d; z = per - 2 * W - H - H / 2; } o.push({ x, z, front: z > AREA.z }); } return o; };
    const place = (g, m, n, d0, d1, s0, s1, y = -1.7, fk = 0.6) => this.inst(g, m, ring(n, d0, d1).map((o) => ({ ...o, y, s: (s0 + r() * (s1 - s0)) * (o.front ? fk : 1), ry: r() * 6.3 })));
    const onTop = (n, m) => { const o = []; for (let i = 0; i < n * 14 && o.length < n; i++) { const x = (r() - 0.5) * W, z = (r() - 0.5) * H; if (this.free(x, z, m)) o.push({ x, z, ry: r() * 6.3 }); } return o; };
    let rock = new THREE.IcosahedronGeometry(1, 5); rock.deleteAttribute('uv'); rock.deleteAttribute('normal'); rock = mergeVertices(rock, 1e-3);
    { const p = rock.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 0.72 + fbm3(x * 1.4 + 3, y * 1.4, z * 1.4) * 0.7 - Math.abs(fbm3(x * 2.7, y * 2.7 + 8, z * 2.7) - 0.5) * 0.7; p.setXYZ(i, x * k, y * k * 0.75, z * k); } rock.computeVertexNormals(); }
    const rockM = M.stone(th.stone, { scale: 0.9, moss: th.moss, mossColor: th.mossC, bump: 0.16, vary: 0.55 });
    place(rock, rockM, T === 'grass' ? 16 : 34, 1.8, 9, 0.6, 2.0, -1.7);
    this.inst(rock, rockM, onTop(26, 1.75).map((o) => ({ ...o, y: 0.02, s: 0.1 + r() * 0.2 })));
    const L = (o) => M.leaf(o);
    if (T === 'grass') {
      place(PLANTS.banana(), L({ wind: 0.22 }), 40, 1.8, 6, 0.9, 1.5, -1.8, 0.62);
      place(PLANTS.fern(), L({ wind: 0.12 }), 64, 1.3, 5, 0.8, 1.35, -1.6, 0.75);
      place(PLANTS.brom(), L({ wind: 0.04 }), 34, 1.2, 3.4, 0.9, 1.3, -1.2, 0.8);
      place(PLANTS.flower([0.9, 0.15, 0.4]), L({ wind: 0.05, glow: 0.04 }), 26, 1.1, 3, 1.4, 2, -1.2, 0.8);
      this.inst(PLANTS.grass(), L({ wind: 0.08 }), onTop(70, 1.6).map((o) => ({ ...o, s: 0.6 + r() * 0.7 })));
      this.inst(PLANTS.flower([1, 0.75, 0.15]), L({ wind: 0.04, glow: 0.08 }), onTop(9, 2).map((o) => ({ ...o, s: 0.8 })));
      this.#palms([[-26, -13], [26, -12], [-27.5, 2], [28, 5], [-20, -27], [-8, -30], [3, -26], [14, -31], [24, -25], [-33, -22], [34, -30]], [0.04, 0.22, 0.03]);
    } else if (T === 'water') {
      place(PLANTS.lily(), L({ wind: 0, glow: 0.15 }), 90, 1.8, 12, 0.7, 1.7, -1.8, 1);
      place(PLANTS.fern([0.02, 0.2, 0.13]), L({ wind: 0.12 }), 44, 1.2, 3.2, 0.8, 1.3, -1.7, 0.75);
      place(PLANTS.grass([0.03, 0.22, 0.14]), L({ wind: 0.25 }), 80, 1.4, 5, 2.4, 4.2, -1.9, 0.6);
      place(PLANTS.flower([0.35, 0.65, 1.0]), L({ wind: 0.05, glow: 0.15 }), 26, 1.1, 3, 1.5, 2.1, -1.3, 0.8);
      this.inst(PLANTS.grass([0.03, 0.2, 0.14]), L({ wind: 0.08 }), onTop(50, 1.6).map((o) => ({ ...o, s: 0.6 + r() * 0.6 })));
      const cap = new THREE.LatheGeometry([[0, 0.52], [0.22, 0.47], [0.36, 0.34], [0.38, 0.27], [0.3, 0.29], [0, 0.33]].map((p) => new THREE.Vector2(...p)).reverse(), 20), stem = new THREE.CylinderGeometry(0.05, 0.08, 0.36, 8); stem.translate(0, 0.16, 0);
      const mm = detail(new THREE.MeshStandardMaterial({ color: 0x12606e, emissive: 0x18c8e0, emissiveIntensity: 0.12, roughness: 0.4 }), { scale: 4, vary: 0.5 });
      const mush = mergeGeometries([cap, stem]);
      this.inst(mush, mm, [...onTop(26, 1.7).map((o) => ({ ...o, s: 0.5 + r() * 0.7 })), ...ring(40, 1.1, 3).map((o) => ({ ...o, y: -1.1, s: 1.0 + r() * 0.9, ry: r() * 6 }))]);
      this.#palms([[-26, -12.5], [26.5, -13], [28, 4], [-18, -27], [-5, -31], [8, -27], [21, -30]], [0.015, 0.14, 0.09]);
    } else if (T === 'sand') {
      const cm = detail(new THREE.MeshStandardMaterial({ color: 0x4d7a35, roughness: 0.75 }), { scale: 5, vary: 0.4, bump: 0.05 });
      place(cactusGeo(), cm, 20, 2.2, 8, 0.9, 1.6, -1.9, 0.5);
      place(PLANTS.agave(), L({ wind: 0.02 }), 40, 1.4, 6, 0.8, 1.5, -1.7, 0.7);
      place(PLANTS.grass([0.36, 0.26, 0.08]), L({ wind: 0.12 }), 46, 1.2, 6, 1.4, 2.4, -1.8, 0.7);
      this.inst(PLANTS.grass([0.34, 0.24, 0.08]), L({ wind: 0.07 }), onTop(34, 1.6).map((o) => ({ ...o, s: 0.6 + r() * 0.6 })));
      this.#palms([[-26, -13], [27, -12], [28, 3]], [0.12, 0.24, 0.04]);
    } else {
      const lava = T === 'lava'; const c = lava ? 0xff5a18 : 0x9a3cff;
      const cm = new THREE.MeshPhysicalMaterial({ color: lava ? 0x2a1410 : 0x7a4ad8, emissive: c, emissiveIntensity: lava ? 0.5 : 0.55, roughness: 0.12, metalness: 0.1, clearcoat: 1, flatShading: true });
      place(crystalGeo(2), cm, 38, 1.5, 7, 0.8, 1.7, -1.8, 0.6);
      place(crystalGeo(6), cm, 26, 1.2, 4, 0.5, 1.0, -1.2, 0.8);
      this.inst(crystalGeo(4), cm, onTop(12, 2.1).map((o) => ({ ...o, s: 0.22 + r() * 0.2 })));
      if (!lava) { this.floaters = []; for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(rock, rockM); const o = ring(1, 4, 11)[0]; m.position.set(o.x, -1.6 - r() * 1.5, o.z); m.scale.setScalar(0.7 + r() * 1.5); m.userData.p = r() * 9; m.userData.y = m.position.y; this.group.add(m); this.floaters.push(m); } }
    }
  }

  #palms(spots, c) {
    const top = PLANTS.palmTop(c), h = 5.2, curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0.25, 1.7, 0.1], [0.2, 3.5, 0.2], [-0.2, h, 0.1]].map((p) => new THREE.Vector3(...p)));
    const trunk = new THREE.TubeGeometry(curve, 26, 0.26, 10); { const p = trunk.attributes.position, n = trunk.attributes.normal; for (let i = 0; i < p.count; i++) { const k = (i / 11 | 0) % 2 ? 0.05 : -0.01; p.setXYZ(i, p.getX(i) + n.getX(i) * k, p.getY(i), p.getZ(i) + n.getZ(i) * k); } trunk.computeVertexNormals(); }
    top.translate(-0.2, h, 0.1);
    const it = spots.map(([x, z]) => ({ x, z, y: -1.9, s: 0.95 + this.rnd() * 0.25, ry: this.rnd() * 6 }));
    this.inst(trunk, detail(new THREE.MeshStandardMaterial({ color: 0x6a4a2c, roughness: 0.9 }), { scale: 2, bump: 0.1 }), it.map((o) => ({ ...o }))); this.inst(top, M.leaf({ wind: 0.35 }), it);
  }

  /** 远景：雾中的阶梯金字塔与林冠，只在菜单低机位看得到 */
  #horizon() {
    const th = this.theme, ps = [];
    for (let i = 0; i < 8; i++) { const w = 26 - i * 3; const b = new THREE.BoxGeometry(w, 1.9, w); b.translate(0, i * 1.9, 0); ps.push(b); const s = new THREE.BoxGeometry(3.4, 1.9, 1.2); s.translate(0, i * 1.9 - 0.4, w / 2 + 0.4); ps.push(s); }
    const t = new THREE.BoxGeometry(4.6, 3.4, 4.6); t.translate(0, 16.4, 0); ps.push(t); const r = new THREE.BoxGeometry(5.6, 0.8, 5.6); r.translate(0, 18.4, 0); ps.push(r);
    this.inst(mergeGeometries(ps), M.stone(th.stone, { scale: 0.35, moss: th.moss, mossColor: th.mossC, bump: 0.3, vary: 0.6 }), [{ x: -12, z: -50, y: -2, ry: 0.35, s: 1 }, { x: 40, z: -62, y: -2, ry: -0.3, s: 1.15 }], false);
  }

  #ambient() {
    const A = { pollen: [0xe8ff9a, 90, 0.16, 0.1, 0.7], firefly: [0x9dffb0, 80, 0.3, 0.12, 2.2], dust: [0xffd9a0, 150, 0.13, 0.05, 0.55], ember: [0xff7a28, 150, 0.2, 1.3, 2.6], soul: [0xb070ff, 110, 0.26, 0.55, 1.8] }[this.theme.ambient];
    const [c, n, size, rise, gain] = A, p = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { p[i * 3] = (this.rnd() - 0.5) * 52; p[i * 3 + 1] = this.rnd() * 9; p[i * 3 + 2] = (this.rnd() - 0.5) * 34; s[i] = this.rnd(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: this.uT, uC: { value: new THREE.Color(c).multiplyScalar(gain) } },
      vertexShader: `attribute float aS; varying float vA; uniform float uT; void main(){ vec3 p=position; float t=uT*(.6+aS*.8); p.x+=sin(t*.5+aS*40.)*1.6; p.z+=cos(t*.4+aS*70.)*1.4; p.y=mod(p.y+t*${rise.toFixed(2)}+sin(t+aS*30.)*.3,9.)-.5; vA=(.35+.65*pow(.5+.5*sin(t*2.2+aS*90.),2.))*smoothstep(-.5,.6,p.y)*smoothstep(8.5,6.,p.y); vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=${(size * 900).toFixed(1)}*(.5+aS)*${(innerHeight / 900).toFixed(2)}/-mv.z*2.; }`,
      fragmentShader: 'varying float vA; uniform vec3 uC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=pow(max(0.,1.-d),2.2); gl_FragColor=vec4(uC*a*vA,a*vA); }' });
    const pt = new THREE.Points(g, m); pt.frustumCulled = false; this.group.add(pt);
  }

  update(t, fog) {
    if (fog) { this.surMat.uniforms.uN.value = fog.near; this.surMat.uniforms.uF.value = fog.far; }
    this.uT.value = t; windTime.value = t;
    this.torches.forEach((l, i) => { l.intensity = 20 * (0.82 + 0.18 * Math.sin(t * 9 + i * 2.1) * Math.sin(t * 5.3 + i)); });
    if (this.theme.glowRGB[0]) this.groundMat.emissiveIntensity = 0.8 + 0.35 * Math.sin(t * 1.6);
    this.floaters?.forEach((m) => { m.position.y = m.userData.y + Math.sin(t * 0.5 + m.userData.p) * 0.6; m.rotation.y = t * 0.05 + m.userData.p; });
  }
  dispose() {
    this.group.parent?.remove(this.group); this.bakes.forEach((b) => b.dispose());
    this.group.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); });
  }
}
