import * as THREE from 'three';
import { LEVELS, THEMES } from './levels.js';
import { POWERS } from '../models/balls.js';

export const $ = (id) => document.getElementById(id);
const KEY = 'zuma3d.save.v2';
const HEART = '<svg viewBox="0 0 24 24"><path d="M12 21C5 15 2 11.6 2 7.8 2 4.9 4.2 3 6.8 3 9 3 11 4.300 12 6.300 13 4.300 15 3 17.200 3 19.800 3 22 4.900 22 7.800c0 3.800-3 7.200-10 13.200z"/></svg>';
const STAR = (on) => `<svg class="${on ? 'on' : ''}" viewBox="0 0 24 24"><path d="M12 1.500l3.200 6.900 7.400.900-5.500 5.100 1.500 7.400L12 18.100l-6.600 3.700 1.500-7.400L1.400 9.300l7.400-.900z"/></svg>`;
const ICON = {
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  on: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 010 6M19 6.500a8 8 0 010 11"/></svg>',
  off: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5"/></svg>',
};
export const starsHtml = (n) => `<span class="st">${[1, 2, 3].map((i) => STAR(i <= n)).join('')}</span>`;

export const save = Object.assign({ unlocked: 1, stars: {}, best: {}, endless: 0, seen: {} }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
export const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 隐私模式下不保存 */ } };

export class UI {
  constructor() { $('btn-pause').innerHTML = ICON.pause; this.shown = 0; this.target = 0; this.hintQ = []; }
  mute(m) { $('btn-mute').innerHTML = m ? ICON.off : ICON.on; }
  loading(t, k) { $('loading').classList.remove('done'); $('ld-text').textContent = t; $('ld-fill').style.width = `${k * 100}%`; }
  loaded() { $('loading').classList.add('done'); }
  screen(id) { for (const s of ['scr-menu', 'scr-map', 'scr-dialog']) $(s).classList.toggle('hidden', s !== id); }
  hud(on) { $('hud').classList.toggle('off', !on); $('rage').classList.toggle('off', !on); if (!on) $('buffs').innerHTML = ''; }
  level(name, hearts, max) { $('hud-name').textContent = name; this.hearts(hearts, max); this.shown = this.target = 0; $('hud-score').textContent = '0'; }
  hearts(n, max) { $('hud-hearts').innerHTML = Array.from({ length: max }, (_, i) => HEART.replace('<svg', `<svg class="${i < n ? '' : 'lost'}"`)).join(''); }
  bar(k, label, cls = '') { $('hud-fill').style.width = `${Math.min(1, k) * 100}%`; $('hud-bar-label').textContent = label; $('hud-fill').parentElement.className = `zbar ${cls} ${k >= 1 && !cls ? 'full' : ''}`; }
  score(v) { this.target = v; }
  rage(v) { $('rage-arc').style.strokeDasharray = `${v} 100`; $('rage').classList.toggle('ready', v >= 100); }
  buffs(list) { const h = list.map(([id, t]) => `<span class="buff" style="color:${POWERS[id].color}">${POWERS[id].name} ${t.toFixed(1)}</span>`).join(''); if (h !== this._b) $('buffs').innerHTML = this._b = h; }
  shout(t, mid) { const e = $('shout'); e.textContent = t; e.className = ''; void e.offsetWidth; e.className = `go ${mid ? 'mid' : ''}`; }
  hint(html, sec = 6) { const e = $('hint'); e.innerHTML = html; e.classList.add('on'); clearTimeout(this._h); this._h = setTimeout(() => e.classList.remove('on'), sec * 1000); }
  noHint() { clearTimeout(this._h); $('hint').classList.remove('on'); }
  dialog({ title, stars = null, body, buttons }) {
    $('dlg-title').textContent = title; $('dlg-stars').innerHTML = stars === null ? '' : starsHtml(stars); $('dlg-body').innerHTML = body;
    const box = $('dlg-btns'); box.innerHTML = ''; buttons.forEach(([t, fn], i) => { const b = document.createElement('button'); b.className = `btn ${i ? '' : 'main'}`; b.textContent = t; b.onclick = fn; box.appendChild(b); });
    this.screen('scr-dialog'); box.firstChild?.focus({ preventScroll: true });
  }
  map(onPick) {
    const C = { jungle: '#2c6b3a', swamp: '#1f5a78', desert: '#b0702a', volcano: '#8a2f1a', abyss: '#553090' };
    $('cards').innerHTML = '';
    LEVELS.forEach((l, i) => {
      const lock = i + 1 > save.unlocked, b = document.createElement('button'); b.className = `card ${lock ? 'lock' : ''}`; b.style.setProperty('--c', C[l.theme]); b.disabled = lock;
      const d = l.tracks.map((t) => 'M' + new THREE.CatmullRomCurve3(t.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal').getPoints(110).map((p) => `${p.x.toFixed(1)} ${p.z.toFixed(1)}`).join('L')).join('');
      b.innerHTML = `<svg class="path" viewBox="-21 -13.500 42 27"><path d="${d}"/><circle cx="${l.frog[0]}" cy="${l.frog[1]}" r="2" fill="#8dff6a"/>${l.boss ? '<circle cx="0" cy="-10" r="2.600" fill="#ff5a3a"/>' : ''}</svg><strong>${i + 1}. ${l.name}</strong>${starsHtml(save.stars[i] || 0)}`;
      b.title = THEMES[l.theme].name; b.onclick = () => onPick(i); $('cards').appendChild(b);
    });
    this.screen('scr-map');
  }
  update(dt) { if (this.shown !== this.target) { const d = this.target - this.shown; this.shown = Math.abs(d) < 2 ? this.target : this.shown + d * Math.min(1, dt * 9); $('hud-score').textContent = Math.round(this.shown).toLocaleString('en-US'); } }
}
