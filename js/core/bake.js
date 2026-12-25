import * as THREE from 'three';
import { NOISE } from './glsl.js';

// 在 GPU 上把程序化图案烘焙成贴图（颜色 / 法线 / AO-粗糙-金属 / 自发光）
let renderer, scene, camera, quad;
const cache = new Map();

export function initBake(r) {
  renderer = r;
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  scene.add(quad);
}

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

const MAINS = {
  map: `gl_FragColor=vec4(max(col,0.),1.);`,
  orm: `gl_FragColor=vec4(ao,clamp(rough,.04,1.),clamp(metal,0.,1.),1.);`,
  emissive: `gl_FragColor=vec4(emis,1.);`,
};

/**
 * @param code 需定义 void surface(vec2 uv, out float h, out vec3 col, out float rough, out float metal, out float ao, out vec3 emis)
 */
export function bakeSurface({ code, uniforms = {}, w = 1024, h = 1024, strength = 1, emissive = false, repeat = true }) {
  const out = {};
  const passes = ['map', 'normal', 'orm'];
  if (emissive) passes.push('emissive');
  const prev = renderer.getRenderTarget();
  for (const pass of passes) {
    const body = pass === 'normal'
      ? `vec2 e=1./uRes; float hx,hy,h0; vec3 c,m; float a,b,d;
         surface(vUv,h0,c,a,b,d,m); surface(vUv+vec2(e.x,0.),hx,c,a,b,d,m); surface(vUv+vec2(0.,e.y),hy,c,a,b,d,m);
         vec3 n=normalize(vec3((h0-hx)*uStr,(h0-hy)*uStr,1.)); gl_FragColor=vec4(n*.5+.5,1.);`
      : `float h,rough=.8,metal=0.,ao=1.; vec3 col=vec3(.5),emis=vec3(0.); surface(vUv,h,col,rough,metal,ao,emis); ${MAINS[pass]}`;
    const frag = `precision highp float; varying vec2 vUv; uniform vec2 uRes; uniform float uStr;\n${NOISE}\n${code}\nvoid main(){ ${body} }`;
    let mat = cache.get(frag);
    if (!mat) {
      mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false, uniforms: {} });
      cache.set(frag, mat);
    }
    mat.uniforms.uRes = { value: new THREE.Vector2(w, h) };
    mat.uniforms.uStr = { value: strength };
    for (const k in uniforms) mat.uniforms[k] = { value: uniforms[k] };
    mat.uniformsNeedUpdate = true;
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: pass === 'orm' ? THREE.UnsignedByteType : THREE.HalfFloatType,
      generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      wrapS: repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping, wrapT: repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
      depthBuffer: false, anisotropy: 8,
    });
    quad.material = mat;
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    out[pass] = rt.texture;
    out[pass].userData = { rt };
  }
  renderer.setRenderTarget(prev);
  out.dispose = () => passes.forEach((p) => out[p].userData.rt.dispose());
  return out;
}

/** 把烘焙结果装进标准材质参数 */
export function surfaceParams(b) {
  const p = { map: b.map, normalMap: b.normal, roughnessMap: b.orm, metalnessMap: b.orm, roughness: 1, metalness: 1 };
  if (b.emissive) { p.emissiveMap = b.emissive; p.emissive = new THREE.Color(1, 1, 1); }
  return p;
}
