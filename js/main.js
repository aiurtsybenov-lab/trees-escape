'use strict';

(function(){

  /* ============================================================
     CONFIG
     ============================================================ */
  const CFG = {
    EYE: 1.72,
    WALK: 4.9,
    SPRINT: 8.0,
    STAMINA_MAX: 100,
    SPRINT_COST: 24,
    STAMINA_REGEN: 21,
    SPRINT_MIN: 25,
    DASH_COST: 22,
    DASH_TIME: 0.24,
    DASH_SPEED: 15,
    DASH_CD: 1.0,
    PLAYER_RADIUS: 0.42,
    POKE_RANGE: 24,
    LURE_RANGE: 28,
    LURE_MIN: 5,
    KILL_REQ: FOREST_CFG.KILL_REQ,
    EXIT_RADIUS: 3.1,
    MOUSE_SENS: 0.0022,
    FOV: 74
  };

  const State = { MENU: 'menu', PLAYING: 'playing', PAUSED: 'paused', DEAD: 'dead', WIN: 'win' };
  const FOG_COLOR = 0x0a171c;

  /* ============================================================
     RENDERER / SCENE
     ============================================================ */
  const canvas = document.getElementById('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(FOG_COLOR);
  scene.fog = new THREE.Fog(FOG_COLOR, 4, 56);

  const camera = new THREE.PerspectiveCamera(CFG.FOV, window.innerWidth / window.innerHeight, 0.08, 320);
  camera.rotation.order = 'YXZ';

  const hemi = new THREE.HemisphereLight(0x9fc8e8, 0x16251c, 0.95);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xb9d2ff, 1.25);
  moon.position.set(28, 46, 18);
  scene.add(moon);
  const fill = new THREE.DirectionalLight(0x3d6f4e, 0.5);
  fill.position.set(-22, 16, -30);
  scene.add(fill);

  /* ---------- ground ---------- */
  function makeGroundTexture(){
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#1b2b22';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++){
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const r = Math.random() * 2.6 + 0.4;
      const v = Math.random();
      if (v < 0.55){
        g.fillStyle = 'rgba(14,34,22,' + (0.1 + Math.random() * 0.25).toFixed(3) + ')';
      } else {
        g.fillStyle = 'rgba(54,80,46,' + (0.07 + Math.random() * 0.17).toFixed(3) + ')';
      }
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 130; i++){
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      g.fillStyle = 'rgba(120,94,48,' + (0.08 + Math.random() * 0.18).toFixed(3) + ')';
      g.beginPath();
      g.ellipse(x, y, 1 + Math.random() * 2, 0.6 + Math.random(), Math.random() * 3, 0, Math.PI * 2);
      g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(28, 28);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return tex;
  }

  const groundGeo = new THREE.CircleGeometry(96, 64);
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(
    groundGeo,
    new THREE.MeshLambertMaterial({ map: makeGroundTexture() })
  );
  scene.add(ground);

  /* ============================================================
     WORLD / ACTORS
     ============================================================ */
  const forest = new Forest(scene);
  const ui = new UI();
  const sfx = new Sfx();

  const initialYaw = Math.atan2(-forest.exit.x, -forest.exit.z);

  const player = {
    x: 0, z: 0,
    yaw: initialYaw,
    pitch: 0.03,
    vx: 0, vz: 0,
    stamina: CFG.STAMINA_MAX,
    staminaDelay: 0,
    exhausted: false,
    dashT: 0,
    dashCd: 0,
    dashX: 0, dashZ: 0,
    bobPhase: 0,
    shake: 0
  };

  let state = State.MENU;
  let time = 0;
  let runTime = 0;
  let kills = 0;
  let exitUnlocked = false;
  let pokeCd = 0;
  let stepTimer = 0;
  let boundaryMsgAt = -99;
  let exitMsgAt = -99;
  let deadT = 0;
  let lastFrame = performance.now();
  let lastWakeSfx = -99;
  let lockHintShown = false;
  let frozen = false;

  const keys = Object.create(null);

  /* ============================================================
     RAYCASTING / AIM
     ============================================================ */
  const raycaster = new THREE.Raycaster();
  raycaster.far = 30;
  const CENTER = new THREE.Vector2(0, 0);
  let aimTree = null;
  const view = { fx: 0, fz: -1, cos: Math.cos(0.72), range: 36 };

  /* ============================================================
     LURE FLARE
     ============================================================ */
  const lure = {
    active: false,
    timer: 0,
    maxTimer: 1,
    target: null,
    x: 0, z: 0,
    throwT: 0,
    startX: 0, startY: 0, startZ: 0
  };

  const flare = new THREE.Group();
  const flareOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe0a8, fog: false, toneMapped: false })
  );
  const flareHalo = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 12, 10),
    new THREE.MeshBasicMaterial({
      color: 0xff9a4a,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    })
  );
  const flareLight = new THREE.PointLight(0xff9a4a, 0, 16, 2);
  flareLight.position.y = 0.4;
  flare.add(flareOrb);
  flare.add(flareHalo);
  flare.add(flareLight);
  flare.visible = false;
  scene.add(flare);

  const flareRing = new THREE.Mesh(
    new THREE.RingGeometry(1.25, 1.55, 44),
    new THREE.MeshBasicMaterial({
      color: 0xffb066,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    })
  );
  flareRing.rotation.x = -Math.PI / 2;
  flareRing.position.y = 0.07;
  flareRing.visible = false;
  scene.add(flareRing);

  /* ============================================================
     HELPERS
     ============================================================ */
  function distToExit(){
    return Math.hypot(forest.exit.x - player.x, forest.exit.z - player.z);
  }

  function requestLock(){
    if (!canvas.requestPointerLock) return;
    try {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) { /* ignore */ }
    setTimeout(() => {
      if (state === State.PLAYING && document.pointerLockElement !== canvas && !lockHintShown){
        lockHintShown = true;
        ui.toast('Захват мыши недоступен. Крути обзор перетаскиванием мыши или стрелками.', 'info', 6);
      }
    }, 900);
  }

  function clearKeys(){
    for (const k in keys) keys[k] = false;
  }

  function updateCameraImmediate(){
    camera.position.set(player.x, CFG.EYE, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
    camera.fov = CFG.FOV;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  /* ============================================================
     RUN LIFECYCLE
     ============================================================ */
  function resetRun(){
    player.x = 0;
    player.z = 0;
    player.yaw = initialYaw;
    player.pitch = 0.03;
    player.vx = 0;
    player.vz = 0;
    player.stamina = CFG.STAMINA_MAX;
    player.staminaDelay = 0;
    player.exhausted = false;
    player.dashT = 0;
    player.dashCd = 0;
    player.bobPhase = 0;
    player.shake = 0;

    kills = 0;
    runTime = 0;
    pokeCd = 0;
    stepTimer = 0;
    exitUnlocked = false;
    deadT = 0;
    aimTree = null;

    forest.onEvent = handleForestEvent;
    forest.reset();
    endLure(false);
    clearKeys();

    ui.setKills(0, CFG.KILL_REQ);
    ui.setExitUnlocked(false);
    ui.setStamina(1);
    ui.setLure(false, 0);
    ui.setTarget('', '');
    ui.setDanger(0);
    updateCameraImmediate();
  }

  function startRun(){
    sfx.init();
    sfx.resume();
    sfx.startAmbient();
    sfx.play('ui');
    resetRun();
    state = State.PLAYING;
    ui.showScreen(null);
    lastFrame = performance.now();
    requestLock();
  }

  function resumeGame(){
    if (state !== State.PAUSED) return;
    sfx.init();
    sfx.resume();
    sfx.play('ui');
    state = State.PLAYING;
    ui.showScreen(null);
    lastFrame = performance.now();
    requestLock();
  }

  function restartRun(){
    sfx.init();
    sfx.resume();
    sfx.startAmbient();
    sfx.play('ui');
    resetRun();
    state = State.PLAYING;
    ui.showScreen(null);
    lastFrame = performance.now();
    requestLock();
  }

  function pauseGame(){
    if (state !== State.PLAYING) return;
    state = State.PAUSED;
    clearKeys();
    ui.setTarget('', '');
    ui.setDanger(0);
    ui.showScreen('pause');
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    sfx.play('ui');
  }

  function die(){
    if (state !== State.PLAYING) return;
    state = State.DEAD;
    deadT = 0;
    player.shake = 1;
    ui.setDanger(0.9);
    ui.setTarget('', '');
    endLure(true);
    sfx.play('death');
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    ui.fillStats('dead', runTime, kills, CFG.KILL_REQ, distToExit());
    ui.showScreen('dead');
  }

  function win(){
    if (state !== State.PLAYING) return;
    state = State.WIN;
    endLure(true);
    ui.setDanger(0);
    ui.setTarget('', '');
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    sfx.play('win');
    ui.fillStats('win', runTime, kills, CFG.KILL_REQ, distToExit());
    ui.showScreen('win');
  }

  /* ============================================================
     FOREST EVENTS
     ============================================================ */
  function handleForestEvent(e){
    if (e.type === 'wake'){
      const d = Math.hypot(e.x - player.x, e.z - player.z);
      if (d < 36 && time - lastWakeSfx > 0.2){
        lastWakeSfx = time;
        sfx.play('wake', { vol: U.clamp(1 - d / 46, 0.12, 1) });
      }
      if (e.fromPoke) player.shake = Math.max(player.shake, 0.35);
    } else if (e.type === 'eatStart'){
      sfx.play('eatStart', { vol: 0.9 });
      player.shake = Math.max(player.shake, 0.4);
      forest.particles.burst(e.x, 1.4, e.z, 12, [0xffa54a, 0xff6a3d, 0x7fae52], 3, 5);
    } else if (e.type === 'eaten'){
      sfx.play('eaten');
      player.shake = Math.max(player.shake, 0.35);
      onTreeEaten();
    } else if (e.type === 'kill'){
      die();
    }
  }

  function onTreeEaten(){
    kills++;
    ui.setKills(kills, CFG.KILL_REQ);
    if (kills >= CFG.KILL_REQ && !exitUnlocked){
      exitUnlocked = true;
      forest.setExitUnlocked(true);
      ui.setExitUnlocked(true);
      sfx.play('unlock');
      ui.toast('ВЫХОД ОТКРЫТ. Беги к свету!', 'good', 5);
    } else if (!exitUnlocked){
      ui.toast('Дерево уничтожено · осталось ' + (CFG.KILL_REQ - kills), 'good', 2.2);
    }
  }

  /* ============================================================
     INPUT
     ============================================================ */
  addEventListener('keydown', (e) => {
    const code = e.code;

    if (code === 'KeyM'){
      sfx.init();
      sfx.resume();
      const muted = sfx.toggleMute();
      ui.setMuted(muted);
      if (!muted) sfx.play('ui');
      return;
    }

    if (code === 'Escape'){
      if (state === State.PLAYING && document.pointerLockElement !== canvas) pauseGame();
      return;
    }

    if (state === State.PLAYING){
      keys[code] = true;
      if (code === 'KeyQ' && !e.repeat) doPoke();
      if (code === 'KeyE' && !e.repeat) doLure();
      if (code === 'Space' && !e.repeat){
        e.preventDefault();
        tryDash();
      }
      if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight'){
        e.preventDefault();
      }
    } else if (state === State.DEAD || state === State.WIN){
      if ((code === 'KeyR' || code === 'Enter') && !e.repeat) restartRun();
    } else if (state === State.MENU){
      if ((code === 'Enter' || code === 'Space') && !e.repeat){
        e.preventDefault();
        startRun();
      }
    }
  });

  addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  addEventListener('blur', () => {
    clearKeys();
  });

  addEventListener('mousemove', (e) => {
    if (state !== State.PLAYING) return;
    const locked = document.pointerLockElement === canvas;
    if (!locked && !dragging) return;
    player.yaw -= (e.movementX || 0) * CFG.MOUSE_SENS;
    player.pitch = U.clamp(player.pitch - (e.movementY || 0) * CFG.MOUSE_SENS, -1.25, 1.25);
  });

  let dragging = false;

  canvas.addEventListener('mousedown', (e) => {
    if (state !== State.PLAYING) return;
    const locked = document.pointerLockElement === canvas;
    if (!locked){
      dragging = true;
      return;
    }
    if (e.button === 0) doLure();
    else if (e.button === 2) doPoke();
  });

  addEventListener('mouseup', () => {
    dragging = false;
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    if (!locked && state === State.PLAYING) pauseGame();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === State.PLAYING) pauseGame();
  });

  document.getElementById('btnStart').addEventListener('click', startRun);
  document.getElementById('btnResume').addEventListener('click', resumeGame);
  document.getElementById('btnRetry').addEventListener('click', restartRun);
  document.getElementById('btnAgain').addEventListener('click', restartRun);

  ui.muteBtn.addEventListener('click', () => {
    sfx.init();
    sfx.resume();
    const muted = sfx.toggleMute();
    ui.setMuted(muted);
    if (!muted) sfx.play('ui');
  });

  addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  });

  /* ============================================================
     ACTIONS
     ============================================================ */
  function doPoke(){
    if (state !== State.PLAYING || pokeCd > 0) return;
    if (!aimTree){
      sfx.play('deny');
      ui.toast('Наведись на спящее дерево', 'warn', 1.6);
      return;
    }
    if (aimTree.angry || aimTree.eating){
      sfx.play('deny');
      ui.toast(aimTree.eating ? 'Оно уже пожирает себя' : 'Оно уже разъярено — примани его огоньком', 'warn', 2);
      return;
    }
    raycaster.setFromCamera(CENTER, camera);
    raycaster.far = CFG.POKE_RANGE;
    const t = forest.pickTree(raycaster, 'poke');
    raycaster.far = 30;
    if (!t){
      sfx.play('deny');
      ui.toast('Слишком далеко', 'warn', 1.6);
      return;
    }
    pokeCd = 0.45;
    forest.pokeTree(t);
    player.shake = Math.max(player.shake, 0.3);
    sfx.play('poke');
  }

  function computeLurePoint(){
    raycaster.setFromCamera(CENTER, camera);
    const o = raycaster.ray.origin;
    const d = raycaster.ray.direction;
    let px = 0;
    let pz = 0;
    let hit = false;
    if (d.y < -0.06){
      const tt = -o.y / d.y;
      if (tt > 0 && tt < 90){
        px = o.x + d.x * tt;
        pz = o.z + d.z * tt;
        hit = true;
      }
    }
    if (!hit){
      px = player.x - Math.sin(player.yaw) * CFG.LURE_RANGE;
      pz = player.z - Math.cos(player.yaw) * CFG.LURE_RANGE;
    }
    let dx = px - player.x;
    let dz = pz - player.z;
    let len = Math.hypot(dx, dz);
    if (len < 0.001){
      dx = -Math.sin(player.yaw);
      dz = -Math.cos(player.yaw);
      len = 1;
    }
    const dist = U.clamp(len, CFG.LURE_MIN, CFG.LURE_RANGE);
    let x = player.x + (dx / len) * dist;
    let z = player.z + (dz / len) * dist;
    const rad = Math.hypot(x, z);
    if (rad > 60){
      x *= 60 / rad;
      z *= 60 / rad;
    }
    return { x, z };
  }

  function doLure(){
    if (state !== State.PLAYING) return;
    if (lure.active){
      ui.toast('Приманка уже горит', 'warn', 1.6);
      return;
    }
    if (!aimTree){
      sfx.play('deny');
      ui.toast('Наведись на разъярённое дерево', 'warn', 1.8);
      return;
    }
    if (!aimTree.angry || aimTree.eating || aimTree.lured){
      sfx.play('deny');
      ui.toast(aimTree.eating ? 'Оно уже пожирает себя' : 'Сначала разозли дерево: Q / ПКМ', 'warn', 2.2);
      return;
    }
    raycaster.setFromCamera(CENTER, camera);
    raycaster.far = CFG.LURE_RANGE;
    const t = forest.pickTree(raycaster, 'lure');
    raycaster.far = 30;
    if (!t){
      sfx.play('deny');
      ui.toast('Слишком далеко', 'warn', 1.6);
      return;
    }
    const pt = computeLurePoint();
    const dTF = Math.hypot(t.x - pt.x, t.z - pt.z);
    lure.active = true;
    lure.maxTimer = Math.min(16, 5 + dTF / 3.2);
    lure.timer = lure.maxTimer;
    lure.target = t;
    lure.x = pt.x;
    lure.z = pt.z;
    lure.throwT = 0;
    lure.startX = camera.position.x;
    lure.startY = camera.position.y;
    lure.startZ = camera.position.z;
    t.lured = true;
    t.lureX = pt.x;
    t.lureZ = pt.z;
    flare.visible = true;
    flare.position.set(lure.startX, lure.startY, lure.startZ);
    flareRing.visible = true;
    flareRing.position.set(pt.x, 0.07, pt.z);
    flareLight.intensity = 45;
    sfx.play('lure');
    player.shake = Math.max(player.shake, 0.15);
    ui.toast('Огонёк брошен. Дерево идёт за ним.', 'good', 2.2);
  }

  function endLure(release){
    if (lure.target && release) lure.target.lured = false;
    lure.target = null;
    lure.active = false;
    lure.timer = 0;
    flare.visible = false;
    flareRing.visible = false;
    flareLight.intensity = 0;
    ui.setLure(false, 0);
  }

  function updateLure(dt){
    if (!lure.active) return;
    const t = lure.target;
    if (!t || !t.alive || !t.lured){
      if (t && t.alive && t.eating){
        forest.particles.burst(lure.x, 0.9, lure.z, 14, [0xffd08a, 0xff9a4a, 0xff6a3d], 3, 5);
      }
      endLure(false);
      return;
    }

    lure.throwT = Math.min(1, lure.throwT + dt / 0.32);
    const k = U.smooth(lure.throwT);
    const arc = Math.sin(lure.throwT * Math.PI) * 2.2;
    const fx = U.lerp(lure.startX, lure.x, k);
    const fz = U.lerp(lure.startZ, lure.z, k);
    const fy = U.lerp(lure.startY, 1.15, k) + arc;
    flare.position.set(fx, fy, fz);

    const pulse = 0.5 + 0.5 * Math.sin(time * 8);
    flareOrb.scale.setScalar(1 + pulse * 0.18);
    flareHalo.scale.setScalar(1 + pulse * 0.3);
    flareHalo.material.opacity = 0.16 + pulse * 0.12;
    flareLight.intensity = 35 + pulse * 25;
    flareRing.scale.setScalar(1 + pulse * 0.16);
    flareRing.material.opacity = 0.4 + pulse * 0.3;

    lure.timer -= dt;
    if (lure.timer <= 0){
      ui.toast('Огонёк погас. Дерево снова идёт за тобой.', 'warn', 2.4);
      endLure(true);
      return;
    }
    ui.setLure(true, lure.timer / lure.maxTimer);
  }

  function tryDash(){
    if (player.dashCd > 0 || player.stamina < CFG.DASH_COST){
      if (player.dashCd <= 0) sfx.play('deny');
      return;
    }
    let f = 0;
    let r = 0;
    if (keys['KeyW']) f += 1;
    if (keys['KeyS']) f -= 1;
    if (keys['KeyD']) r += 1;
    if (keys['KeyA']) r -= 1;
    let dx;
    let dz;
    if (f !== 0 || r !== 0){
      const l = Math.hypot(f, r);
      f /= l;
      r /= l;
      const sy = Math.sin(player.yaw);
      const cy = Math.cos(player.yaw);
      dx = -sy * f + cy * r;
      dz = -cy * f - sy * r;
    } else {
      dx = -Math.sin(player.yaw);
      dz = -Math.cos(player.yaw);
    }
    player.dashT = CFG.DASH_TIME;
    player.dashCd = CFG.DASH_CD;
    player.dashX = dx;
    player.dashZ = dz;
    player.stamina = Math.max(0, player.stamina - CFG.DASH_COST);
    player.staminaDelay = 0.9;
    player.shake = Math.max(player.shake, 0.25);
    sfx.play('dash');
  }

  /* ============================================================
     UPDATE — PLAYING
     ============================================================ */
  function updateLookInput(dt){
    const turn = 2.1;
    if (keys['ArrowLeft']) player.yaw += turn * dt;
    if (keys['ArrowRight']) player.yaw -= turn * dt;
    if (keys['ArrowUp']) player.pitch = U.clamp(player.pitch + 1.1 * dt, -1.25, 1.25);
    if (keys['ArrowDown']) player.pitch = U.clamp(player.pitch - 1.1 * dt, -1.25, 1.25);
  }

  function updateMovement(dt){
    let f = 0;
    let r = 0;
    if (keys['KeyW']) f += 1;
    if (keys['KeyS']) f -= 1;
    if (keys['KeyD']) r += 1;
    if (keys['KeyA']) r -= 1;

    const inLen = Math.hypot(f, r);
    let wx = 0;
    let wz = 0;
    if (inLen > 0){
      f /= inLen;
      r /= inLen;
      const sy = Math.sin(player.yaw);
      const cy = Math.cos(player.yaw);
      wx = -sy * f + cy * r;
      wz = -cy * f - sy * r;
    }

    const sprinting = (keys['ShiftLeft'] || keys['ShiftRight']) && f > 0.2 && !player.exhausted && player.stamina > 0.5 && player.dashT <= 0;
    let speed = sprinting ? CFG.SPRINT : CFG.WALK;

    if (sprinting){
      player.stamina = Math.max(0, player.stamina - CFG.SPRINT_COST * dt);
      player.staminaDelay = 0.8;
      if (player.stamina <= 0) player.exhausted = true;
    } else {
      if (player.staminaDelay > 0){
        player.staminaDelay -= dt;
      } else {
        player.stamina = Math.min(CFG.STAMINA_MAX, player.stamina + CFG.STAMINA_REGEN * dt);
      }
      if (player.exhausted && player.stamina >= CFG.SPRINT_MIN) player.exhausted = false;
    }

    if (player.dashT > 0){
      player.dashT -= dt;
      const k = Math.max(0, player.dashT / CFG.DASH_TIME);
      speed = CFG.DASH_SPEED * (0.35 + 0.65 * k);
      player.vx = player.dashX * speed;
      player.vz = player.dashZ * speed;
    } else {
      player.vx = U.damp(player.vx, wx * speed, 12, dt);
      player.vz = U.damp(player.vz, wz * speed, 12, dt);
    }

    player.x += player.vx * dt;
    player.z += player.vz * dt;

    resolveCollisions();

    const rad = Math.hypot(player.x, player.z);
    if (rad > FOREST_CFG.BOUNDARY){
      player.x *= FOREST_CFG.BOUNDARY / rad;
      player.z *= FOREST_CFG.BOUNDARY / rad;
      if (time - boundaryMsgAt > 4){
        boundaryMsgAt = time;
        ui.toast('Чаща не пускает дальше. Выход внутри леса.', 'warn', 2.4);
      }
    }
  }

  function resolveCollisions(){
    const trees = forest.trees;
    const R = CFG.PLAYER_RADIUS;
    for (let i = 0; i < trees.length; i++){
      const t = trees[i];
      if (!t.alive || t.angry || t.eating || t.lured) continue;
      const dx = player.x - t.x;
      const dz = player.z - t.z;
      const rr = t.r + R;
      const d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr || d2 < 1e-8) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const nz = dz / d;
      const push = rr - d;
      player.x += nx * push;
      player.z += nz * push;
      const vn = player.vx * nx + player.vz * nz;
      if (vn < 0){
        player.vx -= vn * nx;
        player.vz -= vn * nz;
      }
    }
  }

  function updateCameraTransform(dt){
    const spd = Math.hypot(player.vx, player.vz);
    player.bobPhase += dt * (1.2 + spd * 1.7);
    const bob = U.clamp(spd / CFG.SPRINT, 0, 1) * 0.055;
    const sh = player.shake;
    const sx = (Math.random() - 0.5) * sh * 0.1;
    const sy = (Math.random() - 0.5) * sh * 0.08;
    const roll = (Math.random() - 0.5) * sh * 0.04;

    camera.position.set(
      player.x + sx,
      CFG.EYE + Math.sin(player.bobPhase * 2) * bob + sy,
      player.z
    );
    camera.rotation.set(
      player.pitch + (Math.random() - 0.5) * sh * 0.015,
      player.yaw + (Math.random() - 0.5) * sh * 0.015,
      Math.sin(player.bobPhase) * 0.006 + roll
    );

    const targetFov = CFG.FOV + (player.dashT > 0 ? 5 : 0) + (spd > CFG.WALK + 0.8 ? 4 : 0);
    const nf = U.damp(camera.fov, targetFov, 8, dt);
    if (Math.abs(nf - camera.fov) > 0.001){
      camera.fov = nf;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }

  function updateAimAndView(){
    view.fx = -Math.sin(player.yaw);
    view.fz = -Math.cos(player.yaw);
    view.cos = Math.cos(0.72);
    view.range = 36;

    raycaster.setFromCamera(CENTER, camera);
    raycaster.far = 30;
    aimTree = forest.pickTree(raycaster, 'aim');

    if (!aimTree){
      ui.setTarget('', '');
      return;
    }
    if (aimTree.eating){
      ui.setTarget('оно пожирает себя', 'target-eat');
    } else if (aimTree.angry){
      if (aimTree.lured) ui.setTarget('идёт на огонёк', 'target-eat');
      else ui.setTarget('в ярости · E / ЛКМ — приманить', 'target-lure');
    } else {
      ui.setTarget('спит · Q / ПКМ — разозлить', 'target-poke');
    }
  }

  function updateDanger(){
    let danger = 0;
    const trees = forest.trees;
    for (let i = 0; i < trees.length; i++){
      const t = trees[i];
      if (!t.alive || !t.angry || t.lured) continue;
      const d = Math.hypot(t.x - player.x, t.z - player.z);
      const v = U.clamp(1 - (d - 2) / 16, 0, 1);
      if (v > danger) danger = v;
    }
    ui.setDanger(danger * 0.72);
  }

  function updateHud(){
    const dx = forest.exit.x - player.x;
    const dz = forest.exit.z - player.z;
    const dist = Math.hypot(dx, dz);
    ui.setDistance(dist);
    ui.setStamina(player.stamina / CFG.STAMINA_MAX);
    ui.setPokeCd(pokeCd);
    const yawToExit = Math.atan2(-dx, -dz);
    ui.setCompass(U.wrapAngle(yawToExit - player.yaw));
  }

  function updatePlaying(dt){
    runTime += dt;
    if (pokeCd > 0) pokeCd = Math.max(0, pokeCd - dt);
    if (player.dashCd > 0) player.dashCd = Math.max(0, player.dashCd - dt);
    if (player.shake > 0) player.shake = Math.max(0, player.shake - dt * 2.2);

    updateLookInput(dt);
    updateMovement(dt);
    updateCameraTransform(dt);
    updateAimAndView();

    forest.update(dt, time, player, view);
    updateLure(dt);

    /* reaching the exit */
    if (distToExit() < CFG.EXIT_RADIUS){
      if (exitUnlocked) win();
      else if (time - exitMsgAt > 2.5){
        exitMsgAt = time;
        ui.toast('Выход закрыт. Уничтожь ещё ' + Math.max(0, CFG.KILL_REQ - kills) + ' дер.', 'warn', 2.4);
      }
    }

    updateDanger();
    updateHud();

    const spd = Math.hypot(player.vx, player.vz);
    if (spd > 0.6 && player.dashT <= 0){
      stepTimer -= dt * spd;
      if (stepTimer <= 0){
        stepTimer = 3.4;
        sfx.play('step', { vol: 0.5 });
      }
    }
  }

  /* ============================================================
     UPDATE — OTHER STATES
     ============================================================ */
  function updateMenu(dt){
    const yaw = initialYaw + Math.sin(time * 0.11) * 0.16;
    camera.position.set(player.x, 2.25 + Math.sin(time * 0.5) * 0.03, player.z);
    camera.rotation.set(0.03 + Math.sin(time * 0.19) * 0.015, yaw, 0);
    camera.fov = CFG.FOV;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  function updateDead(dt){
    deadT += dt;
    const k = U.smooth(Math.min(1, deadT / 1.1));
    const sh = Math.max(0, 0.5 - deadT * 0.5);
    camera.position.set(
      player.x + (Math.random() - 0.5) * sh * 0.08,
      U.lerp(CFG.EYE, 0.45, k),
      player.z + (Math.random() - 0.5) * sh * 0.08
    );
    camera.rotation.set(
      U.lerp(player.pitch, 0.35, k),
      player.yaw + U.lerp(0, 0.3, k),
      U.lerp(0, 0.55, k)
    );
    camera.updateMatrixWorld();
    ui.setDanger(Math.max(0, 0.9 - deadT * 0.55));
  }

  /* ============================================================
     MAIN LOOP
     ============================================================ */
  function frame(now){
    requestAnimationFrame(frame);
    let dt = (now - lastFrame) / 1000;
    lastFrame = now;
    if (!isFinite(dt) || dt <= 0) dt = 0.016;
    dt = Math.min(dt, 0.05);

    if (!frozen){
      time += dt;

      if (state === State.PLAYING) updatePlaying(dt);
      else if (state === State.MENU) updateMenu(dt);
      else if (state === State.DEAD) updateDead(dt);

      forest.updateVisuals(dt, time);
    }
    renderer.render(scene, camera);
  }

  /* ============================================================
     BOOT
     ============================================================ */
  resetRun();
  state = State.MENU;
  ui.showScreen('menu');
  ui.setMuted(false);
  ui.setKills(0, CFG.KILL_REQ);
  updateCameraImmediate();
  lastFrame = performance.now();
  requestAnimationFrame(frame);

  /* debug / test hooks */
  window.__game = {
    get state(){ return state; },
    get player(){ return player; },
    get forest(){ return forest; },
    get kills(){ return kills; },
    get exitUnlocked(){ return exitUnlocked; },
    get lure(){ return lure; },
    get aimTree(){ return aimTree; },
    start: startRun,
    restart: restartRun,
    pause: pauseGame,
    freeze(v){
      frozen = !!v;
      lastFrame = performance.now();
    },
    resumeQuiet(){
      if (state === State.PAUSED || state === State.MENU){
        state = State.PLAYING;
        ui.showScreen(null);
        lastFrame = performance.now();
      }
    },
    die,
    win,
    poke: doPoke,
    lureNow: doLure,
    teleport(x, z){
      player.x = x;
      player.z = z;
      updateCameraImmediate();
    },
    setKills(n){
      kills = n;
      ui.setKills(kills, CFG.KILL_REQ);
      if (kills >= CFG.KILL_REQ && !exitUnlocked){
        exitUnlocked = true;
        forest.setExitUnlocked(true);
        ui.setExitUnlocked(true);
      }
    },
    unlockExit(){
      exitUnlocked = true;
      forest.setExitUnlocked(true);
      ui.setExitUnlocked(true);
    },
    lookAt(x, z){
      player.yaw = Math.atan2(-(x - player.x), -(z - player.z));
      player.pitch = 0;
      updateCameraImmediate();
    }
  };

})();
