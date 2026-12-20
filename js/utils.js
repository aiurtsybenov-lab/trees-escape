'use strict';

/* Small helpers shared by every module. */
const U = {
  clamp(v, a, b){ return v < a ? a : (v > b ? b : v); },

  lerp(a, b, t){ return a + (b - a) * t; },

  damp(a, b, lambda, dt){ return a + (b - a) * (1 - Math.exp(-lambda * dt)); },

  /* shortest-path angle damping */
  dampAngle(a, b, lambda, dt){
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * (1 - Math.exp(-lambda * dt));
  },

  wrapAngle(a){
    let d = a % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  },

  smooth(t){
    t = U.clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  },

  /* deterministic PRNG so every attempt uses the same forest */
  rng(seed){
    let a = seed >>> 0;
    return function(){
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },

  /* merge simple non-indexed geometries (position + normal only) */
  mergeGeos(geos){
    const parts = [];
    let total = 0;
    for (const g of geos){
      const n = g.index ? g.toNonIndexed() : g;
      parts.push(n);
      total += n.attributes.position.count;
    }
    const pos = new Float32Array(total * 3);
    const nor = new Float32Array(total * 3);
    let o = 0;
    for (const g of parts){
      pos.set(g.attributes.position.array, o * 3);
      nor.set(g.attributes.normal.array, o * 3);
      o += g.attributes.position.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.computeBoundingSphere();
    return out;
  },

  fmtTime(sec){
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return m + ':' + String(s).padStart(2, '0');
  },

  /* soft round sprite for point particles */
  dotTexture(){
    if (this._dotTex) return this._dotTex;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.3, 'rgba(255,255,255,0.9)');
    grd.addColorStop(0.65, 'rgba(255,255,255,0.35)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this._dotTex = tex;
    return tex;
  }
};
