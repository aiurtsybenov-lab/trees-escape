'use strict';

const FOREST_CFG = {
  RADIUS: 60,
  SPACING: 5.0,
  SKIP: 0.2,
  BOUNDARY: 61.5,
  KILL_REQ: 8
};

/* ---------- drifting leaf / wood particles ---------- */
class LeafParticles {
  constructor(scene, max){
    this.max = max;
    this.cursor = 0;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -999;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({
      size: 0.34,
      map: U.dotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      alphaTest: 0.06,
      depthWrite: false,
      sizeAttenuation: true
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this._c = new THREE.Color();
  }

  burst(x, y, z, count, colors, speed, life){
    for (let n = 0; n < count; n++){
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      this.pos[i * 3] = x + (Math.random() - 0.5) * 1.4;
      this.pos[i * 3 + 1] = y + (Math.random() - 0.5) * 1.2;
      this.pos[i * 3 + 2] = z + (Math.random() - 0.5) * 1.4;
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.9);
      this.vel[i * 3] = Math.cos(a) * sp;
      this.vel[i * 3 + 1] = (0.5 + Math.random() * 1.1) * sp * 0.7;
      this.vel[i * 3 + 2] = Math.sin(a) * sp;
      this.life[i] = this.maxLife[i] = life * (0.6 + Math.random() * 0.7);
      this._c.setHex(colors[(Math.random() * colors.length) | 0]);
      this._c.offsetHSL(0, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08);
      this.col[i * 3] = this._c.r;
      this.col[i * 3 + 1] = this._c.g;
      this.col[i * 3 + 2] = this._c.b;
    }
    this.points.geometry.attributes.color.needsUpdate = true;
    this.points.geometry.attributes.position.needsUpdate = true;
  }

  update(dt){
    let any = false;
    for (let i = 0; i < this.max; i++){
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0){
        this.pos[i * 3 + 1] = -999;
        any = true;
        continue;
      }
      this.vel[i * 3 + 1] -= 7.5 * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.pos[i * 3 + 1] < 0.07){
        this.pos[i * 3 + 1] = 0.07;
        this.vel[i * 3 + 1] *= -0.22;
        this.vel[i * 3] *= 0.65;
        this.vel[i * 3 + 2] *= 0.65;
      }
      any = true;
    }
    if (any){
      this.points.geometry.attributes.position.needsUpdate = true;
    }
  }

  reset(){
    for (let i = 0; i < this.max; i++){
      this.life[i] = 0;
      this.pos[i * 3 + 1] = -999;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

/* ---------- little glowing bugs ---------- */
class Fireflies {
  constructor(scene, count){
    this.count = count;
    this.base = new Float32Array(count * 3);
    this.phase = new Float32Array(count);
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++){
      const a = Math.random() * Math.PI * 2;
      const r = 5 + Math.random() * 54;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = 0.5 + Math.random() * 4.4;
      this.base[i * 3] = x;
      this.base[i * 3 + 1] = y;
      this.base[i * 3 + 2] = z;
      this.phase[i] = Math.random() * Math.PI * 2;
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({
      color: 0xd8ff9a,
      size: 0.42,
      map: U.dotTexture(),
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  update(dt, time){
    const arr = this.points.geometry.attributes.position.array;
    for (let i = 0; i < this.count; i++){
      arr[i * 3] = this.base[i * 3] + Math.sin(time * 0.24 + this.phase[i]) * 0.9;
      arr[i * 3 + 1] = this.base[i * 3 + 1] + Math.sin(time * 0.7 + this.phase[i] * 1.7) * 0.55;
      arr[i * 3 + 2] = this.base[i * 3 + 2] + Math.cos(time * 0.2 + this.phase[i]) * 0.9;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.material.opacity = 0.62 + Math.sin(time * 1.7) * 0.16;
  }
}

/* ---------- the forest itself ---------- */
class Forest {
  constructor(scene){
    this.scene = scene;
    this.trees = [];
    this.onEvent = null;
    this.time = 0;
    this.dummy = new THREE.Object3D();
    this._col = new THREE.Color();
    this._eye = new THREE.Color();
    this._barkAngry = new THREE.Color(0x6b3027);
    this._canopyAngry = new THREE.Color(0xc63a2c);
    this._eyeHot = new THREE.Color(0xffd24a);
    this._eyeRage = new THREE.Color(0xff341f);
    this._eyeDim = new THREE.Color(0x9a6a26);

    this.buildLayout();
    this.buildMeshes();
    this.buildOuterRing();
    this.buildExit();

    this.particles = new LeafParticles(scene, 260);
    this.fireflies = new Fireflies(scene, 180);
    this.reset();
  }

  /* ---------------- layout ---------------- */
  buildLayout(){
    const rng = U.rng(0x1eaf2026);
    const R = FOREST_CFG.RADIUS;

    const exitAngle = rng() * Math.PI * 2;
    this.exit = {
      x: Math.cos(exitAngle) * 50,
      z: Math.sin(exitAngle) * 50,
      r: 3.2
    };

    this.clearings = [
      { x: 0, z: 0, r: 11 },
      { x: this.exit.x, z: this.exit.z, r: 12.5 }
    ];
    for (let i = 0; i < 4; i++){
      const a = rng() * Math.PI * 2;
      const rr = 17 + rng() * 29;
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      if (Math.hypot(x - this.exit.x, z - this.exit.z) < 15) continue;
      if (Math.hypot(x, z) < 15) continue;
      this.clearings.push({ x, z, r: 4.5 + rng() * 3 });
    }

    const palette = [0x2f7a4f, 0x367d43, 0x2a6b58, 0x3f8a4b, 0x4f8437, 0x2c7159, 0x5d8236];
    const barks = [0x4a463a, 0x3f4438, 0x514a3c, 0x3a3e33, 0x4d4234];

    let row = 0;
    for (let z = -R; z <= R; z += FOREST_CFG.SPACING, row++){
      const offset = (row % 2) * FOREST_CFG.SPACING * 0.5;
      for (let x = -R; x <= R; x += FOREST_CFG.SPACING){
        const px = x + offset + (rng() - 0.5) * 2.4;
        const pz = z + (rng() - 0.5) * 2.4;
        if (Math.hypot(px, pz) > R) continue;
        if (rng() < FOREST_CFG.SKIP) continue;

        let blocked = false;
        for (let c = 0; c < this.clearings.length; c++){
          const cl = this.clearings[c];
          if (Math.hypot(px - cl.x, pz - cl.z) < cl.r){ blocked = true; break; }
        }
        if (blocked) continue;

        let crowded = false;
        for (let k = 0; k < this.trees.length; k++){
          const o = this.trees[k];
          const dx = px - o.ox;
          const dz = pz - o.oz;
          if (dx * dx + dz * dz < 3.7 * 3.7){ crowded = true; break; }
        }
        if (crowded) continue;

        const old = rng() < 0.09;
        const s = old ? 1.3 + rng() * 0.22 : 0.84 + rng() * 0.34;
        const baseSpeed = 3.2 + rng() * 0.6 + (old ? 0.4 : 0);
        const color = new THREE.Color(palette[(rng() * palette.length) | 0]);
        color.offsetHSL(0, (rng() - 0.5) * 0.06, (rng() - 0.5) * 0.05);
        const barkColor = new THREE.Color(barks[(rng() * barks.length) | 0]);

        const t = {
          i: this.trees.length,
          ox: px, oz: pz,
          x: px, z: pz,
          s,
          r: (old ? 1.5 : 1.25) * s,
          baseSpeed,
          speed: baseSpeed,
          creepSpeed: 0.62 + rng() * 0.48,
          baseYaw: rng() * Math.PI * 2,
          yaw: 0,
          eyeYaw: 0,
          phase: rng() * Math.PI * 2,
          eyePulse: rng() * Math.PI * 2,
          spin: rng() * Math.PI * 2,
          crownY: 6.3 + (old ? 0.55 : 0),
          canopyScale: (2.25 + rng() * 0.5) * (old ? 1.12 : 1),
          color,
          barkColor,
          alive: true,
          angry: false,
          awake: false,
          eating: false,
          eatT: 0,
          eatDur: 0.95,
          lured: false,
          lureX: 0, lureZ: 0,
          targeted: false,
          aimed: false,
          pokeT: 0,
          pokeCd: 0,
          stepPhase: rng() * Math.PI * 2,
          yOff: 0
        };
        t.yaw = t.baseYaw;
        t.eyeYaw = t.baseYaw;
        this.trees.push(t);
      }
    }
  }

  /* ---------------- geometry / instancing ---------------- */
  buildMeshes(){
    const trunk = new THREE.CylinderGeometry(0.4, 0.66, 6.2, 7, 2);
    trunk.translate(0, 3.1, 0);
    const parts = [trunk];
    for (let i = 0; i < 5; i++){
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const root = new THREE.ConeGeometry(0.52, 2.5, 5);
      root.translate(0, 1.25, 0);
      root.rotateX(-0.62);
      root.translate(0, 0.02, 0.92);
      root.rotateY(a);
      parts.push(root);
    }
    this.baseGeo = U.mergeGeos(parts);

    const c1 = new THREE.IcosahedronGeometry(1, 1);
    c1.scale(1, 0.8, 1);
    const c2 = new THREE.IcosahedronGeometry(0.62, 1);
    c2.translate(0.58, -0.32, 0.26);
    const c3 = new THREE.IcosahedronGeometry(0.52, 1);
    c3.translate(-0.5, -0.24, -0.32);
    const c4 = new THREE.IcosahedronGeometry(0.42, 1);
    c4.translate(0.1, 0.62, -0.2);
    this.canopyGeo = U.mergeGeos([c1, c2, c3, c4]);

    this.eyeGeo = new THREE.SphereGeometry(0.17, 7, 6);

    const barkMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    const canopyMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    eyeMat.toneMapped = false;

    const n = this.trees.length;
    this.baseMesh = new THREE.InstancedMesh(this.baseGeo, barkMat, n);
    this.canopyMesh = new THREE.InstancedMesh(this.canopyGeo, canopyMat, n);
    this.eyeMesh = new THREE.InstancedMesh(this.eyeGeo, eyeMat, n * 2);
    for (const m of [this.baseMesh, this.canopyMesh, this.eyeMesh]){
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      this.scene.add(m);
    }
  }

  buildOuterRing(){
    const count = 150;
    const barkMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    const canopyMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    const base = new THREE.InstancedMesh(this.baseGeo, barkMat, count);
    const canopy = new THREE.InstancedMesh(this.canopyGeo, canopyMat, count);
    const d = new THREE.Object3D();
    const c = new THREE.Color();
    const rng = U.rng(0x77aa3311);
    for (let i = 0; i < count; i++){
      const a = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.08;
      const rad = 65 + (i % 2) * 4.6 + rng() * 2.2;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      const s = 1.45 + rng() * 0.7;
      const yaw = rng() * Math.PI * 2;

      d.position.set(x, 0, z);
      d.rotation.set(0, yaw, 0);
      d.scale.set(s, s, s);
      d.updateMatrix();
      base.setMatrixAt(i, d.matrix);

      d.position.set(x, 6.3 * s, z);
      d.rotation.set(0, yaw + rng() * 3, 0);
      d.scale.set(2.4 * s, 2.0 * s, 2.4 * s);
      d.updateMatrix();
      canopy.setMatrixAt(i, d.matrix);

      c.setHex(0x2a2f27).offsetHSL(0, 0, (rng() - 0.5) * 0.03);
      base.setColorAt(i, c);
      c.setHex(0x183a2b).offsetHSL(0, (rng() - 0.5) * 0.05, (rng() - 0.5) * 0.04);
      canopy.setColorAt(i, c);
    }
    base.instanceMatrix.needsUpdate = true;
    canopy.instanceMatrix.needsUpdate = true;
    if (base.instanceColor) base.instanceColor.needsUpdate = true;
    if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true;
    base.frustumCulled = false;
    canopy.frustumCulled = false;
    this.scene.add(base);
    this.scene.add(canopy);
    this.outerBase = base;
    this.outerCanopy = canopy;
  }

  buildExit(){
    const g = new THREE.Group();
    g.position.set(this.exit.x, 0, this.exit.z);

    const stoneGeo = new THREE.BoxGeometry(1.3, 3.4, 0.9);
    const stoneMat = new THREE.MeshLambertMaterial({ color: 0x44524a, flatShading: true });
    const stoneCount = 8;
    for (let i = 0; i < stoneCount; i++){
      const a = (i / stoneCount) * Math.PI * 2 + 0.25;
      const m = new THREE.Mesh(stoneGeo, stoneMat);
      m.position.set(Math.cos(a) * 4.6, 1.2 + Math.random() * 0.4, Math.sin(a) * 4.6);
      m.rotation.set((Math.random() - 0.5) * 0.18, a + Math.PI / 2 + (Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 0.18);
      m.scale.set(0.7 + Math.random() * 0.5, 0.65 + Math.random() * 0.65, 0.7 + Math.random() * 0.4);
      g.add(m);
    }

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff6a3d,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    });
    this.exitRing = new THREE.Mesh(new THREE.RingGeometry(2.75, 3.18, 64), ringMat);
    this.exitRing.rotation.x = -Math.PI / 2;
    this.exitRing.position.y = 0.06;
    g.add(this.exitRing);

    this.exitRing2 = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.38, 48), ringMat.clone());
    this.exitRing2.rotation.x = -Math.PI / 2;
    this.exitRing2.position.y = 0.08;
    g.add(this.exitRing2);

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xff6a3d,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.6, 90, 20, 1, true), beamMat);
    this.beam.position.y = 45;
    g.add(this.beam);

    const coreMat = beamMat.clone();
    coreMat.opacity = 0.55;
    this.beamCore = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.6, 90, 12, 1, true), coreMat);
    this.beamCore.position.y = 45;
    g.add(this.beamCore);

    this.exitOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffb36b, fog: false, transparent: true, opacity: 0.95 })
    );
    this.exitOrb.position.y = 6.6;
    g.add(this.exitOrb);

    this.exitHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.9, 10, 8),
      new THREE.MeshBasicMaterial({
        color: 0xff8a3d,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false
      })
    );
    this.exitHalo.position.y = 6.6;
    g.add(this.exitHalo);

    this.exitLight = new THREE.PointLight(0xff6a3d, 30, 24, 2);
    this.exitLight.position.set(0, 3, 0);
    g.add(this.exitLight);

    this.scene.add(g);
    this.exitGroup = g;
    this.exitUnlocked = false;
    this.setExitUnlocked(false);
  }

  setExitUnlocked(unlocked){
    this.exitUnlocked = !!unlocked;
    const col = unlocked ? 0x6dffcf : 0xff6a3d;
    const orb = unlocked ? 0xcffff0 : 0xffb36b;
    this.exitRing.material.color.setHex(col);
    this.exitRing2.material.color.setHex(col);
    this.beam.material.color.setHex(col);
    this.beamCore.material.color.setHex(col);
    this.exitOrb.material.color.setHex(orb);
    this.exitHalo.material.color.setHex(col);
    this.exitLight.color.setHex(col);
    this.exitLight.intensity = unlocked ? 80 : 30;
  }

  updateExit(dt, time){
    this.exitRing.rotation.z += dt * 0.55;
    this.exitRing2.rotation.z -= dt * 0.9;
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.1);
    this.exitOrb.position.y = 6.6 + Math.sin(time * 1.4) * 0.35;
    this.exitOrb.scale.setScalar(1 + pulse * 0.14);
    this.exitHalo.position.y = this.exitOrb.position.y;
    this.exitHalo.scale.setScalar(1 + pulse * 0.25);
    this.exitHalo.material.opacity = 0.1 + pulse * 0.09;
    this.beam.material.opacity = (this.exitUnlocked ? 0.2 : 0.1) + pulse * 0.08;
    this.exitRing.material.opacity = 0.35 + pulse * 0.3;
    this.exitRing2.material.opacity = 0.4 + pulse * 0.25;
    this.exitLight.intensity = (this.exitUnlocked ? 80 : 30) * (0.85 + pulse * 0.3);
  }

  /* ---------------- state ---------------- */
  reset(){
    this.creepGrace = 3.0;
    for (let i = 0; i < this.trees.length; i++){
      const t = this.trees[i];
      t.x = t.ox;
      t.z = t.oz;
      t.yaw = t.baseYaw;
      t.eyeYaw = t.baseYaw;
      t.alive = true;
      t.angry = false;
      t.awake = false;
      t.eating = false;
      t.eatT = 0;
      t.lured = false;
      t.targeted = false;
      t.aimed = false;
      t.pokeT = 0;
      t.pokeCd = 0;
      t.speed = t.baseSpeed;
      t.stepPhase = t.phase;
      t.yOff = 0;
      this.writeTree(t, 0);
      this.baseMesh.setColorAt(t.i, t.barkColor);
      this.canopyMesh.setColorAt(t.i, t.color);
      for (let e = 0; e < 2; e++) this.eyeMesh.setColorAt(t.i * 2 + e, this._eyeDim);
    }
    this.baseMesh.instanceMatrix.needsUpdate = true;
    this.canopyMesh.instanceMatrix.needsUpdate = true;
    this.eyeMesh.instanceMatrix.needsUpdate = true;
    if (this.baseMesh.instanceColor) this.baseMesh.instanceColor.needsUpdate = true;
    if (this.canopyMesh.instanceColor) this.canopyMesh.instanceColor.needsUpdate = true;
    if (this.eyeMesh.instanceColor) this.eyeMesh.instanceColor.needsUpdate = true;
    this.particles.reset();
    this.setExitUnlocked(false);
  }

  emit(e){
    if (this.onEvent) this.onEvent(e);
  }

  wake(t, fromPoke){
    if (!t || !t.alive || t.angry || t.eating) return;
    t.angry = true;
    t.awake = true;
    t.lured = false;
    t.targeted = false;
    t.pokeT = fromPoke ? 0.6 : 0.4;
    t.speed = t.baseSpeed;
    t.stepPhase = Math.random() * Math.PI * 2;
    t.eyeYaw = t.yaw;
    this.emit({ type: 'wake', x: t.x, z: t.z, fromPoke, tree: t });
    if (fromPoke){
      this.particles.burst(t.x, t.crownY * t.s, t.z, 16, [0x76c45a, 0x4f9b45, 0x9fe07a], 3.4, 6);
    }
  }

  pokeTree(t){
    if (!t || !t.alive || t.angry || t.eating || t.pokeCd > 0) return false;
    t.pokeCd = 0.5;
    this.wake(t, true);
    return true;
  }

  beginEating(t){
    if (t.eating || !t.alive) return;
    t.eating = true;
    t.angry = false;
    t.lured = false;
    t.eatT = 0;
    t.eatDur = 0.95;
    this.emit({ type: 'eatStart', x: t.x, z: t.z, tree: t });
  }

  finishEating(t){
    t.alive = false;
    t.eating = false;
    t.angry = false;
    t.lured = false;
    t.targeted = false;
    t.eatT = 0;
    this.hideTree(t);
    this.particles.burst(t.x, 1.5, t.z, 26, [0xff6a3d, 0xd8472c, 0x7fae52, 0x5b3a26], 4.6, 8);
    this.emit({ type: 'eaten', x: t.x, z: t.z, tree: t });
  }

  update(dt, time, player, view){
    this.time = time;
    if (this.creepGrace > 0) this.creepGrace -= dt;
    const creeping = this.creepGrace <= 0;
    const px = player.x;
    const pz = player.z;
    let matrixDirty = false;
    let colorDirty = false;

    for (let i = 0; i < this.trees.length; i++){
      const t = this.trees[i];
      if (!t.alive) continue;
      const dx = px - t.x;
      const dz = pz - t.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      let changed = false;
      let colorChanged = false;

      if (t.pokeCd > 0){
        t.pokeCd = Math.max(0, t.pokeCd - dt);
      }

      if (t.eating){
        t.eatT += dt;
        if (t.eatT >= t.eatDur){
          this.finishEating(t);
          matrixDirty = true;
          colorDirty = true;
          continue;
        }
        changed = true;
      } else if (t.angry){
        let tx = px;
        let tz = pz;
        if (t.lured){
          tx = t.lureX;
          tz = t.lureZ;
          const ld = Math.hypot(tx - t.x, tz - t.z);
          if (ld < 2.0){
            this.beginEating(t);
            changed = true;
            colorChanged = true;
          }
        }
        if (t.angry){
          if (!t.lured && dist < Math.min(2.5, t.r + 0.9)){
            this.emit({ type: 'kill', x: t.x, z: t.z, tree: t });
          }
          const ddx = tx - t.x;
          const ddz = tz - t.z;
          const d = Math.hypot(ddx, ddz);
          if (d > 0.001){
            const want = Math.atan2(ddx, ddz);
            t.yaw = U.dampAngle(t.yaw, want, t.lured ? 3.6 : 5.2, dt);
            const spd = t.speed * (t.lured ? 1.15 : 1);
            t.x += Math.sin(t.yaw) * spd * dt;
            t.z += Math.cos(t.yaw) * spd * dt;
            t.stepPhase += dt * (4.0 + spd * 1.35);
            t.yOff = Math.abs(Math.sin(t.stepPhase)) * 0.15;
            t.eyeYaw = t.yaw;
          }
          changed = true;
        }
      } else {
        const wasTargeted = t.targeted;
        let looked = false;
        if (view && dist > 0.001 && dist < view.range){
          const dot = ((t.x - px) * view.fx + (t.z - pz) * view.fz) / dist;
          looked = dot > view.cos;
        }
        t.targeted = looked;
        if (looked !== wasTargeted) changed = true;

        if (looked) t.eyeYaw = Math.atan2(dx, dz);

        if (t.pokeT > 0){
          t.pokeT = Math.max(0, t.pokeT - dt);
          changed = true;
        }

        if (creeping && !looked && dist < 32 && dist > 4.6){
          const want = Math.atan2(dx, dz);
          t.yaw = U.dampAngle(t.yaw, want, 1.5, dt);
          t.x += Math.sin(t.yaw) * t.creepSpeed * dt;
          t.z += Math.cos(t.yaw) * t.creepSpeed * dt;
          t.stepPhase += dt * 1.2;
          t.yOff = Math.abs(Math.sin(t.stepPhase)) * 0.025;
          t.eyeYaw = t.yaw;
          changed = true;
        }

        if (dist < 4.6){
          this.wake(t, false);
          changed = true;
          colorChanged = true;
        }

        if (looked) changed = true;
      }

      if (changed){
        this.writeTree(t, time);
        matrixDirty = true;
      }
      if (colorChanged || t.angry || t.eating){
        this.writeColors(t, time);
        colorDirty = true;
      }
    }

    if (matrixDirty){
      this.baseMesh.instanceMatrix.needsUpdate = true;
      this.canopyMesh.instanceMatrix.needsUpdate = true;
      this.eyeMesh.instanceMatrix.needsUpdate = true;
    }
    if (colorDirty){
      if (this.baseMesh.instanceColor) this.baseMesh.instanceColor.needsUpdate = true;
      if (this.canopyMesh.instanceColor) this.canopyMesh.instanceColor.needsUpdate = true;
      if (this.eyeMesh.instanceColor) this.eyeMesh.instanceColor.needsUpdate = true;
    }
  }

  updateVisuals(dt, time){
    this.updateExit(dt, time);
    this.fireflies.update(dt, time);
    this.particles.update(dt);
  }

  /* ---------------- matrices & colours ---------------- */
  writeTree(t, time){
    const d = this.dummy;
    const s = t.s;
    let sx = s;
    let sy = s;
    let rx = 0;
    let rz = 0;
    let ry = t.yaw;

    if (t.eating){
      const p = U.clamp(t.eatT / t.eatDur, 0, 1);
      const k = 1 - p;
      sx = Math.max(0.0001, s * k * (1 + 0.06 * Math.sin(p * 46)));
      sy = Math.max(0.0001, s * (1 - p * p));
      rx = (Math.random() - 0.5) * 0.16 * k;
      rz = (Math.random() - 0.5) * 0.16 * k;
      ry += Math.sin(p * 30) * 0.1;
    } else if (t.angry){
      rx = Math.sin(t.stepPhase) * 0.05;
      rz = Math.cos(t.stepPhase * 0.83) * 0.045;
      ry += Math.sin(t.stepPhase * 0.5) * 0.05;
    } else if (t.targeted){
      rx = Math.sin(time * 2.1 + t.phase) * 0.008;
      rz = Math.cos(time * 1.7 + t.phase) * 0.008;
    }
    if (t.pokeT > 0){
      const k = t.pokeT / 0.6;
      rx += Math.sin(time * 42) * 0.075 * k;
      rz += Math.cos(time * 35) * 0.065 * k;
    }

    const yOff = t.yOff;
    d.position.set(t.x, yOff, t.z);
    d.rotation.set(rx, ry, rz);
    d.scale.set(sx, sy, sx);
    d.updateMatrix();
    this.baseMesh.setMatrixAt(t.i, d.matrix);

    d.position.set(t.x, t.crownY * sy + yOff, t.z);
    d.rotation.set(rx * 1.4, ry + t.spin + Math.sin(time * 0.4 + t.phase) * 0.03, rz * 1.4);
    d.scale.set(t.canopyScale * sx, t.canopyScale * 0.85 * sy, t.canopyScale * sx);
    d.updateMatrix();
    this.canopyMesh.setMatrixAt(t.i, d.matrix);

    const showEyes = t.alive && (t.angry || t.eating || t.targeted || t.pokeT > 0);
    if (showEyes){
      const ey = t.eyeYaw;
      const fx = Math.sin(ey);
      const fz = Math.cos(ey);
      const rxv = fz;
      const rzv = -fx;
      const eyeScale = (t.angry || t.eating ? 1 : 0.66) * sx;
      const eyeY = (t.crownY - 1.45) * sy + yOff;
      for (let e = 0; e < 2; e++){
        const side = e === 0 ? -1 : 1;
        const ox = side * 0.23 * sx;
        d.position.set(t.x + rxv * ox + fx * 0.5 * sx, eyeY, t.z + rzv * ox + fz * 0.5 * sx);
        d.rotation.set(0, ey, 0);
        d.scale.setScalar(eyeScale);
        d.updateMatrix();
        this.eyeMesh.setMatrixAt(t.i * 2 + e, d.matrix);
      }
    } else {
      d.position.set(0, -999, 0);
      d.rotation.set(0, 0, 0);
      d.scale.setScalar(0.0001);
      d.updateMatrix();
      this.eyeMesh.setMatrixAt(t.i * 2, d.matrix);
      this.eyeMesh.setMatrixAt(t.i * 2 + 1, d.matrix);
    }
  }

  writeColors(t, time){
    const active = t.angry || t.eating;
    const k = active ? 0.5 + (t.eating ? 0.25 : 0.1 * Math.sin(time * 6 + t.phase)) : 0;
    this._col.copy(t.barkColor).lerp(this._barkAngry, k);
    this.baseMesh.setColorAt(t.i, this._col);

    const ck = active ? 0.78 + 0.1 * Math.sin(time * 5 + t.phase) : 0;
    this._col.copy(t.color).lerp(this._canopyAngry, ck);
    this.canopyMesh.setColorAt(t.i, this._col);

    const showEyes = t.angry || t.eating || t.targeted || t.pokeT > 0;
    if (showEyes){
      if (active){
        const pulse = 0.5 + 0.5 * Math.sin(time * 9 + t.eyePulse);
        this._eye.copy(this._eyeHot).lerp(this._eyeRage, 0.25 + 0.35 * pulse + (t.eating ? 0.3 : 0));
      } else {
        this._eye.copy(this._eyeDim);
      }
      this.eyeMesh.setColorAt(t.i * 2, this._eye);
      this.eyeMesh.setColorAt(t.i * 2 + 1, this._eye);
    }
  }

  hideTree(t){
    const d = this.dummy;
    d.position.set(0, -999, 0);
    d.rotation.set(0, 0, 0);
    d.scale.setScalar(0.0001);
    d.updateMatrix();
    this.baseMesh.setMatrixAt(t.i, d.matrix);
    this.canopyMesh.setMatrixAt(t.i, d.matrix);
    this.eyeMesh.setMatrixAt(t.i * 2, d.matrix);
    this.eyeMesh.setMatrixAt(t.i * 2 + 1, d.matrix);
  }

  /* first alive tree under the ray; mode decides which state counts */
  pickTree(raycaster, mode){
    const hits = raycaster.intersectObject(this.baseMesh, false);
    for (let i = 0; i < hits.length; i++){
      const t = this.trees[hits[i].instanceId];
      if (!t || !t.alive) continue;
      if (mode === 'poke'){
        if (t.angry || t.eating) return null;
        return t;
      }
      if (mode === 'lure'){
        if (!t.angry || t.eating || t.lured) return null;
        return t;
      }
      return t;
    }
    return null;
  }
}
