'use strict';

/* The hero: a sad cartoon loser in big round glasses.
   Top-down controls: WASD / arrows, Shift = run, Space = dash (with i-frames). */

const PLAYER_CFG = {
  WALK: 4.3,
  RUN: 6.3,
  DASH_SPEED: 14.5,
  DASH_TIME: 0.2,
  DASH_CD: 0.95,
  RADIUS: 0.5,
  INVULN: 1.15
};

class Player {
  constructor(game){
    this.game = game;
    this.world = game.world;
    this.x = 0;
    this.z = 0;
    this.vx = 0;
    this.vz = 0;
    this.yaw = Math.PI;
    this.maxHp = 4;
    this.hp = 4;
    this.alive = true;
    this.invuln = 0;
    this.hitFlash = 0;
    this.dashT = 0;
    this.dashCd = 0;
    this.dashDirX = 0;
    this.dashDirZ = -1;
    this.walkPhase = 0;
    this.moveBlend = 0;
    this.deathT = 0;
    this.stepAcc = 0;
    this.dashing = false;
    this.onDash = null;
    this.onStep = null;
    this.onLand = null;
    this.mats = [];
    this.build(game.scene);
    this.reset(this.world.spawn.x, this.world.spawn.z, Math.PI);
  }

  build(scene){
    const mats = {};
    const M = (color) => {
      if (!mats[color]){
        const m = new THREE.MeshToonMaterial({ color: color, gradientMap: U.toonRamp() });
        mats[color] = m;
        this.mats.push(m);
      }
      return mats[color];
    };
    const B = (color, extra) => new THREE.MeshBasicMaterial(Object.assign({ color: color }, extra || {}));

    const root = new THREE.Group();
    root.rotation.order = 'YXZ';
    scene.add(root);
    this.root = root;

    this.rollPivot = new THREE.Group();
    this.rollPivot.position.y = 1.3;
    root.add(this.rollPivot);
    this.spin = new THREE.Group();
    this.rollPivot.add(this.spin);
    const model = new THREE.Group();
    model.position.y = -1.3;
    this.spin.add(model);
    this.model = model;

    /* --- legs --- */
    const mkLeg = (s) => {
      const g = new THREE.Group();
      g.position.set(s * 0.2, 0.66, 0);
      g.add(part(GEO.box, M(0x41629f), 0, -0.27, 0, 0.25, 0.54, 0.27));
      g.add(part(GEO.box, M(0x70452b), 0, -0.56, 0.08, 0.3, 0.16, 0.46));
      g.add(part(GEO.box, M(0xfff4e0), 0, -0.64, 0.08, 0.31, 0.06, 0.47));
      model.add(g);
      return g;
    };
    this.legL = mkLeg(-1);
    this.legR = mkLeg(1);

    /* --- body --- */
    model.add(part(GEO.sphere, M(0xff9838), 0, 1.1, 0, 0.47, 0.52, 0.4));
    model.add(part(GEO.sphere, M(0xffb45c), 0, 1.06, 0.22, 0.3, 0.32, 0.2));
    model.add(part(GEO.sphere, M(0xee852a), 0, 1.44, -0.2, 0.3, 0.2, 0.24));
    model.add(part(GEO.box, M(0xe07a26), 0, 0.9, 0.385, 0.34, 0.05, 0.05));
    /* little red backpack */
    model.add(part(GEO.sphere, M(0xe2574c), 0, 1.14, -0.4, 0.32, 0.38, 0.22));
    model.add(part(GEO.sphere, M(0xc4453d), 0, 1.02, -0.53, 0.2, 0.17, 0.1));

    /* --- arms --- */
    const mkArm = (s) => {
      const g = new THREE.Group();
      g.position.set(s * 0.52, 1.32, 0);
      g.rotation.z = s * 0.2;
      g.add(part(GEO.sphere, M(0xff9838), 0, -0.28, 0, 0.135, 0.32, 0.135));
      g.add(part(GEO.sphere, M(0xffd2a4), 0, -0.62, 0.02, 0.115, 0.115, 0.115));
      model.add(g);
      return g;
    };
    this.armL = mkArm(-1);
    this.armR = mkArm(1);

    /* --- head --- */
    const head = new THREE.Group();
    head.position.set(0, 1.86, 0.02);
    model.add(head);
    this.head = head;
    head.add(part(GEO.sphere, M(0xffd2a4), 0, 0, 0, 0.5, 0.47, 0.47));
    head.add(part(GEO.sphere, M(0xffd2a4), -0.5, -0.03, 0, 0.1, 0.13, 0.09));
    head.add(part(GEO.sphere, M(0xffd2a4), 0.5, -0.03, 0, 0.1, 0.13, 0.09));
    /* messy hair */
    head.add(part(GEO.sphere, M(0x6b4630), 0, 0.2, -0.12, 0.52, 0.4, 0.48));
    head.add(part(GEO.sphere, M(0x6b4630), 0.1, 0.62, 0.0, 0.11, 0.2, 0.1, 0, 0, -0.3));
    head.add(part(GEO.sphere, M(0x6b4630), -0.13, 0.58, -0.1, 0.1, 0.17, 0.1, 0.2, 0, 0.35));
    head.add(part(GEO.sphere, M(0x6b4630), 0.31, 0.44, -0.14, 0.1, 0.15, 0.1, 0, 0, -0.6));
    head.add(part(GEO.sphere, M(0x6b4630), -0.16, 0.33, 0.32, 0.15, 0.09, 0.09, 0, 0, 0.3));
    head.add(part(GEO.sphere, M(0x6b4630), 0.12, 0.35, 0.33, 0.13, 0.08, 0.08, 0, 0, -0.25));

    /* big round glasses */
    const rimMat = B(0x2b2a33);
    const lensMat = B(0xc4e8ff, { transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide });
    const round = new THREE.TorusGeometry(0.155, 0.03, 8, 20);
    const lensGeo = new THREE.CircleGeometry(0.145, 20);
    for (const s of [-1, 1]){
      const rim = new THREE.Mesh(round, rimMat);
      rim.position.set(s * 0.2, 0.0, 0.47);
      head.add(rim);
      const ln = new THREE.Mesh(lensGeo, lensMat);
      ln.position.set(s * 0.2, 0.0, 0.465);
      head.add(ln);
      head.add(part(GEO.box, rimMat, s * 0.44, 0.02, 0.3, 0.035, 0.035, 0.36, 0, s * 0.22, 0, true));
      head.add(part(GEO.sphere, B(0xffffff), s * 0.2, -0.01, 0.44, 0.085, 0.1, 0.05, 0, 0, 0, true));
      head.add(part(GEO.sphere, B(0x2a211b), s * 0.2 - s * 0.015, -0.05, 0.475, 0.045, 0.052, 0.022, 0, 0, 0, true));
      head.add(part(GEO.box, M(0x5a3a26), s * 0.2, 0.225, 0.45, 0.19, 0.05, 0.045, 0, 0, -s * 0.34, true));
    }
    head.add(part(GEO.box, rimMat, 0, 0.03, 0.475, 0.08, 0.035, 0.04, 0, 0, 0, true));
    const frown = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 6, 14, Math.PI), B(0x5a2a1e));
    frown.position.set(0, -0.3, 0.405);
    head.add(frown);
    /* band-aid on the cheek */
    head.add(part(GEO.box, B(0xffe2b8), 0.27, -0.2, 0.365, 0.17, 0.06, 0.03, 0, 0.5, -0.45, true));
    head.add(part(GEO.box, B(0xe8b98a), 0.27, -0.2, 0.375, 0.06, 0.06, 0.03, 0, 0.5, -0.45, true));

    /* dizzy stars for the death animation */
    const stars = new THREE.Group();
    stars.position.set(0, 2.6, 0);
    stars.visible = false;
    const starGeo = new THREE.OctahedronGeometry(0.16, 0);
    for (let i = 0; i < 4; i++){
      const st = new THREE.Mesh(starGeo, B(0xffd84a));
      st.scale.set(1, 1, 0.4);
      st.position.set(Math.cos(i * Math.PI / 2) * 0.6, 0, Math.sin(i * Math.PI / 2) * 0.6);
      stars.add(st);
    }
    root.add(stars);
    this.stars = stars;
  }

  reset(x, z, yaw){
    this.x = x;
    this.z = z;
    this.vx = 0;
    this.vz = 0;
    this.yaw = yaw == null ? Math.PI : yaw;
    this.hp = this.maxHp;
    this.alive = true;
    this.invuln = 0;
    this.hitFlash = 0;
    this.dashT = 0;
    this.dashCd = 0;
    this.walkPhase = 0;
    this.moveBlend = 0;
    this.deathT = 0;
    this.stepAcc = 0;
    this.dashing = false;
    this.root.visible = true;
    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.set(0, this.yaw, 0);
    this.root.scale.set(1, 1, 1);
    this.rollPivot.position.y = 1.3;
    this.spin.rotation.x = 0;
    this.model.position.y = -1.3;
    this.stars.visible = false;
    this.clearFlash();
    this.pose(0, 0, 0);
  }

  setMaxHp(n){
    this.maxHp = n;
    if (this.hp > n) this.hp = n;
  }

  clearFlash(){
    for (const m of this.mats) m.emissive.setRGB(0, 0, 0);
  }

  speed(){ return Math.hypot(this.vx, this.vz); }

  takeHit(dmg, srcX, srcZ){
    if (!this.alive || this.invuln > 0 || this.dashT > 0) return false;
    this.hp = Math.max(0, this.hp - dmg);
    this.invuln = PLAYER_CFG.INVULN;
    this.hitFlash = 0.32;
    let dx = this.x - srcX, dz = this.z - srcZ;
    const l = Math.hypot(dx, dz) || 1;
    this.vx = dx / l * 8.0;
    this.vz = dz / l * 8.0;
    this.dashT = 0;
    if (this.hp <= 0){
      this.alive = false;
      this.deathT = 0;
      this.vx *= 0.55;
      this.vz *= 0.55;
      this.hitFlash = 0.32;
    }
    return true;
  }

  update(dt, input, time){
    if (!this.alive){
      this.updateDeath(dt, time);
      return;
    }
    if (this.invuln > 0) this.invuln -= dt;
    if (this.hitFlash > 0) this.hitFlash -= dt;
    if (this.dashCd > 0) this.dashCd -= dt;

    let ix = input.mx || 0, iz = input.mz || 0;
    const il = Math.hypot(ix, iz);
    if (il > 1){ ix /= il; iz /= il; }
    const moving = il > 0.05;

    /* dash */
    if (input.dash && this.dashCd <= 0 && this.dashT <= 0){
      let dx = ix, dz = iz;
      if (Math.hypot(dx, dz) < 0.1){ dx = Math.sin(this.yaw); dz = Math.cos(this.yaw); }
      const l = Math.hypot(dx, dz) || 1;
      this.dashDirX = dx / l;
      this.dashDirZ = dz / l;
      this.dashT = PLAYER_CFG.DASH_TIME;
      this.dashCd = PLAYER_CFG.DASH_CD;
      this.dashing = true;
      if (this.onDash) this.onDash(this.dashDirX, this.dashDirZ);
    }

    if (this.dashT > 0){
      this.dashT -= dt;
      const p = 1 - Math.max(0, this.dashT) / PLAYER_CFG.DASH_TIME;
      const sp = PLAYER_CFG.DASH_SPEED * (1 - 0.5 * p);
      this.vx = this.dashDirX * sp;
      this.vz = this.dashDirZ * sp;
      if (this.dashT <= 0){
        this.dashing = false;
        this.vx = this.dashDirX * (moving ? (input.run ? PLAYER_CFG.RUN : PLAYER_CFG.WALK) : 0);
        this.vz = this.dashDirZ * (moving ? (input.run ? PLAYER_CFG.RUN : PLAYER_CFG.WALK) : 0);
      }
    } else {
      const sp = input.run ? PLAYER_CFG.RUN : PLAYER_CFG.WALK;
      this.vx = U.damp(this.vx, ix * sp, 14, dt);
      this.vz = U.damp(this.vz, iz * sp, 14, dt);
    }

    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.collide();

    const sp = this.speed();
    if (sp > 0.5){
      const targetYaw = Math.atan2(this.vx, this.vz);
      this.yaw = U.dampAngle(this.yaw, targetYaw, 15, dt);
    }

    /* footsteps */
    if (sp > 1.5 && this.dashT <= 0){
      this.stepAcc += sp * dt;
      const stride = input.run ? 2.1 : 1.6;
      if (this.stepAcc >= stride){
        this.stepAcc = 0;
        if (this.onStep) this.onStep();
      }
    }

    /* animation */
    this.moveBlend = U.damp(this.moveBlend, moving ? 1 : 0, 10, dt);
    this.walkPhase += dt * (3.2 + sp * 1.55) * (0.25 + 0.75 * this.moveBlend);

    let roll = 0;
    if (this.dashing && this.dashT > 0){
      const k = 1 - this.dashT / PLAYER_CFG.DASH_TIME;
      roll = -k * Math.PI * 2;
    }
    this.spin.rotation.x = roll;
    this.rollPivot.position.y = 1.3;
    this.model.position.y = -1.3;
    this.root.position.set(this.x, 0, this.z);
    this.pose(dt, time, sp);

    /* invulnerability blink */
    if (this.invuln > 0 && !this.dashing){
      this.root.visible = Math.floor(time * 18) % 2 === 0;
    } else {
      this.root.visible = true;
    }
    /* red flash */
    const f = U.clamp(this.hitFlash / 0.32, 0, 1);
    if (f > 0 || this._flashing){
      for (const m of this.mats) m.emissive.setRGB(f * 0.95, f * 0.18, f * 0.05);
      this._flashing = f > 0;
    }
    this.root.scale.set(1 + 0.1 * f, 1 - 0.14 * f, 1 + 0.1 * f);
    this.stars.visible = false;
  }

  collide(){
    this.world.clampPoint(this, WORLD_CFG.INSET);
    const trees = this.game.trees;
    for (let i = 0; i < trees.length; i++){
      const t = trees[i];
      const dx = this.x - t.x, dz = this.z - t.z;
      const rr = t.blockR + PLAYER_CFG.RADIUS;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6){
        const d = Math.sqrt(d2);
        const push = (rr - d) / d;
        this.x += dx * push;
        this.z += dz * push;
      }
    }
    this.world.clampPoint(this, WORLD_CFG.INSET);
  }

  /* limbs, bob, lean — applied every frame */
  pose(dt, time, sp){
    const m = this.moveBlend;
    const sw = Math.sin(this.walkPhase);
    const sw2 = Math.sin(this.walkPhase * 2);
    const idle = 1 - m;

    this.root.rotation.y = this.yaw;
    const f = U.clamp(this.hitFlash / 0.32, 0, 1);
    this.root.rotation.x = (0.1 * m * Math.min(1, sp / PLAYER_CFG.RUN) + (this.dashing ? 0.35 : 0)) - 0.35 * f;
    this.root.rotation.z = sw * 0.07 * m + Math.sin(time * 1.3) * 0.02 * idle;

    this.legL.rotation.x = sw * 0.8 * m;
    this.legR.rotation.x = -sw * 0.8 * m;
    this.armL.rotation.x = -sw * 0.65 * m + Math.sin(time * 1.7) * 0.05 * idle;
    this.armR.rotation.x = sw * 0.65 * m + Math.sin(time * 1.7 + 0.6) * 0.05 * idle;
    const dashOut = this.dashing ? 0.9 : 0;
    this.armL.rotation.z = -0.2 - Math.abs(sw) * 0.1 * m - dashOut * 0.5;
    this.armR.rotation.z = 0.2 + Math.abs(sw) * 0.1 * m + dashOut * 0.5;

    if (this.spin.rotation.x === 0){
      this.model.position.y = -1.3 + Math.abs(sw2) * 0.07 * m + Math.sin(time * 2.4) * 0.012 * idle;
    }
    /* sad little head: drooping, wobbling */
    this.head.rotation.z = 0.07 + Math.sin(time * 0.9) * 0.045 * idle + sw * 0.05 * m;
    this.head.rotation.x = 0.07 + Math.sin(time * 0.6) * 0.03 * idle - (this.dashing ? 0.25 : 0);
  }

  updateDeath(dt, time){
    this.deathT += dt;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.vx *= Math.exp(-4.5 * dt);
    this.vz *= Math.exp(-4.5 * dt);
    this.world.clampPoint(this, WORLD_CFG.INSET);
    const k = U.clamp(this.deathT / 0.55, 0, 1);
    const e = U.easeOut(k);
    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.y = this.yaw;
    this.root.rotation.z = 0;
    this.root.rotation.x = 0;
    this.root.scale.set(1, 1, 1);
    this.root.visible = true;
    this.spin.rotation.x = -e * 1.5;
    this.rollPivot.position.y = 1.3 - 0.78 * e + Math.sin(Math.min(1, this.deathT / 0.2) * Math.PI) * 0.25 * (1 - e);
    const splay = U.easeOut(U.clamp(this.deathT / 0.35, 0, 1));
    this.armL.rotation.z = -0.2 - 1.0 * splay;
    this.armR.rotation.z = 0.2 + 1.0 * splay;
    this.armL.rotation.x = -0.3 * splay;
    this.armR.rotation.x = 0.25 * splay;
    this.legL.rotation.x = -0.25 * splay;
    this.legR.rotation.x = 0.3 * splay;
    this.head.rotation.z = 0.2 * splay;
    this.head.rotation.x = -0.15 * splay;
    const f = U.clamp(this.hitFlash / 0.32, 0, 1);
    if (f > 0 || this._flashing){
      for (const m of this.mats) m.emissive.setRGB(f * 0.95, f * 0.18, f * 0.05);
      this._flashing = f > 0;
    }
    this.stars.visible = true;
    this.stars.rotation.y += dt * 5;
    this.stars.position.y = 2.5 + Math.sin(time * 6) * 0.08 * splay;
    this.stars.scale.setScalar(0.4 + 0.6 * splay);
  }
}
