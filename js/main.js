'use strict';

/* ============================================================
   Лес ненавидит тебя: солнечный побег
   main.js — состояние игры, ввод, камера, пули, HUD-цикл
   ============================================================ */

const DIFFS = {
  kind:   { key: 'kind',   label: 'Добрый лес', speed: 0.8,  hearts: 5, desc: '5 сердечек. Деревья медленные, ленивые и почти вежливые.' },
  normal: { key: 'normal', label: 'Обычный',    speed: 1.0,  hearts: 4, desc: '4 сердечка. Честный солнечный лес — как задумано.' },
  evil:   { key: 'evil',   label: 'Кошмар',     speed: 1.28, hearts: 3, desc: '3 сердечка. Деревья в ярости и бьют очень быстро.' }
};

const DEFAULT_SETTINGS = { volume: 0.7, muted: false, shake: true, zones: true, difficulty: 'normal' };
const SETTINGS_KEY = 'les_sunny_settings_v1';

const CAM = {
  OY: 24.5,
  OZ: 14.8,
  LOOK_Y: 0.55,
  LOOK_AHEAD: 3.2,
  MENU_OY: 27.5,
  MENU_OZ: 18.0,
  MENU_LOOK_AHEAD: 4.6,
  FOLLOW: 6.5,
  FOV: 40
};

const DEAD_LINES = [
  'Деревья оказались не такими уж добрыми.',
  'Ёлки не любят, когда к ним подходят так близко.',
  'Солнце светило. Птички пели. Деревья били.',
  'Ты был хорошим неудачником. Лес это оценил.',
  'Дуб просил передать: «ПИФ-ПАФ».',
  'В следующий раз попробуй обходить деревья стороной.'
];

/* ---------------- module state ---------------- */
let renderer = null;
let scene = null;
let camera = null;
let world = null;
let player = null;
let trees = [];
let game = null;
let ui = null;
let minimap = null;
let sfx = null;

let state = 'menu';
let settings = loadSettings();
let time = 0;
let runTime = 0;
let menuT = 0;
let hitsTaken = 0;
let deathTimer = 0;
let winFxT = 0;
let camShake = 0;
let viewW = 1;
let viewH = 1;
let frozen = false;
let god = false;
let overviewMode = false;
let dashQueued = false;
let last = 0;
let bullets = [];
let inited = false;

const keys = Object.create(null);
const camFocus = { x: 0, z: 0 };
const _pv = new THREE.Vector3();
const _zeroInput = { mx: 0, mz: 0, run: false, dash: false };

/* ---------------- settings ---------------- */
function loadSettings(){
  const s = Object.assign({}, DEFAULT_SETTINGS);
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw){
      const o = JSON.parse(raw);
      if (o && typeof o === 'object'){
        if (typeof o.volume === 'number' && isFinite(o.volume)) s.volume = U.clamp(o.volume, 0, 1);
        if (typeof o.muted === 'boolean') s.muted = o.muted;
        if (typeof o.shake === 'boolean') s.shake = o.shake;
        if (typeof o.zones === 'boolean') s.zones = o.zones;
        if (typeof o.difficulty === 'string' && DIFFS[o.difficulty]) s.difficulty = o.difficulty;
      }
    }
  } catch (e){ /* localStorage may be unavailable on file:// in some browsers */ }
  return s;
}

function saveSettings(){
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e){}
}

function pushSoundSettings(){
  if (!sfx) return;
  sfx.setVolume(settings.volume);
  sfx.setMuted(settings.muted);
}

function applySettingsLive(){
  pushSoundSettings();
  if (ui){
    ui.setSettings(settings);
    ui.setMuteIcon(settings.muted);
  }
  if (player && game){
    player.setMaxHp(game.diff.hearts);
    if (state === 'paused'){
      player.hp = player.maxHp;
      ui.setHearts(player.hp, player.maxHp);
    } else if (player.hp > player.maxHp){
      player.hp = player.maxHp;
    }
  }
}

function setSetting(key, val){
  if (key === 'volume') settings.volume = U.clamp(Number(val) || 0, 0, 1);
  else if (key === 'muted') settings.muted = !!val;
  else if (key === 'shake') settings.shake = !!val;
  else if (key === 'zones') settings.zones = !!val;
  else if (key === 'difficulty') settings.difficulty = DIFFS[val] ? val : 'normal';
  else return;
  saveSettings();
  applySettingsLive();
}

function toggleMute(){
  setSetting('muted', !settings.muted);
  if (!settings.muted && sfx) sfx.play('ui');
}

/* ---------------- game helpers used by trees & player ---------------- */
function volAt(x, z){
  const d = Math.hypot(x - camFocus.x, z - camFocus.z);
  return U.clamp(1 - d / 34, 0.12, 1);
}

function shake(amount){
  camShake = Math.min(1.5, Math.max(camShake, amount || 0));
}

function popup(text, x, y, z, color, size){
  if (!ui) return;
  ui.popup(_pv.set(x, y, z), text, color, size || 1);
}

function hitPlayer(source){
  if (state !== 'playing' || god) return;
  const sx = source && source.x != null ? source.x : player.x + 1;
  const sz = source && source.z != null ? source.z : player.z;
  const ok = player.takeHit(1, sx, sz);
  if (!ok) return;
  hitsTaken++;
  camShake = Math.min(1.5, Math.max(camShake, 0.6));
  sfx.play('hurt');
  ui.setHearts(player.hp, player.maxHp);
  if (player.hp > 0){
    ui.popup(_pv.set(player.x, 2.85, player.z), U.pick(['ОЙ!', 'АЙ!', 'ОХ!', 'МАМА!']), '#ff6b5e', 1.25);
  } else {
    sfx.play('death');
    ui.popup(_pv.set(player.x, 2.95, player.z), U.pick(['ВСЁ...', 'КАПЕЦ!', 'НУ ВОТ...']), '#ff6b5e', 1.4);
  }
}

function spawnBullet(owner, x, z, dx, dz, speed){
  const mesh = new THREE.Mesh(GEO.sphere, glow(0xffe45c));
  mesh.scale.set(0.24, 0.24, 0.64);
  mesh.position.set(x, 2.05, z);
  mesh.rotation.y = Math.atan2(dx, dz);
  scene.add(mesh);
  bullets.push({ owner: owner, mesh: mesh, x: x, z: z, dx: dx, dz: dz, speed: speed, life: 1.5, trail: 0 });
}

function removeBullet(i){
  const b = bullets[i];
  if (!b) return;
  scene.remove(b.mesh);
  bullets.splice(i, 1);
}

function updateBullets(dt){
  for (let i = bullets.length - 1; i >= 0; i--){
    const b = bullets[i];
    b.x += b.dx * b.speed * dt;
    b.z += b.dz * b.speed * dt;
    b.life -= dt;
    b.mesh.position.set(b.x, 2.05, b.z);
    b.trail -= dt;
    if (b.trail <= 0){
      b.trail = 0.035;
      world.fx.spawn(b.x - b.dx * 0.4 + (Math.random() - 0.5) * 0.12, 2.05 + (Math.random() - 0.5) * 0.12, b.z - b.dz * 0.4 + (Math.random() - 0.5) * 0.12, -b.dx * 1.4, 0.5, -b.dz * 1.4, 0xffe066, 0.24, 0);
    }
    let dead = b.life <= 0 || b.x < -30 || b.x > 30 || b.z < -46 || b.z > 48;
    if (!dead){
      for (let j = 0; j < trees.length; j++){
        const t = trees[j];
        if (t === b.owner) continue;
        if (Math.hypot(t.x - b.x, t.z - b.z) < t.blockR * 0.82 + 0.12){
          dead = true;
          world.fx.burst(b.x, 2.05, b.z, 8, [0xfff27a, 0xffd23f, 0xffffff, 0xffa94d], 4.5, 1.8, 0.4, 7);
          sfx.play('thock', { vol: Math.max(0.2, volAt(b.x, b.z)) });
          break;
        }
      }
    }
    if (!dead && player.alive && Math.hypot(player.x - b.x, player.z - b.z) < 0.55){
      dead = true;
      hitPlayer(b.owner);
    }
    if (dead) removeBullet(i);
  }
}

function distToExit(){
  return Math.hypot(player.x - world.exit.x, player.z - world.exit.z);
}

/* ---------------- run / state ---------------- */
function setState(s){
  state = s;
  if (ui) ui.showHud(s === 'playing' || s === 'dying');
}

function resetRun(){
  runTime = 0;
  hitsTaken = 0;
  camShake = 0;
  deathTimer = 0;
  winFxT = 0;
  dashQueued = false;
  for (const k in keys) keys[k] = false;
  pushSoundSettings();
  ui.setSettings(settings);
  ui.setMuteIcon(settings.muted);
  player.setMaxHp(game.diff.hearts);
  player.reset(world.spawn.x, world.spawn.z, Math.PI);
  for (let i = 0; i < trees.length; i++) trees[i].reset();
  for (let i = bullets.length - 1; i >= 0; i--) removeBullet(i);
  camFocus.x = player.x;
  camFocus.z = player.z;
  ui.clearPopups();
  ui.setHearts(player.hp, player.maxHp);
  ui.setDash(1, true);
  ui.setLowHp(false);
  ui.setDamage(0);
  ui.resetHint();
  ui.setObjective(Math.max(0, distToExit() - 0.4), 0);
  updateCamera(0, true);
}

function startGame(){
  if (!inited) return;
  sfx.init();
  sfx.resume();
  sfx.startAmbient();
  resetRun();
  setState('playing');
  ui.showScreen(null);
  ui.showHud(true);
  camFocus.x = player.x;
  camFocus.z = player.z;
  updateCamera(0, true);
  sfx.play('start');
  last = performance.now();
}

function pauseGame(){
  if (state !== 'playing') return;
  setState('paused');
  ui.showScreen('pause');
  dashQueued = false;
}

function resumeGame(){
  if (state !== 'paused') return;
  setState('playing');
  ui.showScreen(null);
  for (const k in keys) keys[k] = false;
  dashQueued = false;
  last = performance.now();
}

function backToMenu(){
  setState('menu');
  resetRun();
  ui.showScreen('menu');
  last = performance.now();
}

function winGame(){
  if (state !== 'playing') return;
  setState('win');
  dashQueued = false;
  sfx.play('win');
  ui.clearPopups();
  winFxT = 0;
  const fx = world.fx;
  const cols = [0xff6b6b, 0xffd84a, 0x6fd96a, 0x5aa9ff, 0xff9f43, 0xffffff, 0xff9ad5];
  fx.burst(player.x, 1.5, player.z, 28, cols, 6.5, 5.5, 1.1, 6);
  fx.ring(player.x, player.z, 26, 0.4, cols, 7.0, 3.2, 0.9);
  ui.showWin([
    ['Время в пути', U.fmtTime(runTime)],
    ['Сердечек осталось', player.hp + ' из ' + player.maxHp],
    ['Пропущено ударов', hitsTaken === 0 ? 'ни одного!' : String(hitsTaken)],
    ['Сложность', game.diff.label]
  ]);
  ui.showHud(false);
}

function showDead(){
  setState('dead');
  ui.clearPopups();
  const near = world.nearest(player.x, player.z);
  ui.showDead([
    ['Время в пути', U.fmtTime(runTime)],
    ['Пройдено пути', Math.round(near.u * 100) + '%'],
    ['Получено ударов', String(hitsTaken)],
    ['Сложность', game.diff.label]
  ], U.pick(DEAD_LINES));
  ui.showHud(false);
}

/* ---------------- camera ---------------- */
function updateMenuCamera(dt, snap){
  const u = 0.52 + 0.4 * Math.sin(menuT * 0.08);
  const p = world.at(u);
  const side = Math.sin(menuT * 0.12) * 4.5;
  const tx = p.x + p.nx * side;
  const tz = p.z + p.nz * side;
  const k = snap ? 1 : 1 - Math.exp(-1.8 * dt);
  camFocus.x += (tx - camFocus.x) * k;
  camFocus.z += (tz - camFocus.z) * k;
  camera.position.set(camFocus.x, CAM.MENU_OY, camFocus.z + CAM.MENU_OZ);
  camera.lookAt(camFocus.x, 0.5, camFocus.z - CAM.MENU_LOOK_AHEAD);
  world.updateSun(camFocus.x, camFocus.z - 2);
}

function updateCamera(dt, snap){
  if (overviewMode){
    camera.position.set(0, 122, 56);
    camera.lookAt(0, 0, 1);
    world.updateSun(0, 0);
    return;
  }
  if (state === 'menu'){
    updateMenuCamera(dt, snap);
    return;
  }
  const tx = player.x + U.clamp(player.vx * 0.2, -1.6, 1.6);
  const tz = player.z + U.clamp(player.vz * 0.2, -1.6, 1.6);
  const k = snap ? 1 : 1 - Math.exp(-CAM.FOLLOW * dt);
  camFocus.x += (tx - camFocus.x) * k;
  camFocus.z += (tz - camFocus.z) * k;
  camShake *= Math.exp(-7 * dt);
  if (camShake < 0.002) camShake = 0;
  let sx = 0, sy = 0, sz = 0;
  if (settings.shake && camShake > 0){
    sx = (Math.random() * 2 - 1) * camShake * 0.85;
    sz = (Math.random() * 2 - 1) * camShake * 0.85;
    sy = (Math.random() * 2 - 1) * camShake * 0.5;
  }
  camera.position.set(camFocus.x + sx, CAM.OY + sy, camFocus.z + CAM.OZ + sz);
  camera.lookAt(camFocus.x + sx * 0.5, CAM.LOOK_Y, camFocus.z - CAM.LOOK_AHEAD + sz * 0.5);
  world.updateSun(camFocus.x, camFocus.z - 2.5);
}

/* ---------------- HUD ---------------- */
function updateHud(){
  const near = world.nearest(player.x, player.z);
  ui.setObjective(Math.max(0, distToExit() - 0.4), near.u);
  minimap.draw(player, trees, time, world.exit);
  ui.setDash(1 - U.clamp(player.dashCd / PLAYER_CFG.DASH_CD, 0, 1), player.alive);
  ui.setDamage(player.hitFlash / 0.32);
  ui.setLowHp(player.alive && player.hp <= 1);
  ui.setHintFaded(runTime > 15);
}

/* ---------------- input ---------------- */
function readInput(){
  let mx = 0, mz = 0;
  if (keys.KeyW || keys.ArrowUp) mz -= 1;
  if (keys.KeyS || keys.ArrowDown) mz += 1;
  if (keys.KeyA || keys.ArrowLeft) mx -= 1;
  if (keys.KeyD || keys.ArrowRight) mx += 1;
  const l = Math.hypot(mx, mz);
  if (l > 1){ mx /= l; mz /= l; }
  const run = !!(keys.ShiftLeft || keys.ShiftRight);
  return { mx: mx, mz: mz, run: run, dash: dashQueued };
}

function onKeyDown(e){
  const c = e.code || e.key;
  if (c === 'Space' || (c && c.indexOf('Arrow') === 0)) e.preventDefault();
  if (e.repeat) return;
  keys[c] = true;
  if (c === 'KeyM'){ toggleMute(); return; }
  if (state === 'playing'){
    if (c === 'Space') dashQueued = true;
    else if (c === 'Escape' || c === 'KeyP') pauseGame();
  } else if (state === 'paused'){
    if (c === 'Escape'){
      if (ui.settingsOpen()) ui.closeSettings();
      else resumeGame();
    } else if (c === 'KeyR' && !ui.settingsOpen()){
      startGame();
    }
  } else if (state === 'menu'){
    if (ui.settingsOpen()){
      if (c === 'Escape') ui.closeSettings();
    } else if (c === 'Enter' || c === 'NumpadEnter'){
      startGame();
    }
  } else if (state === 'dead' || state === 'win'){
    if (c === 'KeyR' || c === 'Enter' || c === 'NumpadEnter') startGame();
    else if (c === 'Escape') backToMenu();
  }
}

function onKeyUp(e){
  const c = e.code || e.key;
  keys[c] = false;
}

function onBlur(){
  for (const k in keys) keys[k] = false;
}

function onResize(){
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  if (!renderer) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(viewW, viewH, false);
  camera.aspect = viewW / Math.max(1, viewH);
  camera.updateProjectionMatrix();
}

/* ---------------- main loop ---------------- */
function update(dt){
  switch (state){
    case 'menu': {
      menuT += dt;
      const inp = { mx: 0, mz: 0, run: false, dash: false };
      player.update(dt, inp, time);
      for (let i = 0; i < trees.length; i++) trees[i].idleOnly(dt, time);
      world.update(dt, time);
      updateCamera(dt);
      break;
    }
    case 'playing': {
      runTime += dt;
      const inp = readInput();
      player.update(dt, inp, time);
      dashQueued = false;
      for (let i = 0; i < trees.length; i++) trees[i].update(dt, time);
      updateBullets(dt);
      world.update(dt, time);
      updateCamera(dt);
      updateHud();
      ui.updatePopups(dt, camera, viewW, viewH);
      if (!player.alive){
        setState('dying');
        deathTimer = 0;
        for (let i = bullets.length - 1; i >= 0; i--) removeBullet(i);
      } else if (distToExit() < world.exit.r - 0.2){
        winGame();
      }
      break;
    }
    case 'paused':
      break;
    case 'dying': {
      deathTimer += dt;
      player.update(dt, _zeroInput, time);
      for (let i = 0; i < trees.length; i++) trees[i].idleOnly(dt, time);
      world.update(dt, time);
      updateCamera(dt);
      updateHud();
      ui.updatePopups(dt, camera, viewW, viewH);
      if (deathTimer > 1.2) showDead();
      break;
    }
    case 'dead': {
      player.update(dt, _zeroInput, time);
      for (let i = 0; i < trees.length; i++) trees[i].idleOnly(dt, time);
      world.update(dt, time);
      updateCamera(dt);
      ui.updatePopups(dt, camera, viewW, viewH);
      break;
    }
    case 'win': {
      winFxT -= dt;
      if (winFxT <= 0){
        winFxT = 0.28;
        const fx = world.fx;
        const cols = [0xff6b6b, 0xffd84a, 0x6fd96a, 0x5aa9ff, 0xff9f43, 0xff9ad5, 0xffffff];
        const a = Math.random() * Math.PI * 2;
        const r = 1.4 + Math.random() * 0.9;
        fx.burst(player.x + Math.cos(a) * r, 0.6, player.z + Math.sin(a) * r, 6, cols, 4.2, 5.0, 1.0, 6);
      }
      player.update(dt, _zeroInput, time);
      for (let i = 0; i < trees.length; i++) trees[i].idleOnly(dt, time);
      world.update(dt, time);
      updateCamera(dt);
      ui.updatePopups(dt, camera, viewW, viewH);
      break;
    }
  }
}

function frame(now){
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (!isFinite(dt) || dt < 0) dt = 0;
  if (dt > 0.05) dt = 0.05;
  if (!frozen && inited){
    time += dt;
    update(dt);
  }
  if (renderer && scene && camera) renderer.render(scene, camera);
}

function debugStep(sec){
  let left = sec;
  const h = 1 / 30;
  while (left > 1e-6){
    const dt = Math.min(h, left);
    time += dt;
    update(dt);
    left -= dt;
  }
  renderer.render(scene, camera);
}

/* ---------------- init ---------------- */
function init(){
  if (inited) return;
  const canvas = document.getElementById('scene');
  renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(CAM.FOV, 1, 0.5, 600);
  camera.position.set(0, CAM.MENU_OY, CAM.MENU_OZ);

  sfx = new Sfx();
  sfx.setVolume(settings.volume);
  sfx.setMuted(settings.muted);

  world = new World(scene, renderer);

  game = {
    scene: scene,
    world: world,
    trees: [],
    player: null,
    settings: settings,
    sfx: sfx,
    get diff(){ return DIFFS[settings.difficulty] || DIFFS.normal; },
    volAt: volAt,
    shake: shake,
    popup: popup,
    hitPlayer: hitPlayer,
    spawnBullet: spawnBullet
  };

  player = new Player(game);
  player.onDash = function(){
    sfx.play('dash');
    world.fx.ring(player.x, player.z, 10, 0.3, [0xfff2c8, 0xffffff, 0xffd84a], 4.5, 1.2, 0.4);
    world.fx.burst(player.x, 0.25, player.z, 6, [0xfff2c8, 0xf3e2b0, 0xffffff], 3.0, 1.6, 0.4);
  };
  player.onStep = function(){
    sfx.play('step');
  };
  game.player = player;

  trees = createTrees(game);
  game.trees = trees;

  minimap = new MiniMap(document.getElementById('minimap'), world);

  ui = new UI({
    click: function(name){ if (sfx) sfx.play(name || 'ui'); },
    onPlay: startGame,
    onResume: resumeGame,
    onRestart: startGame,
    onMenu: backToMenu,
    onPause: pauseGame,
    onMute: toggleMute,
    onSetting: function(key, val){ setSetting(key, val); },
    onSettingsClosed: function(){}
  });

  onResize();
  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', function(){
    if (document.hidden && state === 'playing') pauseGame();
  });

  inited = true;
  backToMenu();
  ui.showScreen('menu');
  last = performance.now();
  requestAnimationFrame(frame);

  /* ---------------- debug / test hooks ---------------- */
  window.__game = {
    get state(){ return state; },
    get player(){ return player; },
    get trees(){ return trees; },
    get world(){ return world; },
    get bullets(){ return bullets; },
    get settings(){ return settings; },
    get diff(){ return game.diff; },
    get runTime(){ return runTime; },
    get hitsTaken(){ return hitsTaken; },
    get camFocus(){ return camFocus; },
    get bulletsCount(){ return bullets.length; },
    game: game,
    scene: scene,
    camera: camera,
    renderer: renderer,
    ui: ui,
    sfx: sfx,
    start: startGame,
    restart: startGame,
    pause: pauseGame,
    resume: resumeGame,
    menu: backToMenu,
    win: winGame,
    setSetting: setSetting,
    toggleMute: toggleMute,
    teleport: function(x, z){
      player.x = x;
      player.z = z;
      player.vx = 0;
      player.vz = 0;
      camFocus.x = x;
      camFocus.z = z;
      updateCamera(0, true);
    },
    face: function(yaw){ player.yaw = yaw; },
    key: function(code, down){
      keys[code] = !!down;
      if (down && code === 'Space') dashQueued = true;
    },
    dash: function(){ dashQueued = true; },
    hurt: function(){ hitPlayer({ x: player.x + 1.2, z: player.z }); },
    kill: function(){ player.invuln = 0; player.hp = 1; hitPlayer({ x: player.x + 1.2, z: player.z }); },
    heal: function(){ player.hp = player.maxHp; player.alive = true; ui.setHearts(player.hp, player.maxHp); },
    god: function(v){ god = !!v; },
    freeze: function(v){ frozen = !!v; last = performance.now(); },
    step: debugStep,
    overview: function(v){
      overviewMode = !!v;
      if (scene.fog){
        scene.fog.near = overviewMode ? 300 : 58;
        scene.fog.far = overviewMode ? 900 : 150;
      }
    },
    screen: function(){ return ui.current; },
    render: function(){ renderer.render(scene, camera); }
  };
}

function boot(){
  const fonts = (document.fonts && document.fonts.load)
    ? Promise.all([
        document.fonts.load('700 48px "Balsamiq Sans"', 'ВЫХОД'),
        document.fonts.load('400 20px "Balsamiq Sans"', 'ВЫХОД')
      ]).catch(function(){})
    : Promise.resolve();
  const wait = new Promise(function(res){ setTimeout(res, 1500); });
  Promise.race([fonts, wait]).then(function(){ init(); });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
