'use strict';

/* ============================================================
   Лес ненавидит тебя: солнечный побег
   main.js — состояние игры, ввод, камера, пули, небо-ёлки, HUD
   ============================================================ */

const DIFFS = {
  kind:   { key: 'kind',   label: 'Добрый лес', speed: 0.78, hearts: 1, desc: 'Одна жизнь. Деревья медленные, сонные и почти вежливые. Ёлки с неба падают редко.' },
  normal: { key: 'normal', label: 'Обычный',    speed: 1.0,  hearts: 1, desc: 'Одна жизнь. Честный солнечный лес — как задумано. Атаки внезапные, но пережить можно.' },
  evil:   { key: 'evil',   label: 'Кошмар',     speed: 1.3,  hearts: 1, desc: 'Одна жизнь. Деревья в ярости, бьют почти без пауз, а ёлки с неба сыплются одна за другой.' }
};

const DEFAULT_SETTINGS = { volume: 0.7, muted: false, shake: true, zones: true, difficulty: 'normal' };
const SETTINGS_KEY = 'les_sunny_settings_v1';

const CAM = {
  OY: 24.5,
  OZ: 14.8,
  LOOK_Y: 0.55,
  LOOK_AHEAD: 3.2,
  FOLLOW: 6.5,
  FOV: 40
};

/* ---------------- module state ---------------- */
let renderer = null;
let scene = null;
let camera = null;
let world = null;
let player = null;
let trees = [];
let game = null;
let ui = null;
let sfx = null;
let cutscene = null;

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

let skyFirs = [];
let skyTimer = 8;
let skyCount = 0;
let respawn = { x: 0, z: 0, yaw: Math.PI, cp: 0 };
let skyCueT = 0;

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
    if (player.hp > player.maxHp) player.hp = player.maxHp;
    if (ui && (state === 'playing' || state === 'paused' || state === 'dying')){
      ui.setHearts(player.hp, player.maxHp);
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
  camShake = Math.min(1.5, Math.max(camShake, 0.65));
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

function clearBullets(){
  for (let i = bullets.length - 1; i >= 0; i--) removeBullet(i);
}

function updateBullets(dt){
  const b0 = world.bounds;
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
    let dead = b.life <= 0 || b.x < b0.cx - b0.hx - 8 || b.x > b0.cx + b0.hx + 8 || b.z < b0.cz - b0.hz - 8 || b.z > b0.cz + b0.hz + 8;
    if (!dead && world.wallHit(b.x, b.z, 0.16)){
      dead = true;
      world.fx.burst(b.x, 2.05, b.z, 7, [0xfff27a, 0xffd23f, 0xffffff, 0xffa94d], 4.2, 1.8, 0.4, 7);
      sfx.play('thock', { vol: Math.max(0.15, volAt(b.x, b.z)) });
    }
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

/* ---------------- sky fir (random falling spruce) ---------------- */
function skyDelay(){
  const base = U.clamp(11.0 - game.diff.speed * 2.8, 5.6, 9.6);
  return base + Math.random() * 4.6;
}

function spawnSkyFir(){
  if (!world || !player) return null;
  const lead = 0.5;
  const c = {
    x: player.x + (player.vx || 0) * lead + (Math.random() - 0.5) * 2.4,
    z: player.z + (player.vz || 0) * lead + (Math.random() - 0.5) * 2.4
  };
  world.clampPoint(c, 0.6);
  const fir = new SkyFir(game, c.x, c.z);
  skyFirs.push(fir);
  skyCount++;
  return fir;
}

function clearSkyFirs(){
  for (const f of skyFirs) f.dispose();
  skyFirs = [];
}

function updateSkyFirs(dt, time){
  if (state === 'playing' && player.alive){
    skyTimer -= dt;
    if (skyTimer <= 0){
      skyTimer = skyDelay();
      spawnSkyFir();
    }
  }
  for (let i = skyFirs.length - 1; i >= 0; i--){
    const f = skyFirs[i];
    f.update(dt, time);
    if (f.done){
      f.dispose();
      skyFirs.splice(i, 1);
    }
  }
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
  skyTimer = 6.5 + Math.random() * 3.5;
  skyCueT = 0;
  for (const k in keys) keys[k] = false;
  pushSoundSettings();
  ui.setSettings(settings);
  ui.setMuteIcon(settings.muted);

  const p0 = world.at(0);
  const yaw0 = Math.atan2(-p0.tx, -p0.tz);
  player.setMaxHp(1);
  player.reset(world.spawn.x, world.spawn.z, yaw0);
  respawn = { x: world.spawn.x, z: world.spawn.z, yaw: yaw0, cp: 0 };

  world.resetCheckpoints();
  for (let i = 0; i < trees.length; i++) trees[i].reset();
  clearBullets();
  clearSkyFirs();
  camFocus.x = player.x;
  camFocus.z = player.z;
  ui.clearPopups();
  ui.hideDeathBanner();
  ui.setCinematic(false);
  ui.setFade(false);
  ui.setHearts(player.hp, player.maxHp);
  ui.setDash(1, true);
  ui.setLowHp(false);
  ui.setDamage(0);
  ui.resetHint();
  ui.setObjective(Math.max(0, distToExit() - 0.4), 0);
  if (cutscene){
    cutscene.active = false;
    cutscene.done = false;
    cutscene.phase = 'idle';
    cutscene.truck.visible = false;
  }
  updateCamera(0, true);
}

function startGame(){
  if (!inited) return;
  sfx.init();
  sfx.resume();
  sfx.startAmbient();
  cutscene.active = false;
  cutscene.done = false;
  cutscene.truck.visible = false;
  resetRun();
  setState('playing');
  ui.showScreen(null);
  ui.showHud(true);
  ui.setCinematic(false);
  ui.setFade(false);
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
  cutscene.active = false;
  cutscene.done = false;
  cutscene.phase = 'idle';
  cutscene.truck.visible = false;
  setState('menu');
  resetRun();
  /* the hero stands on the picnic clearing in the menu */
  const mh = world.menuHero;
  player.x = mh.x;
  player.z = mh.z;
  player.yaw = 0.3;
  player.vx = 0;
  player.vz = 0;
  player.moveBlend = 0;
  player.walkPhase = 0;
  player.root.position.set(mh.x, 0, mh.z);
  player.root.rotation.set(0, 0.3, 0);
  player.root.visible = true;
  player.pose(0, 0, 0);
  camFocus.x = mh.x + 1.5;
  camFocus.z = mh.z;
  ui.clearPopups();
  ui.setFade(false);
  ui.setCinematic(false);
  ui.hideDeathBanner();
  updateMenuCamera(0);
  ui.showScreen('menu');
  last = performance.now();
}

function startCutscene(){
  if (state !== 'playing') return;
  setState('cutscene');
  dashQueued = false;
  for (const k in keys) keys[k] = false;
  clearBullets();
  clearSkyFirs();
  ui.clearPopups();
  ui.hideDeathBanner();
  ui.showHud(false);
  ui.setCinematic(true);
  camShake = 0;
  sfx.play('cutscene');
  cutscene.start();
  last = performance.now();
}

function afterCutscene(skipped){
  if (state !== 'cutscene') return;
  cutscene.active = false;
  setState('win');
  dashQueued = false;
  ui.setCinematic(false);
  ui.showHud(false);
  ui.clearPopups();
  ui.setFade(true);
  sfx.play('win');
  const reached = world.checkpoints.reduce((n, c) => n + (c.active ? 1 : 0), 0);
  ui.showWin([
    ['Время в пути', U.fmtTime(runTime)],
    ['Прибит раз', String(hitsTaken)],
    ['Чекпоинтов пройдено', reached + ' из ' + world.checkpoints.length],
    ['Сложность', game.diff.label],
    ['Кто был за рулём', 'Дерево']
  ]);
}

function respawnAtCheckpoint(){
  const rp = respawn;
  player.setMaxHp(1);
  player.reset(rp.x, rp.z, rp.yaw);
  player.invuln = 2.4;
  for (let i = 0; i < trees.length; i++) trees[i].reset();
  clearBullets();
  clearSkyFirs();
  camShake = 0;
  dashQueued = false;
  for (const k in keys) keys[k] = false;
  skyTimer = 6.5 + Math.random() * 3.5;
  camFocus.x = player.x;
  camFocus.z = player.z;
  ui.hideDeathBanner();
  ui.setHearts(player.hp, player.maxHp);
  ui.setLowHp(false);
  ui.setDamage(0);
  ui.setDash(1, true);
  setState('playing');
  ui.showHud(true);
  sfx.play('respawn');
  ui.toast(rp.cp > 0 ? 'ЧЕКПОИНТ ' + rp.cp : 'ПИКНИК', 'снова в путь!', 1500);
  updateCamera(0, true);
  last = performance.now();
}

/* ---------------- camera ---------------- */
function updateMenuCamera(dt, snap){
  /* hero stands on the left of the frame next to the picnic blanket, card sits on the right */
  const mh = world.menuHero;
  const t = menuT;
  const sx = mh.x + 3.2 + Math.sin(t * 0.35) * 0.45;
  const sy = 10.6 + Math.sin(t * 0.27) * 0.25;
  const sz = mh.z + 11.6;
  camera.position.set(sx, sy, sz);
  camera.lookAt(mh.x + 5.2, 1.35, mh.z - 0.6);
  camFocus.x = mh.x + 4.2;
  camFocus.z = mh.z - 0.6;
  world.updateSun(mh.x + 4.2, mh.z - 2.0);
}

function updateCamera(dt, snap){
  if (overviewMode){
    camera.position.set(0, 170, 96);
    camera.lookAt(0, 0, -8);
    world.updateSun(0, -6);
    return;
  }
  if (state === 'menu'){
    updateMenuCamera(dt, snap);
    return;
  }
  if (state === 'cutscene'){
    cutscene.cameraUpdate(camera, dt);
    world.updateSun(cutscene.camLook.x, cutscene.camLook.z - 2);
    return;
  }
  if (state === 'win') return;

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

/* ---------------- checkpoints ---------------- */
function updateCheckpoints(){
  for (const cp of world.checkpoints){
    if (cp.active) continue;
    if (Math.hypot(player.x - cp.x, player.z - cp.z) < cp.r){
      if (cp.activate()){
        respawn = { x: cp.rx, z: cp.rz, yaw: cp.yaw, cp: cp.index };
        sfx.play('checkpoint');
        world.fx.ring(cp.x, cp.z, 22, 0.7, [0xffd23f, 0x8fe8a8, 0xffffff], 5.5, 3.2, 0.7);
        popup('ЧЕКПОИНТ!', cp.x, 2.7, cp.z, '#ffe066', 1.25);
        ui.toast('ЧЕКПОИНТ ' + cp.index + ' ИЗ ' + world.checkpoints.length, 'прогресс сохранён', 2000);
      }
    }
  }
}

/* ---------------- HUD ---------------- */
function updateHud(){
  const near = world.nearest(player.x, player.z);
  ui.setObjective(Math.max(0, distToExit() - 0.4), near.u);
  ui.setDash(1 - U.clamp(player.dashCd / PLAYER_CFG.DASH_CD, 0, 1), player.alive);
  ui.setDamage(player.hitFlash / 0.32);
  ui.setLowHp(false);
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
  } else if (state === 'cutscene'){
    if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space' || c === 'Escape' || c === 'KeyR'){
      cutscene.skip();
    }
  } else if (state === 'menu'){
    if (ui.settingsOpen()){
      if (c === 'Escape') ui.closeSettings();
    } else if (c === 'Enter' || c === 'NumpadEnter'){
      startGame();
    }
  } else if (state === 'win'){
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
      updateSkyFirs(dt, time);
      updateBullets(dt);
      world.update(dt, time);
      updateCheckpoints();
      updateCamera(dt);
      updateHud();
      ui.updatePopups(dt, camera, viewW, viewH);
      if (!player.alive){
        setState('dying');
        deathTimer = 0;
        dashQueued = false;
        clearBullets();
        const cp = respawn.cp;
        ui.showDeathBanner(cp > 0 ? 'возвращение к чекпоинту ' + cp + '…' : 'возвращение к пикнику…');
      } else if (distToExit() < world.exit.r - 0.2){
        startCutscene();
      }
      break;
    }
    case 'paused':
      break;
    case 'dying': {
      deathTimer += dt;
      player.update(dt, _zeroInput, time);
      for (let i = 0; i < trees.length; i++) trees[i].idleOnly(dt, time);
      updateSkyFirs(dt, time);
      world.update(dt, time);
      updateCamera(dt);
      updateHud();
      ui.updatePopups(dt, camera, viewW, viewH);
      if (deathTimer > 1.65) respawnAtCheckpoint();
      break;
    }
    case 'cutscene': {
      if (cutscene.active) cutscene.update(dt, time);
      world.update(dt, time);
      for (let i = 0; i < trees.length; i++) trees[i].idleOnly(dt, time);
      cutscene.cameraUpdate(camera, dt);
      world.updateSun(cutscene.camLook.x, cutscene.camLook.z - 2);
      ui.updatePopups(dt, camera, viewW, viewH);
      break;
    }
    case 'win': {
      world.update(dt, time);
      for (let i = 0; i < trees.length; i++) trees[i].idleOnly(dt, time);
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
  let guard = 0;
  while (left > 1e-6 && guard < 3000){
    const dt = Math.min(h, left);
    time += dt;
    update(dt);
    left -= dt;
    guard++;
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
    world.fx.ring(player.x, player.z, 10, 0.3, [0xfff2c8, 0xffffff, 0xffecd0], 4.5, 1.2, 0.4);
    world.fx.burst(player.x, 0.25, player.z, 6, [0xfff2c8, 0xf3e2b0, 0xffffff], 3.0, 1.6, 0.4);
  };
  player.onStep = function(){
    sfx.play('step');
  };
  game.player = player;

  trees = createTrees(game);
  game.trees = trees;

  cutscene = new Cutscene(game);
  game.cutscene = cutscene;
  game.afterCutscene = afterCutscene;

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
  game.ui = ui;

  onResize();
  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', function(){
    if (document.hidden && state === 'playing') pauseGame();
  });

  inited = true;
  menuT = 0;
  backToMenu();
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
    get deaths(){ return hitsTaken; },
    get camFocus(){ return camFocus; },
    get bulletsCount(){ return bullets.length; },
    get skyFirs(){ return skyFirs; },
    get skyCount(){ return skyCount; },
    get respawn(){ return respawn; },
    get checkpoints(){ return world.checkpoints; },
    get checkpointIndex(){ return respawn.cp; },
    get cutscene(){ return cutscene; },
    get firstTree(){ return trees[0]; },
    game: game,
    scene: scene,
    camera: camera,
    renderer: renderer,
    ui: ui,
    sfx: sfx,
    cut: cutscene,
    start: startGame,
    restart: startGame,
    pause: pauseGame,
    resume: resumeGame,
    menu: backToMenu,
    win: startCutscene,
    skipCutscene: function(){ if (cutscene.active) cutscene.skip(); },
    afterCutscene: afterCutscene,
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
    hurt: function(){ player.invuln = 0; hitPlayer({ x: player.x + 1.2, z: player.z }); },
    kill: function(){ player.invuln = 0; player.hp = 1; hitPlayer({ x: player.x + 1.2, z: player.z }); },
    heal: function(){ player.hp = player.maxHp; player.alive = true; ui.setHearts(player.hp, player.maxHp); },
    god: function(v){ god = !!v; },
    freeze: function(v){ frozen = !!v; last = performance.now(); },
    step: debugStep,
    spawnSkyFir: spawnSkyFir,
    setSkyTimer: function(v){ skyTimer = Number(v) || 0; },
    clearSkyFirs: clearSkyFirs,
    resetTrees: function(){ for (const t of trees) t.reset(); },
    gotoCheckpoint: function(n){
      const cp = world.checkpoints[U.clamp((n | 0) - 1, 0, world.checkpoints.length - 1)];
      if (!cp) return;
      player.x = cp.rx; player.z = cp.rz;
      camFocus.x = cp.rx; camFocus.z = cp.rz;
      updateCamera(0, true);
    },
    overview: function(v){
      overviewMode = !!v;
      if (scene.fog){
        scene.fog.near = overviewMode ? 400 : 58;
        scene.fog.far = overviewMode ? 1200 : 150;
      }
      updateCamera(0, true);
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
