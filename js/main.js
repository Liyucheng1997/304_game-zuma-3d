import * as THREE from 'three';
import { LEVELS } from './levels.js';
import { Track } from './track.js';
import { Chain } from './chain.js';
import { Shooter } from './shooter.js';
import { Effects } from './effects.js';
import { Audio } from './audio.js';

// ---------- 渲染基础 ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d2418);
scene.fog = new THREE.Fog(0x0d2418, 45, 80);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 34, 22);
camera.lookAt(0, 0, 0);

// 灯光
scene.add(new THREE.HemisphereLight(0xbfe3c9, 0x203018, 0.7));
const sun = new THREE.DirectionalLight(0xfff1d6, 1.6);
sun.position.set(18, 30, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -30; sun.shadow.camera.right = 30;
sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
sun.shadow.camera.near = 5; sun.shadow.camera.far = 80;
sun.shadow.bias = -0.0005;
scene.add(sun);
const rim = new THREE.PointLight(0xffb74d, 30, 40);
rim.position.set(0, 6, 0);
scene.add(rim);

// 地面
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(60, 64),
  new THREE.MeshStandardMaterial({ color: 0x1e4a30, roughness: 0.95 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
// 地面石板纹理感：几圈淡色环
for (let r = 6; r < 40; r += 6) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(r - 0.08, r + 0.08, 96),
    new THREE.MeshBasicMaterial({ color: 0x2a5a3c, transparent: true, opacity: 0.5 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.005;
  scene.add(ring);
}

// ---------- HUD ----------
const $ = (id) => document.getElementById(id);
const hud = {
  level: $('hud-level'), score: $('hud-score'), lives: $('hud-lives'),
  remaining: $('hud-remaining'), danger: $('hud-danger'), combo: $('combo'),
};
const overlay = $('overlay');
const message = $('message');
const msgTitle = $('msg-title');
const msgBody = $('msg-body');
const btnContinue = $('btn-continue');

// ---------- 游戏状态 ----------
const audio = new Audio();
const effects = new Effects(scene, camera);
const shooter = new Shooter(scene);

const game = {
  state: 'menu',   // menu | playing | losing | message
  levelIndex: 0,
  score: 0,
  lives: 3,
  track: null,
  chain: null,
  time: 0,
  onContinue: null,
};

function updateHud() {
  hud.level.textContent = String(game.levelIndex + 1);
  hud.score.textContent = String(game.score);
  hud.lives.textContent = '❤'.repeat(game.lives) || '—';
  hud.remaining.textContent = game.chain ? String(game.chain.remaining) : '0';
  hud.danger.style.width = `${(game.chain ? game.chain.danger() : 0) * 100}%`;
}

function showCombo(text) {
  hud.combo.textContent = text;
  hud.combo.classList.remove('hidden');
  hud.combo.style.animation = 'none';
  void hud.combo.offsetWidth; // 重启动画
  hud.combo.style.animation = '';
  clearTimeout(showCombo.timer);
  showCombo.timer = setTimeout(() => hud.combo.classList.add('hidden'), 900);
}

function showMessage(title, body, btnText, onContinue) {
  msgTitle.textContent = title;
  msgBody.innerHTML = body;
  btnContinue.textContent = btnText;
  game.onContinue = onContinue;
  message.classList.remove('hidden');
  game.state = 'message';
}

function pickColor() {
  const present = game.chain.presentColors();
  return present[Math.floor(Math.random() * present.length)];
}

function startLevel(index) {
  game.levelIndex = index;
  const level = LEVELS[index];
  if (game.track) game.track.dispose();
  if (game.chain) game.chain.dispose();
  effects.clear();
  shooter.clearProjectiles();

  game.track = new Track(scene, { turns: level.turns });
  game.chain = new Chain(scene, game.track, level, {
    onMatch(count, combo, pos, colors) {
      const gained = count * 10 * combo + (count > 3 ? (count - 3) * 20 : 0);
      game.score += gained;
      effects.burst(pos, colors);
      effects.scorePopup(pos, `+${gained}`);
      audio.match(combo);
      if (combo >= 2) showCombo(`连锁 x${combo}!`);
      shooter.validateColors(game.chain.presentColors());
      updateHud();
    },
    onLose() {
      audio.lose();
      game.state = 'losing';
    },
  });
  // 先让 chain 生成一颗球以便 pickColor 有依据
  shooter.reload(pickColor);
  game.state = 'playing';
  updateHud();
}

function levelCleared() {
  audio.win();
  const bonus = 500 * (game.levelIndex + 1);
  game.score += bonus;
  updateHud();
  const isLast = game.levelIndex >= LEVELS.length - 1;
  if (isLast) {
    showMessage('🏆 全部通关！', `你征服了所有神庙！<br>最终得分：<b>${game.score}</b>`, '再来一局', () => {
      game.score = 0; game.lives = 3; startLevel(0);
    });
  } else {
    showMessage(
      `关卡 ${game.levelIndex + 1} 完成`,
      `过关奖励 +${bonus}<br>下一关：${LEVELS[game.levelIndex + 1].name}`,
      '下一关',
      () => startLevel(game.levelIndex + 1)
    );
  }
}

function levelFailed() {
  game.lives--;
  updateHud();
  if (game.lives <= 0) {
    showMessage('💀 游戏结束', `球链落入了骷髅洞……<br>最终得分：<b>${game.score}</b>`, '重新开始', () => {
      game.score = 0; game.lives = 3; startLevel(0);
    });
  } else {
    showMessage('球链到达终点！', `剩余生命：${'❤'.repeat(game.lives)}<br>再试一次 ${LEVELS[game.levelIndex].name}`, '重试', () =>
      startLevel(game.levelIndex)
    );
  }
}

// ---------- 输入 ----------
const raycaster = new THREE.Raycaster();
const aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.55);
const mouseNdc = new THREE.Vector2();
const aimPoint = new THREE.Vector3();

function updateAim(clientX, clientY) {
  mouseNdc.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(mouseNdc, camera);
  if (raycaster.ray.intersectPlane(aimPlane, aimPoint)) shooter.aimAt(aimPoint);
}

window.addEventListener('pointermove', (e) => updateAim(e.clientX, e.clientY));
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (game.state !== 'playing') return;
  updateAim(e.clientX, e.clientY);
  if (e.button === 0) {
    if (shooter.shoot()) { audio.shoot(); shooter.reload(pickColor); }
  } else if (e.button === 2) {
    if (shooter.swap()) audio.swap();
  }
});
window.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && game.state === 'playing') {
    e.preventDefault();
    if (shooter.swap()) audio.swap();
  }
});

$('btn-start').addEventListener('click', () => {
  overlay.classList.add('hidden');
  game.score = 0; game.lives = 3;
  startLevel(0);
});
btnContinue.addEventListener('click', () => {
  message.classList.add('hidden');
  const fn = game.onContinue;
  game.onContinue = null;
  if (fn) fn();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- 主循环 ----------
const clock = new THREE.Clock();
let drainDone = 0;

function frame() {
  requestAnimationFrame(frame);
  tick(Math.min(clock.getDelta(), 0.05));
}

function tick(dt) {
  game.time += dt;

  if (game.state === 'playing') {
    const chain = game.chain;
    chain.update(dt);
    shooter.update(dt, chain.balls, (proj, idx) => {
      audio.hit();
      chain.insert(idx, proj.color, proj.pos);
      shooter.validateColors(chain.presentColors());
      updateHud();
    });
    effects.update(dt);
    game.track.update(game.time, chain.danger());
    hud.danger.style.width = `${chain.danger() * 100}%`;
    hud.remaining.textContent = String(chain.remaining);

    if (chain.cleared && shooter.projectiles.length === 0) levelCleared();
  } else if (game.state === 'losing') {
    effects.update(dt);
    game.track.update(game.time, 1);
    const rolling = game.chain.drainStep(dt);
    if (!rolling) {
      drainDone += dt;
      if (drainDone > 0.6) { drainDone = 0; levelFailed(); }
    }
  } else {
    effects.update(dt);
    if (game.track) game.track.update(game.time, 0);
  }

  // 轻微的相机呼吸感
  camera.position.x = Math.sin(game.time * 0.2) * 0.6;
  camera.lookAt(0, 0, 0);

  renderer.render(scene, camera);
}
frame();

// 调试钩子（可在控制台手动推进）
window.__zuma = { game, shooter, tick, startLevel, updateAim, pickColor };
