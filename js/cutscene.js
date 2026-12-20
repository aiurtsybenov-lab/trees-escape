'use strict';

/* ============================================================
   FINALE CUTSCENE — the hero leaves the forest, steps onto the road,
   gets hit by a truck... and behind the wheel sits a tree.
   ============================================================ */
class Cutscene {
  constructor(game){
    this.game = game;
    this.scene = game.scene;
    this.active = false;
    this.done = false;
    this.phase = 'idle';
    this.t = 0;
    this.phaseT = 0;
    this.shake = 0;
    this.camFresh = true;
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.hero = { x: 0, y: 0, z: 0, yaw: Math.PI, mode: 'walk' };
    this.truckX = 0;
    this._buildTruck();
  }

  _buildTruck(){
    const red = toon(0xff6a55), redD = toon(0xd94f3f), cream = toon(0xfff3dc), dark = toon(0x343a42), steel = toon(0xb9c2c9);
    const glass = new THREE.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.3, depthWrite: false });
    const lamp = glow(0xfff3bf);
    const truck = new THREE.Group();
    truck.rotation.order = 'YXZ';
    this.scene.add(truck);
    this.truck = truck;
    const R = (v) => Math.round(v * 1000) / 1000;

    /* chassis + trailer */
    truck.add(part(GEO.box, dark, 0.3, 0.72, 0, 14.4, 0.34, 1.6));
    truck.add(part(GEO.box, cream, 2.15, 2.2, 0, 9.4, 2.75, 2.5));
    truck.add(part(GEO.box, red, 2.15, 1.28, 0, 9.44, 0.42, 2.53));
    truck.add(part(GEO.box, cream, 2.15, 3.56, 0, 9.2, 0.12, 2.4));
    truck.add(part(GEO.box, redD, 6.88, 1.1, 0, 0.12, 0.32, 2.42));
    for (const s of [-1, 1]){
      truck.add(part(GEO.box, lamp, 6.95, 0.95, s * 0.95, 0.08, 0.22, 0.34, 0, 0, 0, true));
      truck.add(part(GEO.box, steel, 4.6, 0.48, s * 1.2, 2.8, 0.1, 0.12, 0, 0, 0, true));
    }

    /* trailer livery (camera-facing side) */
    const livery = U.canvasTex(1024, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#2f8f4e';
      g.fillRect(0, 22, w, 24);
      g.fillRect(0, h - 46, w, 24);
      g.fillStyle = '#fff8e6';
      g.beginPath();
      g.arc(150, h / 2, 74, 0, Math.PI * 2);
      g.fill();
      /* little tree icon */
      g.fillStyle = '#3f9f55';
      g.beginPath(); g.moveTo(150, 54); g.lineTo(196, 118); g.lineTo(172, 118); g.lineTo(210, 166); g.lineTo(90, 166); g.lineTo(128, 118); g.lineTo(104, 118); g.closePath(); g.fill();
      g.fillStyle = '#9a6a3c'; g.fillRect(140, 164, 20, 24);
      g.fillStyle = '#2f8f4e';
      g.font = '700 108px "Balsamiq Sans", "Comic Sans MS", sans-serif';
      g.textBaseline = 'middle';
      g.fillText('ЛЕС-ТРАНС', 260, h / 2 + 4);
    }, { aniso: 8 });
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 1.65), new THREE.MeshBasicMaterial({ map: livery, transparent: true, alphaTest: 0.15 }));
    decal.position.set(2.15, 2.45, 1.262);
    truck.add(decal);

    /* cab: panels leave an open window so we can see the driver */
    truck.add(part(GEO.box, red, -4.5, 1.32, 0, 3.0, 0.86, 2.4));
    truck.add(part(GEO.box, red, -4.5, 2.0, 1.15, 3.0, 0.55, 0.14));
    truck.add(part(GEO.box, red, -4.5, 2.46, -1.15, 3.0, 1.7, 0.14));
    truck.add(part(GEO.box, red, -4.5, 3.34, 0, 3.22, 0.18, 2.5));
    truck.add(part(GEO.box, red, -3.02, 2.52, 0, 0.16, 1.66, 2.4));
    truck.add(part(GEO.box, redD, -5.96, 2.02, 0, 0.14, 0.6, 2.4));
    truck.add(part(GEO.box, redD, -5.96, 2.78, 1.12, 0.14, 1.06, 0.16));
    truck.add(part(GEO.box, redD, -5.96, 2.78, -1.12, 0.14, 1.06, 0.16));
    truck.add(part(GEO.box, red, -5.93, 2.78, 1.1, 0.12, 0.9, 0.16));
    truck.add(part(GEO.box, red, -5.93, 2.78, -1.1, 0.12, 0.9, 0.16));
    truck.add(part(GEO.box, glass, -4.5, 2.78, 1.215, 2.7, 0.98, 0.035, 0, 0, 0, true));
    truck.add(part(GEO.box, glass, -5.96, 2.78, 0, 0.04, 0.98, 2.16, 0, 0, 0, true));
    truck.add(part(GEO.box, steel, -6.06, 1.02, 0, 0.3, 0.4, 2.52));
    truck.add(part(GEO.box, dark, -6.05, 1.72, 0, 0.1, 0.56, 1.5));
    truck.add(part(GEO.box, dark, -5.55, 0.62, 0, 2.6, 0.22, 1.9));
    for (const s of [-1, 1]){
      truck.add(part(GEO.sphereLo, lamp, -6.12, 1.6, s * 0.86, 0.16, 0.16, 0.16, 0, 0, 0, true));
      truck.add(part(GEO.box, dark, -5.75, 2.95, s * 1.46, 0.1, 0.34, 0.26, 0, 0, 0, true));
      truck.add(part(GEO.cyl, dark, -5.75, 2.8, s * 1.38, 0.04, 0.3, 0.04, 0, 0, 0, true));
    }

    /* wheels */
    const wheelGeo = GEO.cyl;
    const wpos = [[-5.15, -1.1], [-5.15, 1.1], [-3.45, -1.1], [-3.45, 1.1], [0.45, -1.1], [0.45, 1.1], [1.62, -1.1], [1.62, 1.1], [5.15, -1.1], [5.15, 1.1], [6.32, -1.1], [6.32, 1.1]];
    for (const w of wpos){
      truck.add(part(wheelGeo, toon(0x2f333b), w[0], 0.58, w[1], 0.58, 0.46, 0.58, Math.PI / 2, 0, 0));
      truck.add(part(wheelGeo, toon(0xc8ced4), w[0], 0.58, w[1], 0.29, 0.48, 0.29, Math.PI / 2, 0, 0, true));
    }

    /* steering column + wheel */
    truck.add(part(GEO.cyl, toon(0x3a3f47), -5.5, 2.36, 0.25, 0.05, 0.5, 0.05, 0, 0, 0.75));
    const steer = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.05, 8, 20), toon(0x2a2e35));
    steer.position.set(-5.28, 2.48, 0.25);
    steer.rotation.x = 0.75;
    steer.castShadow = true;
    truck.add(steer);
    this.steer = steer;

    /* the driver: a small, cheerful tree (no face, just vibes) */
    const drv = new THREE.Group();
    drv.position.set(-4.72, 1.72, 0.24);
    drv.scale.setScalar(0.8);
    drv.add(part(GEO.cyl, toon(0x9a6a3c), 0, 0.45, 0, 0.16, 0.9, 0.16));
    const tiers = [
      [1.07, 0.52, 0.64, 0x2f9a5a],
      [1.52, 0.41, 0.58, 0x38a862],
      [1.95, 0.31, 0.52, 0x45bb72]
    ];
    for (const t of tiers) drv.add(part(GEO.cone, toon(t[3]), 0, t[0], 0, t[1], t[2], t[1]));
    drv.add(part(GEO.sphereLo, toon(0xffd23f), 0.28, 1.28, 0.3, 0.085, 0.085, 0.085, 0, 0, 0, true));
    drv.add(part(GEO.sphereLo, toon(0xff7a6b), -0.3, 1.2, 0.28, 0.08, 0.08, 0.08, 0, 0, 0, true));
    const arm = new THREE.Group();
    arm.position.set(0.1, 1.16, 0.22);
    arm.add(part(GEO.cyl, toon(0x8a5e36), 0, 0.32, 0, 0.055, 0.64, 0.055));
    arm.add(part(GEO.sphereLo, toon(0x6f9a4a), 0, 0.68, 0, 0.14, 0.14, 0.14));
    drv.add(arm);
    this.driverArm = arm;
    truck.add(drv);
    this.driverGroup = drv;

    truck.traverse((o) => {
      if (o.isMesh && !o.material.transparent && o !== steer) o.castShadow = true;
    });

    truck.visible = false;
  }

  start(){
    const g = this.game, w = g.world, p = g.player, ex = w.exit;
    this.active = true;
    this.done = false;
    this.t = 0;
    this.phaseT = 0;
    this.phase = 'walk';
    this.shake = 0;
    this.camFresh = true;
    this.driverHonked = false;
    this.hero = { x: ex.x, y: 0, z: ex.z, yaw: Math.PI, mode: 'walk' };
    this.walkEndZ = w.roadZ + 2.4;
    this.walkSpeed = 2.65;
    this.truckStartX = ex.x + 62;
    this.truckX = this.truckStartX;
    this.truckStopX = ex.x - 12.5;
    this.truckImpactX = ex.x + 5.8;
    this.truck.position.set(this.truckX, 0, w.roadZ);
    this.truck.rotation.set(0, 0, 0);
    this.truck.visible = true;

    p.alive = true; p.hp = 1; p.invuln = 0; p.hitFlash = 0; p.vx = 0; p.vz = 0;
    p.dashT = 0; p.moveBlend = 0; p.walkPhase = 0; p.dashing = false;
    p.x = this.hero.x; p.z = this.hero.z; p.yaw = this.hero.yaw;
    p.root.visible = true;
    p.root.position.set(p.x, 0, p.z);
    p.root.rotation.set(0, p.yaw, 0);
    p.root.scale.set(1, 1, 1);
    p.rollPivot.position.y = 1.3; p.spin.rotation.x = 0; p.model.position.y = -1.3;
    p.stars.visible = false; p.clearFlash();
    p.armL.rotation.set(0, 0, -0.2); p.armR.rotation.set(0, 0, 0.2);
    p.legL.rotation.x = 0; p.legR.rotation.x = 0;

    this.driverGroup.position.y = 1.72;
    this.driverGroup.rotation.set(0, 0.3, 0);
    this.driverArm.rotation.set(0.5, 0, -1.15);
  }

  skip(){
    if (!this.active) return;
    this.active = false;
    this.done = true;
    this.game.ui.setFade(true);
    this.game.afterCutscene(true);
  }

  _hit(){
    const g = this.game, h = this.hero, rz = g.world.roadZ;
    this.phase = 'hit';
    this.phaseT = 0;
    this.hitX0 = h.x; this.hitZ0 = h.z;
    this.hitX1 = h.x - 6.4; this.hitZ1 = rz + 2.6;
    this.hitYaw = h.yaw;
    this.shake = 1.15;
    g.shake(1.2);
    g.sfx.play('boing', { vol: 0.95 });
    g.sfx.play('skid', { vol: 0.85 });
    g.popup('БАМ!', this.truckX - 6.0, 3.1, rz, '#ffd23f', 1.7);
  }

  update(dt, time){
    if (!this.active) return;
    const g = this.game, w = g.world, rz = w.roadZ, h = this.hero, p = g.player;
    this.t += dt;
    this.phaseT += dt;

    if (this.phase === 'walk'){
      h.z -= this.walkSpeed * dt;
      if (h.z <= this.walkEndZ){
        h.z = this.walkEndZ;
        this.phase = 'look';
        this.phaseT = 0;
      }
    } else if (this.phase === 'look'){
      const k = U.clamp(this.phaseT / 1.15, 0, 1);
      h.yaw = Math.PI + Math.sin(k * Math.PI * 2) * 0.85;
      if (this.phaseT >= 1.15){
        this.phase = 'truck';
        this.phaseT = 0;
        h.yaw = Math.PI;
        this.camFresh = true;
        g.sfx.play('horn', { vol: 0.9 });
        g.sfx.play('engine', { vol: 0.9 });
        g.popup('ФУРА!', h.x + 2.4, 3.2, h.z - 1.2, '#ff6a55', 1.35);
      }
    } else if (this.phase === 'truck'){
      this.truckX = this.truckStartX - 23 * this.phaseT;
      h.yaw = U.dampAngle(h.yaw, Math.PI * 0.5, 10, dt);
      if (this.truckX <= this.truckImpactX){
        this.truckX = this.truckImpactX;
        this._hit();
      }
    } else if (this.phase === 'hit'){
      const k = U.clamp(this.phaseT / 1.8, 0, 1);
      this.truckX = U.lerp(this.truckImpactX, this.truckStopX, U.easeOut(k));
      const fk = U.clamp(this.phaseT / 1.05, 0, 1);
      h.x = U.lerp(this.hitX0, this.hitX1, fk);
      h.z = U.lerp(this.hitZ0, this.hitZ1, fk);
      h.y = 4.8 * Math.sin(Math.PI * fk);
      if (fk < 1) h.yaw = this.hitYaw + fk * 7.5;
      else h.yaw = this.hitYaw + 7.5;
      if (this.phaseT >= 2.05){
        this.phase = 'driver';
        this.phaseT = 0;
        this.camFresh = true;
      }
    } else if (this.phase === 'driver'){
      this.driverGroup.position.y = 1.72 + Math.sin(time * 2.4) * 0.025;
      this.driverGroup.rotation.y = 0.24 + Math.sin(time * 1.3) * 0.12;
      this.driverArm.rotation.z = -1.15 + Math.sin(time * 9.5) * 0.5;
      this.driverArm.rotation.x = 0.5 + Math.cos(time * 9.5) * 0.18;
      this.steer.rotation.y = Math.sin(time * 3.0) * 0.3;
      if (!this.driverHonked && this.phaseT > 0.55){
        this.driverHonked = true;
        const cabX = this.truckX - 4.5;
        g.sfx.play('horn', { vol: 0.55 });
        g.popup('БИ-БИП!', cabX - 0.5, 3.95, rz + 0.4, '#ffb347', 1.15);
      }
      if (this.phaseT >= 3.7){
        this.phase = 'fade';
        this.phaseT = 0;
        g.ui.setFade(true);
      }
    } else if (this.phase === 'fade'){
      if (this.phaseT >= 1.0){
        this.active = false;
        this.done = true;
        g.afterCutscene(false);
        return;
      }
    }

    this.truck.position.set(this.truckX, 0, rz);
    this._applyHero(dt, time);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 3.4);
  }

  _applyHero(dt, time){
    const p = this.game.player, h = this.hero, r = p.root;
    p.x = h.x; p.z = h.z;
    if (this.phase === 'walk' || this.phase === 'look' || this.phase === 'truck'){
      const walking = this.phase === 'walk';
      p.yaw = h.yaw;
      p.moveBlend = U.damp(p.moveBlend, walking ? 1 : 0, 10, dt);
      p.walkPhase += dt * (walking ? 7.6 : 1.6);
      p.hitFlash = 0; p.invuln = 0;
      p.rollPivot.position.y = 1.3; p.spin.rotation.x = 0; p.model.position.y = -1.3; p.stars.visible = false;
      p.pose(dt, time, walking ? this.walkSpeed : 0);
      if (this.phase === 'truck'){
        const k = U.clamp(this.phaseT / 0.4, 0, 1);
        p.armL.rotation.x = -2.4 * k; p.armR.rotation.x = -2.4 * k;
        p.armL.rotation.z = -0.2 - 0.5 * k; p.armR.rotation.z = 0.2 + 0.5 * k;
        p.head.rotation.x = 0.07 - 0.22 * k;
      }
      r.position.set(h.x, 0, h.z);
    } else if (this.phase === 'hit'){
      if (this.phaseT <= 1.05){
        r.visible = true;
        r.position.set(h.x, h.y, h.z);
        r.rotation.set(-this.phaseT * 7.5, h.yaw, this.phaseT * 5.0);
        p.armL.rotation.set(-2.2, 0, -1.2);
        p.armR.rotation.set(-2.2, 0, 1.2);
        p.legL.rotation.x = Math.sin(this.phaseT * 18) * 0.8;
        p.legR.rotation.x = -Math.sin(this.phaseT * 18) * 0.8;
        p.spin.rotation.x = 0; p.rollPivot.position.y = 1.3; p.model.position.y = -1.3; p.stars.visible = false;
      } else {
        h.mode = 'down';
        r.position.set(h.x, 0.46, h.z);
        r.rotation.set(0, h.yaw, Math.PI / 2);
        p.armL.rotation.set(-0.4, 0, -1.3);
        p.armR.rotation.set(0.3, 0, 1.3);
        p.legL.rotation.x = -0.3;
        p.legR.rotation.x = 0.35;
      }
    } else {
      r.position.set(h.x, 0.46, h.z);
      r.rotation.set(0, h.yaw, Math.PI / 2);
    }
  }

  _cameraTargets(){
    const g = this.game, ex = g.world.exit, rz = g.world.roadZ, h = this.hero;
    if (this.phase === 'walk'){
      return [h.x + 6.0, 7.4, h.z + 9.2, h.x, 1.5, h.z - 1.6];
    }
    if (this.phase === 'look'){
      const k = U.clamp(this.phaseT / 1.15, 0, 1);
      return [h.x + 4.6 - 0.5 * k, 5.2 - 0.4 * k, h.z + 6.8 - 0.6 * k, h.x, 1.5, h.z - 2.0];
    }
    if (this.phase === 'truck' || this.phase === 'hit'){
      const hk = this.phase === 'hit' ? U.clamp(this.phaseT / 1.3, 0, 1) : 0;
      /* wide shot from the meadow west of the gate: hero on the road, truck arriving from the east */
      return [ex.x - 16.5, 5.8, rz + 6.9, ex.x + 2.0 - 2.6 * hk, 1.8 - 0.25 * hk, rz + 2.1 + 0.35 * hk];
    }
    const cabX = this.truckX - 4.5;
    const k = this.phase === 'driver' ? U.clamp(this.phaseT / 3.7, 0, 1) : 1;
    return [cabX + 1.1 - 0.4 * k, 2.86 - 0.1 * k, rz + 5.8 - 1.5 * k, cabX - 0.05, 2.62, rz + 0.35];
  }

  cameraUpdate(camera, dt){
    const t = this._cameraTargets();
    const tx = t[0], ty = t[1], tz = t[2], lx = t[3], ly = t[4], lz = t[5];
    if (this.camFresh){
      this.camPos.set(tx, ty, tz);
      this.camLook.set(lx, ly, lz);
      this.camFresh = false;
    } else {
      const k = 1 - Math.exp(-4.2 * Math.min(0.05, dt || 0.016));
      this.camPos.x += (tx - this.camPos.x) * k;
      this.camPos.y += (ty - this.camPos.y) * k;
      this.camPos.z += (tz - this.camPos.z) * k;
      this.camLook.x += (lx - this.camLook.x) * k;
      this.camLook.y += (ly - this.camLook.y) * k;
      this.camLook.z += (lz - this.camLook.z) * k;
    }
    camera.position.copy(this.camPos);
    if (this.shake > 0){
      const s = this.shake * 0.32;
      camera.position.x += (Math.random() - 0.5) * s;
      camera.position.y += (Math.random() - 0.5) * s;
    }
    camera.lookAt(this.camLook);
  }
}
