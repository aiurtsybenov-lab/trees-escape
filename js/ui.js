'use strict';

/* ============================================================
   UI: screens, settings, HUD, hearts, floating popups, minimap
   ============================================================ */

const UI_ICONS = {
  soundOn: '<svg viewBox="0 0 24 24"><path d="M3.5 9.2v5.6h3.8l4.9 4V5.2l-4.9 4H3.5z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M15.4 8.7c1.3 1.9 1.3 4.7 0 6.6M18 6.2c2.5 3.3 2.5 8.3 0 11.6" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24"><path d="M3.5 9.2v5.6h3.8l4.9 4V5.2l-4.9 4H3.5z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M15.6 9.2l5 5.6M20.6 9.2l-5 5.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20.6S3.9 15.6 2.1 10.9C.7 7.2 3 3.9 6.6 3.9c2.2 0 4.2 1.1 5.4 3 1.2-1.9 3.2-3 5.4-3 3.6 0 5.9 3.3 4.5 7C20.1 15.6 12 20.6 12 20.6z"/></svg>'
};

const _popV = new THREE.Vector3();

function _easeOutBack(x){
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/* ---------------- minimap ---------------- */
class MiniMap {
  constructor(canvas, world){
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.world = world;
    this.W = canvas.width;
    this.H = canvas.height;
    const wx0 = -27, wx1 = 27, wz0 = -40.5, wz1 = 42.5;
    this.s = Math.min(this.W / (wx1 - wx0), this.H / (wz1 - wz0));
    this.ox = (this.W - (wx1 - wx0) * this.s) / 2 - wx0 * this.s;
    this.oz = (this.H - (wz1 - wz0) * this.s) / 2 - wz0 * this.s;
    this.bg = document.createElement('canvas');
    this.bg.width = this.W;
    this.bg.height = this.H;
    this._typeColor = {
      spruce: '#2f8f57',
      oak: '#6fae3a',
      birch: '#b9d95c',
      pine: '#3f9b86',
      willow: '#7cc47a'
    };
    this._renderBg();
  }

  X(x){ return this.ox + x * this.s; }
  Z(z){ return this.oz + z * this.s; }

  _roundRect(g, x, y, w, h, r){
    const rr = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.lineTo(x + w - rr, y);
    g.quadraticCurveTo(x + w, y, x + w, y + rr);
    g.lineTo(x + w, y + h - rr);
    g.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    g.lineTo(x + rr, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - rr);
    g.lineTo(x, y + rr);
    g.quadraticCurveTo(x, y, x + rr, y);
    g.closePath();
  }

  _tracePath(g, close){
    const pts = this.world.samples;
    g.beginPath();
    for (let i = 0; i < pts.length; i += 4){
      const p = pts[i];
      if (i === 0) g.moveTo(this.X(p.x), this.Z(p.z));
      else g.lineTo(this.X(p.x), this.Z(p.z));
    }
    const last = pts[pts.length - 1];
    g.lineTo(this.X(last.x), this.Z(last.z));
    if (close) g.closePath();
  }

  _renderBg(){
    const g = this.bg.getContext('2d');
    const W = this.W, H = this.H, s = this.s, b = this.world.bounds;
    const rnd = U.rng(0x51a7);

    /* sky + meadow */
    g.fillStyle = '#bfe7f4';
    g.fillRect(0, 0, W, H);
    const mx = this.X(b.cx - b.hx), mz = this.Z(b.cz - b.hz);
    const mw = b.hx * 2 * s, mh = b.hz * 2 * s, mr = b.r * s;

    g.save();
    g.shadowColor = 'rgba(30, 70, 40, 0.28)';
    g.shadowBlur = 10;
    g.shadowOffsetY = 4;
    this._roundRect(g, mx, mz, mw, mh, mr);
    g.fillStyle = '#c9eaa2';
    g.fill();
    g.restore();
    this._roundRect(g, mx, mz, mw, mh, mr);
    g.lineWidth = 7;
    g.strokeStyle = '#79bd63';
    g.stroke();
    this._roundRect(g, mx + 6, mz + 6, mw - 12, mh - 12, Math.max(4, mr - 6));
    g.lineWidth = 2.5;
    g.strokeStyle = 'rgba(255,255,255,0.6)';
    g.setLineDash([9, 9]);
    g.stroke();
    g.setLineDash([]);

    /* border forest dots */
    const per = roundedPerimeter(b, 2.3, 3.1);
    g.fillStyle = 'rgba(72, 140, 86, 0.85)';
    for (const pt of per){
      g.beginPath();
      g.arc(this.X(pt[0]), this.Z(pt[1]), 5.2, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(126, 190, 110, 0.9)';
    for (let i = 0; i < per.length; i += 3){
      const pt = per[i];
      g.beginPath();
      g.arc(this.X(pt[0]) - 1.2, this.Z(pt[1]) - 1.2, 2.2, 0, Math.PI * 2);
      g.fill();
    }

    /* flowers inside the meadow, away from the path */
    const samples = this.world.samples;
    const fx = [], fcol = ['#ffffff', '#ffe066', '#ffb3d1', '#ffffff', '#ffd0e2'];
    let guard = 0;
    while (fx.length < 34 && guard++ < 400){
      const x = b.cx - b.hx + 3 + rnd() * (b.hx * 2 - 6);
      const z = b.cz - b.hz + 3 + rnd() * (b.hz * 2 - 6);
      /* rounded rect check */
      const qx = U.clamp(x - b.cx, -(b.hx - b.r), b.hx - b.r);
      const qz = U.clamp(z - b.cz, -(b.hz - b.r), b.hz - b.r);
      if (Math.hypot(x - b.cx - qx, z - b.cz - qz) > b.r - 3) continue;
      let near = 1e9;
      for (let i = 0; i < samples.length; i += 3){
        const d = Math.hypot(x - samples[i].x, z - samples[i].z);
        if (d < near) near = d;
      }
      if (near < 3.4) continue;
      fx.push([x, z]);
    }
    for (let i = 0; i < fx.length; i++){
      g.fillStyle = fcol[i % fcol.length];
      g.beginPath();
      g.arc(this.X(fx[i][0]), this.Z(fx[i][1]), 2.6, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(240, 150, 40, 0.9)';
      g.beginPath();
      g.arc(this.X(fx[i][0]), this.Z(fx[i][1]), 1.1, 0, Math.PI * 2);
      g.fill();
    }

    /* the path */
    g.lineJoin = 'round';
    g.lineCap = 'round';
    this._tracePath(g, false);
    g.lineWidth = (WORLD_CFG.PATH_HALF * 2 + 0.8) * s;
    g.strokeStyle = '#cfa96a';
    g.stroke();
    this._tracePath(g, false);
    g.lineWidth = WORLD_CFG.PATH_HALF * 2 * s;
    g.strokeStyle = '#f8e7bc';
    g.stroke();
    this._tracePath(g, false);
    g.lineWidth = 2.5;
    g.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    g.setLineDash([8, 10]);
    g.stroke();
    g.setLineDash([]);

    /* spawn plaza */
    const sp = this.world.spawn;
    g.fillStyle = '#f8e7bc';
    g.strokeStyle = '#cfa96a';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(this.X(sp.x), this.Z(sp.z), 2.3 * s, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    /* start mark */
    g.fillStyle = '#4f9ff0';
    g.strokeStyle = '#2b3a4a';
    g.lineWidth = 2.6;
    g.beginPath();
    g.arc(this.X(sp.x), this.Z(sp.z), 7, 0, Math.PI * 2);
    g.fill();
    g.stroke();

    /* exit plaza */
    const ex = this.world.exit;
    g.fillStyle = '#ffe6a6';
    g.strokeStyle = '#e29a3a';
    g.lineWidth = 3.6;
    g.beginPath();
    g.arc(this.X(ex.x), this.Z(ex.z), ex.r * s + 2, 0, Math.PI * 2);
    g.fill();
    g.stroke();

    /* rainbow arc behind the gate */
    const gx = this.X(ex.x), gz = this.Z(ex.gateZ);
    const rainbow = ['#ff6b6b', '#ff9f43', '#ffe066', '#6fd96a', '#5aa9ff', '#a78bfa'];
    g.lineWidth = 3.4;
    for (let i = 0; i < rainbow.length; i++){
      g.strokeStyle = rainbow[i];
      g.beginPath();
      g.arc(gx, gz, 36 - i * 3.6, Math.PI * 1.08, Math.PI * 1.92);
      g.stroke();
    }
    /* gate */
    g.fillStyle = '#fff7e3';
    g.strokeStyle = '#3b2a1e';
    g.lineWidth = 3.2;
    this._roundRect(g, gx - 15, gz - 8, 30, 14, 4);
    g.fill();
    g.stroke();
  }

  draw(player, trees, time, exit){
    const g = this.ctx, W = this.W;
    g.clearRect(0, 0, W, this.H);
    g.drawImage(this.bg, 0, 0);

    /* exit chevron pulse */
    const ex = this.X(exit.x), ez = this.Z(exit.z);
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
    g.strokeStyle = 'rgba(255, 120, 70, ' + (0.55 + 0.4 * pulse).toFixed(3) + ')';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(ex, ez, 15 + pulse * 8, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#ff7a59';
    g.strokeStyle = '#3b2a1e';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(ex, ez, 12, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#fff';
    g.font = '700 17px "Balsamiq Sans", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('В', ex, ez + 1);

    /* trees */
    for (let i = 0; i < trees.length; i++){
      const t = trees[i];
      const th = t.threat();
      const x = this.X(t.x), z = this.Z(t.z);
      if (th === 2){
        const p = 0.5 + 0.5 * Math.sin(time * 16 + i);
        g.strokeStyle = 'rgba(255, 70, 54, ' + (0.45 + 0.4 * p).toFixed(3) + ')';
        g.lineWidth = 3.4;
        g.beginPath();
        g.arc(x, z, 11 + p * 5, 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = th === 2 ? '#ff4636' : (th === 1 ? '#ffb02e' : this._typeColor[t.type]);
      g.strokeStyle = th ? '#4a2416' : '#2c3f24';
      g.lineWidth = 2.4;
      g.beginPath();
      g.arc(x, z, 6.6, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      /* tiny highlight */
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.beginPath();
      g.arc(x - 2, z - 2.2, 2, 0, Math.PI * 2);
      g.fill();
    }

    /* player */
    const px = this.X(player.x), pz = this.Z(player.z);
    const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
    const rx = -fz, rz = fx;
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath();
    g.arc(px, pz, 13.5, 0, Math.PI * 2);
    g.fill();
    if (player.invuln > 0 && Math.floor(time * 14) % 2 === 0) g.globalAlpha = 0.55;
    g.fillStyle = player.alive ? '#ff9838' : '#b9ad9c';
    g.strokeStyle = '#3b2a1e';
    g.lineWidth = 3.2;
    g.beginPath();
    g.arc(px, pz, 10.5, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    /* little white lenses + direction tick */
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#3b2a1e';
    g.lineWidth = 1.8;
    for (const s of [-1, 1]){
      g.beginPath();
      g.arc(px + fx * 2.5 + rx * s * 3.6, pz + fz * 2.5 + rz * s * 3.6, 2.7, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    g.strokeStyle = '#3b2a1e';
    g.lineWidth = 3.4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(px + fx * 12.5, pz + fz * 12.5);
    g.lineTo(px + fx * 17.5, pz + fz * 17.5);
    g.stroke();
    g.globalAlpha = 1;
  }
}

/* ============================================================
   UI
   ============================================================ */
class UI {
  constructor(handlers){
    this.h = handlers || {};
    const $ = (id) => document.getElementById(id);
    this.screens = {
      menu: $('screen-menu'),
      settings: $('screen-settings'),
      pause: $('screen-pause'),
      dead: $('screen-dead'),
      win: $('screen-win')
    };
    this.el = {
      hud: $('hud'),
      hearts: $('hearts'),
      dashWrap: document.querySelector('.dash'),
      dashFill: $('dashFill'),
      objDist: $('objDist'),
      objU: $('objU'),
      objFill: $('objFill'),
      hint: $('hint'),
      vignette: $('vignette'),
      hitFlash: $('hitFlash'),
      popups: $('popups'),
      btnMute: $('btnMute'),
      btnPause: $('btnPause'),
      minimap: $('minimap'),
      setVolume: $('setVolume'),
      setVolumeVal: $('setVolumeVal'),
      setShake: $('setShake'),
      setZones: $('setZones'),
      setDiff: $('setDiff'),
      diffDesc: $('diffDesc'),
      howPanel: $('howPanel'),
      btnHow: $('btnHow'),
      deadLine: $('deadLine'),
      deadStats: $('deadStats'),
      winStats: $('winStats')
    };
    this.current = 'menu';
    this.settingsFrom = null;
    this._popups = [];
    this._heartMax = -1;
    this._heartEls = [];
    this._lastHp = -1;
    this._s = { volume: 0.7, muted: false, shake: true, zones: true, difficulty: 'normal' };
    this._dashReady = true;
    this._damage = -1;
    this._low = false;
    this._hintFaded = false;

    this._bind();
    this.setSettings(this._s);
    this.setMuteIcon(false);
    this.setDamage(0);
  }

  _bind(){
    const $ = (id) => document.getElementById(id);
    const click = (id, fn) => {
      const el = $(id);
      if (el) el.addEventListener('click', (e) => { e.preventDefault(); if (this.h.click) this.h.click('ui'); fn(e); });
    };
    click('btnPlay', () => this.h.onPlay && this.h.onPlay());
    click('btnSettings', () => this.openSettings('menu'));
    click('btnSettingsBack', () => this.closeSettings());
    click('btnResume', () => this.h.onResume && this.h.onResume());
    click('btnPauseSettings', () => this.openSettings('pause'));
    click('btnPauseRestart', () => this.h.onRestart && this.h.onRestart());
    click('btnRetry', () => this.h.onRestart && this.h.onRestart());
    click('btnDeadMenu', () => this.h.onMenu && this.h.onMenu());
    click('btnAgain', () => this.h.onRestart && this.h.onRestart());
    click('btnWinMenu', () => this.h.onMenu && this.h.onMenu());
    click('btnMute', () => this.h.onMute && this.h.onMute());
    click('btnPause', () => this.h.onPause && this.h.onPause());

    const how = this.el.btnHow;
    if (how){
      how.addEventListener('click', () => {
        if (this.h.click) this.h.click('ui');
        const hidden = this.el.howPanel.classList.toggle('hidden');
        how.textContent = hidden ? 'Как играть?' : 'Скрыть правила';
      });
    }

    const vol = this.el.setVolume;
    if (vol){
      vol.addEventListener('input', () => {
        const v = U.clamp(parseInt(vol.value, 10) || 0, 0, 100) / 100;
        if (this.h.onSetting) this.h.onSetting('volume', v);
      });
    }
    const shake = this.el.setShake;
    if (shake) shake.addEventListener('click', () => {
      if (this.h.click) this.h.click('ui');
      if (this.h.onSetting) this.h.onSetting('shake', !this._s.shake);
    });
    const zones = this.el.setZones;
    if (zones) zones.addEventListener('click', () => {
      if (this.h.click) this.h.click('ui');
      if (this.h.onSetting) this.h.onSetting('zones', !this._s.zones);
    });
    const diff = this.el.setDiff;
    if (diff){
      const btns = diff.querySelectorAll('button');
      for (const b of btns){
        b.addEventListener('click', () => {
          if (this.h.click) this.h.click('ui');
          if (this.h.onSetting) this.h.onSetting('difficulty', b.getAttribute('data-d'));
        });
      }
    }
  }

  /* ---------------- screens ---------------- */
  showScreen(name){
    this.current = name || null;
    for (const k in this.screens){
      this.screens[k].classList.toggle('hidden', k !== name);
    }
  }

  openSettings(from){
    this.settingsFrom = from || 'menu';
    if (this.el.howPanel) this.el.howPanel.classList.add('hidden');
    if (this.el.btnHow) this.el.btnHow.textContent = 'Как играть?';
    this.showScreen('settings');
  }

  closeSettings(){
    const from = this.settingsFrom || 'menu';
    this.settingsFrom = null;
    this.showScreen(from);
    if (this.h.onSettingsClosed) this.h.onSettingsClosed(from);
  }

  settingsOpen(){ return this.current === 'settings'; }

  showHud(v){ this.el.hud.classList.toggle('hidden', !v); }

  /* ---------------- settings widgets ---------------- */
  setSettings(s){
    this._s = Object.assign({}, s);
    const vol = this.el.setVolume;
    const pct = Math.round((s.volume == null ? 0.7 : s.volume) * 100);
    if (vol && document.activeElement !== vol) vol.value = String(pct);
    if (vol && document.activeElement === vol) vol.value = String(pct);
    if (this.el.setVolumeVal) this.el.setVolumeVal.textContent = pct + '%';
    if (this.el.setShake){
      const on = !!s.shake;
      this.el.setShake.classList.toggle('on', on);
      this.el.setShake.textContent = on ? 'ВКЛ' : 'ВЫКЛ';
    }
    if (this.el.setZones){
      const on = !!s.zones;
      this.el.setZones.classList.toggle('on', on);
      this.el.setZones.textContent = on ? 'ВКЛ' : 'ВЫКЛ';
    }
    if (this.el.setDiff){
      const btns = this.el.setDiff.querySelectorAll('button');
      for (const b of btns){
        const active = b.getAttribute('data-d') === s.difficulty;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    }
    const d = (typeof DIFFS !== 'undefined' && DIFFS[s.difficulty]) ? DIFFS[s.difficulty] : null;
    if (this.el.diffDesc && d) this.el.diffDesc.textContent = d.desc;
  }

  setMuteIcon(muted){
    if (this.el.btnMute) this.el.btnMute.innerHTML = muted ? UI_ICONS.soundOff : UI_ICONS.soundOn;
    if (this.el.btnMute) this.el.btnMute.title = muted ? 'Включить звук (M)' : 'Выключить звук (M)';
  }

  /* ---------------- HUD ---------------- */
  setHearts(hp, max){
    hp = Math.max(0, Math.min(max, hp));
    const box = this.el.hearts;
    if (!box) return;
    if (this._heartMax !== max){
      box.innerHTML = '';
      this._heartEls = [];
      for (let i = 0; i < max; i++){
        const el = document.createElement('span');
        el.className = 'heart';
        el.innerHTML = UI_ICONS.heart;
        box.appendChild(el);
        this._heartEls.push(el);
      }
      this._heartMax = max;
      this._lastHp = -1;
    }
    for (let i = 0; i < this._heartEls.length; i++){
      const el = this._heartEls[i];
      el.classList.toggle('lost', i >= hp);
      if (this._lastHp >= 0 && i >= hp && i < this._lastHp){
        el.classList.remove('pop');
        void el.offsetWidth;
        el.classList.add('pop');
        const e = el;
        setTimeout(() => e.classList.remove('pop'), 520);
      }
    }
    this._lastHp = hp;
  }

  setDash(frac, active){
    if (!this.el.dashFill) return;
    const f = U.clamp(frac, 0, 1);
    this.el.dashFill.style.width = (f * 100).toFixed(1) + '%';
    const ready = f >= 0.999 && active !== false;
    if (ready !== this._dashReady || this.el.dashWrap.classList.contains('ready') !== ready){
      this._dashReady = ready;
      this.el.dashWrap.classList.toggle('ready', ready);
    }
  }

  setObjective(dist, u){
    if (this.el.objDist) this.el.objDist.textContent = String(Math.max(0, Math.round(dist)));
    if (this.el.objU) this.el.objU.textContent = String(Math.round(U.clamp(u, 0, 1) * 100));
    if (this.el.objFill) this.el.objFill.style.width = (U.clamp(u, 0, 1) * 100).toFixed(1) + '%';
  }

  setDamage(k){
    k = U.clamp(k, 0, 1);
    if (Math.abs(k - this._damage) < 0.01) return;
    this._damage = k;
    if (this.el.hitFlash) this.el.hitFlash.style.opacity = (k * 0.95).toFixed(3);
  }

  setLowHp(v){
    v = !!v;
    if (v === this._low) return;
    this._low = v;
    if (this.el.vignette) this.el.vignette.classList.toggle('low', v);
  }

  resetHint(){
    this._hintFaded = false;
    if (this.el.hint) this.el.hint.classList.remove('fade');
  }

  setHintFaded(v){
    v = !!v;
    if (v === this._hintFaded) return;
    this._hintFaded = v;
    if (this.el.hint) this.el.hint.classList.toggle('fade', v);
  }

  /* ---------------- popups ---------------- */
  popup(pos, text, color, size){
    const el = document.createElement('div');
    el.className = 'popup';
    el.textContent = text;
    if (color) el.style.color = color;
    el.style.display = 'none';
    this.el.popups.appendChild(el);
    this._popups.push({
      el: el,
      pos: { x: pos.x, y: pos.y, z: pos.z },
      t: 0,
      life: 0.95,
      size: size || 1,
      rot: (Math.random() * 2 - 1) * 9
    });
    if (this._popups.length > 24){
      const old = this._popups.shift();
      if (old.el.parentNode) old.el.parentNode.removeChild(old.el);
    }
  }

  clearPopups(){
    for (const p of this._popups){
      if (p.el.parentNode) p.el.parentNode.removeChild(p.el);
    }
    this._popups.length = 0;
  }

  updatePopups(dt, camera, w, h){
    for (let i = this._popups.length - 1; i >= 0; i--){
      const p = this._popups[i];
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1){
        if (p.el.parentNode) p.el.parentNode.removeChild(p.el);
        this._popups.splice(i, 1);
        continue;
      }
      _popV.set(p.pos.x, p.pos.y, p.pos.z).project(camera);
      const sx = (_popV.x * 0.5 + 0.5) * w;
      const sy = (-_popV.y * 0.5 + 0.5) * h;
      if (_popV.z > 1 || sx < -160 || sx > w + 160 || sy < -120 || sy > h + 140){
        p.el.style.display = 'none';
        continue;
      }
      p.el.style.display = 'block';
      const sIn = Math.min(1, k / 0.16);
      const sc = (0.3 + 0.7 * _easeOutBack(sIn)) * p.size;
      const rise = k * 58;
      const op = k < 0.66 ? 1 : Math.max(0, 1 - (k - 0.66) / 0.34);
      p.el.style.opacity = op.toFixed(3);
      p.el.style.transform = 'translate(-50%, -50%) translate(' + sx.toFixed(1) + 'px,' + (sy - rise).toFixed(1) + 'px) scale(' + sc.toFixed(3) + ') rotate(' + (p.rot * (1 - k)).toFixed(1) + 'deg)';
    }
  }

  /* ---------------- end screens ---------------- */
  _fillStats(el, rows){
    if (!el) return;
    let html = '';
    for (const r of rows){
      html += '<div class="stat"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>';
    }
    el.innerHTML = html;
  }

  showDead(rows, line){
    this._fillStats(this.el.deadStats, rows || []);
    if (this.el.deadLine) this.el.deadLine.textContent = line || 'Деревья оказались не такими уж добрыми.';
    this.showScreen('dead');
  }

  showWin(rows){
    this._fillStats(this.el.winStats, rows || []);
    this.showScreen('win');
  }
}
