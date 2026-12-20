'use strict';

/* ============================================================
   Hostile (rooted) trees: spruce with a mallet, oak with a revolver,
   birch whirlwind, pine cone barrage, willow root whip.
   All of them attack from their spot — nobody walks.
   ============================================================ */

/* ---------------- cached materials & geometries ---------------- */
const _mats = new Map();
function toon(color, extra){
  const key = 't' + color + (extra ? JSON.stringify(extra) : '');
  if (!_mats.has(key)){
    _mats.set(key, new THREE.MeshToonMaterial(Object.assign({ color: color, gradientMap: U.toonRamp() }, extra || {})));
  }
  return _mats.get(key);
}
function glow(color, extra){
  const key = 'b' + color + (extra ? JSON.stringify(extra) : '');
  if (!_mats.has(key)){
    _mats.set(key, new THREE.MeshBasicMaterial(Object.assign({ color: color }, extra || {})));
  }
  return _mats.get(key);
}

const GEO = {
  sphere: new THREE.SphereGeometry(1, 16, 12),
  sphereLo: new THREE.SphereGeometry(1, 10, 8),
  ico: new THREE.IcosahedronGeometry(1, 1),
  icoHi: new THREE.IcosahedronGeometry(1, 2),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
  cone: new THREE.ConeGeometry(1, 1, 10),
  cone6: new THREE.ConeGeometry(1, 1, 6),
  box: new THREE.BoxGeometry(1, 1, 1),
  plane: new THREE.PlaneGeometry(1, 1)
};

function part(geo, mat, x, y, z, sx, sy, sz, rx, ry, rz, noShadow){
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x || 0, y || 0, z || 0);
  m.scale.set(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz);
  m.rotation.set(rx || 0, ry || 0, rz || 0);
  m.castShadow = !noShadow;
  return m;
}

const FX_DUST = [0xfff2c8, 0xf3e2b0, 0xffffff, 0xe8d49a];
const FX_LEAF = [0x8ee060, 0x5fc24a, 0xb9ef7a, 0x3fa64a, 0xffe066];

function makeGrassSkirt(col, R){
  const g = new THREE.Group();
  const mat = toon(col || 0x5cb850);
  const rr = R || 0.85;
  for (let i = 0; i < 7; i++){
    const a = i / 7 * Math.PI * 2 + 0.3;
    const b = part(GEO.cone6, mat, Math.cos(a) * rr, 0.2, Math.sin(a) * rr, 0.15, 0.5 + (i % 3) * 0.12, 0.15, (i % 2 ? 0.28 : -0.22), a, 0.15, true);
    g.add(b);
  }
  return g;
}

function segDist(px, pz, ax, az, bx, bz){
  const vx = bx - ax, vz = bz - az;
  const l2 = vx * vx + vz * vz || 1;
  const t = U.clamp(((px - ax) * vx + (pz - az) * vz) / l2, 0, 1);
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

/* ---------------- cartoon face ---------------- */
function makeFace(opts){
  opts = opts || {};
  const eyeR = opts.eyeR || 0.2;
  const spread = opts.spread == null ? 0.34 : opts.spread;
  const browLen = opts.browLen || eyeR * 2.2;
  const browThick = opts.browThick || eyeR * 0.5;
  const g = new THREE.Group();
  const whiteMat = toon(opts.eyeCol || 0xffffff);
  const pupilMat = toon(opts.pupilCol || 0x2a211b);
  const browMat = toon(opts.browCol || 0x3a2a1c);
  const mouthMat = toon(opts.mouthCol || 0x3a2218);

  const pupils = [];
  const pupilBase = new THREE.Vector3(eyeR * 0.5, eyeR * 0.56, eyeR * 0.3);
  for (const side of [-1, 1]){
    const eye = part(GEO.sphere, whiteMat, side * spread, 0, 0, eyeR, eyeR * 1.12, eyeR * 0.6, 0, side * 0.16, 0, true);
    g.add(eye);
    const pupil = part(GEO.sphere, pupilMat, side * spread - side * eyeR * 0.05, -eyeR * 0.05, eyeR * 0.42, pupilBase.x, pupilBase.y, pupilBase.z, 0, 0, 0, true);
    g.add(pupil);
    pupils.push(pupil);
    /* tiny highlight */
    g.add(part(GEO.sphere, whiteMat, side * spread + eyeR * 0.12, eyeR * 0.14, eyeR * 0.6, eyeR * 0.14, eyeR * 0.14, eyeR * 0.1, 0, 0, 0, true));
  }

  const brows = [];
  for (const side of [-1, 1]){
    const piv = new THREE.Group();
    piv.position.set(side * spread, eyeR * 1.22, eyeR * 0.5);
    piv.add(part(GEO.box, browMat, 0, 0, 0, browLen, browThick, 0.07, 0, 0, 0, true));
    g.add(piv);
    brows.push(piv);
  }

  const arc = new THREE.TorusGeometry(eyeR * 0.78, eyeR * 0.15, 6, 14, Math.PI);
  const smile = part(arc, mouthMat, 0, -eyeR * 1.22, eyeR * 0.34, 1, 1, 1, 0, 0, Math.PI, true);
  const frown = part(arc, mouthMat, 0, -eyeR * 1.58, eyeR * 0.34, 0.82, 0.9, 1, 0, 0, 0, true);
  const open = part(GEO.sphere, mouthMat, 0, -eyeR * 1.52, eyeR * 0.3, eyeR * 0.66, eyeR * 0.78, eyeR * 0.28, 0, 0, 0, true);
  g.add(smile, frown, open);
  const openBase = open.scale.clone();

  const set = (mood) => {
    let bl = 0.16, br = -0.16, pm = 1, om = 1;
    let sm = false, fr = false, op = false;
    if (mood === 'calm'){ sm = true; }
    else if (mood === 'grumpy'){ bl = -0.3; br = 0.3; fr = true; }
    else if (mood === 'shout'){ bl = -0.55; br = 0.55; op = true; pm = 0.8; }
    else if (mood === 'dizzy'){ bl = 0.36; br = -0.36; op = true; pm = 0.45; om = 0.55; }
    brows[0].rotation.z = bl;
    brows[1].rotation.z = br;
    smile.visible = sm;
    frown.visible = fr;
    open.visible = op;
    open.scale.copy(openBase).multiplyScalar(om);
    for (const p of pupils) p.scale.copy(pupilBase).multiplyScalar(pm);
  };

  return { group: g, set: set };
}

/* ---------------- ground telegraphs ---------------- */
const _colA = new THREE.Color();
const _colB = new THREE.Color();

class TeleCircle {
  constructor(scene, radius){
    this.radius = radius;
    this.group = new THREE.Group();
    this.fillMat = new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide });
    const fill = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.97, 44), this.fillMat);
    fill.rotation.x = -Math.PI / 2;
    fill.renderOrder = 4;
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.93, radius, 56), this.ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 5;
    this.group.add(fill, ring);
    this.group.position.y = 0.07;
    this.group.visible = false;
    scene.add(this.group);
  }
  show(x, z){
    this.group.position.set(x, 0.07, z);
    this.group.visible = true;
  }
  progress(p, time){
    p = U.clamp(p, 0, 1);
    const c = this.fillMat.color.copy(_colA.set(0xffd84a)).lerp(_colB.set(0xff4a36), p);
    this.ringMat.color.copy(c);
    this.fillMat.opacity = 0.26 + 0.1 * Math.sin(time * 15) + 0.14 * p;
  }
  hide(){ this.group.visible = false; }
}

class TeleRect {
  constructor(scene, width, maxLen){
    this.width = width;
    this.maxLen = maxLen || 12;
    const mk = () => {
      const g = new THREE.PlaneGeometry(1, 1);
      g.translate(0, -0.5, 0);
      g.rotateX(-Math.PI / 2);
      return g;
    };
    this.group = new THREE.Group();
    this.outlineMat = new THREE.MeshBasicMaterial({ color: 0xff6a3a, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
    this.fillMat = new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });
    this.outline = new THREE.Mesh(mk(), this.outlineMat);
    this.outline.renderOrder = 4;
    this.fill = new THREE.Mesh(mk(), this.fillMat);
    this.fill.renderOrder = 5;
    this.fill.position.y = 0.012;
    this.group.add(this.outline, this.fill);
    this.group.position.y = 0.07;
    this.group.visible = false;
    this.len = 1;
    scene.add(this.group);
  }
  show(x, z, dirX, dirZ, len){
    this.len = len;
    this.group.position.set(x, 0.07, z);
    this.group.rotation.y = Math.atan2(dirX, dirZ);
    this.outline.scale.set(this.width + 0.24, 1, len);
    this.group.visible = true;
  }
  progress(p, time){
    p = U.clamp(p, 0, 1);
    this.fill.scale.set(Math.max(0.05, this.width * 0.8), 1, Math.max(0.05, this.len * p));
    const c = this.fillMat.color.copy(_colA.set(0xffd84a)).lerp(_colB.set(0xff4a36), p);
    this.fillMat.opacity = 0.34 + 0.1 * Math.sin(time * 15) + 0.14 * p;
    this.ringless();
    return c;
  }
  ringless(){}
  hide(){ this.group.visible = false; }
}

/* ============================================================
   BASE
   ============================================================ */
class HostileTree {
  constructor(game, def){
    this.game = game;
    this.type = def.type;
    this.index = def.i;
    this.x = def.x;
    this.z = def.z;
    this.blockR = 0.95;
    this.range = 3;
    this.phase = ((this.x * 1.37 + this.z * 0.71) % 6.283 + 6.283) % 6.283;
    this.state = 'idle';
    this.t = 0;
    this.cd = 0;
    this.mood = '';
    this.crown = null;
    this.face = null;
    this.teles = [];
    this.root = new THREE.Group();
    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.y = def.rot || 0;
    this.baseRotY = this.root.rotation.y;
    game.scene.add(this.root);
    this.build();
    this.reset();
  }

  get player(){ return this.game.player; }
  get smul(){ return this.game.diff.speed; }
  get zonesOn(){ return this.game.settings.zones; }

  distTo(x, z){ return Math.hypot(x - this.x, z - this.z); }

  setMood(m){
    if (this.mood === m) return;
    this.mood = m;
    if (this.face) this.face.set(m);
  }

  reset(){
    this.state = 'idle';
    this.t = 0;
    this.cd = 0.3;
    for (const t of this.teles) t.hide();
    this.setMood('calm');
    if (this.onReset) this.onReset();
  }

  sway(time, amp){
    if (!this.crown) return;
    const a = amp == null ? 0.008 : amp;
    this.crown.rotation.z = Math.sin(time * 1.5 + this.phase) * a;
    this.crown.rotation.x = Math.cos(time * 1.2 + this.phase * 1.3) * a * 0.8;
  }

  update(dt, time){
    if (this.cd > 0) this.cd -= dt;
    this.sway(time);
    if (this.state === 'idle') this.stIdle(dt, time);
    else if (this.state === 'windup') this.stWindup(dt, time);
    else if (this.state === 'attack') this.stAttack(dt, time);
    else if (this.state === 'recover') this.stRecover(dt, time);
  }

  /* ambient-only update used in the menu and after the run ends */
  idleOnly(dt, time){
    if (this.cd > 0) this.cd -= dt;
    this.sway(time);
    this.setMood('calm');
    if (this.onIdleOnly) this.onIdleOnly(dt, time);
  }

  stIdle(dt, time){
    const p = this.player;
    const d = p.alive ? this.distTo(p.x, p.z) : 999;
    this.setMood(d < this.range + 2.4 ? 'grumpy' : 'calm');
    if (p.alive && this.cd <= 0 && d <= this.range && this.canStart(d)){
      this.startWindup(time);
    }
  }

  canStart(){ return true; }
  startWindup(){ this.state = 'windup'; this.t = 0; }
  stWindup(){}
  stAttack(){}
  stRecover(){}

  /* 0 = calm, 1 = alerted, 2 = attacking (for the minimap) */
  threat(){
    if (this.state === 'windup' || this.state === 'attack') return 2;
    const p = this.player;
    if (p.alive && this.distTo(p.x, p.z) < this.range + 1.5) return 1;
    return 0;
  }
}

/* ============================================================
   ЁЛКА — smashes close targets with a huge wooden mallet
   ============================================================ */
class SpruceTree extends HostileTree {
  build(){
    this.name = 'Ёлка';
    this.range = 3.5;
    this.blockR = 0.95;
    this.smashR = 2.25;
    this.reach = 2.35;
    const g = this.root;
    g.add(part(GEO.cyl, toon(0x9a6a3c), 0, 0.5, 0, 0.32, 1.0, 0.32));
    g.add(makeGrassSkirt(0x4eb35a, 0.9));
    const crown = new THREE.Group();
    crown.position.y = 1.2;
    g.add(crown);
    this.crown = crown;
    const tiers = [
      [0.35, 1.72, 1.55, 0x2f9a5a],
      [1.18, 1.42, 1.42, 0x35a862],
      [1.95, 1.10, 1.32, 0x3cb46c],
      [2.62, 0.78, 1.38, 0x47c278]
    ];
    for (let i = 0; i < tiers.length; i++){
      const t = tiers[i];
      crown.add(part(GEO.cone, toon(t[3]), 0, t[0], 0, t[1], t[2], t[1], 0, i * 0.7, 0));
    }
    /* little cheerful baubles so the spruce looks friendly from afar */
    const bcol = [0xffd23f, 0xff7a6b, 0x7fd3ff, 0xffa8d0];
    for (let i = 0; i < 5; i++){
      const a = i * 1.35 + 0.4;
      const y = 0.7 + (i % 3) * 0.75;
      const r = 1.42 - (y - 0.7) * 0.33;
      crown.add(part(GEO.sphereLo, toon(bcol[i % 4]), Math.sin(a) * r, y, Math.cos(a) * r, 0.1, 0.1, 0.1, 0, 0, 0, true));
    }
    this.face = makeFace({ eyeR: 0.2, spread: 0.31, browCol: 0x1d3a2b, mouthCol: 0x3a2218, browLen: 0.42, browThick: 0.11 });
    this.face.group.position.set(0, 0.62, 1.22);
    this.face.group.rotation.x = -0.95;
    crown.add(this.face.group);

    this.armPivot = new THREE.Group();
    this.armPivot.position.set(0, 1.72, 0);
    g.add(this.armPivot);
    this.armPivot.add(part(GEO.cyl, toon(0x8a5e36), 0, 0, 0.78, 0.11, 1.58, 0.11, Math.PI / 2, 0, 0));
    this.armPivot.add(part(GEO.sphere, toon(0x6f9a4a), 0, 0, 1.55, 0.2, 0.2, 0.2));
    this.mallet = new THREE.Group();
    this.mallet.position.set(0, 0, 1.58);
    this.armPivot.add(this.mallet);
    this.mallet.add(part(GEO.cyl, toon(0xb07a45), 0, 0.7, 0, 0.075, 1.42, 0.075));
    this.mallet.add(part(GEO.cyl, toon(0xd09a5e), 0, 1.45, 0, 0.31, 1.25, 0.31, 0, 0, Math.PI / 2));
    for (const sx of [-1, 1]){
      this.mallet.add(part(GEO.cyl, toon(0xf0d29a), sx * 0.64, 1.45, 0, 0.32, 0.05, 0.32, 0, 0, Math.PI / 2));
    }
    this.tele = new TeleCircle(this.game.scene, this.smashR);
    this.teles.push(this.tele);
    this.cx = this.x;
    this.cz = this.z;
    this.aimYaw = 0;
    this.armYaw = this.baseRotY + 0.62;
    this.restYaw = this.baseRotY + 0.62;
  }

  onReset(){
    this.armYaw = this.restYaw;
    this.armPivot.rotation.y = 0.62;
    SpruceTree.pose(this, SpruceTree.READY);
    this.cx = this.x;
    this.cz = this.z;
  }

  static pose(tree, p){
    tree.armPivot.rotation.x = p.a;
    tree.mallet.rotation.x = p.m;
  }

  stIdle(dt, time){
    this.armYaw = U.dampAngle(this.armYaw, this.restYaw, 2.5, dt);
    this.armPivot.rotation.y = this.armYaw - this.baseRotY;
    super.stIdle(dt, time);
  }

  startWindup(){
    const p = this.player;
    this.state = 'windup';
    this.t = 0;
    this.aimYaw = Math.atan2(p.x - this.x, p.z - this.z);
    this.cx = this.x + Math.sin(this.aimYaw) * this.reach;
    this.cz = this.z + Math.cos(this.aimYaw) * this.reach;
    if (this.zonesOn) this.tele.show(this.cx, this.cz);
    this.game.sfx.play('smashWind', { vol: this.game.volAt(this.x, this.z) });
    this.setMood('grumpy');
  }

  stWindup(dt, time){
    const dur = 0.84 / this.smul;
    this.t += dt;
    const k = U.clamp(this.t / dur, 0, 1);
    this.armYaw = U.dampAngle(this.armYaw, this.aimYaw, 14, dt);
    this.armPivot.rotation.y = this.armYaw - this.baseRotY;
    const r = U.smooth(Math.min(1, k / 0.78));
    this.armPivot.rotation.x = U.lerp(SpruceTree.READY.a, SpruceTree.RAISED.a, r) + Math.sin(time * 55) * 0.02 * k;
    this.mallet.rotation.x = U.lerp(SpruceTree.READY.m, SpruceTree.RAISED.m, r);
    this.crown.rotation.z = Math.sin(time * 42) * 0.025 * k;
    if (this.zonesOn){
      this.tele.show(this.cx, this.cz);
      this.tele.progress(k, time);
    }
    this.setMood(k > 0.4 ? 'shout' : 'grumpy');
    if (this.t >= dur){
      this.state = 'attack';
      this.t = 0;
      this.armYaw = this.aimYaw;
      this.armPivot.rotation.y = this.armYaw - this.baseRotY;
      this.tele.hide();
    }
  }

  stAttack(dt){
    const dur = 0.11 / this.smul;
    this.t += dt;
    const k = U.clamp(this.t / dur, 0, 1);
    const kk = Math.pow(k, 0.8);
    this.armPivot.rotation.x = U.lerp(SpruceTree.RAISED.a, SpruceTree.SLAM.a, kk);
    this.mallet.rotation.x = U.lerp(SpruceTree.RAISED.m, SpruceTree.SLAM.m, kk);
    if (this.t >= dur) this._impact();
  }

  _impact(){
    const g = this.game, fx = g.world.fx;
    const cx = this.cx, cz = this.cz;
    fx.ring(cx, cz, 18, 0.45, FX_DUST, 6.0, 2.4, 0.55);
    fx.burst(cx, 0.3, cz, 14, FX_DUST, 4.2, 2.2, 0.55);
    fx.burst(cx, 0.5, cz, 10, FX_LEAF, 3.6, 3.0, 0.8);
    const near = Math.max(0, 1 - Math.hypot(g.player.x - cx, g.player.z - cz) / 16);
    g.shake(0.75 * near);
    g.sfx.play('smash', { vol: Math.max(0.25, g.volAt(cx, cz)) });
    g.popup(U.pick(['БАМ!', 'ХРЯСЬ!', 'БУХ!']), cx, 1.0, cz, '#ffb347', 1.15);
    if (g.player.alive && Math.hypot(g.player.x - cx, g.player.z - cz) < this.smashR) g.hitPlayer(this);
    this.state = 'recover';
    this.t = 0;
    this.setMood('grumpy');
  }

  stRecover(dt){
    const dur = 0.46 / this.smul;
    this.t += dt;
    const k = U.clamp(this.t / dur, 0, 1);
    const e = U.smooth(k);
    this.armPivot.rotation.x = U.lerp(SpruceTree.SLAM.a, SpruceTree.READY.a, e);
    this.mallet.rotation.x = U.lerp(SpruceTree.SLAM.m, SpruceTree.READY.m, e);
    if (k >= 1){
      this.state = 'idle';
      this.cd = 0.5 / this.smul;
    }
  }
}
SpruceTree.READY = { a: -0.22, m: -1.02 };
SpruceTree.RAISED = { a: -0.95, m: -2.3 };
SpruceTree.SLAM = { a: 0.62, m: 1.32 };

/* ============================================================
   ДУБ — shoots a cartoon revolver (aims with a red laser line)
   ============================================================ */
class OakTree extends HostileTree {
  build(){
    this.name = 'Дуб';
    this.range = 10.5;
    this.blockR = 1.05;
    this.muzzleR = 4.0;
    this.bulletSpeed = 13.0;
    this.aimWind = 0.85;
    this.lockLead = 0.24;
    const g = this.root;
    g.add(part(GEO.cyl, toon(0x9a6a3c), 0, 1.15, 0, 0.62, 2.3, 0.62));
    for (const a of [-0.55, 0.55]){
      g.add(part(GEO.cone, toon(0x8a5c33), Math.sin(a) * 0.55, 0.35, Math.cos(a) * 0.55, 0.32, 0.9, 0.32));
    }
    g.add(makeGrassSkirt(0x58b54a, 0.98));
    const crown = new THREE.Group();
    crown.position.y = 3.05;
    g.add(crown);
    this.crown = crown;
    const blobs = [
      [0, 0.35, 0, 1.5, 0.82, 0x4fae3f],
      [-1.02, 0.02, 0.08, 1.02, 0.8, 0x58b948],
      [1.05, 0.08, 0.12, 1.06, 0.8, 0x47a63a],
      [0.1, 0.95, 0.34, 0.96, 0.78, 0x60c24e]
    ];
    for (const b of blobs) crown.add(part(GEO.ico, toon(b[5]), b[0], b[1], b[2], b[3], b[3] * b[4], b[3], 0, b[0] + b[1], 0));
    /* sunny apples in the crown */
    for (const [ax, ay, az] of [[-1.15, 0.55, 0.75], [0.95, 0.7, 0.85], [0.2, 1.3, 0.95]]){
      crown.add(part(GEO.sphereLo, toon(0xff6b6b), ax, ay, az, 0.15, 0.15, 0.15, 0, 0, 0, true));
    }
    this.face = makeFace({ eyeR: 0.24, spread: 0.4, browCol: 0x4a3220, mouthCol: 0x3a2218, browLen: 0.52, browThick: 0.13 });
    this.face.group.position.set(0, 0.42, 1.3);
    this.face.group.rotation.x = -0.95;
    for (const s of [-1, 1]){
      this.face.group.add(part(GEO.sphere, toon(0x5a3c22), s * 0.25, -0.36, 0.12, 0.31, 0.1, 0.11, 0, 0, s * 0.35, true));
    }
    crown.add(this.face.group);

    this.gunPivot = new THREE.Group();
    this.gunPivot.position.set(0, 2.05, 0);
    this.gunPivot.rotation.y = 0.55;
    g.add(this.gunPivot);
    this.gunPivot.add(part(GEO.cyl, toon(0x8f6339), 0, 0, 1.6, 0.11, 2.6, 0.11, Math.PI / 2, 0, 0));
    this.gunPivot.add(part(GEO.sphere, toon(0x6f9a4a), 0, 0.02, 1.3, 0.19, 0.19, 0.19));
    const gun = new THREE.Group();
    gun.position.set(0, 0.05, 3.05);
    this.gunPivot.add(gun);
    this.gun = gun;
    gun.add(part(GEO.box, toon(0x4a5568), 0, 0, 0, 0.24, 0.28, 0.8));
    gun.add(part(GEO.cyl, toon(0x3a4456), 0, 0.07, 0.62, 0.08, 0.55, 0.08, Math.PI / 2, 0, 0));
    gun.add(part(GEO.cyl, toon(0xffb02e), 0, 0.07, 0.9, 0.105, 0.08, 0.105, Math.PI / 2, 0, 0));
    gun.add(part(GEO.box, toon(0x8a5a33), 0, -0.26, -0.2, 0.17, 0.38, 0.22, 0.35, 0, 0));
    gun.add(part(GEO.cyl, toon(0x5d6a80), 0, 0.0, 0.05, 0.17, 0.36, 0.17, Math.PI / 2, 0, 0));
    this.glowMesh = part(GEO.sphere, glow(0xffe066, { transparent: true, opacity: 0.9 }), 0, 0.07, 1.02, 0.1, 0.1, 0.1, 0, 0, 0, true);
    this.glowMesh.visible = false;
    gun.add(this.glowMesh);
    this.flash = part(GEO.sphere, glow(0xfff3a0, { transparent: true, opacity: 0.95 }), 0, 0.07, 1.2, 0.32, 0.32, 0.46, 0, 0, 0, true);
    this.flash.visible = false;
    gun.add(this.flash);

    this.tele = new TeleRect(this.game.scene, 0.16, 16);
    this.teles.push(this.tele);
    this.aimX = this.x;
    this.aimZ = this.z + 1;
    this.aimDirX = 0;
    this.aimDirZ = 1;
    this.locked = false;
    this.flashT = 0;
  }

  onReset(){
    this.gunPivot.rotation.y = 0.55;
    this.gun.position.z = 3.05;
    this.gun.rotation.x = 0;
    this.locked = false;
    this.flashT = 0;
    this.flash.visible = false;
    this.glowMesh.visible = false;
    this.aimDirX = 0;
    this.aimDirZ = 1;
  }

  stIdle(dt, time){
    this.gunPivot.rotation.y = U.dampAngle(this.gunPivot.rotation.y, 0.55, 2.5, dt);
    this.gun.rotation.x = U.damp(this.gun.rotation.x, 0, 8, dt);
    super.stIdle(dt, time);
  }

  canStart(d){
    return d > 1.8 && this.hasLOS();
  }

  hasLOS(){
    const p = this.player;
    for (const t of this.game.trees){
      if (t === this) continue;
      if (segDist(t.x, t.z, this.x, this.z, p.x, p.z) < t.blockR * 0.95) return false;
    }
    return true;
  }

  startWindup(){
    const p = this.player;
    this.state = 'windup';
    this.t = 0;
    this.locked = false;
    this.aimX = p.x;
    this.aimZ = p.z;
    this.game.sfx.play('aim', { vol: Math.max(0.15, this.game.volAt(this.x, this.z)) });
    this.setMood('grumpy');
  }

  stWindup(dt, time){
    const dur = this.aimWind / this.smul;
    const lockLead = this.lockLead / this.smul;
    const p = this.player;
    this.t += dt;
    const k = U.clamp(this.t / dur, 0, 1);
    if (!this.locked && p.alive){
      this.aimX = p.x;
      this.aimZ = p.z;
    }
    if (!this.locked && this.t >= dur - lockLead) this.locked = true;
    const yaw = Math.atan2(this.aimX - this.x, this.aimZ - this.z);
    if (this.locked) this.gunPivot.rotation.y = yaw;
    else this.gunPivot.rotation.y = U.dampAngle(this.gunPivot.rotation.y, yaw, 16, dt);
    const gy = this.gunPivot.rotation.y;
    const mx = this.x + Math.sin(gy) * this.muzzleR;
    const mz = this.z + Math.cos(gy) * this.muzzleR;
    let dx = this.aimX - mx, dz = this.aimZ - mz;
    const dl = Math.hypot(dx, dz) || 1;
    dx /= dl; dz /= dl;
    this.aimDirX = dx;
    this.aimDirZ = dz;
    if (this.zonesOn){
      this.tele.show(mx, mz, dx, dz, dl + 2.5);
      this.tele.progress(k, time);
    } else this.tele.hide();
    const rem = dur - this.t;
    if (rem < lockLead + 0.04){
      this.glowMesh.visible = true;
      const gs = 0.1 + 0.3 * U.clamp(1 - rem / (lockLead + 0.04), 0, 1);
      const wob = gs + Math.sin(time * 50) * 0.02;
      this.glowMesh.scale.set(wob, wob, wob);
    } else this.glowMesh.visible = false;
    this.setMood(k > 0.35 ? 'shout' : 'grumpy');
    this.crown.rotation.z = Math.sin(time * 25) * 0.012 * k;
    if (this.t >= dur) this._fire();
  }

  _fire(){
    const g = this.game;
    const gy = this.gunPivot.rotation.y;
    const mx = this.x + Math.sin(gy) * this.muzzleR;
    const mz = this.z + Math.cos(gy) * this.muzzleR;
    g.spawnBullet(this, mx, mz, this.aimDirX, this.aimDirZ, this.bulletSpeed);
    g.sfx.play('shot', { vol: Math.max(0.3, g.volAt(mx, mz)) });
    g.popup(U.pick(['ПИФ-ПАФ!', 'БАХ!', 'ПАФ!']), mx + this.aimDirX * 0.9, 2.3, mz + this.aimDirZ * 0.9, '#ff8a5c', 0.9);
    this.tele.hide();
    this.glowMesh.visible = false;
    this.flash.visible = true;
    this.flash.rotation.y = Math.random() * 6;
    this.flashT = 0.09;
    this.state = 'recover';
    this.t = 0;
    this.setMood('grumpy');
    g.shake(0.12 * Math.max(0, 1 - Math.hypot(g.player.x - mx, g.player.z - mz) / 16));
  }

  stRecover(dt){
    const dur = 0.95 / this.smul;
    this.t += dt;
    const rec = Math.max(0, 1 - this.t / 0.22);
    this.gun.position.z = 3.05 - 0.32 * rec;
    this.gun.rotation.x = -0.45 * rec;
    if (this.flashT > 0){
      this.flashT -= dt;
      if (this.flashT <= 0) this.flash.visible = false;
    }
    if (this.t >= dur){
      this.state = 'idle';
      this.cd = 0.22 / this.smul;
    }
  }
}

/* ============================================================
   БЕРЁЗА — spins its long branches like a whirlwind
   ============================================================ */
class BirchTree extends HostileTree {
  build(){
    this.name = 'Берёза';
    this.range = 3.0;
    this.blockR = 0.85;
    this.whirlR = 3.35;
    const g = this.root;
    g.add(part(GEO.cyl, toon(0xf3f1e4), 0, 1.65, 0, 0.27, 3.3, 0.27));
    const dash = toon(0x3c3832);
    for (let i = 0; i < 9; i++){
      const y = 0.4 + i * 0.33, a = i * 1.9 + 0.4, r = 0.275;
      g.add(part(GEO.box, dash, Math.sin(a) * r, y, Math.cos(a) * r, 0.22, 0.07, 0.05, 0, a, 0, true));
    }
    g.add(makeGrassSkirt(0x86cd5a, 0.7));
    const crown = new THREE.Group();
    crown.position.y = 3.3;
    g.add(crown);
    this.crown = crown;
    const blobs = [
      [0, 0.55, 0, 1.12, 0.85, 0x9bdb5a],
      [-0.78, 0.1, 0.05, 0.78, 0.85, 0x8ed152],
      [0.76, 0.16, 0.1, 0.82, 0.85, 0xa8e468],
      [0.05, 0.05, 0.8, 0.7, 0.8, 0x95d856]
    ];
    for (const b of blobs) crown.add(part(GEO.ico, toon(b[5]), b[0], b[1], b[2], b[3], b[3] * b[4], b[3], 0, b[0] * 2 + b[1], 0));
    this.face = makeFace({ eyeR: 0.19, spread: 0.3, browCol: 0x4a3a26, mouthCol: 0x4a2e22, browLen: 0.36, browThick: 0.09 });
    this.face.group.position.set(0, 0.42, 1.02);
    this.face.group.rotation.x = -0.95;
    crown.add(this.face.group);

    this.spinner = new THREE.Group();
    this.spinner.position.y = 1.82;
    this.spinner.rotation.x = -0.14;
    g.add(this.spinner);
    const leafMat = toon(0x86d45a);
    const leafMat2 = toon(0x9fe070);
    for (let i = 0; i < 4; i++){
      const arm = new THREE.Group();
      arm.rotation.y = i * Math.PI / 2 + 0.35;
      arm.add(part(GEO.cyl, toon(0xb99f6c), 0, 0, 1.75, 0.06, 3.0, 0.06, Math.PI / 2, 0, 0));
      arm.add(part(GEO.ico, leafMat, 0, 0.02, 3.05, 0.4, 0.22, 0.56, 0, 0.5, 0));
      arm.add(part(GEO.ico, leafMat2, 0, 0.05, 2.55, 0.3, 0.18, 0.42, 0, -0.4, 0));
      this.spinner.add(arm);
    }
    this.tele = new TeleCircle(this.game.scene, this.whirlR);
    this.teles.push(this.tele);
    this.whirlFx = 0;
  }

  onReset(){
    this.spinner.rotation.y = 0.35;
    this.whirlFx = 0;
  }

  startWindup(){
    this.state = 'windup';
    this.t = 0;
    this.game.sfx.play('rustle', { vol: this.game.volAt(this.x, this.z) });
    this.setMood('grumpy');
  }

  stWindup(dt, time){
    const dur = 0.6 / this.smul;
    this.t += dt;
    const k = U.clamp(this.t / dur, 0, 1);
    this.spinner.rotation.y += dt * (1.5 + 10 * k * k);
    this.crown.rotation.z = Math.sin(time * 38) * 0.035 * k;
    if (this.zonesOn){
      this.tele.show(this.x, this.z);
      this.tele.progress(k, time);
    }
    this.setMood(k > 0.5 ? 'shout' : 'grumpy');
    if (this.t >= dur){
      this.state = 'attack';
      this.t = 0;
      this.whirlFx = 0;
      this.game.sfx.play('whirl', { vol: this.game.volAt(this.x, this.z) });
    }
  }

  stAttack(dt, time){
    const dur = 0.95 / this.smul;
    this.t += dt;
    const k = U.clamp(this.t / dur, 0, 1);
    const sp = 22 * (0.75 + 0.25 * Math.sin(Math.PI * k));
    this.spinner.rotation.y += dt * sp;
    this.crown.rotation.z = Math.sin(time * 30) * 0.02;
    if (this.zonesOn){
      this.tele.show(this.x, this.z);
      this.tele.progress(1, time);
    } else this.tele.hide();
    this.whirlFx -= dt;
    if (this.whirlFx <= 0){
      this.whirlFx = 0.045;
      const fx = this.game.world.fx;
      const a = this.spinner.rotation.y + 0.35 + Math.floor(Math.random() * 4) * Math.PI / 2;
      const r = 2.4 + Math.random() * 0.8;
      const px = this.x + Math.sin(a) * r, pz = this.z + Math.cos(a) * r;
      const tx = Math.cos(a), tz = -Math.sin(a);
      fx.spawn(px, 1.7, pz, tx * 5.5, 1.5 + Math.random(), tz * 5.5, FX_LEAF[(Math.random() * FX_LEAF.length) | 0], 0.6, 4);
    }
    const p = this.player;
    if (p.alive && this.distTo(p.x, p.z) < this.whirlR + 0.05) this.game.hitPlayer(this);
    if (this.t >= dur){
      this.state = 'recover';
      this.t = 0;
      this.tele.hide();
      this.setMood('dizzy');
    }
  }

  stRecover(dt){
    const dur = 0.5 / this.smul;
    this.t += dt;
    const k = U.clamp(this.t / dur, 0, 1);
    const slow = Math.max(0, 1 - k);
    this.spinner.rotation.y += dt * 22 * slow * slow;
    if (this.t >= dur){
      this.state = 'idle';
      this.cd = 0.35 / this.smul;
    }
  }
}

/* ============================================================
   СОСНА — drops three heavy pine cones on predicted spots
   ============================================================ */
class PineTree extends HostileTree {
  build(){
    this.name = 'Сосна';
    this.range = 9.0;
    this.blockR = 1.0;
    this.coneR = 1.08;
    const g = this.root;
    g.add(part(GEO.cyl, toon(0xb0713f), 0, 2.2, 0, 0.34, 4.4, 0.34));
    for (let i = 0; i < 4; i++) g.add(part(GEO.cyl, toon(0x9a5f35), 0, 0.85 + i * 0.85, 0, 0.36, 0.09, 0.36, 0, 0, 0, true));
    g.add(makeGrassSkirt(0x62bc49, 0.8));
    const crown = new THREE.Group();
    crown.position.y = 3.85;
    g.add(crown);
    this.crown = crown;
    const blobs = [
      [0, 0.5, 0, 1.08, 0.78, 0x3a9a68],
      [-0.66, 0.02, 0.12, 0.74, 0.78, 0x44a672],
      [0.68, 0.06, 0.06, 0.78, 0.78, 0x32905f],
      [0.02, 1.2, 0, 0.62, 0.8, 0x4db07c]
    ];
    for (const b of blobs) crown.add(part(GEO.ico, toon(b[5]), b[0], b[1], b[2], b[3], b[3] * b[4], b[3], 0, b[0] + b[1] * 2, 0));
    this.face = makeFace({ eyeR: 0.2, spread: 0.3, browCol: 0x1f3d30, mouthCol: 0x33231a, browLen: 0.4, browThick: 0.1 });
    this.face.group.position.set(0, 0.4, 0.98);
    this.face.group.rotation.x = -0.95;
    crown.add(this.face.group);

    this.cones = [];
    for (let i = 0; i < 3; i++){
      const cg = new THREE.Group();
      cg.add(part(GEO.ico, toon(0x8a5a33), 0, 0, 0, 0.46, 0.6, 0.46));
      for (let k = 0; k < 6; k++){
        const a = k * Math.PI / 3;
        cg.add(part(GEO.sphereLo, toon(0xa9744a), Math.cos(a) * 0.3, -0.3 + k * 0.12, Math.sin(a) * 0.3, 0.18, 0.14, 0.18, 0, 0, 0, true));
      }
      cg.add(part(GEO.sphereLo, toon(0x6b8f4a), 0, 0.62, 0, 0.16, 0.12, 0.16, 0, 0, 0, true));
      cg.visible = false;
      cg.position.set(0, -50, 0);
      this.game.scene.add(cg);
      const tele = new TeleCircle(this.game.scene, this.coneR);
      this.teles.push(tele);
      this.cones.push({ g: cg, tele: tele, active: false, phase: 'fall', t: 0, dur: 0.95, x: 0, z: 0, landT: 0 });
    }
    this.volleyPop = false;
  }

  onReset(){
    this.cd = 0.5;
    for (const c of this.cones){
      c.active = false; c.phase = 'fall'; c.t = 0; c.landT = 0;
      c.g.visible = false; c.g.position.set(0, -50, 0); c.g.scale.setScalar(1);
      c.tele.hide();
    }
    this.volleyPop = false;
  }

  update(dt, time){
    this.updateCones(dt, time);
    super.update(dt, time);
  }

  idleOnly(dt, time){
    super.idleOnly(dt, time);
    this.updateCones(dt, time);
  }

  startWindup(){
    this.state = 'windup';
    this.t = 0;
    this.setMood('grumpy');
    this.game.sfx.play('rustle', { vol: this.game.volAt(this.x, this.z) * 0.9 });
  }

  stWindup(dt, time){
    const dur = 0.42 / this.smul;
    this.t += dt;
    const k = U.clamp(this.t / dur, 0, 1);
    this.crown.rotation.z = Math.sin(time * 56) * 0.06 * (0.4 + k);
    this.crown.rotation.x = Math.cos(time * 49) * 0.045 * (0.4 + k);
    this.setMood('shout');
    if (this.t >= dur) this._launchVolley();
  }

  _launchVolley(){
    const p = this.player, g = this.game;
    const vx = p.vx || 0, vz = p.vz || 0;
    const sp = Math.hypot(vx, vz);
    let dx = 0, dz = 1, lead = 0;
    if (sp > 1.0){
      dx = vx / sp; dz = vz / sp;
      lead = U.clamp(sp * 0.9, 1.2, 7.0);
    }
    const px = -dz, pz = dx;
    const pts = lead > 0
      ? [[p.x + dx * lead + px * 0.9, p.z + dz * lead + pz * 0.9], [p.x + dx * lead, p.z + dz * lead], [p.x + dx * lead - px * 0.9, p.z + dz * lead - pz * 0.9]]
      : [[p.x + 0.9, p.z], [p.x, p.z], [p.x - 0.9, p.z]];
    for (let i = 0; i < 3; i++){
      const c = this.cones[i];
      const tp = { x: pts[i][0], z: pts[i][1] };
      g.world.clampPoint(tp, 1.0);
      c.active = true; c.phase = 'fall'; c.t = 0; c.dur = 0.95 / this.smul; c.x = tp.x; c.z = tp.z; c.landT = 0;
      c.g.visible = true;
      c.g.position.set(tp.x, 18, tp.z);
      c.g.scale.setScalar(1.1);
      c.g.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      c.tele.hide();
    }
    this.volleyPop = false;
    g.sfx.play('lob', { vol: g.volAt(p.x, p.z) });
    this.state = 'recover';
    this.t = 0;
    this.setMood('grumpy');
  }

  updateCones(dt, time){
    const g = this.game, fx = g.world.fx, p = g.player;
    for (const c of this.cones){
      if (!c.active) continue;
      if (c.phase === 'fall'){
        c.t += dt;
        const k = U.clamp(c.t / c.dur, 0, 1);
        c.g.position.y = 18 * (1 - k * k) + 0.1;
        c.g.rotation.x += dt * 6;
        c.g.rotation.z += dt * 4.5;
        if (this.zonesOn){
          c.tele.show(c.x, c.z);
          c.tele.progress(k, time);
        } else c.tele.hide();
        if (k >= 1){
          c.phase = 'land'; c.landT = 0; c.t = 0;
          c.g.position.y = 0.62;
          c.g.rotation.set(0.35, c.g.rotation.y, 0.25);
          c.g.scale.set(1.15, 1.0, 1.15);
          c.tele.hide();
          fx.ring(c.x, c.z, 10, 0.35, FX_DUST, 4.8, 2.2, 0.5);
          fx.burst(c.x, 0.4, c.z, 9, FX_DUST.concat(FX_LEAF), 3.6, 2.6, 0.6);
          g.sfx.play('coneHit', { vol: Math.max(0.2, g.volAt(c.x, c.z)) });
          g.shake(0.35 * Math.max(0, 1 - Math.hypot(p.x - c.x, p.z - c.z) / 14));
          if (!this.volleyPop){
            this.volleyPop = true;
            g.popup(U.pick(['БУМ!', 'БАМ!', 'ШЛЁП!']), c.x, 1.0, c.z, '#ffb347', 1.1);
          }
          if (p.alive && Math.hypot(p.x - c.x, p.z - c.z) < this.coneR) g.hitPlayer(this);
        }
      } else {
        c.landT += dt;
        if (c.landT > 0.55){
          const s = 1 - U.clamp((c.landT - 0.55) / 0.25, 0, 1);
          c.g.scale.set(1.15 * s, 1.0 * s, 1.15 * s);
          if (c.landT > 0.8){
            c.active = false;
            c.g.visible = false;
            c.g.position.set(0, -50, 0);
          }
        }
      }
    }
  }

  stRecover(dt){
    const dur = 1.3 / this.smul;
    this.t += dt;
    if (this.t >= dur){
      this.state = 'idle';
      this.cd = 1.3 / this.smul;
    }
  }
}

/* ============================================================
   ИВА — sends a wave of root spikes along a line
   ============================================================ */
class WillowTree extends HostileTree {
  build(){
    this.name = 'Ива';
    this.range = 8.8;
    this.blockR = 1.0;
    this.lineW = 1.5;
    this.maxLen = 10.5;
    const g = this.root;
    g.add(part(GEO.cyl, toon(0x9c7a55), 0, 1.3, 0, 0.56, 2.6, 0.56));
    for (let i = 0; i < 4; i++){
      const a = i * Math.PI / 2 + 0.4;
      const rt = part(GEO.cone, toon(0x87674a), Math.sin(a) * 0.85, 0.32, Math.cos(a) * 0.85, 0.34, 1.0, 0.34);
      rt.rotation.set(Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6);
      g.add(rt);
    }
    const crown = new THREE.Group();
    crown.position.y = 3.25;
    g.add(crown);
    this.crown = crown;
    const blobs = [
      [0, 0.25, 0, 1.72, 0.62, 0x7cc47a],
      [0.95, 0.0, 0.15, 0.95, 0.62, 0x8ad186],
      [-0.92, 0.05, -0.08, 1.0, 0.62, 0x6fba74],
      [0.05, 0.75, 0.1, 0.95, 0.6, 0x93d68e]
    ];
    for (const b of blobs) crown.add(part(GEO.ico, toon(b[5]), b[0], b[1], b[2], b[3], b[3] * b[4], b[3], 0, b[0] + b[1], 0));
    this.strands = [];
    const scol = [0x8fd48a, 0x77c27c, 0xa3dd95, 0x86cf80];
    for (let i = 0; i < 10; i++){
      const a = i / 10 * Math.PI * 2 + 0.2;
      const r = 1.32 + (i % 3) * 0.17;
      const len = 2.0 + (i % 4) * 0.24;
      const pivot = new THREE.Group();
      pivot.position.set(Math.cos(a) * r, -0.12, Math.sin(a) * r);
      pivot.add(part(GEO.cone6, toon(scol[i % 4]), 0, -len / 2, 0, 0.18, len, 0.18, Math.PI, 0, 0));
      crown.add(pivot);
      this.strands.push({ pivot: pivot, phase: i * 1.3, len: len });
    }
    this.face = makeFace({ eyeR: 0.22, spread: 0.36, browCol: 0x2f5a40, mouthCol: 0x2e3d2a, browLen: 0.46, browThick: 0.11 });
    this.face.group.position.set(0, 0.4, 1.62);
    this.face.group.rotation.x = -0.95;
    crown.add(this.face.group);

    this.spikes = [];
    for (let i = 0; i < 9; i++){
      const sp = part(GEO.cone, i % 2 ? toon(0x6b4a2e) : toon(0x87613d), 0, -50, 0, 0.36, 1.25, 0.36, 0, i * 1.1, 0);
      sp.visible = false;
      this.game.scene.add(sp);
      this.spikes.push({ m: sp, active: false, appeared: false, t: 0, s: 0, x: 0, z: 0 });
    }
    this.tele = new TeleRect(this.game.scene, this.lineW, this.maxLen + 1);
    this.teles.push(this.tele);
    this.dirX = 0;
    this.dirZ = 1;
    this.lineLen = 0;
  }

  onReset(){
    for (const sp of this.spikes){
      sp.active = false; sp.appeared = false; sp.t = 0;
      sp.m.visible = false; sp.m.position.set(0, -50, 0); sp.m.scale.setScalar(1);
    }
    this.dirX = 0;
    this.dirZ = 1;
    this.lineLen = 0;
  }

  sway(time, amp){
    super.sway(time, amp);
    for (const st of this.strands){
      st.pivot.rotation.z = Math.sin(time * 1.9 + st.phase) * 0.07;
      st.pivot.rotation.x = Math.cos(time * 1.4 + st.phase * 1.4) * 0.06;
    }
  }

  startWindup(){
    const p = this.player;
    const d = Math.max(0.01, this.distTo(p.x, p.z));
    this.state = 'windup';
    this.t = 0;
    this.dirX = (p.x - this.x) / d;
    this.dirZ = (p.z - this.z) / d;
    this.lineLen = U.clamp(d + 1.8, 2.5, this.maxLen);
    if (this.zonesOn) this.tele.show(this.x, this.z, this.dirX, this.dirZ, this.lineLen);
    this.game.sfx.play('whipWind', { vol: this.game.volAt(this.x, this.z) });
    this.setMood('grumpy');
  }

  stWindup(dt, time){
    const dur = 0.86 / this.smul;
    this.t += dt;
    const k = U.clamp(this.t / dur, 0, 1);
    this.crown.rotation.z = Math.sin(time * 30) * 0.03 * k;
    for (const st of this.strands){
      st.pivot.rotation.z = Math.sin(time * 11 + st.phase) * 0.28 * k;
      st.pivot.rotation.x = Math.cos(time * 10 + st.phase * 1.4) * 0.26 * k;
    }
    if (this.zonesOn){
      this.tele.show(this.x, this.z, this.dirX, this.dirZ, this.lineLen);
      this.tele.progress(k, time);
    }
    this.setMood(k > 0.45 ? 'shout' : 'grumpy');
    if (this.t >= dur) this._erupt();
  }

  _erupt(){
    const g = this.game;
    this.state = 'attack';
    this.t = 0;
    this.tele.hide();
    const n = this.spikes.length;
    for (let i = 0; i < n; i++){
      const sp = this.spikes[i];
      sp.s = 0.9 + i * (this.lineLen - 0.9) / (n - 1);
      sp.x = this.x + this.dirX * sp.s;
      sp.z = this.z + this.dirZ * sp.s;
      sp.active = true; sp.appeared = false; sp.t = 0;
      sp.m.position.set(sp.x, 0.3, sp.z);
      sp.m.scale.set(0.01, 0.01, 0.01);
      sp.m.visible = true;
    }
    g.sfx.play('whip', { vol: g.volAt(this.x + this.dirX * 3, this.z + this.dirZ * 3) });
    g.popup(U.pick(['ХЛЫСТЬ!', 'ХРУСЬ!', 'ВЖУХ!']), this.x + this.dirX * this.lineLen * 0.62, 1.1, this.z + this.dirZ * this.lineLen * 0.62, '#c98f52', 1.05);
  }

  stAttack(dt){
    const g = this.game, fx = g.world.fx, p = g.player;
    this.t += dt;
    const waveS = this.t * 26;
    for (const sp of this.spikes){
      if (!sp.active) continue;
      if (!sp.appeared){
        if (waveS >= sp.s){
          sp.appeared = true;
          sp.t = 0;
          fx.burst(sp.x, 0.15, sp.z, 5, FX_DUST, 2.6, 2.4, 0.45);
        } else continue;
      }
      sp.t += dt;
      const grow = U.clamp(sp.t / 0.07, 0, 1);
      let sy = grow * 1.15;
      if (sp.t > 0.46) sy *= Math.max(0, 1 - (sp.t - 0.46) / 0.26);
      if (sp.t > 0.72 || sy <= 0.004){
        sp.active = false;
        sp.m.visible = false;
        sp.m.position.set(0, -50, 0);
        continue;
      }
      sp.m.scale.set(Math.min(1, 0.4 + grow), sy, Math.min(1, 0.4 + grow));
      sp.m.position.y = 0.62 * sy;
      if (sp.t < 0.6 && p.alive && Math.hypot(p.x - sp.x, p.z - sp.z) < 0.82) g.hitPlayer(this);
    }
    if (this.t >= this.lineLen / 26 + 0.78){
      this.state = 'recover';
      this.t = 0;
      this.setMood('grumpy');
    }
  }

  stRecover(dt){
    const dur = 0.42 / this.smul;
    this.t += dt;
    if (this.t >= dur){
      this.state = 'idle';
      this.cd = 0.85 / this.smul;
    }
  }
}

/* ============================================================
   LAYOUT
   ============================================================ */
const TREE_INFO = {
  spruce: { name: 'Ёлка', hint: 'прибивает огромной колотушкой, если подойти близко' },
  oak: { name: 'Дуб', hint: 'стреляет из пистолета с дальней дистанции' },
  birch: { name: 'Берёза', hint: 'раскручивает ветви-вихрь вокруг себя' },
  pine: { name: 'Сосна', hint: 'сбрасывает тяжёлые шишки прямо на голову' },
  willow: { name: 'Ива', hint: 'бьёт корнями-шипами по линии' }
};

/* u — доля пути от старта до выхода, off — смещение от тропинки (+ вправо по ходу) */
const TREE_LAYOUT = [
  { type: 'oak',    u: 0.100, off: -6.4 },
  { type: 'spruce', u: 0.165, off:  3.1 },
  { type: 'oak',    u: 0.210, off:  7.6 },
  { type: 'birch',  u: 0.250, off: -3.0 },
  { type: 'pine',   u: 0.315, off:  5.2 },
  { type: 'willow', u: 0.360, off: -3.2 },
  { type: 'oak',    u: 0.410, off:  3.3 },
  { type: 'birch',  u: 0.440, off: -6.0 },
  { type: 'spruce', u: 0.470, off: -3.3 },
  { type: 'spruce', u: 0.520, off:  3.3 },
  { type: 'oak',    u: 0.545, off: -7.8 },
  { type: 'birch',  u: 0.600, off:  3.2 },
  { type: 'pine',   u: 0.635, off: -5.8 },
  { type: 'willow', u: 0.675, off:  3.3 },
  { type: 'oak',    u: 0.720, off:  7.8 },
  { type: 'spruce', u: 0.765, off: -3.2 },
  { type: 'pine',   u: 0.790, off:  6.0 },
  { type: 'birch',  u: 0.825, off:  3.2 },
  { type: 'oak',    u: 0.860, off: -3.4 },
  { type: 'willow', u: 0.895, off: -3.2 },
  { type: 'spruce', u: 0.905, off:  3.4 },
  { type: 'birch',  u: 0.945, off:  3.6 },
  { type: 'oak',    u: 0.985, off:  5.2 },
  /* scattered meadow guards so cutting through the grass is not a free pass */
  { type: 'oak',    x: 11,    z: 25 },
  { type: 'pine',   x: 19.5,  z: 15 },
  { type: 'oak',    x: 20.5,  z: -18 },
  { type: 'pine',   x: -19,   z: -5 },
  { type: 'oak',    x: -2,    z: -5.5 },
  { type: 'spruce', x: -20.5, z: 28.5 },
  { type: 'pine',   x: 2.5,   z: 24.5 },
  { type: 'birch',  x: -20.5, z: -17 },
  { type: 'oak',    x: -22.5, z: 0.5 },
  { type: 'pine',   x: 21,    z: 27.5 },
  { type: 'oak',    x: -21,   z: 6 },
  { type: 'pine',   x: 20.5,  z: 7 }
];

const TREE_CLASSES = {
  spruce: SpruceTree,
  oak: OakTree,
  birch: BirchTree,
  pine: PineTree,
  willow: WillowTree
};

function createTrees(game){
  const list = [];
  for (let i = 0; i < TREE_LAYOUT.length; i++){
    const d = TREE_LAYOUT[i];
    let x, z;
    if (d.u != null){
      const p = game.world.at(d.u);
      x = p.x + p.nx * d.off;
      z = p.z + p.nz * d.off;
    } else {
      x = d.x;
      z = d.z;
    }
    const rnd = U.rng(0x1000 + i * 977);
    const def = { type: d.type, x: x, z: z, i: i, rot: d.type === 'oak' ? 0 : (rnd() - 0.5) * 0.5 };
    const Cls = TREE_CLASSES[d.type];
    const t = new Cls(game, def);
    const p = { x: t.x, z: t.z };
    game.world.clampPoint(p, 2.2);
    if (Math.hypot(p.x - t.x, p.z - t.z) > 0.05){
      t.x = p.x;
      t.z = p.z;
      t.root.position.set(t.x, 0, t.z);
    }
    list.push(t);
  }
  return list;
}
