'use strict';

/* Small helpers shared by every module. */
const U = {
  TAU: Math.PI * 2,
  DEG: Math.PI / 180,

  clamp(v, a, b){ return v < a ? a : (v > b ? b : v); },

  lerp(a, b, t){ return a + (b - a) * t; },

  /* exponential smoothing that is independent of frame rate */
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

  easeOut(t){ t = U.clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); },
  easeIn(t){ t = U.clamp(t, 0, 1); return t * t; },

  /* deterministic PRNG so the forest looks the same on every run */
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

  /* merge simple non-indexed geometries (position + normal + uv if all have it) */
  mergeGeos(geos){
    const parts = [];
    let total = 0;
    let hasUv = true;
    for (let i = 0; i < geos.length; i++){
      const g = geos[i].index ? geos[i].toNonIndexed() : geos[i];
      parts.push(g);
      total += g.attributes.position.count;
      if (!g.attributes.uv) hasUv = false;
    }
    const pos = new Float32Array(total * 3);
    const nor = new Float32Array(total * 3);
    const uv = hasUv ? new Float32Array(total * 2) : null;
    let o = 0;
    for (let i = 0; i < parts.length; i++){
      const g = parts[i];
      pos.set(g.attributes.position.array, o * 3);
      nor.set(g.attributes.normal.array, o * 3);
      if (uv) uv.set(g.attributes.uv.array, o * 2);
      o += g.attributes.position.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.computeBoundingSphere();
    return out;
  },

  /* soft round sprite for point particles */
  dotTexture(){
    if (this._dotTex) return this._dotTex;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.35, 'rgba(255,255,255,0.9)');
    grd.addColorStop(0.7, 'rgba(255,255,255,0.3)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this._dotTex = tex;
    return tex;
  },

  /* soft dark blob used as a shadow under objects falling from the sky */
  shadowTexture(){
    if (this._shadowTex) return this._shadowTex;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, 'rgba(22, 34, 18, 0.9)');
    grd.addColorStop(0.42, 'rgba(22, 34, 18, 0.6)');
    grd.addColorStop(0.78, 'rgba(22, 34, 18, 0.2)');
    grd.addColorStop(1, 'rgba(22, 34, 18, 0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this._shadowTex = tex;
    return tex;
  },

  /* flat cartoon shading ramp: three crisp steps */
  toonRamp(){
    if (this._toonRamp) return this._toonRamp;
    const data = new Uint8Array([90, 150, 210, 255]);
    const tex = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this._toonRamp = tex;
    return tex;
  },

  /* canvas → CanvasTexture helper */
  canvasTex(w, h, draw, opts){
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (opts && opts.aniso) tex.anisotropy = opts.aniso;
    return tex;
  },

  /* Catmull-Rom sampling of a 2D polyline → dense samples with tangents */
  sampleCurve(pts, perSeg){
    const out = [];
    const n = pts.length;
    const P = (i) => pts[U.clamp(i, 0, n - 1)];
    for (let i = 0; i < n - 1; i++){
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      for (let k = 0; k < perSeg; k++){
        const t = k / perSeg, t2 = t * t, t3 = t2 * t;
        out.push({
          x: 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          z: 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
        });
      }
    }
    const last = pts[n - 1];
    out.push({ x: last[0], z: last[1] });
    return out;
  },

  fmtTime(sec){
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return m + ':' + String(s).padStart(2, '0');
  },

  pick(arr, rnd){ return arr[Math.floor((rnd || Math.random)() * arr.length) % arr.length]; }
};
