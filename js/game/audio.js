// 全部用 WebAudio 实时合成：分层音效 + 按神域音阶即兴生成的部落配乐
const LS = 'zuma3d.mute';
export class Audio {
  constructor() { this.ctx = null; this.muted = localStorage.getItem(LS) === '1'; this.theme = null; this.intensity = 0; this.step = 0; this.next = 0; this.musicOn = false; }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; this.master.connect(comp).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.5; this.sfx.connect(this.master);
    this.mus = c.createGain(); this.mus.gain.value = 0.26; this.mus.connect(this.master);
    // 石室混响：指数衰减噪声当脉冲响应
    const len = c.sampleRate * 2.2, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.32; this.rev.connect(rg).connect(this.master);
    const nl = c.sampleRate, nb = (this.noise = c.createBuffer(1, nl, nl)); const nd = nb.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
    this.next = c.currentTime + 0.1;
    setInterval(() => this.#schedule(), 60);
  }
  toggle() { this.muted = !this.muted; localStorage.setItem(LS, this.muted ? '1' : '0'); if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.05); return this.muted; }

  tone(f, { to, type = 'sine', dur = 0.2, vol = 0.5, at = 0, atk = 0.005, bus = this.sfx, wet = 0.3, lp } = {}) {
    const c = this.ctx; if (!c) return; const t = Math.max(c.currentTime, at > 1000 ? 0 : 0) + at;
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let n = o; if (lp) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = lp; o.connect(q); n = q; }
    n.connect(g); g.connect(bus); if (wet) { const w = c.createGain(); w.gain.value = wet * (bus === this.mus ? 0.3 : 0.6); g.connect(w).connect(this.rev); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  hiss({ f = 1200, to, q = 1, dur = 0.2, vol = 0.4, at = 0, type = 'bandpass', bus = this.sfx, wet = 0.2 } = {}) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + dur); b.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b).connect(g); g.connect(bus); if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(this.rev); }
    s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  // ---------- 音效 ----------
  shoot(kind) { this.tone(190, { to: 420, type: 'triangle', dur: 0.09, vol: 0.5 }); this.hiss({ f: 700, to: 2400, dur: 0.12, vol: 0.28 }); if (kind === 'fire') this.hiss({ f: 300, to: 900, dur: 0.6, vol: 0.6 }); }
  hit() { this.tone(980, { to: 620, type: 'sine', dur: 0.05, vol: 0.4 }); this.hiss({ f: 3200, q: 3, dur: 0.04, vol: 0.45 }); }
  click(p = 1) { this.tone(720 * p, { to: 500 * p, dur: 0.05, vol: 0.35 }); this.hiss({ f: 2600, q: 4, dur: 0.03, vol: 0.3 }); }
  swap() { this.tone(420, { to: 640, type: 'triangle', dur: 0.07, vol: 0.35 }); this.tone(640, { to: 860, type: 'triangle', dur: 0.08, vol: 0.3, at: 0.06 }); }
  match(combo, n) {
    const r = (this.theme?.root ?? 196) * 2, s = this.theme?.scale ?? [0, 2, 4, 7, 9], k = Math.min(combo - 1, 6);
    this.hiss({ f: 5200, to: 1800, q: 0.8, dur: 0.22, vol: 0.45 }); this.tone(120, { to: 48, dur: 0.22, vol: 0.7 });
    for (let i = 0; i < 3 + Math.min(3, combo); i++) { const d = s[(i * 2 + k) % s.length] + 12 * Math.floor((i * 2 + k) / s.length); const f = r * 2 ** (d / 12); this.tone(f, { type: 'triangle', dur: 0.4, vol: 0.34, at: i * 0.055 }); this.tone(f * 3.01, { dur: 0.14, vol: 0.1, at: i * 0.055 }); }
    if (n > 4) this.boom(0.5);
  }
  boom(v = 1) { this.tone(130, { to: 30, dur: 0.7, vol: 0.95 * v }); this.hiss({ f: 900, to: 80, q: 0.5, dur: 0.7, vol: 0.9 * v, type: 'lowpass' }); }
  zap() { for (let i = 0; i < 5; i++) this.tone(1800 + Math.random() * 1600, { to: 160, type: 'sawtooth', dur: 0.09, vol: 0.2, at: i * 0.05 }); this.hiss({ f: 4000, dur: 0.35, vol: 0.5, q: 0.6 }); }
  slow() { this.tone(660, { to: 165, type: 'sine', dur: 0.9, vol: 0.45 }); this.tone(990, { to: 247, dur: 1.0, vol: 0.25, at: 0.05 }); }
  rewind() { for (let i = 0; i < 6; i++) this.tone(300 + i * 130, { to: 200 + i * 100, type: 'triangle', dur: 0.12, vol: 0.3, at: i * 0.07 }); this.hiss({ f: 400, to: 3000, dur: 0.6, vol: 0.35 }); }
  gift() { [0, 4, 7, 12].forEach((d, i) => this.tone(520 * 2 ** (d / 12), { type: 'triangle', dur: 0.25, vol: 0.35, at: i * 0.06 })); }
  coin() { [1320, 1760, 2640].forEach((f, i) => this.tone(f, { type: 'triangle', dur: 0.4, vol: 0.3, at: i * 0.07 })); }
  tick(i) { this.tone(700 + i * 34, { type: 'triangle', dur: 0.12, vol: 0.28 }); }
  zuma() { this.boom(0.8); [0, 7, 12, 16, 19].forEach((d, i) => this.tone(196 * 2 ** (d / 12), { type: 'sawtooth', dur: 0.9, vol: 0.18, at: i * 0.07, lp: 1800 })); }
  beam() { this.tone(70, { to: 210, type: 'sawtooth', dur: 1.8, vol: 0.4, lp: 900 }); this.tone(420, { to: 1260, type: 'sawtooth', dur: 1.7, vol: 0.12, lp: 3200 }); this.hiss({ f: 600, to: 4800, dur: 1.8, vol: 0.5, q: 0.7 }); }
  alarm() { this.tone(150, { to: 110, type: 'sawtooth', dur: 0.24, vol: 0.32, lp: 700 }); }
  rescue() { this.boom(1); this.tone(200, { to: 800, type: 'triangle', dur: 0.7, vol: 0.5 }); }
  bossHurt() { this.tone(260, { to: 90, type: 'sawtooth', dur: 0.3, vol: 0.45, lp: 1400 }); this.hiss({ f: 700, dur: 0.2, vol: 0.5 }); }
  bossRoar() { this.tone(95, { to: 48, type: 'sawtooth', dur: 1.2, vol: 0.7, lp: 600 }); this.hiss({ f: 380, to: 140, dur: 1.2, vol: 0.8, q: 2 }); }
  lose() { this.tone(220, { to: 45, type: 'sawtooth', dur: 1.5, vol: 0.5, lp: 900 }); this.hiss({ f: 260, dur: 1.6, vol: 0.7, q: 0.7 }); }
  win() { [0, 4, 7, 12, 16, 19, 24].forEach((d, i) => { const f = 262 * 2 ** (d / 12); this.tone(f, { type: 'triangle', dur: 0.7, vol: 0.34, at: i * 0.1 }); this.tone(f / 2, { type: 'sine', dur: 0.8, vol: 0.2, at: i * 0.1 }); }); }

  // ---------- 配乐 ----------
  music(theme) { this.theme = theme; this.musicOn = !!theme; this.step = 0; this.mel = 4; this.pat = Array.from({ length: 16 }, () => Math.random()); if (this.ctx) this.next = this.ctx.currentTime + 0.15; }
  #schedule() {
    const c = this.ctx; if (!c || !this.musicOn || c.state !== 'running') return;
    if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05; // 标签页切回来后重新对齐
    while (this.next < c.currentTime + 0.25) { this.#beat(this.step, this.next - c.currentTime); this.next += 60 / (92 + this.intensity * 30) / 4; this.step++; }
  }
  #beat(n, at) {
    const th = this.theme, s = th.scale, root = th.root, b = n % 16, bar = Math.floor(n / 16), I = this.intensity, m = { bus: this.mus, at };
    const N = (d, o = 0) => root * 2 ** ((s[((d % s.length) + s.length) % s.length] + 12 * Math.floor(d / s.length)) / 12 + o);
    // 大鼓 / 木鼓 / 沙锤
    if (b === 0 || b === 10 || (b === 6 && bar % 2)) this.tone(98, { ...m, to: 42, dur: 0.38, vol: 0.95 });
    if (b === 4 || b === 12 || (I > 0.55 && b % 4 === 2)) { this.tone(230, { ...m, to: 140, type: 'triangle', dur: 0.13, vol: 0.4 }); this.hiss({ f: 1500, dur: 0.05, vol: 0.22, at, bus: this.mus }); }
    if (b % 2 === 0 || I > 0.5) this.hiss({ f: 6800, q: 2, dur: 0.045, vol: b % 4 === 2 ? 0.2 : 0.09, at, bus: this.mus, wet: 0.05 });
    // 木琴分解和弦
    const ch = [0, 3, 1, 4][Math.floor(bar / 2) % 4];
    if (this.pat[b] > 0.42) { const d = ch + [0, 2, 4, 2, 5, 4, 2, 4][b % 8]; this.tone(N(d, 1), { ...m, type: 'triangle', dur: 0.32, vol: 0.3 }); this.tone(N(d, 1) * 3.98, { ...m, dur: 0.07, vol: 0.09 }); }
    // 低音垫
    if (b === 0 && bar % 2 === 0) for (const k of [0, 4]) this.tone(N(ch + k, -1), { ...m, type: 'sawtooth', dur: 5.2, atk: 1.2, vol: 0.12, lp: 420 });
    // 排箫旋律：在音阶上随机游走
    if (bar % 4 >= 1 && b % 4 === 0 && Math.random() < 0.62) { this.mel = Math.max(1, Math.min(10, this.mel + Math.round((Math.random() - 0.5) * 4))); const f = N(this.mel, 1), d = Math.random() < 0.4 ? 0.95 : 0.45; this.tone(f, { ...m, dur: d, atk: 0.06, vol: 0.22, wet: 0.9 }); this.tone(f * 2, { ...m, dur: d * 0.8, atk: 0.08, vol: 0.045, wet: 0.9 }); this.hiss({ f, q: 9, dur: d * 0.7, vol: 0.13, at, bus: this.mus, wet: 0.5 }); }
    if (b === 0 && bar % 4 === 0) this.pat = this.pat.map((v) => (Math.random() < 0.25 ? Math.random() : v));
  }
}
