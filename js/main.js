import * as THREE from 'three';
import { Stage } from './core/stage.js';
import { LEVELS, ENDLESS, THEMES, BALL_CSS, BALL_LINEAR, BALL_Y } from './game/levels.js';
import { Track } from './game/track.js';
import { Chain } from './game/chain.js';
import { Shooter } from './game/shooter.js';
import { Effects } from './game/effects.js';
import { World } from './game/world.js';
import { Boss } from './game/boss.js';
import { Audio } from './game/audio.js';
import { UI, $, save, persist } from './game/ui.js';
import { initBalls, POWERS } from './models/balls.js';
import { buildCoin } from './models/idols.js';

const HEARTS = 3;
const TOUCH = matchMedia('(pointer: coarse)').matches;
const nextFrame = () => new Promise((r) => setTimeout(r, 16));

const ui = new UI(), audio = new Audio();
ui.mute(audio.muted);
let stage, fx, shooter;

const game = {
  state: 'load', // load | menu | play | rescue | drain | win | dialog
  index: 0, cfg: null, tracks: [], chains: [], world: null, boss: null,
  score: 0, hearts: HEARTS, rage: 0, streak: 0, fed: true, t: 0, paused: false, slowmo: 0,
  powerT: 8, coin: null, coinT: 14, wave: 1, stats: null, beam: 0,
};

// ---------- 关卡搭建 ----------
let builtKey = null;
async function build(cfg, key) {
  if (builtKey === key) return;
  ui.loading(`正在前往 ${THEMES[cfg.theme].name}`, 0.15); await nextFrame(); await nextFrame();
  for (const c of game.chains) c.dispose(); game.chains = [];
  game.boss?.dispose(); game.boss = null; removeCoin(); shooter.unload(); fx.clear();
  for (const t of game.tracks) t.dispose(); game.world?.dispose();
  const th = THEMES[cfg.theme]; stage.setTheme(th);
  game.tracks = cfg.tracks.map((p, i) => new Track(p, th, (cfg.tunnels || []).filter((k) => k[0] === i).map((k) => [k[1], k[2]])));
  for (const t of game.tracks) stage.scene.add(t.group);
  ui.loading('正在堆砌石阶', 0.5); await nextFrame();
  const frog = new THREE.Vector3(cfg.frog[0], 0, cfg.frog[1]);
  shooter.setup(th, frog.x, frog.z); stage.focus.copy(frog);
  game.world = new World(th, game.tracks, frog, key === 'endless' ? 77 : key + 1); stage.scene.add(game.world.group);
  ui.loading('正在点燃火盆', 0.8); await nextFrame();
  stage.renderer.compile(stage.scene, stage.camera);
  builtKey = key;
}

function makeChains(cfg, demo) {
  for (const c of game.chains) c.dispose();
  game.chains = game.tracks.map((t) => new Chain(stage.scene, t, { colors: cfg.colors, speed: demo ? 0.5 : cfg.speed, startAt: demo ? 0.5 : cfg.tracks.length > 1 ? 0.46 : 0.4 }, handlers));
}

async function start(index) {
  const endless = index === 'endless', cfg = endless ? ENDLESS : LEVELS[index];
  audio.init(); ui.screen(null); ui.noHint(); game.state = 'load';
  await build(cfg, index);
  Object.assign(game, { index, cfg, score: 0, hearts: HEARTS, rage: 0, streak: 0, fed: true, paused: false, slowmo: 0, powerT: 7, coinT: 12, wave: 1, beam: 0, colors: cfg.colors, factor: 1 });
  game.stats = { shots: 0, hits: 0, maxCombo: 0, gaps: 0, t: 0 };
  game.boss?.dispose(); game.boss = null; removeCoin(); fx.clear(); shooter.unload(); shooter.setup(THEMES[cfg.theme], ...cfg.frog);
  makeChains(cfg);
  if (cfg.boss) game.boss = new Boss(stage.scene, cfg.boss, shooter.pos, bossCb);
  shooter.load(pick); shooter.showAim(true);
  ui.level(endless ? '无尽试炼' : `${index + 1}. ${cfg.name}`, game.hearts, HEARTS); ui.rage(0); syncBar();
  $('hint').classList.toggle('side', cfg.frog[1] > 5); ui.hud(true); ui.loaded(); stage.setMode('play', stage.mode === 'menu' ? 1.9 : 0.01);
  audio.music(THEMES[cfg.theme]); game.state = 'play';
  ui.shout(cfg.boss ? `首领 ${cfg.name}` : cfg.name, true);
  if (cfg.boss) { audio.bossRoar(); stage.shake(0.5); }
  tutorial(index);
}

function tutorial(i) {
  const once = (k, html, delay, sec) => { if (save.seen[k]) return; setTimeout(() => { if (game.state === 'play' && !game.paused) { ui.hint(html, sec); save.seen[k] = 1; persist(); } }, delay); };
  if (i === 0) {
    once('aim', '把珠子打进球链，<b>三颗同色</b>相连就会碎裂。别让球链滚进骷髅嘴里', 2200, 7);
    once('swap', (TOUCH ? '<b>点神蛙</b>' : '<b>右键</b>或<b>空格</b>') + '可以和背上的珠子交换。消掉中间的，两头<b>同色会互相吸回来</b>形成连锁', 11000, 8);
    once('bar', '上方 <b>ZUMA 条</b>集满后石门就会关闭，清掉剩下的珠子即可过关', 22000, 7);
  }
  if (LEVELS[i]?.boss) once('boss', '每次消除都会灼伤首领，从<b>缺口</b>直接打中它伤害更高。飞来的诅咒骷髅可以<b>打爆</b>', 2600, 8);
}

// ---------- 选色：多给场上真正需要的颜色 ----------
function present() { const s = new Set(); for (const c of game.chains) for (const b of c.balls) if (b.dist > 0) s.add(b.color); return [...s]; }
function pick() {
  const w = new Map(); for (const c of game.chains) c.balls.forEach((b, i) => { if (b.dist > 0) w.set(b.color, (w.get(b.color) || 0) + 1 + (c.balls[i + 1]?.color === b.color ? 1.5 : 0)); });
  if (!w.size) return Math.floor(Math.random() * (game.colors || 4));
  const keys = [...w.keys()]; if (Math.random() < 0.35) return keys[Math.floor(Math.random() * keys.length)];
  let r = Math.random() * [...w.values()].reduce((a, b) => a + b, 0); for (const [k, v] of w) if ((r -= v) <= 0) return k; return keys[0];
}

// ---------- 得分与进度 ----------
function addScore(n) { game.score += n; ui.score(game.score); syncBar(); }
function addRage(n) { if (game.beam > 0) return; const was = game.rage; game.rage = Math.min(100, game.rage + n); ui.rage(game.rage); if (was < 100 && game.rage >= 100) { audio.gift(); if (!save.seen.rage) { save.seen.rage = 1; persist(); ui.hint((TOUCH ? '怒气已满！' : '怒气已满！按 <b>E</b> 或') + '点左下角的太阳，朝瞄准方向释放<b>太阳神光</b>', 7); } } }
function syncBar() {
  const c = game.cfg; if (!c) return;
  if (game.boss) ui.bar(game.boss.hp / game.boss.max, `${c.name}  ${Math.ceil(game.boss.hp)}`, 'boss');
  else if (c.endless) ui.bar((game.score % 1500) / 1500, `第 ${game.wave} 波`);
  else ui.bar(game.score / c.target, game.fed ? 'ZUMA' : '清空剩余珠子');
  if (game.state === 'play' && c.target && game.fed && game.score >= c.target) {
    game.fed = false; for (const k of game.chains) { k.feeding = false; k.kick = 9; // 石门关闭：还没出洞的珠子直接收走
      k.remove(k.balls.filter((b) => b.dist < 2)); }
    ui.shout('祖玛！'); audio.zuma(); stage.shake(0.5); stage.grade.uniforms.uFlash.value = 0.25; syncBar();
  }
  if (c.endless) { const w = 1 + Math.floor(game.score / 1500); if (w > game.wave) { game.wave = w; game.factor = 1 + (w - 1) * 0.11; const col = Math.min(6, 4 + Math.floor((w - 1) / 3)); if (col > game.colors) { game.colors = col; for (const k of game.chains) k.colors = col; } ui.shout(`第 ${w} 波`, true); audio.zuma(); syncBar(); } }
}

// ---------- 球链事件 ----------
const handlers = {
  onBreak(b) { fx.shatter(b.mesh.position, b.color); },
  onJoin(b, pv) { if (pv > 3) { audio.hit(); fx.sparks(b.mesh.position, '#fff2c0', 8, 4, 0.2); } },
  onMiss() { game.streak = 0; },
  onMatch(chain, { count, combo, pos, color, balls, shot }) {
    if (game.state === 'menu') return;
    let pts = count * 10 + (count > 3 ? (count - 3) * 15 : 0) + (combo - 1) * 60, tags = [];
    if (shot) {
      game.stats.hits++; game.streak++;
      if (game.streak >= 3) { const b = Math.min(10, game.streak) * 10; pts += b; tags.push(`连中 ${game.streak}`); }
      if (shot.gaps) { const b = 120 * shot.gaps; pts += b; game.stats.gaps += shot.gaps; tags.push(shot.gaps > 1 ? `穿过 ${shot.gaps} 道缝隙` : '穿缝'); }
    }
    if (combo > 1) tags.push(`${combo} 连锁`);
    game.stats.maxCombo = Math.max(game.stats.maxCombo, combo);
    fx.ring(pos, BALL_CSS[color], 2.6 + count * 0.35 + combo * 0.5, 0.5); stage.flash(pos, BALL_CSS[color], 60 + combo * 25); stage.shake(Math.min(0.5, 0.1 + count * 0.025 + combo * 0.05));
    fx.pop(pos, `+${pts}${tags.length ? `<br><small>${tags.join('  ')}</small>` : ''}`, combo > 2 || count > 6 ? 'big' : shot?.gaps ? 'gap' : '');
    audio.match(combo, count);
    if (combo >= 3) ui.shout(['', '', '', '连锁！', '狂热连锁！', '神蛙附体！'][Math.min(5, combo)], true);
    if (game.boss && !game.boss.dead) { const dmg = Math.round(count * 0.7 + (combo - 1) * 2); for (let i = 0; i < Math.min(4, count); i++) fx.orb(pos, game.boss.center, BALL_LINEAR[color].map((k) => k * 2 + 0.1), i ? null : () => hurtBoss(dmg)); }
    addScore(pts); addRage(count * 2.3 + combo * 2 + (shot?.gaps ? 6 : 0));
    for (const b of balls) if (b.power) usePower(b.power, pos, chain);
    shooter.revalidate(present());
  },
  onReachEnd(chain) {
    if (game.state !== 'play') return;
    game.hearts--; ui.hearts(game.hearts, HEARTS); game.streak = 0; stage.shake(1);
    if (game.hearts > 0) { // 神蛙护佑：整条球链被震退
      const L = chain.track.length; chain.push = Math.sqrt(2 * 26 * 0.42 * L); chain.rush = false; chain.reverseT = 0;
      const p = chain.track.goal.group.position; fx.ring(p, '#fff0a0', 14, 1); fx.ring(p, '#ffb020', 9, 0.8); fx.sparks(p, '#ffd060', 60, 14, 0.5); stage.flash(p, '#ffc040', 400); audio.rescue();
      ui.shout('神蛙护佑', true); stage.grade.uniforms.uFlash.value = 0.35;
    } else { game.state = 'drain'; game.drainT = 0; audio.lose(); audio.music(null); shooter.showAim(false); endBeam(); removeCoin(); }
  },
};

// ---------- 道具 ----------
function usePower(id, pos, chain) {
  const P = POWERS[id]; fx.pop({ x: pos.x, z: pos.z - 2.8 }, P.name, 'big'); fx.ring(pos, P.color, 5, 0.6);
  if (!save.seen['p_' + id]) { save.seen['p_' + id] = 1; persist(); ui.hint(`<b>${P.name}</b>：${P.desc}`, 4); }
  if (id === 'slow') { for (const c of game.chains) c.slowT = 7; audio.slow(); }
  if (id === 'reverse') { for (const c of game.chains) { c.reverseT = 2.3; c.rush = false; } audio.rewind(); }
  if (id === 'fire' || id === 'wild') { audio.gift(); shooter.give(id); }
  if (id === 'bomb') setTimeout(() => blast(pos, 4.3), 90);
  if (id === 'bolt') setTimeout(() => strike(), 90);
}
function destroyed(n, pos, per = 10) { if (!n) return; addScore(n * per); addRage(n * 0.8); fx.pop(pos, `+${n * per}`); if (game.boss && !game.boss.dead) fx.orb(pos, game.boss.center, [2, 1.2, 0.4], () => hurtBoss(n * 0.6)); shooter.revalidate(present()); }
function chainPowers(list, pos, c) { for (const b of list) if (b.power) usePower(b.power, b.mesh.position.clone(), c); }
function blast(pos, R) {
  if (game.state !== 'play') return; let n = 0; audio.boom(1); stage.shake(0.8); stage.flash(pos, '#ff8a30', 420); fx.ring(pos, '#ffb060', R * 1.5, 0.7); fx.sparks(pos, '#ff9a30', 70, 13, 0.55);
  for (const c of game.chains) { const l = c.balls.filter((b) => c.hittable(b) && Math.hypot(b.mesh.position.x - pos.x, b.mesh.position.z - pos.z) < R); n += l.length; chainPowers(l, pos, c); c.remove(l); }
  destroyed(n, pos);
}
function strike() {
  if (game.state !== 'play') return; const cnt = {}; for (const c of game.chains) for (const b of c.balls) if (c.hittable(b)) cnt[b.color] = (cnt[b.color] || 0) + 1;
  const col = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0]; if (col === undefined) return; let n = 0; const o = shooter.pos; audio.zap(); stage.shake(0.5); stage.grade.uniforms.uFlash.value = 0.2;
  for (const c of game.chains) { const l = c.balls.filter((b) => c.hittable(b) && b.color === +col).slice(0, 14 - n); let prev = o; for (const b of l) { fx.bolt(prev, b.mesh.position); prev = b.mesh.position.clone(); } n += l.length; chainPowers(l.filter((b) => b.power !== 'bolt'), o, c); c.remove(l); }
  destroyed(n, { x: o.x, z: o.z - 3 });
}
function spawnPower() {
  const lv = game.index === 'endless' ? 9 : game.index; const pool = ['slow', 'reverse', 'bomb']; if (lv >= 1) pool.push('fire'); if (lv >= 2) pool.push('wild'); if (lv >= 3) pool.push('bolt');
  const dg = Math.max(...game.chains.map((c) => c.danger())); if (dg > 0.7) pool.push('reverse', 'reverse', 'slow');
  const c = game.chains[Math.floor(Math.random() * game.chains.length)], b = c.addPower(pool[Math.floor(Math.random() * pool.length)]); if (b) fx.ring(b.mesh.position, POWERS[b.power].color, 2, 0.5);
}

// ---------- 太阳神光 ----------
function unleash() {
  if (game.state !== 'play' || game.paused || game.rage < 100 || shooter.stun > 0) return;
  game.rage = 0; game.beam = shooter.beaming = 1.7; game.beamHit = 0; ui.rage(0); audio.beam(); ui.shout('太阳神光', true); stage.shake(0.6); shooter.showAim(false);
}
function endBeam() { game.beam = shooter.beaming = 0; fx.setBeam(false); if (game.state === 'play') shooter.showAim(true); if (game.beamHit) { destroyed(0); shooter.revalidate(present()); game.beamHit = 0; } }
function beamStep(dt) {
  game.beam -= dt; const d = shooter.dir(new THREE.Vector3()), o = shooter.pos; fx.setBeam(true, { x: o.x + d.x * 2, z: o.z + d.z * 2 }, shooter.angle); stage.shakeAmt = Math.max(stage.shakeAmt, 0.32);
  for (const c of game.chains) { const l = c.balls.filter((b) => { if (!c.hittable(b)) return false; const x = b.mesh.position.x - o.x, z = b.mesh.position.z - o.z, t = x * d.x + z * d.z; return t > 0 && Math.abs(x * d.z - z * d.x) < 1.05; });
    if (l.length) { game.beamHit += l.length; const p = l[0].mesh.position.clone(); fx.ring(p, '#ffc040', 3, 0.35); audio.tick(Math.min(24, game.beamHit)); chainPowers(l.filter((b) => b.power !== 'fire' && b.power !== 'wild'), p, c); c.remove(l); addScore(l.length * 15); fx.pop(p, `+${l.length * 15}`, 'small'); if (game.boss) fx.orb(p, game.boss.center, [2, 1.2, 0.3], () => hurtBoss(l.length * 0.6)); } }
  if (game.boss && !game.boss.dead) { const x = game.boss.pos.x - o.x, z = game.boss.pos.z - o.z; if (Math.abs(x * d.z - z * d.x) < 2.3) hurtBoss(dt * 7, true); }
  for (let i = 0; i < 3; i++) { const r = 2 + Math.random() * 20; fx.p(o.x + d.x * r, 1.2, o.z + d.z * r, (Math.random() - 0.5) * 5, Math.random() * 5, (Math.random() - 0.5) * 5, 0.5, 0.35, [3, 1.6, 0.4], -4); }
  if (game.beam <= 0) endBeam();
}

// ---------- 金币 ----------
function removeCoin() { if (game.coin) { stage.scene.remove(game.coin.g); game.coin = null; } }
function spawnCoin() {
  for (let i = 0; i < 80; i++) {
    const x = (Math.random() - 0.5) * 37, z = (Math.random() - 0.5) * 21; if (!game.world.free(x, z, 2.2) || Math.hypot(x - shooter.pos.x, z - shooter.pos.z) < 5.5 || (game.boss && z < -5.5)) continue;
    const g = buildCoin(); g.position.set(x, 1.1, z); g.scale.setScalar(0.01); stage.scene.add(g); game.coin = { g, x, z, t: 11 }; fx.ring(g.position, '#ffd040', 2.4, 0.6); return;
  }
}

// ---------- 首领 ----------
function hurtBoss(n, quiet) { const b = game.boss; if (!b || b.dead || game.state !== 'play') return; b.damage(n); if (!quiet) { fx.sparks(b.center, b.variant ? '#c060ff' : '#50ffb0', 16, 8, 0.4, 3); fx.pop({ x: b.pos.x, z: b.pos.z - 1 }, `-${Math.max(1, Math.round(n))}`, 'hurt'); } syncBar(); }
const bossCb = {
  onHit(s) { audio.bossHurt(); stage.shake(0.45); hurtBoss(s.kind === 'fire' ? 12 : 6); addScore(100); addRage(8); game.streak++; },
  onDeflect(p) { audio.boom(0.5); fx.ring(p, '#ffffff', 3.4, 0.5); fx.sparks(p, '#b0ffe0', 34, 9, 0.4); fx.pop(p, '+150<br><small>击碎诅咒</small>', 'gap'); addScore(150); addRage(10); },
  onSpit() { audio.bossRoar(); },
  onCurseTrail(p) { fx.p(p.x, p.y, p.z, (Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2, 0.6, 0.8, game.boss.variant ? [0.9, 0.2, 2] : [0.15, 1.8, 0.8], 0); },
  onCurse(p) { shooter.stun = 2; audio.zap(); stage.shake(0.8); fx.ring(p, '#80ff60', 5, 0.7); fx.pop(p, '被诅咒！', 'hurt big'); game.streak = 0; },
  onRage() { ui.shout('首领狂暴！', true); audio.bossRoar(); stage.shake(0.8); for (const c of game.chains) c.speed *= 1.18; },
  onDead() { audio.boom(1); audio.bossRoar(); stage.shake(1.2); stage.grade.uniforms.uFlash.value = 0.5; game.slowmo = 1.1; fx.sparks(game.boss.center, '#ffd060', 160, 18, 0.7, 3); fx.ring(game.boss.center, '#ffe0a0', 16, 1.2); for (const c of game.chains) c.feeding = false; beginWin(); },
};

// ---------- 胜负 ----------
function beginWin() {
  endBeam(); game.state = 'win'; game.winT = 0; shooter.showAim(false); removeCoin(); audio.music(null); ui.noHint(); ui.buffs([]);
  // 从链头到骷髅，剩余的轨道换算成奖励分
  game.steps = []; if (!game.boss) for (const c of game.chains) for (let d = Math.max(c.maxHead, 6); d < c.track.length; d += 4.2) game.steps.push([c.track, d]);
  if (!game.boss) audio.win();
}
function winStep(dt) {
  game.winT += dt;
  if (game.boss) { for (const c of game.chains) if (c.balls.length && Math.random() < dt * 34) { const b = c.balls[0]; c.remove([b]); addScore(20); audio.tick(Math.random() * 20); } if (game.winT > 1.4 && !game.won1) { game.won1 = true; audio.win(); } if (game.winT > 3.4 && game.chains.every((c) => !c.balls.length)) finish(true); return; }
  game.stepT = (game.stepT || 0) - dt; if (game.winT > 0.5 && game.stepT <= 0 && game.steps.length) { game.stepT = 0.06; const [t, d] = game.steps.shift(), p = t.at(d, new THREE.Vector3()); addScore(50); fx.pop(p, '+50', 'small'); fx.sparks(p, '#ffd050', 16, 7, 0.4); fx.ring(p, '#ffc040', 2.6, 0.4); audio.tick(d * 0.18); }
  if (!game.steps.length && game.winT > 1.8) finish(true);
}
function finish(win) {
  game.state = 'dialog'; game.won1 = false; ui.noHint(); ui.hud(false); const s = game.stats, acc = s.shots ? Math.round((s.hits / s.shots) * 100) : 0, i = game.index, endless = i === 'endless';
  const mm = `${Math.floor(s.t / 60)}:${String(Math.floor(s.t % 60)).padStart(2, '0')}`;
  const info = `<div class="num">${game.score.toLocaleString('en-US')}</div><dl><dt>命中率</dt><dd>${acc}%</dd><dt>最高连锁</dt><dd>${s.maxCombo}</dd><dt>穿缝</dt><dd>${s.gaps}</dd><dt>用时</dt><dd>${mm}</dd></dl>`;
  if (endless) { const best = game.score > save.endless; save.endless = Math.max(save.endless, game.score); persist(); showBest(); ui.dialog({ title: best ? '新纪录' : '试炼结束', body: `撑到了第 ${game.wave} 波${info}`, buttons: [['再来一次', () => start('endless')], ['返回菜单', menu]] }); return; }
  if (win) {
    const lost = HEARTS - game.hearts; const stars = 1 + (lost === 0 ? 1 : 0) + (acc >= 45 || s.maxCombo >= 4 ? 1 : 0);
    save.stars[i] = Math.max(save.stars[i] || 0, stars); save.best[i] = Math.max(save.best[i] || 0, game.score); save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, i + 2)); persist();
    const last = i === LEVELS.length - 1; const tip = stars < 3 ? `<small>${lost ? '不掉心' : '命中率 45% 以上或打出 4 连锁'}可再得一星</small>` : '';
    ui.dialog({ title: last ? '神庙重见天日' : '过关', stars, body: info + tip, buttons: last ? [['选择关卡', map], ['返回菜单', menu]] : [['下一关', () => start(i + 1)], ['再玩一次', () => start(i)], ['地图', map]] });
  } else ui.dialog({ title: '神庙陷落', body: `球链滚进了骷髅的嘴里${info}`, buttons: [['再试一次', () => start(i)], ['地图', map], ['菜单', menu]] });
}

// ---------- 菜单 ----------
const showBest = () => { $('best').textContent = save.endless ? `最高 ${save.endless.toLocaleString('en-US')}` : ''; };
function menu() {
  game.state = 'menu'; game.paused = false; ui.hud(false); ui.noHint(); endBeam(); removeCoin(); game.boss?.dispose(); game.boss = null; shooter.unload(); shooter.showAim(false); shooter.stun = 0;
  makeChains(game.cfg, true); shooter.load(() => Math.floor(Math.random() * 4)); if (stage.mode !== 'menu') stage.setMode('menu', 1.8); showBest(); ui.screen('scr-menu'); ui.shout(''); audio.music(THEMES[game.cfg.theme]);
}
function map() { ui.map((i) => { audio.init(); audio.click(); start(i); }); }
function pause(v = !game.paused) {
  if (game.state !== 'play' || v === game.paused) return; game.paused = v; audio.click();
  if (v) ui.dialog({ title: '暂停', body: '', buttons: [['继续', () => pause(false)], ['重新开始', () => start(game.index)], ['返回菜单', menu]] }); else ui.screen(null);
}

// ---------- 输入 ----------
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BALL_Y), ndc = new THREE.Vector2(), aimP = new THREE.Vector3();
function aim(x, y) { ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, stage.camera); if (ray.ray.intersectPlane(plane, aimP)) shooter.aimAt(aimP); }
function fire() { if (game.state !== 'play' || game.paused) return; const s = shooter.fire(); if (!s) return; game.stats.shots++; audio.shoot(s.kind); fx.sparks(s.pos, s.kind === 'fire' ? '#ff7a20' : s.kind === 'wild' ? '#ffffff' : BALL_CSS[s.color], 8, 4, 0.22); shooter.load(pick); }
function swap() { if (game.state === 'play' && !game.paused && shooter.swap()) audio.swap(); }
function bindInput() {
  const el = stage.renderer.domElement;
  addEventListener('pointermove', (e) => { if (game.state === 'play' || game.state === 'menu') { if (!game.paused) aim(e.clientX, e.clientY); } });
  el.addEventListener('pointerdown', (e) => {
    if (game.state !== 'play' || game.paused) return; aim(e.clientX, e.clientY);
    if (e.pointerType === 'touch') { if (Math.hypot(aimP.x - shooter.pos.x, aimP.z - shooter.pos.z) < 2.8) swap(); else game.touch = true; return; }
    if (e.button === 0) fire(); else if (e.button === 2) swap();
  });
  addEventListener('pointerup', (e) => { if (e.pointerType === 'touch' && game.touch) { game.touch = false; aim(e.clientX, e.clientY); fire(); } });
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'Space' && game.state === 'play' && !game.paused) { e.preventDefault(); swap(); }
    if (e.code === 'KeyE') unleash(); if (e.code === 'KeyM') mute(); if (e.code === 'Escape' || e.code === 'KeyP') pause();
  });
  const mute = () => ui.mute(audio.toggle());
  $('btn-mute').onclick = (e) => { mute(); e.currentTarget.blur(); }; $('btn-pause').onclick = (e) => { e.currentTarget.blur(); pause(); }; $('rage').onclick = (e) => { e.currentTarget.blur(); unleash(); };
  $('btn-play').onclick = () => { audio.init(); audio.click(); start(Math.min(save.unlocked, LEVELS.length) - 1); };
  $('btn-map').onclick = () => { audio.init(); audio.click(); map(); }; $('btn-endless').onclick = () => { audio.init(); audio.click(); start('endless'); };
  $('map-back').onclick = () => { audio.click(); if (game.state === 'menu') ui.screen('scr-menu'); else menu(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
}

// ---------- 飞行球回调 ----------
const shotCb = {
  onStep(s) {
    const c = game.coin; if (c && c.t < 10.7 && Math.hypot(c.x - s.pos.x, c.z - s.pos.z) < 1.35) { const p = c.g.position.clone(); removeCoin(); game.coinT = 16 + Math.random() * 10; audio.coin(); fx.sparks(p, '#ffd040', 44, 9, 0.4); fx.ring(p, '#ffd040', 4, 0.6); fx.pop(p, '+300<br><small>黄金神像</small>', 'big'); addScore(300); addRage(22); return s.kind !== 'fire'; }
    return game.boss ? game.boss.test(s) : false;
  },
  onHit(s, chain, i) { audio.hit(); chain.insert(i, s); fx.sparks(s.pos, '#fff6d8', 6, 3, 0.16); },
  onBurn(s, chain, b) { const p = b.mesh.position.clone(); if (b.power) usePower(b.power, p, chain); chain.remove([b]); stage.flash(p, '#ff7a20', 160); stage.shake(0.16); audio.boom(0.35); fx.sparks(p, '#ff8020', 12, 8, 0.4); destroyed(1, p, 20); },
  onOut(s) { if (s.kind === 'normal') game.streak = 0; },
  onTrail(s) { const c = s.kind === 'fire' ? [3, 0.9, 0.15] : s.kind === 'wild' ? [Math.random() * 2, Math.random() * 2, Math.random() * 2] : BALL_LINEAR[s.color].map((k) => k * 1.1 + 0.05); const n = s.kind === 'fire' ? 4 : 2; for (let i = 0; i < n; i++) fx.p(s.pos.x + (Math.random() - 0.5) * 0.5 - s.dir.x * i * 0.35, BALL_Y + (s.hop || 0), s.pos.z + (Math.random() - 0.5) * 0.5 - s.dir.z * i * 0.35, 0, s.kind === 'fire' ? 1.5 : 0, 0, 0.32, s.kind === 'fire' ? 1.1 : 0.62, c, 0, 0, 0.6); },
};

// ---------- 主循环 ----------
let alarmT = 0;
function tick(real) {
  let dt = real; if (game.slowmo > 0) { game.slowmo -= real; dt *= 0.3; }
  if (!game.paused && game.state !== 'load') step(dt);
  stage.update(game.paused ? 0 : real); ui.update(real);
}
function step(dt) {
  const t = (game.t += dt); const playing = game.state === 'play'; let dg = 0;
  if (playing) {
    game.stats.t += dt;
    for (const c of game.chains) { if (game.state !== 'play') break; c.update(dt, game.factor); }
    if (game.state === 'play') {
      if (game.beam > 0) beamStep(dt);
      if ((game.powerT -= dt) <= 0) { game.powerT = 8 + Math.random() * 6; spawnPower(); }
      if (!game.coin && (game.coinT -= dt) <= 0) { game.coinT = 6; spawnCoin(); }
      if (!game.boss && !game.fed && game.chains.every((c) => !c.balls.length)) { game.slowmo = 0.5; beginWin(); }
    }
    dg = Math.max(...game.chains.map((c) => c.danger()));
    if (dg > 0.8 && (alarmT -= dt) <= 0) { alarmT = 0.75 - (dg - 0.8) * 2; audio.alarm(); }
    const c0 = game.chains[0], bf = []; if (c0.slowT > 0) bf.push(['slow', c0.slowT]); if (c0.reverseT > 0) bf.push(['reverse', c0.reverseT]); ui.buffs(bf);
  } else if (game.state === 'menu') for (const c of game.chains) { if (c.danger() < 0.72) c.update(dt); else c.update(0); }
  else if (game.state === 'drain') { game.drainT += dt; dg = 1; let any = false; for (const c of game.chains) any = c.drain(dt, 10 + game.drainT * 26) || any; if (!any && game.drainT > 1.4) finish(false); }
  else if (game.state === 'win') winStep(dt);
  shooter.update(dt, t, playing ? game.chains : [], shotCb);
  game.boss?.update(dt, t, playing);
  if (game.coin) { const c = game.coin; c.t -= dt; c.g.rotation.y = t * 2.4; c.g.position.y = 1.15 + Math.sin(t * 3) * 0.15; c.g.scale.setScalar(Math.min(1, (11 - c.t) * 4, c.t * 3)); if (c.t <= 0) removeCoin(); }
  game.tracks.forEach((k, i) => k.update(t, playing ? game.chains[i]?.danger() ?? 0 : dg, dt, game.state === 'drain'));
  audio.intensity += ((dg > 0.45 ? (dg - 0.45) * 1.8 : 0) + (game.boss ? 0.35 : 0) - audio.intensity) * Math.min(1, dt * 2);
  const h = stage.grade.uniforms.uHurt; h.value += (Math.max(0, (dg - 0.78) * 4) * (0.7 + 0.3 * Math.sin(t * 7)) - h.value) * Math.min(1, dt * 5);
  fx.update(dt); game.world?.update(t, stage.scene.fog);
}

(async function boot() {
  try {
    ui.loading('正在唤醒神庙', 0.05); await nextFrame(); stage = new Stage();
    ui.loading('正在烧制彩珠', 0.2); await nextFrame(); initBalls(); fx = new Effects(stage);
    ui.loading('正在雕刻神蛙', 0.4); await nextFrame(); shooter = new Shooter(stage.scene, fx);
    game.cfg = LEVELS[Math.min(save.unlocked, LEVELS.length) - 1]; await build(game.cfg, LEVELS.indexOf(game.cfg)); game.colors = game.cfg.colors;
    if (TOUCH) document.querySelector('.keys').innerHTML = '<li><b>拖动</b>瞄准，<b>松手</b>发射</li><li><b>点神蛙</b>交换口中与背上的珠子</li><li>怒气满时<b>点太阳</b>释放神光，横屏更好玩</li>';
    bindInput(); menu(); stage.from = null;
    const clock = new THREE.Clock();
    const frame = () => { requestAnimationFrame(frame); const d = clock.getDelta(); if (!window.__manual) tick(Math.min(d, 0.05)); stage.render(d); };
    frame(); ui.loaded();
    // 调试钩子
    window.__zuma = { game, stage, shooter, fx, audio, start, menu, map, tick, step, fire, swap, unleash, usePower, aim, save, addScore, addRage, hurtBoss, spawnCoin, present };
  } catch (e) { console.error(e); $('ld-text').textContent = '启动失败：需要联网加载 Three.js，并使用支持 WebGL2 的浏览器'; }
})();
