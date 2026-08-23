// 用 WebAudio 合成的简单音效，无需外部资源
export class Audio {
  constructor() {
    this.ctx = null;
  }

  #ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.25;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  #tone({ freq = 440, to = null, type = 'sine', dur = 0.15, vol = 1, delay = 0 }) {
    const ctx = this.#ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  shoot() { this.#tone({ freq: 520, to: 260, type: 'triangle', dur: 0.12, vol: 0.6 }); }
  hit() { this.#tone({ freq: 180, to: 120, type: 'square', dur: 0.08, vol: 0.35 }); }
  swap() { this.#tone({ freq: 700, to: 900, type: 'sine', dur: 0.08, vol: 0.4 }); }
  match(combo) {
    const base = 440 * Math.pow(1.2, Math.min(combo - 1, 6));
    this.#tone({ freq: base, type: 'triangle', dur: 0.12, vol: 0.7 });
    this.#tone({ freq: base * 1.5, type: 'triangle', dur: 0.18, vol: 0.6, delay: 0.07 });
    this.#tone({ freq: base * 2, type: 'sine', dur: 0.25, vol: 0.5, delay: 0.14 });
  }
  lose() {
    this.#tone({ freq: 300, to: 80, type: 'sawtooth', dur: 0.8, vol: 0.6 });
    this.#tone({ freq: 220, to: 60, type: 'square', dur: 0.9, vol: 0.3, delay: 0.1 });
  }
  win() {
    [523, 659, 784, 1046].forEach((f, i) =>
      this.#tone({ freq: f, type: 'triangle', dur: 0.25, vol: 0.6, delay: i * 0.12 })
    );
  }
}
