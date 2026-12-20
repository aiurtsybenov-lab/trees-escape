'use strict';

/* World layout: sunny meadow, winding path, picket fence, gate, rainbow, clouds, butterflies. */
const WORLD_CFG = {
  SIZE: 100,            /* the detailed ground texture covers 100 × 100 m */
  TEX: 2048,
  BOUNDS: { cx: 0, cz: 1, hx: 25, hz: 39, r: 8 },   /* playable rounded rectangle */
  INSET: 0.55,
  PATH_HALF: 1.35,
  PATH_PTS: [
    [0, 35.6], [-3, 30.5], [-12, 25.5], [-16, 18], [-10.5, 11], [2, 8], [13, 3],
    [16, -6], [10, -14], [0.5, -18], [-9, -23], [-13, -30], [-9, -35], [-3, -37.6]
  ],
  SPAWN: { x: 0, z: 35.6 },
  EXIT: { x: -3, z: -36.4, r: 2.25, gateZ: -38.0 }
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

function applyXf(geo, x, y, z, rx, ry, rz, sx, sy, sz){
  const m = new THREE.Matrix4();
  m.compose(
    new THREE.Vector3(x || 0, y || 0, z || 0),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)),
    new THREE.Vector3(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz)
  );
  geo.applyMatrix4(m);
  return geo;
}

/* ============================================================
   FX — pooled point sparkles (dust, leaves, magic)
   ============================================================ */
class FX {
  constructor(scene){
    this.max = 600;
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
   WORLD
   ============================================================ */
class World {
  constructor(scene, renderer){
    this.scene = scene;
    this.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.bounds = WORLD_CFG.BOUNDS;
    this.spawn = { x: WORLD_CFG.SPAWN.x, z: WORLD_CFG.SPAWN.z };
    this.exit = { x: WORLD_CFG.EXIT.x, z: WORLD_CFG.EXIT.z, r: WORLD_CFG.EXIT.r, gateZ: WORLD_CFG.EXIT.gateZ };
    this.sunDir = new THREE.Vector3(0.45, 0.82, 0.38).normalize();

    this._buildPath();
    this._buildLights();
    this._buildGround();
    this._buildFence();
    this._buildBorderForest();
    this._buildGate();
    this._buildSignposts();
    this._buildAmbient();
    this.fx = new FX(scene);
  }

  /* ---------------- path ---------------- */
  _buildPath(){
    const raw = U.sampleCurve(WORLD_CFG.PATH_PTS, 16);
    /* cumulative length */
    const cum = [0];
    for (let i = 1; i < raw.length; i++){
      cum.push(cum[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z));
    }
    const total = cum[cum.length - 1];
    /* uniform resample every 0.5 m */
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
      samples[i].nx = -tz; samples[i].nz = tx;   /* right-hand side while walking to the exit */
    }
    this.samples = samples;
    this.pathLen = total;
    this.pathStep = step;
  }

  /* point + frame at distance s (metres) along the path */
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

  /* fraction 0..1 along the path; returns point + frame + linear yaw for the direction of travel */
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
    const EX = WORLD_CFG.EXIT, SP = WORLD_CFG.SPAWN;

    const tex = U.canvasTex(N, N, (g) => {
      g.fillStyle = '#8bd25d';
      g.fillRect(0, 0, N, N);

      /* soft colour patches */
      const greens = ['#95da67', '#82cd55', '#9fe172', '#7cc850', '#a6e478', '#8fd960', '#a9e37a'];
      for (let i = 0; i < 300; i++){
        const x = rnd() * N, y = rnd() * N, r = (1.2 + rnd() * 5.5) * k;
        g.globalAlpha = 0.32 + rnd() * 0.34;
        g.fillStyle = greens[(rnd() * greens.length) | 0];
        g.beginPath();
        g.ellipse(x, y, r, r * (0.55 + rnd() * 0.5), rnd() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;

      /* grass strokes */
      g.lineCap = 'round';
      for (let i = 0; i < 5600; i++){
        const x = rnd() * N, y = rnd() * N, l = 3 + rnd() * 5;
        g.strokeStyle = rnd() < 0.5 ? 'rgba(104,186,66,0.40)' : 'rgba(196,242,144,0.38)';
        g.lineWidth = 1 + rnd();
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (rnd() - 0.5) * 4, y - l);
        g.stroke();
      }

      /* clover dots */
      for (let i = 0; i < 1100; i++){
        g.fillStyle = 'rgba(96,176,62,0.28)';
        g.beginPath();
        g.arc(rnd() * N, rnd() * N, 1 + rnd() * 2.2, 0, 7);
        g.fill();
      }

      /* meadow flowers */
      const fcols = ['#ffffff', '#fff27a', '#ffc0d9', '#ff9ec4', '#c9b6ff', '#fff9c4', '#9fd8ff', '#ffd0a8'];
      for (let i = 0; i < 640; i++){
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

      /* path ribbons */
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
      plaza(SP.x, SP.z, 2.95, BC); plaza(SP.x, SP.z, 2.5, MC);
      plaza(EX.x, EX.z, 3.45, BC); plaza(EX.x, EX.z, 3.0, MC);
      g.lineJoin = 'round';
      g.lineCap = 'round';
      trace(); g.strokeStyle = BC; g.lineWidth = (2 * WORLD_CFG.PATH_HALF + 0.55) * k; g.stroke();
      trace(); g.strokeStyle = MC; g.lineWidth = (2 * WORLD_CFG.PATH_HALF) * k; g.stroke();
      trace(); g.strokeStyle = HC; g.globalAlpha = 0.8; g.lineWidth = (2 * 0.75) * k; g.stroke();
      g.globalAlpha = 1;

      /* inner highlight on plazas */
      plaza(SP.x, SP.z, 1.6, HC);
      plaza(EX.x, EX.z, 2.1, HC);

      /* pebbles, tufts and tiny flowers along the path */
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

  /* ---------------- picket fence ---------------- */
  _buildFence(){
    const b = this.bounds;
    const pts = roundedPerimeter(b, 0, 0.62);
    const EX = WORLD_CFG.EXIT;
    const items = [];
    for (let i = 0; i < pts.length; i++){
      const p = pts[i];
      if (p[1] < -34 && Math.abs(p[0] - EX.x) < 2.25) continue;      /* opening for the gate */
      const a = pts[(i + 1) % pts.length], c = pts[(i - 1 + pts.length) % pts.length];
      const tx = a[0] - c[0], tz = a[1] - c[1];
      items.push({ x: p[0], z: p[1], ry: Math.atan2(-tz, tx) });
    }
    /* picket geometry: plank + pyramid tip */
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

    /* chunky posts */
    const posts = pts.filter((p, i) => i % 8 === 0 && !(p[1] < -34 && Math.abs(p[0] - EX.x) < 2.6));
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
    const skipGate = (x, z) => (z < -36.5 && Math.abs(x - EX.x) < 14.5);

    /* canopy geometry: three merged blobs */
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
    /* a couple of big blossom trees right behind the gate, framing the rainbow */
    const gx = EX.x;
    trees.push({ x: gx - 13.2, z: -41.5, s: 1.55, rot: 0.6, col: 0xf59fc6 });
    trees.push({ x: gx + 13.6, z: -41.2, s: 1.6, rot: 2.1, col: 0x6fcc52 });
    trees.push({ x: gx - 16.5, z: -45.5, s: 1.7, rot: 3.3, col: 0x9adf62 });
    trees.push({ x: gx + 16.8, z: -45.0, s: 1.68, rot: 4.4, col: 0xffc2d6 });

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

    /* bushes hugging the outside of the fence */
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

    /* sign */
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

    /* balloons on the pillars */
    this.balloons = [];
    const bcols = [0xff6b6b, 0xffd23f, 0x6bcb77, 0x5aa9ff, 0xff9ec4];
    const anchor = [[-2.35, 4.9, 0], [2.35, 4.9, 0], [-2.0, 4.3, 0], [2.0, 4.3, 0], [0, 4.9, 0]];
    for (let i = 0; i < 5; i++){
      const bg = new THREE.Group();
      const { x: ax, y: ay, z: az } = { x: anchor[i][0], y: anchor[i][1], z: anchor[i][2] };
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

    /* trigger mat on the ground */
    const mat = new THREE.Group();
    mat.position.set(EX.x, 0.055, EX.z);
    const matFill = new THREE.Mesh(new THREE.CircleGeometry(EX.r * 0.93, 44), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.34, depthWrite: false }));
    matFill.rotation.x = -Math.PI / 2;
    matFill.renderOrder = 3;
    const matRing = new THREE.Mesh(new THREE.RingGeometry(EX.r * 0.9, EX.r, 48), new THREE.MeshBasicMaterial({ color: 0xffb02e, transparent: true, opacity: 0.95, depthWrite: false }));
    matRing.rotation.x = -Math.PI / 2;
    matRing.renderOrder = 4;
    /* sparkly arrow made of chevrons pointing to the gate */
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

    /* rainbow behind the gate */
    const rainbow = new THREE.Group();
    rainbow.position.set(gx, 0.2, gz - 10.5);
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
    this.glowBalloons = this.balloons;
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
      /* wood grain */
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
    for (const [u, off] of [[0.045, 2.05], [0.2, -2.05], [0.38, 2.05], [0.56, -2.05], [0.74, 2.05], [0.9, -2.05]]){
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
      /* little flowers at the base */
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

  /* ---------------- ambient life: clouds, butterflies, petals ---------------- */
  _buildAmbient(){
    const rnd = U.rng(0xc10d5);
    /* cloud shadows drifting across the meadow */
    this.clouds = [];
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0x1f4f3c, transparent: true, opacity: 0.11, depthWrite: false });
    const cgeo = new THREE.CircleGeometry(1, 30);
    for (let i = 0; i < 4; i++){
      const g = new THREE.Group();
      const parts = [[0, 0, 4.6, 3.0], [3.4, 0.8, 3.2, 2.2], [-3.2, -0.6, 3.0, 2.1]];
      for (const [px, pz, sx, sz] of parts){
        const m = new THREE.Mesh(cgeo, cloudMat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(px, 0, pz);
        m.scale.set(sx, sz, 1);
        m.renderOrder = 2;
        g.add(m);
      }
      g.position.set(-50 + rnd() * 100, 0.045 + i * 0.002, -32 + rnd() * 62);
      this.scene.add(g);
      this.clouds.push({ g, speed: 0.8 + rnd() * 0.9, phase: rnd() * 6.28 });
    }

    /* butterflies fluttering around the meadow */
    this.butterflies = [];
    const wingCols = [0xffffff, 0xfff27a, 0xffa8c8, 0xffb86b, 0x9fd8ff, 0xd7b8ff];
    const wingL = new THREE.PlaneGeometry(0.3, 0.4);
    wingL.translate(0.15, 0, 0);
    wingL.rotateX(-Math.PI / 2);
    const wingR = wingL.clone();
    wingR.scale(-1, 1, 1);
    const bodyGeo = new THREE.CapsuleGeometry(0.035, 0.16, 3, 6);
    bodyGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 14; i++){
      const g = new THREE.Group();
      const col = new THREE.MeshBasicMaterial({ color: wingCols[i % wingCols.length], side: THREE.DoubleSide });
      const wl = new THREE.Mesh(wingL, col);
      const wr = new THREE.Mesh(wingR, col);
      const body = new THREE.Mesh(bodyGeo, new THREE.MeshBasicMaterial({ color: 0x4a3b2e }));
      g.add(wl, wr, body);
      const a = rnd() * 6.28, r = 3 + rnd() * 18;
      const b = { g, wl, wr, ax: Math.cos(a) * r * 1.1, az: 2 + Math.sin(a) * r * 1.6, rad: 0.8 + rnd() * 1.6, sp: 0.45 + rnd() * 0.55, ph: rnd() * 6.28, flap: 14 + rnd() * 8 };
      this.scene.add(g);
      this.butterflies.push(b);
    }

    /* drifting petals */
    const P = 46;
    this.petalN = P;
    this.petalPos = new Float32Array(P * 3);
    this.petalData = [];
    for (let i = 0; i < P; i++){
      const d = { x: -40 + rnd() * 80, y: 1 + rnd() * 7, z: -35 + rnd() * 70, vy: 0.25 + rnd() * 0.35, ph: rnd() * 6.28, sp: 0.6 + rnd() * 0.9 };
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
    /* clouds */
    for (const c of this.clouds){
      c.g.position.x += c.speed * dt;
      if (c.g.position.x > 58) c.g.position.x = -58;
      c.g.scale.setScalar(1 + Math.sin(time * 0.2 + c.phase) * 0.06);
    }
    /* butterflies */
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
    /* petals */
    const pp = this.petalPos, pd = this.petalData;
    for (let i = 0; i < pd.length; i++){
      const d = pd[i];
      d.y -= d.vy * dt;
      d.x += (0.45 + Math.sin(time * d.sp + d.ph) * 0.5) * dt;
      d.z += Math.cos(time * d.sp * 0.8 + d.ph) * 0.45 * dt;
      if (d.y < 0.06){ d.y = 6 + Math.random() * 3; d.x = -40 + Math.random() * 70; d.z = -35 + Math.random() * 70; }
      const i3 = i * 3;
      pp[i3] = d.x; pp[i3 + 1] = d.y; pp[i3 + 2] = d.z;
    }
    this.petals.geometry.attributes.position.needsUpdate = true;

    /* balloons */
    for (const b of this.balloons){
      const u = b.userData;
      b.rotation.z = Math.sin(time * 1.3 + u.phase) * 0.14;
      b.position.y = u.baseY + Math.sin(time * 2.1 + u.phase) * 0.1;
      b.rotation.y = Math.sin(time * 0.7 + u.phase) * 0.5;
    }
    /* exit mat pulse */
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.4);
    this.exitMat.matRing.material.opacity = 0.7 + 0.3 * pulse;
    this.exitMat.matFill.material.opacity = 0.24 + 0.14 * pulse;
    this.exitMat.mat.rotation.y = Math.sin(time * 1.1) * 0.12;
    this.exitMat.chevMat.opacity = 0.55 + 0.4 * pulse;

    this.fx.update(dt);
  }
}
