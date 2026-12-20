'use strict';

/* World layout: a long sunny meadow path, hedge-maze walls, picnic spawn,
   checkpoint flags, an exit gate and a road behind the forest for the finale.
   Pure three.js, no assets. */

const WORLD_CFG = {
  SIZE: 160,            /* the detailed ground texture covers 160 × 160 m */
  TEX: 2048,
  BOUNDS: { cx: 0, cz: 0, hx: 38, hz: 58, r: 9 },   /* playable rounded rectangle */
  INSET: 0.55,
  PATH_HALF: 1.35,
  PATH_PTS: [
    [0, 54], [-10, 50], [-24, 44], [-28, 34], [-26, 22], [-14, 16],
    [8, 14], [24, 8], [28, -4], [24, -16], [8, -22], [-12, -24],
    [-26, -30], [-16, -36], [8, -38], [24, -42], [26, -50], [12, -54], [-1, -55]
  ],
  SPAWN: { x: 0, z: 54 },
  EXIT: { x: -1, z: -53.4, r: 2.25, gateZ: -56.0 },
  PICNIC: { x: 3.6, z: 50.8 },
  ROAD_Z: -63.5,
  ROAD_HALF: 4.2,
  WALL_H: 1.55,
  WALL_HW: 0.55
};

/* Closest point inside a rounded rectangle (returns nothing, mutates p). */
function clampToRoundedRect(p, b, inset){
  const hx = Math.max(0.1, b.hx - inset), hz = Math.max(0.1, b.hz - inset);
  const r = Math.max(0.01, Math.min(b.r, hx, hz));
  const lx = p.x - b.cx, lz = p.z - b.cz;
  const qx = U.clamp(lx, -(hx - r), hx - r);
  const qz = U.clamp(lz, -(hz - r), hz - r);
  const dx = lx - qx, dz = lz - qz;
  const d = Math.hypot(dx, dz);
  if (d <= r) return;
  const k = r / d;
  p.x = b.cx + qx + dx * k;
  p.z = b.cz + qz + dz * k;
}

/* Points along the border of a rounded rectangle, offset outward, spaced ~step metres. */
function roundedPerimeter(b, offset, step){
  const hx = b.hx + offset, hz = b.hz + offset, r = b.r + offset;
  const cx = b.cx, cz = b.cz;
  const sx = hx - r, sz = hz - r;
  const arcs = [
    [sx, sz, 0, Math.PI / 2],
    [-sx, sz, Math.PI / 2, Math.PI],
    [-sx, -sz, Math.PI, Math.PI * 1.5],
    [sx, -sz, Math.PI * 1.5, Math.PI * 2]
  ];
  const pts = [];
  for (let a = 0; a < 4; a++){
    const arc = arcs[a];
    const nA = Math.max(1, Math.round((arc[3] - arc[2]) * r / step));
    for (let i = 0; i < nA; i++){
      const ang = arc[2] + (arc[3] - arc[2]) * i / nA;
      pts.push([cx + arc[0] + Math.cos(ang) * r, cz + arc[1] + Math.sin(ang) * r]);
    }
    const next = arcs[(a + 1) % 4];
    const p0 = [cx + arc[0] + Math.cos(arc[3]) * r, cz + arc[1] + Math.sin(arc[3]) * r];
    const p1 = [cx + next[0] + Math.cos(next[2]) * r, cz + next[1] + Math.sin(next[2]) * r];
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const nL = Math.round(len / step);
    for (let i = 0; i < nL; i++){
      const k = i / nL;
      pts.push([p0[0] + (p1[0] - p0[0]) * k, p0[1] + (p1[1] - p0[1]) * k]);
    }
  }
  return pts;
}

/* ============================================================
   FX — pooled point sparkles (dust, leaves, magic)
   ============================================================ */
class FX {
  constructor(scene){
    this.max = 700;
    this.pos = new Float32Array(this.max * 3);
    this.col = new Float32Array(this.max * 3);
    this.vel = new Float32Array(this.max * 3);
    this.life = new Float32Array(this.max);
    this.maxLife = new Float32Array(this.max);
    this.grav = new Float32Array(this.max);
    this.baseCol = new Float32Array(this.max * 3);
    this.cursor = 0;
    for (let i = 0; i < this.max; i++){ this.pos[i * 3 + 1] = -999; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 500);
    const mat = new THREE.PointsMaterial({
      size: 0.42, map: U.dotTexture(), vertexColors: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    scene.add(this.points);
    this._c = new THREE.Color();
  }

  spawn(x, y, z, vx, vy, vz, color, life, grav){
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life; this.grav[i] = grav == null ? 9 : grav;
    this._c.set(color);
    this.baseCol[i * 3] = this._c.r; this.baseCol[i * 3 + 1] = this._c.g; this.baseCol[i * 3 + 2] = this._c.b;
    this.col[i * 3] = this._c.r; this.col[i * 3 + 1] = this._c.g; this.col[i * 3 + 2] = this._c.b;
  }

  /* radial burst; colors: array of hex */
  burst(x, y, z, count, colors, speed, up, life, grav){
    for (let i = 0; i < count; i++){
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.65) * speed;
      this.spawn(
        x + Math.cos(a) * 0.15, y + (Math.random() - 0.3) * 0.2, z + Math.sin(a) * 0.15,
        Math.cos(a) * sp, (up || 2) * (0.5 + Math.random() * 0.7), Math.sin(a) * sp,
        colors[(Math.random() * colors.length) | 0],
        (life || 0.6) * (0.65 + Math.random() * 0.6), grav
      );
    }
  }

  /* ring of particles on the ground */
  ring(x, z, count, radius, colors, speed, up, life){
    for (let i = 0; i < count; i++){
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const cs = Math.cos(a), sn = Math.sin(a);
      this.spawn(x + cs * radius, 0.18, z + sn * radius, cs * speed, up * (0.5 + Math.random() * 0.6), sn * speed,
        colors[(Math.random() * colors.length) | 0], (life || 0.55) * (0.7 + Math.random() * 0.5), 7);
    }
  }

  update(dt){
    const pos = this.pos, vel = this.vel, col = this.col, life = this.life, maxLife = this.maxLife, grav = this.grav, base = this.baseCol;
    for (let i = 0; i < this.max; i++){
      if (life[i] <= 0) continue;
      life[i] -= dt;
      const i3 = i * 3;
      if (life[i] <= 0){
        pos[i3 + 1] = -999;
        col[i3] = col[i3 + 1] = col[i3 + 2] = 0;
        continue;
      }
      vel[i3 + 1] -= grav[i] * dt;
      pos[i3] += vel[i3] * dt;
      pos[i3 + 1] += vel[i3 + 1] * dt;
      pos[i3 + 2] += vel[i3 + 2] * dt;
      if (pos[i3 + 1] < 0.03){ pos[i3 + 1] = 0.03; vel[i3 + 1] *= -0.35; vel[i3] *= 0.7; vel[i3 + 2] *= 0.7; }
      const k = life[i] / maxLife[i];
      const f = k > 0.7 ? 1 : k / 0.7;
      col[i3] = base[i3] * f; col[i3 + 1] = base[i3 + 1] * f; col[i3 + 2] = base[i3 + 2] * f;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

/* ============================================================
   Checkpoint flag
   ============================================================ */
class Checkpoint {
  constructor(world, x, z, yaw, index, rx, rz){
    this.world = world;
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.index = index;
    this.rx = rx == null ? x : rx;
    this.rz = rz == null ? z : rz;
    this.r = 3.9;
    this.active = false;

    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    world.scene.add(g);
    this.group = g;

    const poleMat = new THREE.MeshToonMaterial({ color: 0xf3ead2, gradientMap: U.toonRamp() });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.9, 8), poleMat);
    pole.position.y = 1.45;
    pole.castShadow = true;
    g.add(pole);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshToonMaterial({ color: 0xffd23f, gradientMap: U.toonRamp() }));
    knob.position.y = 2.94;
    knob.castShadow = true;
    g.add(knob);

    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(1.5, 0.42);
    shape.lineTo(0, 0.86);
    shape.closePath();
    this.flagMat = new THREE.MeshToonMaterial({ color: 0x8fd6ff, gradientMap: U.toonRamp(), side: THREE.DoubleSide });
    this.flag = new THREE.Mesh(new THREE.ShapeGeometry(shape), this.flagMat);
    this.flag.position.set(0.04, 2.02, 0);
    this.flag.castShadow = true;
    g.add(this.flag);

    /* little sign with the checkpoint number */
    const tex = U.canvasTex(256, 128, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#ffe7b0';
      c.strokeStyle = '#6b3f1d';
      c.lineWidth = 10;
      c.beginPath();
      c.roundRect ? c.roundRect(8, 8, w - 16, h - 16, 18) : c.rect(8, 8, w - 16, h - 16);
      c.fill();
      c.stroke();
      c.fillStyle = '#6b3f1d';
      c.font = '700 52px "Balsamiq Sans", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('ЧЕКПОИНТ', w / 2, h / 2 + 2);
    });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide }));
    board.position.set(0.1, 1.05, 0.02);
    board.rotation.y = 0.55;
    g.add(board);

    this.ringMat = new THREE.MeshBasicMaterial({ color: 0x9ad8ff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.72, 40), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.06;
    this.ring.renderOrder = 4;
    g.add(this.ring);

    this.pulse = 0;
  }

  reset(){
    this.active = false;
    this.flagMat.color.set(0x8fd6ff);
    this.ringMat.color.set(0x9ad8ff);
    this.ringMat.opacity = 0.55;
    this.pulse = 0;
  }

  activate(){
    if (this.active) return false;
    this.active = true;
    this.flagMat.color.set(0x62d36a);
    this.ringMat.color.set(0xffd23f);
    this.pulse = 1;
    return true;
  }

  update(dt, time){
    this.flag.rotation.y = Math.sin(time * 3.2 + this.index) * 0.28;
    this.flag.scale.y = 0.96 + Math.sin(time * 4.1 + this.index * 1.7) * 0.04;
    if (this.pulse > 0) this.pulse = Math.max(0, this.pulse - dt * 1.4);
    const base = this.active ? 0.75 + Math.sin(time * 3.5) * 0.12 : 0.42 + Math.sin(time * 1.6 + this.index) * 0.1;
    this.ringMat.opacity = Math.min(1, base + this.pulse * 0.5);
    const s = 1 + this.pulse * 0.25 + (this.active ? Math.sin(time * 2.2) * 0.02 : 0);
    this.ring.scale.set(s, s, s);
  }
}

/* ============================================================
   WORLD
   ============================================================ */
class World {
  constructor(scene, renderer){
    this.scene = scene;
    this.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.bounds = WORLD_CFG.BOUNDS;
    this.spawn = { x: WORLD_CFG.SPAWN.x, z: WORLD_CFG.SPAWN.z };
    this.exit = { x: WORLD_CFG.EXIT.x, z: WORLD_CFG.EXIT.z, r: WORLD_CFG.EXIT.r, gateZ: WORLD_CFG.EXIT.gateZ };
    this.picnic = { x: WORLD_CFG.PICNIC.x, z: WORLD_CFG.PICNIC.z };
    this.roadZ = WORLD_CFG.ROAD_Z;
    this.roadHalf = WORLD_CFG.ROAD_HALF;
    this.menuHero = { x: this.spawn.x - 0.9, z: this.spawn.z + 0.5 };
    this.walls = [];
    this.checkpoints = [];
    this.sunDir = new THREE.Vector3(0.45, 0.82, 0.38).normalize();

    this._buildPath();
    this._buildLights();
    this._buildGround();
    this._buildRoad();
    this._buildFence();
    this._buildBorderForest();
    this._buildWalls();
    this._buildGate();
    this._buildSignposts();
    this._buildPicnic();
    this._buildCheckpoints();
    this._buildAmbient();
    this.fx = new FX(scene);
  }

  /* ---------------- path ---------------- */
  _buildPath(){
    const raw = U.sampleCurve(WORLD_CFG.PATH_PTS, 16);
    const cum = [0];
    for (let i = 1; i < raw.length; i++){
      cum.push(cum[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z));
    }
    const total = cum[cum.length - 1];
    const step = 0.5;
    const n = Math.floor(total / step) + 1;
    const samples = [];
    let j = 0;
    for (let i = 0; i < n; i++){
      const s = Math.min(total, i * step);
      while (j < cum.length - 2 && cum[j + 1] < s) j++;
      const k = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
      samples.push({
        x: U.lerp(raw[j].x, raw[j + 1].x, k),
        z: U.lerp(raw[j].z, raw[j + 1].z, k),
        s, tx: 0, tz: -1, nx: 1, nz: 0
      });
    }
    for (let i = 0; i < samples.length; i++){
      const a = samples[Math.max(0, i - 1)], b = samples[Math.min(samples.length - 1, i + 1)];
      let tx = b.x - a.x, tz = b.z - a.z;
      const l = Math.hypot(tx, tz) || 1;
      tx /= l; tz /= l;
      samples[i].tx = tx; samples[i].tz = tz;
      samples[i].nx = -tz; samples[i].nz = tx;
    }
    this.samples = samples;
    this.pathLen = total;
    this.pathStep = step;
  }

  atS(s){
    const f = U.clamp(s / this.pathStep, 2, this.samples.length - 3);
    const i = Math.floor(f), k = f - i;
    const a = this.samples[i], b = this.samples[i + 1];
    const tx = U.lerp(a.tx, b.tx, k), tz = U.lerp(a.tz, b.tz, k);
    const l = Math.hypot(tx, tz) || 1;
    return {
      x: U.lerp(a.x, b.x, k), z: U.lerp(a.z, b.z, k),
      tx: tx / l, tz: tz / l, nx: -tz / l, nz: tx / l, s: s
    };
  }

  at(u){
    const p = this.atS(U.clamp(u, 0, 1) * this.pathLen);
    p.yaw = Math.atan2(-p.tx, -p.tz);
    return p;
  }

  nearest(x, z){
    let best = 1e9, bi = 0;
    const s = this.samples;
    for (let i = 0; i < s.length; i++){
      const dx = x - s[i].x, dz = z - s[i].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < best){ best = d2; bi = i; }
    }
    const p = s[bi];
    return { dist: Math.sqrt(best), s: p.s, u: p.s / this.pathLen, idx: bi, x: p.x, z: p.z };
  }

  clampPoint(p, inset){
    clampToRoundedRect(p, this.bounds, inset == null ? WORLD_CFG.INSET : inset);
    return p;
  }

  /* ---------------- lights ---------------- */
  _buildLights(){
    const hemi = new THREE.HemisphereLight(0xd9f1ff, 0x86c866, 1.05);
    this.scene.add(hemi);
    const amb = new THREE.AmbientLight(0xffffff, 0.28);
    this.scene.add(amb);
    const sun = new THREE.DirectionalLight(0xfff2d2, 2.35);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -27; sc.right = 27; sc.top = 27; sc.bottom = -27; sc.near = 5; sc.far = 120;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = 2.5;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;
    this.hemi = hemi;
    this.scene.fog = new THREE.Fog(0xcdeeff, 58, 150);
    this.scene.background = new THREE.Color(0xa8def7);
  }

  updateSun(fx, fz){
    const d = this.sunDir;
    this.sun.position.set(fx + d.x * 55, d.y * 55, fz + d.z * 55);
    this.sun.target.position.set(fx, 0, fz);
    this.sun.target.updateMatrixWorld();
  }

  /* ---------------- ground ---------------- */
  _buildGround(){
    const S = WORLD_CFG.SIZE, N = WORLD_CFG.TEX, k = N / S, half = S / 2;
    const rnd = U.rng(0x5eed01);
    const samples = this.samples;
    const EX = WORLD_CFG.EXIT, SP = WORLD_CFG.SPAWN, PC = WORLD_CFG.PICNIC;

    const tex = U.canvasTex(N, N, (g) => {
      g.fillStyle = '#8bd25d';
      g.fillRect(0, 0, N, N);

      const greens = ['#95da67', '#82cd55', '#9fe172', '#7cc850', '#a6e478', '#8fd960', '#a9e37a'];
      for (let i = 0; i < 320; i++){
        const x = rnd() * N, y = rnd() * N, r = (1.2 + rnd() * 5.5) * k;
        g.globalAlpha = 0.32 + rnd() * 0.34;
        g.fillStyle = greens[(rnd() * greens.length) | 0];
        g.beginPath();
        g.ellipse(x, y, r, r * (0.55 + rnd() * 0.5), rnd() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;

      g.lineCap = 'round';
      for (let i = 0; i < 6200; i++){
        const x = rnd() * N, y = rnd() * N, l = 3 + rnd() * 5;
        g.strokeStyle = rnd() < 0.5 ? 'rgba(104,186,66,0.40)' : 'rgba(196,242,144,0.38)';
        g.lineWidth = 1 + rnd();
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (rnd() - 0.5) * 4, y - l);
        g.stroke();
      }

      for (let i = 0; i < 1200; i++){
        g.fillStyle = 'rgba(96,176,62,0.28)';
        g.beginPath();
        g.arc(rnd() * N, rnd() * N, 1 + rnd() * 2.2, 0, 7);
        g.fill();
      }

      const fcols = ['#ffffff', '#fff27a', '#ffc0d9', '#ff9ec4', '#c9b6ff', '#fff9c4', '#9fd8ff', '#ffd0a8'];
      for (let i = 0; i < 720; i++){
        const x = rnd() * N, y = rnd() * N;
        const c = fcols[(rnd() * fcols.length) | 0];
        if (rnd() < 0.42){
          g.globalAlpha = 0.8;
          g.fillStyle = c;
          g.beginPath();
          g.arc(x, y, 1.3 + rnd() * 2.2, 0, 7);
          g.fill();
        } else {
          const R = 3.0 + rnd() * 3.6;
          g.globalAlpha = 0.95;
          g.fillStyle = c;
          const rot = rnd() * 6.28;
          for (let p = 0; p < 5; p++){
            const a = rot + p * 1.2566;
            g.beginPath();
            g.arc(x + Math.cos(a) * R * 0.62, y + Math.sin(a) * R * 0.62, R * 0.5, 0, 7);
            g.fill();
          }
          g.fillStyle = (c === '#fff27a' || c === '#fff9c4') ? '#ffb03a' : '#ffd83d';
          g.beginPath();
          g.arc(x, y, R * 0.44, 0, 7);
          g.fill();
        }
      }
      g.globalAlpha = 1;

      const trace = () => {
        g.beginPath();
        for (let i = 0; i < samples.length; i++){
          const X = (samples[i].x + half) * k, Y = (samples[i].z + half) * k;
          if (i === 0) g.moveTo(X, Y); else g.lineTo(X, Y);
        }
      };
      const plaza = (wx, wz, R, col) => {
        g.fillStyle = col;
        g.beginPath();
        g.arc((wx + half) * k, (wz + half) * k, R * k, 0, Math.PI * 2);
        g.fill();
      };
      const BC = '#d5ae6e', MC = '#f2dfb2', HC = '#f9edcd';
      plaza(SP.x, SP.z, 3.4, BC); plaza(SP.x, SP.z, 2.95, MC);
      plaza(PC.x, PC.z, 2.6, '#c9a96d'); plaza(PC.x, PC.z, 2.2, '#e5d3a4');
      plaza(EX.x, EX.z, 3.45, BC); plaza(EX.x, EX.z, 3.0, MC);
      g.lineJoin = 'round';
      g.lineCap = 'round';
      trace(); g.strokeStyle = BC; g.lineWidth = (2 * WORLD_CFG.PATH_HALF + 0.55) * k; g.stroke();
      trace(); g.strokeStyle = MC; g.lineWidth = (2 * WORLD_CFG.PATH_HALF) * k; g.stroke();
      trace(); g.strokeStyle = HC; g.globalAlpha = 0.8; g.lineWidth = (2 * 0.75) * k; g.stroke();
      g.globalAlpha = 1;

      plaza(SP.x, SP.z, 1.9, HC);
      plaza(EX.x, EX.z, 2.1, HC);

      for (let i = 0; i < samples.length; i++){
        const p = samples[i];
        if (rnd() < 0.62){
          const off = (rnd() * 2 - 1) * 1.08;
          const x = (p.x + p.nx * off + half) * k, y = (p.z + p.nz * off + half) * k;
          g.fillStyle = rnd() < 0.5 ? '#cfb48c' : '#e3cda6';
          g.globalAlpha = 0.85;
          g.beginPath();
          g.ellipse(x, y, 1.6 + rnd() * 2.6, 1.2 + rnd() * 1.9, rnd() * 3, 0, 7);
          g.fill();
        }
        if (rnd() < 0.55){
          const side = rnd() < 0.5 ? -1 : 1;
          const off = side * (WORLD_CFG.PATH_HALF + 0.05 + rnd() * 0.3);
          const x = (p.x + p.nx * off + half) * k, y = (p.z + p.nz * off + half) * k;
          g.strokeStyle = 'rgba(92,172,58,0.8)';
          g.lineWidth = 2;
          for (let b = 0; b < 3; b++){
            g.beginPath();
            g.moveTo(x + b * 2, y);
            g.lineTo(x + (rnd() - 0.5) * 10, y - 6 - rnd() * 7);
            g.stroke();
          }
        }
        if (rnd() < 0.22){
          const side = rnd() < 0.5 ? -1 : 1;
          const off = side * (WORLD_CFG.PATH_HALF + 0.25 + rnd() * 0.5);
          const x = (p.x + p.nx * off + half) * k, y = (p.z + p.nz * off + half) * k;
          const c = fcols[(rnd() * fcols.length) | 0];
          const R = 3.4 + rnd() * 2.4;
          g.fillStyle = c;
          g.globalAlpha = 0.98;
          for (let q = 0; q < 5; q++){
            const a = q * 1.2566 + rnd();
            g.beginPath();
            g.arc(x + Math.cos(a) * R * 0.6, y + Math.sin(a) * R * 0.6, R * 0.5, 0, 7);
            g.fill();
          }
          g.fillStyle = '#ffb03a';
          g.beginPath();
          g.arc(x, y, R * 0.45, 0, 7);
          g.fill();
          g.globalAlpha = 1;
        }
      }
    }, { aniso: this.aniso });
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(S, S), new THREE.MeshLambertMaterial({ map: tex }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const outer = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshLambertMaterial({ color: 0x86d058 }));
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.05;
    this.scene.add(outer);
  }

  /* ---------------- road behind the gate (finale) ---------------- */
  _buildRoad(){
    const z = this.roadZ, half = this.roadHalf;
    const tex = U.canvasTex(2048, 128, (g, w, h) => {
      g.fillStyle = '#4a4f57';
      g.fillRect(0, 0, w, h);
      const rnd = U.rng(0x0ad5);
      for (let i = 0; i < 1800; i++){
        g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
        g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 2);
      }
      /* tyre tracks */
      g.fillStyle = 'rgba(0,0,0,0.08)';
      g.fillRect(0, 30, w, 12);
      g.fillRect(0, 86, w, 12);
      /* edge lines */
      g.fillStyle = '#f6f1dc';
      g.fillRect(0, 7, w, 5);
      g.fillRect(0, h - 12, w, 5);
      /* centre dashes */
      for (let x = 10; x < w; x += 86){
        g.fillRect(x, h / 2 - 3, 44, 6);
      }
    }, { aniso: this.aniso });
    tex.wrapS = THREE.RepeatWrapping;

    const road = new THREE.Mesh(new THREE.PlaneGeometry(200, half * 2), new THREE.MeshLambertMaterial({ map: tex }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.02, z);
    road.receiveShadow = true;
    this.scene.add(road);

    /* near-side curb */
    const curbMat = new THREE.MeshLambertMaterial({ color: 0xd9d4c4 });
    const curb = new THREE.Mesh(new THREE.BoxGeometry(200, 0.22, 0.5), curbMat);
    curb.position.set(0, 0.11, z + half + 0.25);
    curb.receiveShadow = true;
    this.scene.add(curb);
    const curbFar = curb.clone();
    curbFar.position.z = z - half - 0.25;
    this.scene.add(curbFar);

    /* warning sign by the gate */
    const signTex = U.canvasTex(256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.beginPath();
      g.moveTo(w / 2, 18); g.lineTo(w - 18, h - 26); g.lineTo(18, h - 26); g.closePath();
      g.fillStyle = '#ffe066'; g.fill();
      g.lineWidth = 12; g.strokeStyle = '#3b2a1e'; g.lineJoin = 'round'; g.stroke();
      g.fillStyle = '#3b2a1e';
      g.font = '700 128px "Balsamiq Sans", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('!', w / 2, h * 0.66);
    });
    const sign = new THREE.Group();
    sign.position.set(this.exit.x + 6.2, 0, this.roadZ + this.roadHalf + 1.6);
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.0, 8), new THREE.MeshLambertMaterial({ color: 0x9aa0a8 }));
    sp.position.y = 1.0;
    sp.castShadow = true;
    sign.add(sp);
    const sb = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: signTex, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide }));
    sb.position.y = 2.25;
    sb.rotation.y = 0.35;
    sign.add(sb);
    this.scene.add(sign);
  }

  /* ---------------- picket fence ---------------- */
  _buildFence(){
    const b = this.bounds;
    const pts = roundedPerimeter(b, 0, 0.62);
    const EX = WORLD_CFG.EXIT;
    const items = [];
    for (let i = 0; i < pts.length; i++){
      const p = pts[i];
      if (p[1] < EX.gateZ + 1.1 && Math.abs(p[0] - EX.x) < 2.35) continue;
      const a = pts[(i + 1) % pts.length], c = pts[(i - 1 + pts.length) % pts.length];
      const tx = a[0] - c[0], tz = a[1] - c[1];
      items.push({ x: p[0], z: p[1], ry: Math.atan2(-tz, tx) });
    }
    const plank = new THREE.BoxGeometry(0.17, 0.95, 0.055);
    const tip = new THREE.ConeGeometry(0.12, 0.2, 4);
    tip.rotateY(Math.PI / 4);
    tip.translate(0, 0.57, 0);
    const geo = U.mergeGeos([plank, tip]);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const inst = new THREE.InstancedMesh(geo, mat, items.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    const colors = [0xfff8e8, 0xffe3ec, 0xe6f4ff, 0xfff4c9].map((c) => new THREE.Color(c));
    const dummy = new THREE.Object3D();
    for (let i = 0; i < items.length; i++){
      const it = items[i];
      dummy.position.set(it.x, 0.62, it.z);
      dummy.rotation.set(0, it.ry, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, colors[(i >> 1) % colors.length]);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.scene.add(inst);

    const posts = pts.filter((p, i) => i % 8 === 0 && !(p[1] < EX.gateZ + 1.1 && Math.abs(p[0] - EX.x) < 2.6));
    const pg = new THREE.BoxGeometry(0.22, 1.32, 0.22);
    const pm = new THREE.MeshLambertMaterial({ color: 0xc98f5a });
    const pinst = new THREE.InstancedMesh(pg, pm, posts.length);
    pinst.castShadow = true;
    const knob = new THREE.SphereGeometry(0.17, 10, 8);
    const kinst = new THREE.InstancedMesh(knob, new THREE.MeshLambertMaterial({ color: 0xffd056 }), posts.length);
    kinst.castShadow = true;
    for (let i = 0; i < posts.length; i++){
      dummy.position.set(posts[i][0], 0.68, posts[i][1]);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      pinst.setMatrixAt(i, dummy.matrix);
      dummy.position.y = 1.42;
      dummy.updateMatrix();
      kinst.setMatrixAt(i, dummy.matrix);
    }
    pinst.instanceMatrix.needsUpdate = true;
    kinst.instanceMatrix.needsUpdate = true;
    this.scene.add(pinst, kinst);
  }

  /* ---------------- friendly forest outside the fence ---------------- */
  _buildBorderForest(){
    const b = this.bounds, EX = WORLD_CFG.EXIT;
    const rnd = U.rng(0xf0e57);
    const skipGate = (x, z) => {
      if (z < EX.gateZ + 1.5 && Math.abs(x - EX.x) < 21.5) return true;
      if (Math.abs(z - this.roadZ) < 9.5) return true;
      /* open view corridor for the main-menu camera on the near side of the spawn clearing */
      if (z > b.cz + b.hz - 6 && Math.abs(x - (WORLD_CFG.SPAWN.x + 3.5)) < 11) return true;
      return false;
    };

    const blob = (x, y, z, r, sy) => {
      const g = new THREE.IcosahedronGeometry(r, 1);
      g.scale(1, sy == null ? 0.88 : sy, 1);
      g.translate(x, y, z);
      return g;
    };
    const canopyGeo = U.mergeGeos([
      blob(0, 0, 0, 1.32, 0.9),
      blob(0.86, -0.2, 0.22, 0.92, 0.84),
      blob(-0.78, -0.14, -0.26, 0.86, 0.86),
      blob(0.08, 0.52, -0.1, 0.82, 0.86)
    ]);
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 3.2, 7);
    trunkGeo.translate(0, 1.6, 0);

    const trunkMat = new THREE.MeshLambertMaterial({ color: 0xa9744a });
    const canopyMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const palette = [0x58b84a, 0x6fcc52, 0x8bd95f, 0x4fae5a, 0x73c95e, 0xf59fc6, 0xffc2d6, 0xffd86b, 0x62c0a0, 0x9adf62, 0xffb37a];

    const trees = [];
    const rings = [
      { off: 1.7, step: 2.5, jitter: 0.9, minS: 0.82, maxS: 1.12 },
      { off: 5.0, step: 2.8, jitter: 1.6, minS: 1.05, maxS: 1.42 },
      { off: 9.2, step: 3.1, jitter: 2.2, minS: 1.25, maxS: 1.7 }
    ];
    for (const ring of rings){
      const pts = roundedPerimeter(b, ring.off, ring.step);
      for (const p of pts){
        if (rnd() < 0.12) continue;
        const x = p[0] + (rnd() - 0.5) * ring.jitter, z = p[1] + (rnd() - 0.5) * ring.jitter;
        if (skipGate(x, z)) continue;
        trees.push({ x, z, s: ring.minS + rnd() * (ring.maxS - ring.minS), rot: rnd() * 6.28, col: palette[(rnd() * palette.length) | 0] });
      }
    }
    /* framing trees along the far side of the road */
    for (let i = 0; i < 16; i++){
      const x = -78 + i * 10.4 + (rnd() - 0.5) * 3;
      const z = this.roadZ - 9.5 - rnd() * 5;
      trees.push({ x, z, s: 1.25 + rnd() * 0.55, rot: rnd() * 6.28, col: palette[(rnd() * palette.length) | 0] });
    }
    /* a couple of big blossom trees by the gate */
    trees.push({ x: EX.x - 25.5, z: -57.5, s: 1.55, rot: 0.6, col: 0xf59fc6 });
    trees.push({ x: EX.x + 17.5, z: -57.2, s: 1.6, rot: 2.1, col: 0x6fcc52 });

    const tinst = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
    const cinst = new THREE.InstancedMesh(canopyGeo, canopyMat, trees.length);
    tinst.castShadow = cinst.castShadow = true;
    tinst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    for (let i = 0; i < trees.length; i++){
      const t = trees[i];
      dummy.position.set(t.x, 0, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(t.s, t.s, t.s);
      dummy.updateMatrix();
      tinst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(t.x, 3.05 * t.s + 1.05 * t.s, t.z);
      dummy.scale.set(t.s, t.s, t.s);
      dummy.updateMatrix();
      cinst.setMatrixAt(i, dummy.matrix);
      cinst.setColorAt(i, col.set(t.col));
    }
    tinst.instanceMatrix.needsUpdate = true;
    cinst.instanceMatrix.needsUpdate = true;
    if (cinst.instanceColor) cinst.instanceColor.needsUpdate = true;
    this.scene.add(tinst, cinst);

    const bushPts = roundedPerimeter(b, 1.05, 1.9).filter((p, i) => i % 2 === 0 || rnd() < 0.35);
    const bushes = [];
    for (const p of bushPts){
      const x = p[0] + (rnd() - 0.5) * 0.5, z = p[1] + (rnd() - 0.5) * 0.5;
      if (skipGate(x, z)) continue;
      bushes.push({ x, z, s: 0.55 + rnd() * 0.45, sy: 0.75 + rnd() * 0.25, col: [0x4fae5a, 0x62bd55, 0x7ccb5e, 0x3f9e57, 0xf7a8cd, 0xffd86b][(rnd() * 6) | 0] });
    }
    const bgeo = new THREE.IcosahedronGeometry(1, 1);
    const binst = new THREE.InstancedMesh(bgeo, canopyMat.clone(), bushes.length);
    binst.castShadow = true;
    for (let i = 0; i < bushes.length; i++){
      const t = bushes[i];
      dummy.position.set(t.x, t.s * t.sy * 0.62, t.z);
      dummy.rotation.set(0, i * 1.7, 0);
      dummy.scale.set(t.s, t.s * t.sy, t.s);
      dummy.updateMatrix();
      binst.setMatrixAt(i, dummy.matrix);
      binst.setColorAt(i, col.set(t.col));
    }
    binst.instanceMatrix.needsUpdate = true;
    if (binst.instanceColor) binst.instanceColor.needsUpdate = true;
    this.scene.add(binst);
  }

  /* ---------------- hedge maze walls ---------------- */
  _buildWalls(){
    const add = (x1, z1, x2, z2) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.25) return;
      /* never let a hedge clip the walkable path: inner bends of the labyrinth may fold inwards */
      const samples = Math.max(2, Math.ceil(len / 0.8));
      for (let i = 0; i <= samples; i++){
        const t = i / samples;
        if (this.nearest(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t).dist < 1.75) return;
      }
      this.walls.push({ x1, z1, x2, z2, hw: WORLD_CFG.WALL_HW });
    };
    const step = 2.8;
    const runs = [
      [0.045, 0.135, 5.1], [0.165, 0.265, 5.3], [0.300, 0.400, 5.0],
      [0.435, 0.535, 5.3], [0.565, 0.665, 5.0], [0.700, 0.800, 5.3],
      [0.830, 0.930, 4.9]
    ];
    for (const run of runs){
      const s0 = run[0] * this.pathLen, s1 = run[1] * this.pathLen, off = run[2];
      for (const side of [-1, 1]){
        let prev = null;
        for (let s = s0; s <= s1; s += step){
          const p = this.atS(s);
          const x = p.x + p.nx * off * side;
          const z = p.z + p.nz * off * side;
          if (prev){
            const gap = (s + (side > 0 ? 8.5 : 0)) % 19.5;
            if (gap > 3.6) add(prev.x, prev.z, x, z);
          }
          prev = { x, z };
        }
      }
    }
    /* cross walls with a doorway on the path */
    const crossUs = [0.112, 0.232, 0.362, 0.492, 0.622, 0.752, 0.882];
    for (const u of crossUs){
      const p = this.at(u);
      for (const side of [-1, 1]){
        const x1 = p.x + p.nx * 2.9 * side, z1 = p.z + p.nz * 2.9 * side;
        const x2 = p.x + p.nx * 10.8 * side, z2 = p.z + p.nz * 10.8 * side;
        add(x1, z1, x2, z2);
      }
    }
    /* a few stub walls that make the meadow feel like a proper labyrinth */
    const stubs = [
      [0.09, -8.2, -1.4], [0.20, 8.0, 1.6], [0.31, -8.6, 1.3], [0.41, 8.4, -1.5],
      [0.53, -8.2, 1.4], [0.64, 8.2, 1.5], [0.75, -8.4, -1.3], [0.86, 8.4, 1.4]
    ];
    for (const st of stubs){
      const p = this.at(st[0]);
      const x1 = p.x + p.nx * st[1], z1 = p.z + p.nz * st[1];
      const x2 = x1 + p.tx * st[2], z2 = z1 + p.tz * st[2];
      add(x1, z1, x2, z2);
    }
    this._renderWalls();
  }

  _renderWalls(){
    const n = this.walls.length;
    if (!n) return;
    const H = WORLD_CFG.WALL_H;
    const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
    const bodyMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: U.toonRamp() });
    const inst = new THREE.InstancedMesh(bodyGeo, bodyMat, n);
    inst.castShadow = true;
    inst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const greens = [0x4fae52, 0x5bbd57, 0x46a34d, 0x63c45d, 0x3f9a4a];
    const bumps = [];
    for (let i = 0; i < n; i++){
      const w = this.walls[i];
      const dx = w.x2 - w.x1, dz = w.z2 - w.z1;
      const len = Math.hypot(dx, dz);
      const cx = (w.x1 + w.x2) / 2, cz = (w.z1 + w.z2) / 2;
      dummy.position.set(cx, H / 2, cz);
      dummy.rotation.set(0, Math.atan2(-dz, dx), 0);
      dummy.scale.set(len + 0.3, H, w.hw * 2);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, col.set(greens[i % greens.length]));
      for (let s = 0.5; s < len; s += 1.35){
        const t = s / len;
        bumps.push({ x: w.x1 + dx * t, z: w.z1 + dz * t, y: H - 0.08, s: 0.52 + ((i * 7 + s) % 3) * 0.04 });
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.scene.add(inst);

    const bumpGeo = new THREE.IcosahedronGeometry(1, 0);
    const bumpMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: U.toonRamp() });
    const binst = new THREE.InstancedMesh(bumpGeo, bumpMat, bumps.length);
    binst.castShadow = true;
    for (let i = 0; i < bumps.length; i++){
      const b = bumps[i];
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, i * 1.3, 0);
      dummy.scale.set(b.s, b.s * 0.55, b.s);
      dummy.updateMatrix();
      binst.setMatrixAt(i, dummy.matrix);
      binst.setColorAt(i, col.set(greens[(i + 2) % greens.length]));
    }
    binst.instanceMatrix.needsUpdate = true;
    if (binst.instanceColor) binst.instanceColor.needsUpdate = true;
    this.scene.add(binst);
  }

  wallDist(x, z){
    let best = 1e9;
    for (let i = 0; i < this.walls.length; i++){
      const w = this.walls[i];
      const vx = w.x2 - w.x1, vz = w.z2 - w.z1;
      const l2 = vx * vx + vz * vz || 1;
      const t = U.clamp(((x - w.x1) * vx + (z - w.z1) * vz) / l2, 0, 1);
      const d = Math.hypot(x - (w.x1 + vx * t), z - (w.z1 + vz * t));
      if (d < best) best = d;
    }
    return best;
  }

  wallHit(x, z, pad){
    return this.wallDist(x, z) < WORLD_CFG.WALL_HW + (pad || 0);
  }

  resolveWalls(p, radius){
    const rr = WORLD_CFG.WALL_HW + radius;
    for (let i = 0; i < this.walls.length; i++){
      const w = this.walls[i];
      const vx = w.x2 - w.x1, vz = w.z2 - w.z1;
      const l2 = vx * vx + vz * vz || 1;
      const t = U.clamp(((p.x - w.x1) * vx + (p.z - w.z1) * vz) / l2, 0, 1);
      const cx = w.x1 + vx * t, cz = w.z1 + vz * t;
      let dx = p.x - cx, dz = p.z - cz;
      const d = Math.hypot(dx, dz);
      if (d < rr){
        if (d < 1e-4){
          dx = -vz / Math.sqrt(l2);
          dz = vx / Math.sqrt(l2);
          p.x += dx * rr;
          p.z += dz * rr;
        } else {
          const push = (rr - d) / d;
          p.x += dx * push;
          p.z += dz * push;
        }
      }
    }
  }

  segmentBlocked(ax, az, bx, bz){
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(2, Math.ceil(len / 0.45));
    for (let i = 1; i < n; i++){
      const t = i / n;
      if (this.wallHit(ax + (bx - ax) * t, az + (bz - az) * t, 0.05)) return true;
    }
    return false;
  }

  isFreeForTree(x, z, r){
    const b = this.bounds;
    if (x < b.cx - b.hx + 3 || x > b.cx + b.hx - 3) return false;
    if (z < b.cz - b.hz + 3 || z > b.cz + b.hz - 3) return false;
    if (this.wallDist(x, z) < WORLD_CFG.WALL_HW + r + 0.35) return false;
    if (this.nearest(x, z).dist < 2.3) return false;
    if (Math.hypot(x - this.spawn.x, z - this.spawn.z) < 7.5) return false;
    if (Math.hypot(x - this.exit.x, z - this.exit.z) < 5.5) return false;
    if (Math.hypot(x - this.picnic.x, z - this.picnic.z) < 5.5) return false;
    for (const cp of this.checkpoints){
      if (Math.hypot(x - cp.x, z - cp.z) < r + 2.6) return false;
    }
    return true;
  }

  /* ---------------- exit gate, rainbow, trigger mat ---------------- */
  _buildGate(){
    const EX = this.exit;
    const gx = EX.x, gz = EX.gateZ;
    const gate = new THREE.Group();
    gate.position.set(gx, 0, gz);
    this.scene.add(gate);
    const wood = new THREE.MeshToonMaterial({ color: 0xd39a5c, gradientMap: U.toonRamp() });
    const woodDark = new THREE.MeshToonMaterial({ color: 0xb47b45, gradientMap: U.toonRamp() });
    const gold = new THREE.MeshToonMaterial({ color: 0xffd23f, gradientMap: U.toonRamp() });

    for (const sx of [-2.35, 2.35]){
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 4.6, 10), wood);
      pillar.position.set(sx, 2.3, 0);
      pillar.castShadow = true;
      gate.add(pillar);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.4, 10), woodDark);
      base.position.set(sx, 0.2, 0);
      base.castShadow = true;
      gate.add(base);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 12), gold);
      ball.position.set(sx, 4.95, 0);
      ball.castShadow = true;
      gate.add(ball);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.08, 8, 22), woodDark);
      ring.position.set(sx, 4.25, 0);
      ring.rotation.x = Math.PI / 2;
      gate.add(ring);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.42, 0.5), woodDark);
    beam.position.set(0, 4.55, 0);
    beam.castShadow = true;
    gate.add(beam);

    const signTex = U.canvasTex(512, 160, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const r = 34;
      g.beginPath();
      g.moveTo(r, 8); g.lineTo(w - r, 8); g.quadraticCurveTo(w - 8, 8, w - 8, 8 + r);
      g.lineTo(w - 8, h - 8 - r); g.quadraticCurveTo(w - 8, h - 8, w - r, h - 8);
      g.lineTo(r, h - 8); g.quadraticCurveTo(8, h - 8, 8, h - 8 - r);
      g.lineTo(8, 8 + r); g.quadraticCurveTo(8, 8, r, 8);
      g.closePath();
      g.fillStyle = '#ff7a59'; g.fill();
      g.lineWidth = 10; g.strokeStyle = '#5a3418'; g.stroke();
      g.font = '700 92px "Balsamiq Sans", "Comic Sans MS", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 14; g.strokeStyle = '#5a3418';
      g.strokeText('ВЫХОД', w / 2, h / 2 + 6);
      g.fillStyle = '#fff6d8';
      g.fillText('ВЫХОД', w / 2, h / 2 + 6);
    }, { aniso: this.aniso });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.38), new THREE.MeshBasicMaterial({ map: signTex, transparent: true, alphaTest: 0.2 }));
    sign.position.set(0, 5.55, 0.25);
    sign.rotation.x = -0.42;
    gate.add(sign);

    this.balloons = [];
    const bcols = [0xff6b6b, 0xffd23f, 0x6bcb77, 0x5aa9ff, 0xff9ec4];
    const anchor = [[-2.35, 4.9, 0], [2.35, 4.9, 0], [-2.0, 4.3, 0], [2.0, 4.3, 0], [0, 4.9, 0]];
    for (let i = 0; i < 5; i++){
      const bg = new THREE.Group();
      const ax = anchor[i][0], ay = anchor[i][1], az = anchor[i][2];
      const len = 1.5 + (i % 3) * 0.35;
      const str = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, len, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      str.position.y = len / 2;
      bg.add(str);
      const bm = new THREE.Mesh(new THREE.SphereGeometry(0.44, 14, 12), new THREE.MeshLambertMaterial({ color: bcols[i] }));
      bm.scale.set(1, 1.16, 1);
      bm.position.y = len + 0.44;
      bm.castShadow = true;
      bg.add(bm);
      const knot = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.14, 6), new THREE.MeshLambertMaterial({ color: bcols[i] }));
      knot.position.y = len + 0.02;
      knot.rotation.x = Math.PI;
      bg.add(knot);
      bg.position.set(ax, ay, az);
      bg.userData = { phase: i * 1.37, baseX: ax, baseY: ay };
      gate.add(bg);
      this.balloons.push(bg);
    }

    const mat = new THREE.Group();
    mat.position.set(EX.x, 0.055, EX.z);
    const matFill = new THREE.Mesh(new THREE.CircleGeometry(EX.r * 0.93, 44), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.34, depthWrite: false }));
    matFill.rotation.x = -Math.PI / 2;
    matFill.renderOrder = 3;
    const matRing = new THREE.Mesh(new THREE.RingGeometry(EX.r * 0.9, EX.r, 48), new THREE.MeshBasicMaterial({ color: 0xffb02e, transparent: true, opacity: 0.95, depthWrite: false }));
    matRing.rotation.x = -Math.PI / 2;
    matRing.renderOrder = 4;
    const chevMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
    for (let i = 0; i < 3; i++){
      const ch = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.5, 3), chevMat);
      ch.rotation.x = -Math.PI / 2;
      ch.position.set(0, 0.01, 0.55 - i * 0.62 + 0.4);
      ch.renderOrder = 5;
      ch.scale.set(1, 1, 0.18);
      mat.add(ch);
    }
    mat.add(matFill, matRing);
    this.scene.add(mat);
    this.exitMat = { mat, matFill, matRing, chevMat };

    /* rainbow far behind the road, framing the finale */
    const rainbow = new THREE.Group();
    rainbow.position.set(gx, 0.2, this.roadZ - 13.5);
    const rbCols = [0xff6b6b, 0xffa94d, 0xffe066, 0x69db7c, 0x74c0fc, 0xb197fc];
    for (let i = 0; i < rbCols.length; i++){
      const R = 7.4 + i * 0.58;
      const tor = new THREE.Mesh(
        new THREE.TorusGeometry(R, 0.3, 8, 40, Math.PI),
        new THREE.MeshBasicMaterial({ color: rbCols[i], fog: true })
      );
      rainbow.add(tor);
      const tor2 = new THREE.Mesh(
        new THREE.TorusGeometry(R, 0.34, 8, 40, Math.PI),
        new THREE.MeshBasicMaterial({ color: rbCols[i], fog: true, side: THREE.BackSide })
      );
      rainbow.add(tor2);
    }
    this.scene.add(rainbow);
    this.rainbow = rainbow;
  }

  /* ---------------- wooden signposts that point along the path ---------------- */
  _buildSignposts(){
    const tex = U.canvasTex(256, 160, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.beginPath();
      g.moveTo(46, h - 10); g.lineTo(w - 46, h - 10); g.lineTo(w - 46, 70); g.lineTo(w / 2, 8);
      g.lineTo(46, 70); g.closePath();
      g.fillStyle = '#ffe7b0'; g.fill();
      g.lineWidth = 10; g.strokeStyle = '#7a4a26'; g.lineJoin = 'round'; g.stroke();
      g.strokeStyle = 'rgba(150,96,48,0.35)'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(70, h - 34); g.lineTo(w - 70, h - 34); g.stroke();
      g.font = '700 50px "Balsamiq Sans", "Comic Sans MS", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#6b3f1d';
      g.fillText('ВЫХОД', w / 2, h - 62);
    }, { aniso: this.aniso });
    const boardMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide });
    const boardGeo = new THREE.PlaneGeometry(1.55, 0.97);
    const postMat = new THREE.MeshToonMaterial({ color: 0xb07a45, gradientMap: U.toonRamp() });
    const postGeo = new THREE.CylinderGeometry(0.075, 0.09, 1.25, 7);
    const spots = [[0.045, 2.05], [0.155, -2.05], [0.285, 2.05], [0.415, -2.05], [0.545, 2.05], [0.675, -2.05], [0.805, 2.05], [0.925, -2.05]];
    for (const [u, off] of spots){
      const p = this.at(u);
      const g = new THREE.Group();
      g.position.set(p.x + p.nx * off, 0, p.z + p.nz * off);
      g.rotation.y = p.yaw;
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.y = 0.62;
      post.castShadow = true;
      g.add(post);
      const board = new THREE.Mesh(boardGeo, boardMat);
      board.position.set(0, 1.42, 0.06);
      board.rotation.x = -0.95;
      g.add(board);
      const fcol = [0xff8fb5, 0xffe066, 0xffffff, 0xc9b6ff][Math.floor(u * 10) % 4];
      for (let i = 0; i < 3; i++){
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshLambertMaterial({ color: fcol }));
        fl.position.set(-0.22 + i * 0.22, 0.12, 0.18 - (i % 2) * 0.1);
        fl.castShadow = true;
        g.add(fl);
      }
      this.scene.add(g);
    }
  }

  /* ---------------- picnic at the spawn ---------------- */
  _buildPicnic(){
    const px = this.picnic.x, pz = this.picnic.z;
    const g = new THREE.Group();
    g.position.set(px, 0, pz);
    g.rotation.y = -0.32;
    this.scene.add(g);
    this.picnicGroup = g;

    const clothTex = U.canvasTex(256, 192, (c, w, h) => {
      const n = 8, m = 6;
      for (let y = 0; y < m; y++){
        for (let x = 0; x < n; x++){
          c.fillStyle = ((x + y) % 2 === 0) ? '#f7f1e4' : '#e8574d';
          c.fillRect(x * w / n, y * h / m, w / n + 1, h / m + 1);
        }
      }
      c.strokeStyle = 'rgba(90,40,30,0.18)';
      c.lineWidth = 6;
      c.strokeRect(3, 3, w - 6, h - 6);
    });
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.5), new THREE.MeshLambertMaterial({ map: clothTex }));
    cloth.rotation.x = -Math.PI / 2;
    cloth.position.y = 0.035;
    cloth.receiveShadow = true;
    g.add(cloth);

    const wood = new THREE.MeshToonMaterial({ color: 0xb07a45, gradientMap: U.toonRamp() });
    const basket = new THREE.Group();
    basket.position.set(-0.95, 0, -0.45);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.46, 12), wood);
    body.position.y = 0.26;
    body.castShadow = true;
    basket.add(body);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.12, 12), new THREE.MeshToonMaterial({ color: 0xd09a5e, gradientMap: U.toonRamp() }));
    lid.position.y = 0.53;
    lid.castShadow = true;
    basket.add(lid);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 6, 16, Math.PI), wood);
    handle.position.y = 0.56;
    handle.rotation.y = Math.PI / 2;
    basket.add(handle);
    g.add(basket);

    const food = new THREE.Group();
    food.position.set(0.55, 0, 0.1);
    g.add(food);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 20), new THREE.MeshLambertMaterial({ color: 0xffffff }));
    plate.position.y = 0.06;
    plate.receiveShadow = true;
    food.add(plate);
    /* watermelon slices */
    for (let i = 0; i < 3; i++){
      const wm = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 12, 1, false, 0, Math.PI), new THREE.MeshLambertMaterial({ color: 0x3fae5a }));
      wm.rotation.x = Math.PI / 2;
      wm.rotation.z = i * 0.5;
      wm.position.set(-0.2 + i * 0.2, 0.13 + i * 0.02, 0.05 + i * 0.12);
      wm.castShadow = true;
      food.add(wm);
    }
    /* apples */
    for (const [ax, az] of [[0.34, -0.2], [0.45, 0.16]]){
      const ap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshLambertMaterial({ color: 0xff5c5c }));
      ap.position.set(ax, 0.17, az);
      ap.castShadow = true;
      food.add(ap);
    }
    /* cheese */
    const cheese = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.24), new THREE.MeshLambertMaterial({ color: 0xffd45c }));
    cheese.position.set(-0.42, 0.13, -0.18);
    cheese.rotation.y = 0.4;
    cheese.castShadow = true;
    food.add(cheese);
    /* bottle + glasses */
    const bottle = new THREE.Group();
    bottle.position.set(1.15, 0, 0.55);
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.42, 10), new THREE.MeshLambertMaterial({ color: 0x8fd0ff }));
    b1.position.y = 0.22;
    b1.castShadow = true;
    bottle.add(b1);
    const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.2, 8), new THREE.MeshLambertMaterial({ color: 0x8fd0ff }));
    b2.position.y = 0.52;
    bottle.add(b2);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8), new THREE.MeshLambertMaterial({ color: 0xffd23f }));
    cap.position.y = 0.64;
    bottle.add(cap);
    g.add(bottle);
    for (let i = 0; i < 2; i++){
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.13, 10), new THREE.MeshLambertMaterial({ color: 0xffffff }));
      cup.position.set(0.85 + i * 0.28, 0.1, 0.45 - i * 0.2);
      cup.castShadow = true;
      g.add(cup);
    }
    /* little radio */
    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.16), new THREE.MeshLambertMaterial({ color: 0xff9f43 }));
    radio.position.set(-1.45, 0.12, 0.55);
    radio.rotation.y = 0.6;
    radio.castShadow = true;
    g.add(radio);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 5), new THREE.MeshLambertMaterial({ color: 0x9aa0a8 }));
    antenna.position.set(-1.55, 0.4, 0.55);
    antenna.rotation.z = 0.35;
    g.add(antenna);

    /* balloons tied to the basket */
    this.picnicBalloons = [];
    const bcols = [0xff6b6b, 0xffd23f, 0x6bcb77];
    for (let i = 0; i < 3; i++){
      const bg = new THREE.Group();
      const len = 1.1 + i * 0.25;
      const str = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      str.position.y = len / 2;
      bg.add(str);
      const bm = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), new THREE.MeshLambertMaterial({ color: bcols[i] }));
      bm.scale.set(1, 1.15, 1);
      bm.position.y = len + 0.3;
      bm.castShadow = true;
      bg.add(bm);
      bg.position.set(-0.95 + (i - 1) * 0.35, 0.55, -0.45);
      bg.userData = { phase: i * 1.6, baseY: 0.55 };
      g.add(bg);
      this.picnicBalloons.push(bg);
    }

    /* flowers around the blanket */
    for (let i = 0; i < 10; i++){
      const a = i / 10 * Math.PI * 2;
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshLambertMaterial({ color: [0xff8fb5, 0xffe066, 0xffffff, 0xc9b6ff][i % 4] }));
      fl.position.set(Math.cos(a) * 2.3, 0.1, Math.sin(a) * 1.9);
      fl.castShadow = true;
      g.add(fl);
    }
  }

  /* ---------------- checkpoints ---------------- */
  _buildCheckpoints(){
    const us = [0.17, 0.34, 0.51, 0.68, 0.85];
    for (let i = 0; i < us.length; i++){
      const p = this.at(us[i]);
      const side = i % 2 === 0 ? 1 : -1;
      const off = 3.05 * side;
      const cp = new Checkpoint(this, p.x + p.nx * off, p.z + p.nz * off, p.yaw, i + 1, p.x, p.z);
      this.checkpoints.push(cp);
    }
  }

  resetCheckpoints(){
    for (const cp of this.checkpoints) cp.reset();
  }

  /* ---------------- ambient life: clouds, butterflies, petals ---------------- */
  _buildAmbient(){
    const rnd = U.rng(0xc10d5);
    this.clouds = [];
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0x1f4f3c, transparent: true, opacity: 0.11, depthWrite: false });
    const cgeo = new THREE.CircleGeometry(1, 30);
    for (let i = 0; i < 5; i++){
      const g = new THREE.Group();
      const parts = [[0, 0, 4.6, 3.0], [3.4, 0.8, 3.2, 2.2], [-3.2, -0.6, 3.0, 2.1]];
      for (const part of parts){
        const m = new THREE.Mesh(cgeo, cloudMat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(part[0], 0, part[1]);
        m.scale.set(part[2], part[3], 1);
        m.renderOrder = 2;
        g.add(m);
      }
      g.position.set(-70 + rnd() * 140, 0.045 + i * 0.002, -58 + rnd() * 112);
      this.scene.add(g);
      this.clouds.push({ g, speed: 0.8 + rnd() * 0.9, phase: rnd() * 6.28 });
    }

    this.butterflies = [];
    const wingCols = [0xffffff, 0xfff27a, 0xffa8c8, 0xffb86b, 0x9fd8ff, 0xd7b8ff];
    const wingL = new THREE.PlaneGeometry(0.3, 0.4);
    wingL.translate(0.15, 0, 0);
    wingL.rotateX(-Math.PI / 2);
    const wingR = wingL.clone();
    wingR.scale(-1, 1, 1);
    const bodyGeo = new THREE.CapsuleGeometry(0.035, 0.16, 3, 6);
    bodyGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 18; i++){
      const g = new THREE.Group();
      const col = new THREE.MeshBasicMaterial({ color: wingCols[i % wingCols.length], side: THREE.DoubleSide });
      const wl = new THREE.Mesh(wingL, col);
      const wr = new THREE.Mesh(wingR, col);
      const body = new THREE.Mesh(bodyGeo, new THREE.MeshBasicMaterial({ color: 0x4a3b2e }));
      g.add(wl, wr, body);
      const a = rnd() * 6.28, r = 3 + rnd() * 26;
      const b = { g, wl, wr, ax: Math.cos(a) * r * 1.1, az: 2 + Math.sin(a) * r * 1.6, rad: 0.8 + rnd() * 1.6, sp: 0.45 + rnd() * 0.55, ph: rnd() * 6.28, flap: 14 + rnd() * 8 };
      this.scene.add(g);
      this.butterflies.push(b);
    }

    const P = 60;
    this.petalN = P;
    this.petalPos = new Float32Array(P * 3);
    this.petalData = [];
    for (let i = 0; i < P; i++){
      const d = { x: -60 + rnd() * 120, y: 1 + rnd() * 7, z: -60 + rnd() * 118, vy: 0.25 + rnd() * 0.35, ph: rnd() * 6.28, sp: 0.6 + rnd() * 0.9 };
      this.petalData.push(d);
      this.petalPos[i * 3] = d.x; this.petalPos[i * 3 + 1] = d.y; this.petalPos[i * 3 + 2] = d.z;
    }
    const pgeo = new THREE.BufferGeometry();
    pgeo.setAttribute('position', new THREE.BufferAttribute(this.petalPos, 3));
    pgeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 500);
    const pmat = new THREE.PointsMaterial({ size: 0.24, map: U.dotTexture(), color: 0xfff1f6, transparent: true, opacity: 0.9, depthWrite: false });
    this.petals = new THREE.Points(pgeo, pmat);
    this.petals.frustumCulled = false;
    this.scene.add(this.petals);
  }

  update(dt, time){
    for (const c of this.clouds){
      c.g.position.x += c.speed * dt;
      if (c.g.position.x > 74) c.g.position.x = -74;
      c.g.scale.setScalar(1 + Math.sin(time * 0.2 + c.phase) * 0.06);
    }
    for (const b of this.butterflies){
      const t = time * b.sp + b.ph;
      const x = b.ax + Math.cos(t) * b.rad + Math.sin(t * 2.3) * 0.4;
      const z = b.az + Math.sin(t * 1.3) * b.rad * 0.8 + Math.cos(t * 1.9) * 0.3;
      const y = 0.75 + Math.sin(t * 2.7) * 0.3;
      b.g.position.set(x, y, z);
      b.g.rotation.y = -t * 0.8 + 1.2;
      const f = Math.sin(time * b.flap + b.ph) * 0.95;
      b.wl.rotation.z = f;
      b.wr.rotation.z = -f;
    }
    const pp = this.petalPos, pd = this.petalData;
    for (let i = 0; i < pd.length; i++){
      const d = pd[i];
      d.y -= d.vy * dt;
      d.x += (0.45 + Math.sin(time * d.sp + d.ph) * 0.5) * dt;
      d.z += Math.cos(time * d.sp * 0.8 + d.ph) * 0.45 * dt;
      if (d.y < 0.06){ d.y = 6 + Math.random() * 3; d.x = -60 + Math.random() * 110; d.z = -58 + Math.random() * 112; }
      const i3 = i * 3;
      pp[i3] = d.x; pp[i3 + 1] = d.y; pp[i3 + 2] = d.z;
    }
    this.petals.geometry.attributes.position.needsUpdate = true;

    for (const b of this.balloons){
      const u = b.userData;
      b.rotation.z = Math.sin(time * 1.3 + u.phase) * 0.14;
      b.position.y = u.baseY + Math.sin(time * 2.1 + u.phase) * 0.1;
      b.rotation.y = Math.sin(time * 0.7 + u.phase) * 0.5;
    }
    if (this.picnicBalloons){
      for (const b of this.picnicBalloons){
        const u = b.userData;
        b.rotation.z = Math.sin(time * 1.1 + u.phase) * 0.16;
        b.rotation.x = Math.cos(time * 0.9 + u.phase) * 0.1;
        b.position.y = u.baseY + Math.sin(time * 1.8 + u.phase) * 0.08;
      }
    }
    for (const cp of this.checkpoints) cp.update(dt, time);

    const pulse = 0.5 + 0.5 * Math.sin(time * 3.4);
    this.exitMat.matRing.material.opacity = 0.7 + 0.3 * pulse;
    this.exitMat.matFill.material.opacity = 0.24 + 0.14 * pulse;
    this.exitMat.mat.rotation.y = Math.sin(time * 1.1) * 0.12;
    this.exitMat.chevMat.opacity = 0.55 + 0.4 * pulse;

    this.fx.update(dt);
  }
}
