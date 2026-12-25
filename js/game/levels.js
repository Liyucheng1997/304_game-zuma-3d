// ---------- 珠子 ----------
export const BALL_RADIUS = 0.75;
export const D = BALL_RADIUS * 2;
export const BALL_Y = 0.8;                         // 球心高度（凹槽底略高于地面）
export const BALL_CSS = ['#ff3b30', '#ffc21a', '#2f7dff', '#2fd35a', '#b14dff', '#f1f4ff'];
export const BALL_LINEAR = [[0.8, 0.012, 0.01], [1.0, 0.5, 0.004], [0.008, 0.12, 0.95], [0.012, 0.42, 0.03], [0.32, 0.015, 0.78], [0.86, 0.88, 0.95]];

// ---------- 五大神域 ----------
export const THEMES = {
  jungle: {
    name: '翡翠雨林', stone: 0x8f8a74, moss: 0.75, mossC: 0x355214, accent: 0x35ffb0, skullEye: 0xff3a10,
    tileA: [0.30, 0.27, 0.19], tileB: [0.17, 0.17, 0.12], seam: [0.035, 0.05, 0.015], mossRGB: [0.055, 0.13, 0.015], mossAmt: 0.62, glowRGB: [0, 0, 0],
    trackA: [0.42, 0.35, 0.24], trackB: [0.2, 0.15, 0.09], inlay: [0.02, 0.45, 0.36],
    surround: 'grass', surA: [0.02, 0.06, 0.012], surB: [0.05, 0.13, 0.02], fog: 0x2f6650, fogNear: 52, fogFar: 95,
    sky: [0x9fe0ff, 0x4f8a58, 0x0c1f10], sun: 0xffe6b8, sunI: 3.4, sunPos: [-16, 30, 10], hemi: [0xbfe8d8, 0x2c3a18, 0.85], torch: 0xff9a3a, envI: 0.75,
    ambient: 'pollen', bloom: 0.3, grade: [1.03, 1.02, 0.96], scale: [0, 2, 4, 7, 9], root: 196,
  },
  swamp: {
    name: '月影沼泽', stone: 0x6e7f88, moss: 0.65, mossC: 0x1f4a3a, accent: 0x4fe8ff, skullEye: 0x35ff9a,
    tileA: [0.17, 0.19, 0.19], tileB: [0.085, 0.105, 0.11], seam: [0.012, 0.035, 0.04], mossRGB: [0.015, 0.1, 0.07], mossAmt: 0.52, glowRGB: [0, 0, 0],
    trackA: [0.4, 0.42, 0.4], trackB: [0.11, 0.14, 0.16], inlay: [0.02, 0.5, 0.75],
    surround: 'water', surA: [0.004, 0.03, 0.045], surB: [0.02, 0.12, 0.13], fog: 0x1c4256, fogNear: 45, fogFar: 90,
    sky: [0x6fa8e8, 0x1d4a6a, 0x04101a], sun: 0xe2ecff, sunI: 3.1, sunPos: [14, 30, -4], hemi: [0xa8c4d8, 0x2a3a38, 0.75], torch: 0x4fe8d0, envI: 0.7,
    ambient: 'firefly', bloom: 0.42, grade: [0.97, 1.01, 1.03], scale: [0, 3, 5, 7, 10], root: 174.6,
  },
  desert: {
    name: '黄金沙海', stone: 0xc9a56a, moss: 0, mossC: 0x000000, accent: 0xffc83a, skullEye: 0xff5a10,
    tileA: [0.38, 0.22, 0.13], tileB: [0.23, 0.115, 0.07], seam: [0.16, 0.08, 0.03], mossRGB: [0.5, 0.33, 0.17], mossAmt: 0.4, glowRGB: [0, 0, 0],
    trackA: [0.66, 0.54, 0.38], trackB: [0.27, 0.14, 0.07], inlay: [0.02, 0.36, 0.5],
    surround: 'sand', surA: [0.5, 0.31, 0.14], surB: [0.7, 0.47, 0.22], fog: 0xb06a34, fogNear: 55, fogFar: 130,
    sky: [0xffd9a0, 0xe08a4a, 0x5a2c14], sun: 0xffe6c8, sunI: 2.5, sunPos: [18, 24, 8], hemi: [0xdfe4f0, 0x6a4a30, 0.6], torch: 0xffa030, envI: 0.65,
    ambient: 'dust', bloom: 0.28, grade: [1.03, 1.0, 0.97], scale: [0, 1, 4, 5, 7, 8], root: 220,
  },
  volcano: {
    name: '熔岩火山', stone: 0x5b4f4c, moss: 0, mossC: 0x000000, accent: 0xff5a1a, skullEye: 0xffb020,
    tileA: [0.13, 0.115, 0.115], tileB: [0.06, 0.055, 0.06], seam: [0.02, 0.008, 0.005], mossRGB: [0.09, 0.075, 0.07], mossAmt: 0.35, glowRGB: [1.7, 0.26, 0.02],
    trackA: [0.36, 0.33, 0.32], trackB: [0.08, 0.055, 0.05], inlay: [0.95, 0.32, 0.03],
    surround: 'lava', surA: [0.03, 0.01, 0.008], surB: [1.9, 0.3, 0.015], fog: 0x2a0d08, fogNear: 45, fogFar: 95,
    sky: [0xffa060, 0x8a2c14, 0x1a0604], sun: 0xfff0e4, sunI: 3.2, sunPos: [-14, 28, -6], hemi: [0xc8b8b8, 0x5a2414, 0.7], torch: 0xff6a20, envI: 0.75,
    ambient: 'ember', bloom: 0.42, grade: [1.03, 1.0, 0.98], scale: [0, 2, 3, 7, 8], root: 164.8,
  },
  abyss: {
    name: '骷髅深渊', stone: 0x6b6390, moss: 0, mossC: 0x000000, accent: 0xc05aff, skullEye: 0xff3aa0,
    tileA: [0.15, 0.135, 0.2], tileB: [0.07, 0.06, 0.105], seam: [0.02, 0.008, 0.04], mossRGB: [0.05, 0.03, 0.12], mossAmt: 0.3, glowRGB: [0.42, 0.08, 1.2],
    trackA: [0.4, 0.37, 0.46], trackB: [0.09, 0.07, 0.15], inlay: [0.75, 0.1, 0.9],
    surround: 'void', surA: [0.006, 0.002, 0.02], surB: [0.16, 0.03, 0.3], fog: 0x0d0620, fogNear: 45, fogFar: 100,
    sky: [0xb08aff, 0x4a2a8a, 0x0a0418], sun: 0xf6f0ff, sunI: 3.1, sunPos: [10, 30, 8], hemi: [0xb8b0d8, 0x2a2044, 0.7], torch: 0xb050ff, envI: 0.75,
    ambient: 'soul', bloom: 0.42, grade: [1.0, 0.98, 1.04], scale: [0, 1, 3, 7, 8], root: 146.8,
  },
};

// ---------- 轨道形状 ----------
/** 超椭圆螺旋。n=2 椭圆，n=4 圆角矩形，n<2 菱形；wave 花瓣起伏 */
function spiral({ cx = 0, cz = 0, ax, az, bx, bz, turns, start = Math.PI, dir = -1, n = 2, wave = 0, waves = 5, entry = [] }) {
  const pts = entry.map((p) => [...p]);
  const N = Math.ceil(turns * 26);
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = start + dir * t * turns * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const k = Math.pow(Math.pow(Math.abs(c), n) + Math.pow(Math.abs(s), n), -1 / n) * (1 + wave * Math.cos(a * waves) * Math.min(1, t * 6));
    pts.push([cx + c * k * (ax + (bx - ax) * t), cz + s * k * (az + (bz - az) * t)]);
  }
  return pts;
}
const mirror = (pts) => pts.map(([x, z]) => [-x, z]);

/** 蛇形往返：若干平行行，两端用半圆相接。rows 为各行位置，a→b 为第一行方向；swap 时行列互换 */
function snake({ rows, a, b, lead = [], tail = [], amp = 0.22, swap = false }) {
  const pts = [...lead]; let from = a, to = b;
  rows.forEach((r, i) => {
    const n = Math.max(2, Math.round(Math.abs(to - from) / 4.5));
    for (let k = 0; k <= n; k++) pts.push([from + ((to - from) * k) / n, r + (k && k < n ? Math.sin(k * 2.1 + i) * amp : 0)]);
    if (i < rows.length - 1) { const R = (rows[i + 1] - r) / 2, s = Math.sign(to - from); for (const t of [0.25, 0.5, 0.75]) pts.push([to + s * Math.abs(R) * Math.sin(Math.PI * t), r + R - R * Math.cos(Math.PI * t)]); }
    [from, to] = [to, from];
  });
  const all = [...pts]; return (swap ? all.map(([x, y]) => [y, x]) : all).concat(tail);
}
const S_LEFT = [[-5.4, -14], [-5.4, -10], [-7.4, -7.8], [-12, -7.6], [-16, -6.2], [-17.9, -2.4], [-17.8, 2.6], [-15.6, 7.2], [-11.4, 9.2], [-7.8, 7.4], [-6.9, 3.4], [-8.6, -0.8], [-10.2, -2.2]];

/**
 * tracks: 每条轨道的控制点；frog: 青蛙位置；target: 祖玛条目标分；speed: 单位/秒；
 * tunnels: [轨道序号, 起点比例, 终点比例]
 */
export const LEVELS = [
  { name: '神庙初鸣', theme: 'jungle', colors: 4, speed: 1.45, target: 1500, frog: [0, 0.4], tracks: [spiral({ ax: 17, az: 9.9, bx: 7.6, bz: 4.9, turns: 1.6, entry: [[-17, -14], [-17, -9], [-17, -4]] })] },
  { name: '回形石廊', theme: 'jungle', colors: 4, speed: 1.6, target: 2000, frog: [0, 0.6], tracks: [spiral({ ax: 17, az: 9.9, bx: 7.2, bz: 4.6, turns: 1.72, n: 4.5, entry: [[-17, -14], [-17, -9], [-17, -4]] })] },
  { name: '月下蛇行', theme: 'swamp', colors: 4, speed: 1.7, target: 2600, frog: [0, 8.6], tracks: [snake({ rows: [-8.6, -4.1, 0.4], a: -14, b: 14.5, lead: [[-18.4, -14], [-18, -10.8], [-16.4, -9.1]], tail: [[17.2, 2.2], [17.6, 5.4], [15.4, 8.6], [11.8, 9], [9.6, 7]] })], tunnels: [[0, 0.44, 0.51]] },
  { name: '双蛇祭坛', theme: 'swamp', colors: 4, speed: 0.95, target: 2800, frog: [0, 0.6], tracks: [S_LEFT, mirror(S_LEFT)] },
  { name: '骷髅祭司', theme: 'desert', colors: 4, speed: 1.45, boss: { hp: 130, variant: 0 }, frog: [0, 8.4], tracks: [snake({ rows: [-3.8, 0.6], a: -17, b: 15, lead: [[-24, -3.8], [-20.5, -3.8]], tail: [[-18.2, 2.8], [-17.6, 6.4], [-14.6, 9], [-11, 8.6], [-9.2, 6.4]] }).filter(([x, z]) => !(x < -15 && Math.abs(z - 0.6) < 0.1))] },
  { name: '太阳金花', theme: 'desert', colors: 5, speed: 1.85, target: 3200, frog: [0, 0.4], tracks: [spiral({ ax: 16.6, az: 9.5, bx: 7.6, bz: 5.0, turns: 1.62, wave: 0.065, waves: 6, entry: [[-17, -14], [-17.2, -9], [-17, -4]] })], tunnels: [[0, 0.3, 0.36]] },
  { name: '熔火双龙', theme: 'volcano', colors: 5, speed: 1.05, target: 3400, frog: [0, 0], tracks: [
    spiral({ ax: 17, az: 9.9, bx: 8.4, bz: 5.2, turns: 0.86, entry: [[-17, -14], [-17, -9], [-17, -4]] }),
    spiral({ ax: 17, az: 9.9, bx: 8.4, bz: 5.2, turns: 0.86, start: 0, entry: [[17, 14.5], [17, 9], [17, 4]] })] },
  { name: '火山回旋', theme: 'volcano', colors: 5, speed: 2.0, target: 4000, frog: [5.6, 0.2], tracks: [snake({ rows: [-18, -13.3, -8.6], a: -9, b: 6.4, swap: true, lead: [[-14, -18]], tail: [[-7.4, 8.2], [-3.6, 9.8], [3, 9.9], [10, 9.8], [15.4, 8.2], [17.8, 3], [17.2, -4], [13, -8.4], [6, -9.3], [-0.6, -8.4], [-3.9, -4.6], [-3.9, 0.6], [-1.6, 4.6], [1.6, 5.9]] })], tunnels: [[0, 0.27, 0.32], [0, 0.62, 0.67]] },
  { name: '深渊菱阵', theme: 'abyss', colors: 6, speed: 1.7, target: 4400, frog: [0, 0.2], tracks: [spiral({ ax: 18, az: 10.6, bx: 8.6, bz: 5.5, turns: 1.6, n: 1.45, entry: [[-18, -14], [-18.2, -9], [-18.1, -4]] })], tunnels: [[0, 0.24, 0.3], [0, 0.55, 0.6]] },
  { name: '冥界之王', theme: 'abyss', colors: 5, speed: 1.65, boss: { hp: 240, variant: 1 }, frog: [0, 8.6], tracks: [snake({ rows: [-3.8, 0.4], a: -17, b: 15, lead: [[-24, -3.8], [-20.5, -3.8]], tail: [[-18, 2.6], [-17.6, 6.4], [-14.6, 9.2], [-11, 8.8], [-9.2, 6.6]] }).filter(([x, z]) => !(x < -15 && Math.abs(z - 0.4) < 0.1))], tunnels: [[0, 0.5, 0.56]] },
];
export const ENDLESS = { name: '无尽试炼', theme: 'jungle', endless: true, colors: 4, speed: 1.5, frog: [0, 0.4], tracks: [spiral({ ax: 17.4, az: 10, bx: 7.2, bz: 4.7, turns: 1.75, n: 2.6, entry: [[-17.4, -14], [-17.4, -9], [-17.4, -4]] })] };
