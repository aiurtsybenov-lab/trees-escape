'use strict';

/* DOM / HUD plumbing. */
class UI {
  constructor(){
    const $ = (id) => document.getElementById(id);
    this.overlay = $('overlay');
    this.hud = $('hud');
    this.danger = $('danger');
    this.toasts = $('toasts');
    this.reticle = $('reticle');
    this.targetHint = $('targetHint');
    this.exitDist = $('exitDist');
    this.killCount = $('killCount');
    this.killBar = $('killBar');
    this.exitState = $('exitState');
    this.staminaFill = $('staminaFill');
    this.compass = document.querySelector('.compass');
    this.compassArrow = $('compassArrow');
    this.itemPoke = $('itemPoke');
    this.itemLure = $('itemLure');
    this.lureFill = $('lureFill');
    this.muteBtn = $('btnMute');

    this.lastToastText = '';
    this.lastToastAt = 0;
  }

  /* name: 'menu' | 'pause' | 'dead' | 'win' | null */
  showScreen(name){
    const screens = document.querySelectorAll('.screen');
    for (let i = 0; i < screens.length; i++){
      screens[i].classList.toggle('active', screens[i].id === 'screen-' + name);
    }
    this.overlay.classList.toggle('hidden', !name);
    this.hud.classList.toggle('hidden', !!name);
  }

  toast(text, kind, dur){
    const now = performance.now();
    if (text === this.lastToastText && now - this.lastToastAt < 1100) return;
    this.lastToastText = text;
    this.lastToastAt = now;

    const el = document.createElement('div');
    el.className = 'toast ' + (kind || 'info');
    el.textContent = text;
    this.toasts.appendChild(el);
    while (this.toasts.children.length > 3){
      this.toasts.removeChild(this.toasts.firstChild);
    }
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 450);
    }, (dur || 3) * 1000);
  }

  setTarget(text, cls){
    this.targetHint.textContent = text || '';
    this.targetHint.classList.toggle('visible', !!text);
    this.reticle.className = cls || '';
  }

  setDistance(m){
    this.exitDist.textContent = Math.max(0, Math.round(m)) + ' м';
  }

  setKills(k, req){
    this.killCount.textContent = Math.min(k, req) + ' / ' + req;
    this.killBar.style.transform = 'scaleX(' + U.clamp(k / req, 0, 1).toFixed(3) + ')';
  }

  setExitUnlocked(unlocked){
    this.exitState.textContent = unlocked ? 'ВЫХОД ОТКРЫТ' : 'выход закрыт';
    this.exitState.className = 'exit-state ' + (unlocked ? 'unlocked' : 'locked');
    this.compass.classList.toggle('unlocked', !!unlocked);
  }

  setStamina(v){
    v = U.clamp(v, 0, 1);
    this.staminaFill.style.transform = 'scaleX(' + v.toFixed(3) + ')';
    this.staminaFill.classList.toggle('low', v < 0.25);
  }

  setLure(active, frac){
    this.itemLure.classList.toggle('active', !!active);
    this.lureFill.style.height = (active ? U.clamp(frac, 0, 1) * 100 : 0).toFixed(1) + '%';
  }

  setPokeCd(frac){
    this.itemPoke.classList.toggle('cooldown', frac > 0.001);
  }

  setCompass(rel){
    const deg = -rel * 180 / Math.PI;
    this.compassArrow.style.transform = 'rotate(' + deg.toFixed(1) + 'deg)';
  }

  setDanger(v){
    this.danger.style.opacity = U.clamp(v, 0, 1).toFixed(3);
  }

  setMuted(muted){
    this.muteBtn.textContent = muted ? 'ЗВУК: ВЫКЛ' : 'ЗВУК: ВКЛ';
    this.muteBtn.style.color = muted ? '#66796e' : '';
  }

  fillStats(prefix, time, kills, req, dist){
    const t = document.getElementById(prefix + 'Time');
    const k = document.getElementById(prefix + 'Kills');
    const d = document.getElementById(prefix + 'Dist');
    if (t) t.textContent = U.fmtTime(time);
    if (k) k.textContent = Math.min(kills, req) + ' / ' + req;
    if (d) d.textContent = Math.max(0, Math.round(dist)) + ' м';
  }
}
