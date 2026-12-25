import * as THREE from 'three';
import { bakeSurface, surfaceParams } from '../core/bake.js';
import { BALL_RADIUS, BALL_LINEAR } from '../game/levels.js';

// 每种颜色一个独立纹样：太阳、金字塔、漩涡、叶、神眼、五星。镶金边、刻纹、上釉。
// 特殊球：6 = 彩虹，7 = 火球
const CODE = /* glsl */ `
uniform int uId; uniform vec3 uCol;
#define PI 3.14159265
float ves(vec2 p,float w,float h){ p=abs(p); float r=(w*w+h*h)/(2.*w); return length(p+vec2(r-w,0.))-r; }
float bx(vec2 p,vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
float glyph(vec2 p){
  float r=length(p),a=atan(p.y,p.x);
  if(uId==0){ float ray=abs(mod(a+PI/8.,PI/4.)-PI/8.)*r; float d=min(abs(r-.0)-.17, max(ray-.055*(1.55-r*2.2),max(.23-r,r-.46))); return d; }
  if(uId==1){ float d=bx(p-vec2(0.,-.29),vec2(.43,.075)); d=min(d,bx(p-vec2(0.,-.08),vec2(.31,.075))); d=min(d,bx(p-vec2(0.,.13),vec2(.19,.075))); return min(d,bx(p-vec2(0.,.33),vec2(.075,.075))); }
  if(uId==2){ float s=fract(r*4.6-a/(2.*PI)); return max(abs(s-.5)*.21-.055,r-.45); }
  if(uId==3){ float d=ves(p,.27,.47); d=max(d,-(abs(p.x)-.03)); float v=abs(fract((p.y-abs(p.x)*.9)*6.)-.5)/6.-.022; return max(d,-v); }
  if(uId==4){ float d=abs(ves(p.yx,.27,.47))-.045; return min(d,abs(r-.0)-.12); }
  if(uId==5){ float d=r-.13; for(int i=0;i<4;i++){ float t=float(i)*PI/2.+PI/4.; d=min(d,length(p-.35*vec2(cos(t),sin(t)))-.095);} return d; }
  return 1.;
}
vec3 hue(float h){ return clamp(abs(fract(h+vec3(0.,2./3.,1./3.))*6.-3.)-1.,0.,1.); }
void surface(vec2 uv,out float h,out vec3 col,out float rough,out float metal,out float ao,out vec3 emis){
  float lat=(uv.y-.5)*PI, al=abs(lat);
  vec3 sp=vec3(cos(uv.x*2.*PI)*cos(lat),sin(lat),sin(uv.x*2.*PI)*cos(lat));
  float n=fbm3(sp*3.+float(uId)*7.), n2=fbm3(sp*9.);
  ao=1.; metal=0.; emis=vec3(0.);
  if(uId==7){ // 熔岩火球
    vec2 q=vec2(uv.x*8.,uv.y*4.); float v=fbm3(sp*3.5); float cr=abs(v-.47)*9.+abs(n2-.5)*1.2; float k=1.-smoothstep(.0,.85,cr);
    h=(1.-k)*.6+n2*.2; col=mix(vec3(.05,.015,.01),vec3(1.,.25,.02),k); rough=.8; emis=vec3(5.,1.1,.12)*k*k+vec3(.4,.05,0.); return; }
  float band=smoothstep(.02,0.,abs(al-.72)-.055);
  float groove=smoothstep(.03,0.,abs(abs(al-.72)-.085)-.012);
  float cap=smoothstep(.02,-.02,1.32-al);
  float beads=smoothstep(.35,.2,length(vec2(fract(uv.x*28.)-.5,(al-.72)*(28./(2.*PI))*1.3)));
  vec2 c=vec2((fract(uv.x*4.)-.5)*PI/2.,lat);
  float g=glyph(c);
  float face=smoothstep(.012,-.012,g), rim=smoothstep(.034,.02,abs(g-.012));
  float flute=smoothstep(.1,.45,abs(fract(uv.x*16.)-.5))*step(.82,al)*step(al,1.3);
  col=uCol*(.6+n*.6);
  if(uId==6){ vec3 hh=pow(hue(uv.x*2.+lat*.35),vec3(1.6)); col=hh*.9+.02; emis=hh*.35; face=0.; rim=0.;
    float st=smoothstep(.06,.0,abs(fract(uv.x*8.+lat*1.2)-.5)-.03); col=mix(col,vec3(1.),st*.7); }
  col*=mix(1.,.45,groove); col*=mix(1.,.55,flute);
  float dark=smoothstep(.16,.02,g)*(1.-face); col*=mix(1.,.38,dark);
  vec3 tint=mix(uCol,vec3(1.),.58); if(uId==5) tint=vec3(.09,.2,.42);
  col=mix(col,tint,face);
  vec3 gold=vec3(1.,.58,.16);
  float gd=max(max(band,cap),rim*.9);
  col=mix(col,gold*(.75+n2*.5)*(1.-.35*beads*0.),gd);
  metal=gd*.95; rough=mix(.2+n2*.1,.3,gd); rough=mix(rough,.4,face);
  h=.5+band*.55+beads*band*.5-groove*.4+cap*.5+face*.42+rim*.3-dark*.22-flute*.25+n2*.03;
  ao=1.-groove*.5-dark*.35;
  if(uId<6) emis=uCol*(.10+face*.16)*(1.-gd);
}`;

const geo = new THREE.SphereGeometry(BALL_RADIUS, 40, 28);
export const ballMats = [];

export function initBalls() {
  for (let id = 0; id < 8; id++) {
    const c = id < 6 ? BALL_LINEAR[id] : [1, 1, 1];
    const b = bakeSurface({ code: CODE, uniforms: { uId: id, uCol: new THREE.Vector3(...c) }, w: 1024, h: 512, strength: 7, emissive: true });
    const m = new THREE.MeshPhysicalMaterial({ ...surfaceParams(b), clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 0.6 });
    m.normalScale.set(0.9, 0.9);
    // 菲涅尔内光，让珠子像宝石一样通透
    const glow = id < 6 ? new THREE.Vector3(...c) : new THREE.Vector3(1, 0.5, 0.3);
    m.onBeforeCompile = (s) => {
      s.uniforms.uInner = { value: glow };
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uInner;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float fz=1.-abs(dot(normalize(vNormal),normalize(vViewPosition))); totalEmissiveRadiance+=uInner*(pow(fz,2.5)*.35+.02);`);
    };
    m.customProgramCacheKey = () => 'ball';
    ballMats.push(m);
  }
}

export const KIND_ID = { wild: 6, fire: 7 };
const pool = [];
export function makeBall(color, kind = 'normal') {
  const m = pool.pop() || new THREE.Mesh(geo);
  m.material = ballMats[KIND_ID[kind] ?? color];
  m.castShadow = true; m.receiveShadow = true;
  m.visible = true; m.scale.setScalar(1); m.rotation.set(0, 0, 0); m.position.set(0, 0, 0);
  return m;
}
export function freeBall(m) {
  m.parent?.remove(m);
  while (m.children.length) m.remove(m.children[0]);
  if (pool.length < 200) pool.push(m);
}

// ---------- 道具图标（画在球上方的发光徽记） ----------
export const POWERS = {
  bomb: { name: '爆裂', color: '#ff7a3c', desc: '炸开周围的珠子' },
  slow: { name: '时缓', color: '#6fd8ff', desc: '球链减速 7 秒' },
  reverse: { name: '倒流', color: '#ffd84d', desc: '球链向后退' },
  bolt: { name: '雷击', color: '#c9a2ff', desc: '劈掉场上最多的一种颜色' },
  fire: { name: '火球', color: '#ff4a26', desc: '获得一颗穿透火球' },
  wild: { name: '彩虹', color: '#ffffff', desc: '获得一颗万能彩虹珠' },
};
const icons = {};
export function drawPowerIcon(g, id, s) {
  const c = s / 2; g.save(); g.translate(c, c); g.scale(s / 128, s / 128);
  g.lineCap = g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = g.fillStyle = '#fff';
  const P = (pts, close, fill) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); fill ? g.fill() : g.stroke(); };
  if (id === 'bomb') { const p = []; for (let i = 0; i < 16; i++) { const r = i % 2 ? 15 : 36, a = (i * Math.PI) / 8; p.push([Math.cos(a) * r, Math.sin(a) * r]); } P(p, true, true); }
  if (id === 'slow') { P([[-22, -30], [22, -30], [-22, 30], [22, 30]], true); P([[-10, 24], [10, 24], [0, 10]], true, true); }
  if (id === 'reverse') { P([[8, -26], [-20, 0], [8, 26]]); P([[32, -26], [4, 0], [32, 26]]); }
  if (id === 'bolt') P([[8, -38], [-22, 6], [-2, 6], [-8, 38], [22, -8], [2, -8]], true, true);
  if (id === 'fire') { g.beginPath(); g.moveTo(0, -40); g.bezierCurveTo(8, -16, 30, -6, 26, 16); g.bezierCurveTo(22, 40, -22, 40, -26, 16); g.bezierCurveTo(-28, 0, -14, -6, -12, -18); g.bezierCurveTo(-4, -12, 0, -24, 0, -40); g.fill(); }
  if (id === 'wild') { ['#ff5a5a', '#ffd84d', '#5dff8a', '#5ab4ff'].forEach((k, i) => { g.strokeStyle = k; g.lineWidth = 8; g.beginPath(); g.arc(0, 20, 38 - i * 9, Math.PI, 0); g.stroke(); }); }
  g.restore();
}
export function powerSprite(id) {
  if (!icons[id]) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g = cv.getContext('2d'), col = POWERS[id].color;
    const gr = g.createRadialGradient(64, 64, 10, 64, 64, 62);
    gr.addColorStop(0, 'rgba(10,6,2,.92)'); gr.addColorStop(0.66, 'rgba(10,6,2,.85)'); gr.addColorStop(0.7, col); gr.addColorStop(0.8, col); gr.addColorStop(0.84, col + '66'); gr.addColorStop(1, col + '00');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.shadowColor = col; g.shadowBlur = 10;
    drawPowerIcon(g, id, 128);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    icons[id] = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false });
  }
  const s = new THREE.Sprite(icons[id]); s.scale.setScalar(1.35); s.renderOrder = 5;
  return s;
}
