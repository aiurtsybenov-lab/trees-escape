'use strict';

/* ============================================================
   UI: screens, settings, HUD, hearts, popups, banners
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

class UI {
  constructor(handlers){
    const $ = (id) => document.getElementById(id);
    this.h = handlers || {};
    this.el = {
      hud: $('hud'),
      hearts: $('hearts'),
      dashFill: $('dashFill'),
      dashWrap: $('dashWrap'),
      objDist: $('objDist'),
      objU: $('objU'),
      objFill: $('objFill'),
      btnMute: $('btnMute'),
      btnPause: $('btnPause'),
      hint: $('hint'),
      vignette: $('vignette'),
      hitFlash: $('hitFlash'),
      popups: $('popups'),
      setVolume: $('setVolume'),
      setVolumeVal: $('setVolumeVal'),
      setShake: $('setShake'),
      setZones: $('setZones'),
      setDiff: $('setDiff'),
      diffDesc: $('diffDesc'),
      howPanel: $('howPanel'),
      btnHow: $('btnHow'),
      winStats: $('winStats'),
      deathBanner: $('deathBanner'),
      deathSub: $('deathSub'),
      toast: $('toast'),
      toastTitle: $('toastTitle'),
      toastSub: $('toastSub'),
      cine: $('cine'),
      fade: $('fade')
    };
    this.screens = {
      menu: $('screen-menu'),
      settings: $('screen-settings'),
      pause: $('screen-pause'),
      win: $('screen-win')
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
    this._toastTimer = null;

    this._bind();
    this.setSettings(this._s);
    this.setMuteIcon(false);
    this.setDamage(0);
  }

  _bind(){
    const click = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', (e) => {
        e.preventDefault();
        if (this.h.click) this.h.click('ui');
        fn(e);
      });
    };
    click('btnPlay', () => this.h.onPlay && this.h.onPlay());
    click('btnSettings', () => this.openSettings('menu'));
    click('btnSettingsBack', () => this.closeSettings());
    click('btnResume', () => this.h.onResume && this.h.onResume());
    click('btnPauseSettings', () => this.openSettings('pause'));
    click('btnPauseRestart', () => this.h.onRestart && this.h.onRestart());
    click('btnPauseMenu', () => this.h.onMenu && this.h.onMenu());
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
      if (this.screens[k]) this.screens[k].classList.toggle('hidden', k !== name);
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

  showHud(v){ if (this.el.hud) this.el.hud.classList.toggle('hidden', !v); }

  /* ---------------- settings widgets ---------------- */
  setSettings(s){
    this._s = Object.assign({}, s);
    const vol = this.el.setVolume;
    const pct = Math.round((s.volume == null ? 0.7 : s.volume) * 100);
    if (vol) vol.value = String(pct);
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
    if (this.el.btnMute){
      this.el.btnMute.innerHTML = muted ? UI_ICONS.soundOff : UI_ICONS.soundOn;
      this.el.btnMute.title = muted ? 'Включить звук (M)' : 'Выключить звук (M)';
    }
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

  /* ---------------- banners / toasts ---------------- */
  showDeathBanner(sub){
    const el = this.el.deathBanner;
    if (!el) return;
    if (this.el.deathSub) this.el.deathSub.textContent = sub || '';
    el.classList.remove('hidden');
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  hideDeathBanner(){
    const el = this.el.deathBanner;
    if (!el) return;
    el.classList.add('hidden');
    el.classList.remove('show');
  }

  toast(title, sub, ms){
    const el = this.el.toast;
    if (!el) return;
    if (this._toastTimer) clearTimeout(this._toastTimer);
    if (this.el.toastTitle) this.el.toastTitle.textContent = title || '';
    if (this.el.toastSub) this.el.toastSub.textContent = sub || '';
    el.classList.remove('hidden');
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    this._toastTimer = setTimeout(() => {
      el.classList.remove('show');
      el.classList.add('hidden');
      this._toastTimer = null;
    }, ms || 2300);
  }

  setCinematic(on){
    if (!this.el.cine) return;
    this.el.cine.classList.toggle('hidden', !on);
  }

  setFade(on){
    if (!this.el.fade) return;
    this.el.fade.classList.toggle('on', !!on);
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

  showWin(rows){
    this._fillStats(this.el.winStats, rows || []);
    this.showScreen('win');
  }
}
