// render.js — Gráficos de la mina (G.Render). Dueño: rol Gráficos.
// Todo procedural: texturas pixel-art generadas una vez en init() (atlas), iluminación dinámica
// con capa de oscuridad offscreen, partículas y "juice" escuchando eventos.
// API: G.Render.init(), drawMine(ctx, run, dt), drawRobot(ctx, x, y, scale, opts), oreIcon(key, size),
//      flash(color, alpha), shake(amount).
(function () {
  'use strict';
  const G = (window.G = window.G || {});
  const R = {};
  let D, T, TILES, MPT, COLS;

  // =====================================================================
  // Utilidades
  // =====================================================================
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  function hash(x, y, s) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul((s | 0) + 1013, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function hashStr(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h >>> 0; }
  function mulberry(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hexCache = {};
  function hex(c) {
    if (Array.isArray(c)) return c;
    if (hexCache[c]) return hexCache[c];
    let s = String(c || '#777').replace('#', '');
    if (s.length === 3) s = s.split('').map(x => x + x).join('');
    const n = parseInt(s, 16);
    return (hexCache[c] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]);
  }
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const mul = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
  const css = (c, a) => (a == null ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`);
  function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; }

  // =====================================================================
  // Búfer de píxeles 16x16 para generar texturas
  // =====================================================================
  const TX = 16;
  function Buf() { this.d = new Float32Array(TX * TX * 4); }
  Buf.prototype.set = function (x, y, c, a) {
    x |= 0; y |= 0; if (x < 0 || y < 0 || x >= TX || y >= TX) return;
    const i = (y * TX + x) * 4; this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = a == null ? 1 : a;
  };
  Buf.prototype.get = function (x, y) {
    x = clamp(x | 0, 0, 15); y = clamp(y | 0, 0, 15); const i = (y * TX + x) * 4;
    return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]];
  };
  Buf.prototype.alpha = function (x, y) { if (x < 0 || y < 0 || x >= TX || y >= TX) return 0; return this.d[((y | 0) * TX + (x | 0)) * 4 + 3]; };
  Buf.prototype.over = function (x, y, c, a) {
    x |= 0; y |= 0; if (x < 0 || y < 0 || x >= TX || y >= TX) return;
    const i = (y * TX + x) * 4, A = this.d[i + 3], na = a + A * (1 - a);
    if (na <= 0) return;
    for (let k = 0; k < 3; k++) this.d[i + k] = (c[k] * a + this.d[i + k] * A * (1 - a)) / na;
    this.d[i + 3] = na;
  };
  Buf.prototype.shade = function (x, y, f) {
    x |= 0; y |= 0; if (x < 0 || y < 0 || x >= TX || y >= TX) return;
    const i = (y * TX + x) * 4; this.d[i] *= f; this.d[i + 1] *= f; this.d[i + 2] *= f;
  };
  Buf.prototype.clone = function () { const b = new Buf(); b.d.set(this.d); return b; };
  Buf.prototype.map = function (fn) {
    for (let y = 0; y < TX; y++) for (let x = 0; x < TX; x++) {
      const i = (y * TX + x) * 4; const r = fn([this.d[i], this.d[i + 1], this.d[i + 2]], x, y, this.d[i + 3]);
      if (r) { this.d[i] = r[0]; this.d[i + 1] = r[1]; this.d[i + 2] = r[2]; }
    }
    return this;
  };
  function toCanvas(b, scale) {
    scale = scale || 1;
    const c = mkCanvas(TX, TX), x = c.getContext('2d'), id = x.createImageData(TX, TX);
    for (let i = 0; i < TX * TX * 4; i++) id.data[i] = i % 4 === 3 ? b.d[i] * 255 : b.d[i];
    x.putImageData(id, 0, 0);
    if (scale === 1) return c;
    const o = mkCanvas(TX * scale, TX * scale), ox = o.getContext('2d');
    ox.imageSmoothingEnabled = false; ox.drawImage(c, 0, 0, o.width, o.height);
    return o;
  }

  // ---- ruido tileable ----
  function makeNoise(rng, cells) {
    const g = []; for (let i = 0; i < cells * cells; i++) g.push(rng());
    const v = (i, j) => g[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)];
    const sm = t => t * t * (3 - 2 * t);
    return (x, y) => {
      const fx = (x / 16) * cells, fy = (y / 16) * cells, x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = sm(fx - x0), ty = sm(fy - y0);
      return lerp(lerp(v(x0, y0), v(x0 + 1, y0), tx), lerp(v(x0, y0 + 1), v(x0 + 1, y0 + 1), tx), ty);
    };
  }
  function fbm(rng) {
    const a = makeNoise(rng, 2), b = makeNoise(rng, 4), c = makeNoise(rng, 8);
    return (x, y) => a(x, y) * 0.45 + b(x, y) * 0.35 + c(x, y) * 0.2;
  }
  function voronoi(rng, k) {
    const pts = []; for (let i = 0; i < k; i++) pts.push([rng() * 16, rng() * 16]);
    return (x, y) => {
      let d1 = 1e9, d2 = 1e9, id = 0, px = 0, py = 0;
      for (let i = 0; i < k; i++) for (let ox = -16; ox <= 16; ox += 16) for (let oy = -16; oy <= 16; oy += 16) {
        const qx = pts[i][0] + ox, qy = pts[i][1] + oy, d = Math.hypot(x - qx, y - qy);
        if (d < d1) { d2 = d1; d1 = d; id = i; px = qx; py = qy; } else if (d < d2) d2 = d;
      }
      return { d1, d2, id, px, py };
    };
  }
  // rampa de color con sombras frías y luces cálidas (pixel-art)
  function ramp(col, n, lo, hi) {
    const c = hex(col); const out = []; lo = lo == null ? 0.42 : lo; hi = hi == null ? 1.3 : hi;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1); let k = mul(c, lo + t * (hi - lo));
      if (t < 0.5) k = mix(k, [k[0] * 0.75, k[1] * 0.82, k[2] * 1.2 + 10], (0.5 - t) * 0.7);
      else k = mix(k, [255, 236, 196], (t - 0.5) * 0.22);
      out.push(k.map(v => clamp(v, 0, 255)));
    }
    return out;
  }

  // =====================================================================
  // Generadores de texturas de roca
  // =====================================================================
  function rockBase(b, rng, pal, o) {
    o = o || {};
    const n = fbm(rng);
    for (let y = 0; y < TX; y++) for (let x = 0; x < TX; x++) {
      let v = n(x, y);
      if (o.band) v += Math.sin(y * o.band + n(x * 1.7, y) * 5) * o.bandAmp;
      v += (n(x, y) - n(x + 1, y + 1)) * (o.emboss || 3);
      v = (v - 0.5) * (o.contrast || 1.7) + 0.5 + (hash(x, y, o.seed || 3) - 0.5) * 0.14;
      b.set(x, y, pal[clamp(Math.floor(v * pal.length), 0, pal.length - 1)]);
    }
  }
  function pebbles(b, rng, n, cols) {
    cols = cols || ['#c0ae95', '#8f7e6a', '#55473a'];
    const hl = hex(cols[0]), md = hex(cols[1]), dk = hex(cols[2]);
    for (let i = 0; i < n; i++) {
      const x = 1 + ((rng() * 12) | 0), y = 1 + ((rng() * 12) | 0), w = 2 + ((rng() * 2) | 0);
      for (let k = 1; k < w; k++) b.set(x + k, y, md);
      for (let k = 0; k <= w; k++) b.set(x + k, y + 1, md);
      for (let k = 1; k < w; k++) b.set(x + k, y + 2, dk);
      b.set(x + 1, y, hl);
      b.set(x + w + 1, y + 2, mul(b.get(x + w + 1, y + 2), 0.7));
    }
  }
  function roots(b, rng) {
    let x = (rng() * 16) | 0, y = 0;
    const dk = hex('#2a170b'), md = hex('#4d2e18');
    for (let s = 0; s < 9; s++) {
      b.set(x, y, dk); b.set(x + 1, y, md);
      y++; if (rng() < 0.45) x += rng() < 0.5 ? -1 : 1;
    }
  }
  function cracks(b, rng, dark, light, n) {
    for (let i = 0; i < n; i++) {
      let x = (rng() * 14) | 0, y = (rng() * 14) | 0, dx = rng() < 0.5 ? 1 : -1;
      for (let s = 0; s < 6 + rng() * 4; s++) {
        b.set(x, y, dark); b.over(x + 1, y + 1, light, 0.5);
        if (rng() < 0.6) y++; if (rng() < 0.6) x += dx;
      }
    }
  }
  function specks(b, rng, col, n) { const c = hex(col); for (let i = 0; i < n; i++) b.set((rng() * 16) | 0, (rng() * 16) | 0, c); }
  function facets(b, rng, pal, k, seed) {
    const vor = voronoi(rng, k), cv = []; for (let i = 0; i < k; i++) cv.push(1 + rng() * (pal.length - 2.5));
    for (let y = 0; y < TX; y++) for (let x = 0; x < TX; x++) {
      const r = vor(x + 0.5, y + 0.5), e = r.d2 - r.d1;
      let idx = cv[r.id] - ((x + 0.5 - r.px) + (y + 0.5 - r.py)) * 0.09 + (hash(x, y, seed) - 0.5) * 0.8;
      if (e < 0.9) idx = 0; else if (e < 1.8) idx -= 0.8;
      b.set(x, y, pal[clamp(Math.round(idx), 0, pal.length - 1)]);
    }
  }
  function basalt(b, rng, pal) {
    const o = (rng() * 5) | 0, cv = [], jy = [];
    for (let i = 0; i < 5; i++) { cv.push(1.5 + rng() * 2.5); jy.push((rng() * 16) | 0); }
    const n = fbm(rng);
    for (let y = 0; y < TX; y++) for (let x = 0; x < TX; x++) {
      const ci = Math.floor((x + o) / 4) % 5, lx = (x + o) % 4;
      let idx = cv[ci] + (n(x, y) - 0.5) * 2 - y * 0.03;
      if (lx === 0) idx = 0; else if (lx === 1) idx += 1.2; else if (lx === 3) idx -= 0.8;
      if (y === jy[ci]) idx = 0; else if (y === (jy[ci] + 1) % 16) idx += 1;
      b.set(x, y, pal[clamp(Math.round(idx), 0, pal.length - 1)]);
    }
  }
  function shards(b, rng, n) {
    const sets = [['#5a3aa0', '#9a6cff', '#e8dcff'], ['#2a7a98', '#5fe0ff', '#dcfcff'], ['#8a2a7a', '#ff6ad8', '#ffe0f6']];
    for (let i = 0; i < n; i++) {
      const s = sets[(rng() * (rng() < 0.7 ? 2 : 3)) | 0].map(hex);
      const x = 2 + ((rng() * 11) | 0), y = 5 + ((rng() * 9) | 0), len = 3 + ((rng() * 3) | 0), vert = rng() < 0.4;
      for (let k = 0; k < len; k++) {
        const px = vert ? x : x + k, py = y - k;
        b.set(px, py, s[1]); b.set(px + 1, py, s[0]); b.set(px - 1, py + 1, mul(b.get(px - 1, py + 1), 0.6));
      }
      b.set(vert ? x : x + len - 1, y - len + 1, s[2]);
    }
  }
  const GLYPHS = [
    ['01110', '10001', '10101', '10001', '01110'],
    ['00100', '01110', '10101', '00100', '01010'],
    ['11111', '10001', '01010', '00100', '01110'],
    ['10101', '01110', '11011', '01110', '10101'],
    ['00100', '01010', '10001', '01010', '00100'],
  ];
  function bricks(b, rng, pal, glyph) {
    const bv = []; for (let i = 0; i < 16; i++) bv.push(1.5 + rng() * 2.5);
    const mortar = hex('#221a0e');
    for (let y = 0; y < TX; y++) for (let x = 0; x < TX; x++) {
      const row = y >> 2, off = row & 1 ? 4 : 0, xx = (x + off) & 15, bx = xx >> 3;
      if ((y & 3) === 3 || (xx & 7) === 7) { b.set(x, y, mix(mortar, pal[0], hash(x, y, 9) * 0.5)); continue; }
      let idx = bv[row * 2 + bx] + (hash(x, y, 5) - 0.5) * 0.9;
      if ((y & 3) === 0) idx += 1; if ((xx & 7) === 0) idx += 0.5; if ((y & 3) === 2) idx -= 0.7;
      b.set(x, y, pal[clamp(Math.round(idx), 0, pal.length - 1)]);
    }
    for (let i = 0; i < 3; i++) { const x = (rng() * 16) | 0, y = (rng() * 16) | 0; b.set(x, y, mortar); b.set(x + 1, y, pal[0]); }
    if (glyph) {
      const g = GLYPHS[(rng() * GLYPHS.length) | 0], gold = hex('#e3bb5a'), dk = hex('#2a2010');
      for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 5; gx++) if (g[gy][gx] === '1') { b.set(5 + gx, 5 + gy, dk); b.over(6 + gx, 5 + gy, gold, 0.55); }
    }
  }
  function magma(b, rng, pal) {
    const vor = voronoi(rng, 5), n = fbm(rng);
    const c0 = hex('#ffe27a'), c1 = hex('#ff8a1a'), c2 = hex('#c2340c'), c3 = hex('#5e1a0a');
    for (let y = 0; y < TX; y++) for (let x = 0; x < TX; x++) {
      const r = vor(x + 0.5, y + 0.5), e = r.d2 - r.d1;
      if (e < 0.35) b.set(x, y, c0); else if (e < 0.8) b.set(x, y, c1); else if (e < 1.3) b.set(x, y, c2);
      else if (e < 1.9) b.set(x, y, c3);
      else { const v = (n(x, y) - 0.5) * 1.8 + 0.5 - ((x - r.px) + (y - r.py)) * 0.02; b.set(x, y, pal[clamp(Math.floor(v * pal.length), 0, pal.length - 1)]); }
    }
  }
  function loose(b, rng) {
    const pal = ['#3d342d', '#5e5248', '#7f7366', '#a09382', '#c4b8a4'].map(hex);
    for (let y = 0; y < TX; y++) for (let x = 0; x < TX; x++) b.set(x, y, mix(hex('#1d1814'), hex('#2e2620'), hash(x, y, 2)));
    for (let i = 0; i < 6; i++) {
      const cx = rng() * 16, cy = rng() * 16, r = 2.6 + rng() * 2.2;
      for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        const xx = (x + 16) % 16, yy = (y + 16) % 16, dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
        if (d > r) continue;
        let idx = 2.4 - (dx + dy) / r * 1.3 + (hash(xx, yy, 4) - 0.5) * 0.6;
        if (d > r - 0.9) idx = Math.min(idx, 0.6);
        b.set(xx, yy, pal[clamp(Math.round(idx), 0, 4)]);
      }
    }
  }
  function grass(b, rng) {
    rockBase(b, rng, ramp('#7a4e2d', 6), { contrast: 1.5 });
    pebbles(b, rng, 1);
    const g = ['#9be36a', '#6cc94d', '#4aa53c', '#357f30'].map(hex), sh = hex('#2c4a1c');
    for (let x = 0; x < TX; x++) {
      const h = 3 + ((hash(x, 0, (rng() * 99) | 0) * 3) | 0);
      for (let y = 0; y < h; y++) b.set(x, y, g[clamp(y === 0 ? 0 : y < 2 ? 1 : y < h - 1 ? 2 : 3, 0, 3)]);
      b.set(x, h, sh); b.shade(x, h + 1, 0.75);
    }
    for (let i = 0; i < 3; i++) b.set((rng() * 16) | 0, 0, hex('#c8f59a'));
  }

  const ROCK_SPEC = {}; // id -> generador
  function genRock(id, v) {
    const rng = mulberry(id * 1009 + v * 131 + 17);
    const b = new Buf();
    const def = TILES[id] || {};
    const pal = ramp(def.color || '#666', 6);
    switch (id) {
      case T.DIRT: rockBase(b, rng, pal, { contrast: 1.5, seed: v }); pebbles(b, rng, 1 + ((rng() * 2) | 0)); if (rng() < 0.55) roots(b, rng); break;
      case T.CLAY: rockBase(b, rng, pal, { band: 0.8, bandAmp: 0.16, seed: v }); specks(b, rng, '#d79a6a', 3); break;
      case T.STONE: rockBase(b, rng, pal, { seed: v }); cracks(b, rng, pal[0], pal[5], 1 + ((rng() * 2) | 0)); specks(b, rng, '#a8a8b4', 4); break;
      case T.HARDSTONE: facets(b, rng, pal, 5, v); specks(b, rng, '#8c8ca0', 3); break;
      case T.BASALT: basalt(b, rng, pal); break;
      case T.CRYSTALROCK: rockBase(b, rng, pal, { contrast: 1.4, seed: v }); shards(b, rng, 1 + ((rng() * 2) | 0)); break;
      case T.BRICK: bricks(b, rng, pal, v >= 2); break;
      case T.MAGMAROCK: magma(b, rng, ramp(def.color, 6, 0.35, 1.1)); break;
      case T.BEDROCK: facets(b, rng, ramp('#1a1a22', 6, 0.4, 1.5), 6, v); specks(b, rng, '#2d3452', 5); break;
      case T.LOOSEROCK: loose(b, rng); break;
      case T.GRASS: grass(b, rng); break;
      case T.ICE: facets(b, rng, ramp(def.color, 6, 0.45, 1.55), 4, v); cracks(b, rng, hex('#a8def4'), hex('#ffffff'), 1); specks(b, rng, '#e8faff', 3); break;
      case T.FUNGUS: rockBase(b, rng, pal, { contrast: 1.6, seed: v }); roots(b, rng); specks(b, rng, '#7dffb0', 3); specks(b, rng, '#4fd8c0', 2); break;
      case T.VOIDROCK: facets(b, rng, ramp(def.color, 6, 0.3, 1.5), 6, v); specks(b, rng, '#8a6aff', 2); specks(b, rng, '#ffffff', 1); break;
      case T.COREROCK: {
        basalt(b, rng, ramp(def.color, 6, 0.3, 1.35)); cracks(b, rng, hex('#ffd45a'), hex('#fff2b0'), 1 + (v & 1)); break;
      }
      default: rockBase(b, rng, pal, { seed: v });
    }
    return b;
  }

  // ---- minerales incrustados ----
  function oreSet(o) {
    const c = hex(o.color), g = hex(o.glow || '#ffffff');
    return [mul(c, 0.45), mul(c, 0.75), c, mix(c, g, 0.5), g];
  }
  function drawNugget(b, cx, cy, r, P, socket, rng) {
    for (let y = Math.floor(cy - r - 2); y <= cy + r + 2; y++) for (let x = Math.floor(cx - r - 2); x <= cx + r + 2; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx * 0.95, dy * 1.1) + (hash(x, y, 77) - 0.5) * 0.7;
      if (d <= r) {
        const s = (dx + dy) / r;
        let i = s < -0.7 ? 3 : s < 0.1 ? 2 : s < 0.7 ? 1 : 0;
        if (d > r - 0.8 && s > -0.2) i = 0;
        b.set(x, y, P[i]);
      } else if (socket && d <= r + 1.1) b.shade(x, y, 0.55);
    }
    b.set(Math.round(cx - r * 0.45), Math.round(cy - r * 0.5), P[4]);
  }
  function drawGem(b, cx, cy, r, P, socket, shape) {
    for (let y = Math.floor(cy - r - 2); y <= cy + r + 2; y++) for (let x = Math.floor(cx - r - 2); x <= cx + r + 2; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const d = shape === 'hex' ? Math.max(Math.abs(dx) * 1.25, Math.abs(dy) * 0.85 + Math.abs(dx) * 0.45) : Math.abs(dx) + Math.abs(dy) * 0.9;
      if (d <= r) {
        let i;
        if (Math.abs(dx) < 0.8 && Math.abs(dy) < 0.8) i = 4;
        else if (dx <= 0 && dy <= 0) i = 3; else if (dx > 0 && dy > 0) i = 0; else if (dx > 0) i = 1; else i = 2;
        if (d > r - 0.7) i = Math.max(0, i - 2);
        b.set(x, y, P[i]);
      } else if (socket && d <= r + 1.1) b.shade(x, y, 0.5);
    }
    b.set(Math.round(cx - r * 0.35), Math.round(cy - r * 0.45), [255, 255, 255]);
  }
  function drawRelic(b, cx, cy, socket) {
    const gp = ['#5e4416', '#9a7228', '#d4a444', '#f2cf74', '#fff2c0'].map(hex);
    const mask = [
      '..XXXXX..', '.XXXXXXX.', 'XXXXXXXXX', 'XXoXXXoXX', 'XXXXXXXXX', 'X.XXXXX.X', '..XmmmX..', '..XXXXX..', '...XXX...', '..XXXXX..',
    ];
    const ox = Math.round(cx - 4.5), oy = Math.round(cy - 5);
    if (socket) for (let y = -1; y <= 10; y++) for (let x = -1; x <= 9; x++) b.shade(ox + x, oy + y, 0.45);
    for (let y = 0; y < mask.length; y++) for (let x = 0; x < 9; x++) {
      const ch = mask[y][x]; if (ch === '.') continue;
      if (ch === 'o') { b.set(ox + x, oy + y, hex('#ff2d55')); continue; }
      if (ch === 'm') { b.set(ox + x, oy + y, gp[0]); continue; }
      const s = (x - 4) * 0.25 + (y - 4) * 0.2;
      b.set(ox + x, oy + y, gp[clamp(Math.round(3 - s * 1.4), 1, 4)]);
    }
    b.set(ox + 2, oy + 1, gp[4]);
  }
  const ORE_STYLE = {
    coal: { kind: 'nug', n: [3, 5], r: [1.5, 2.3] }, copper: { kind: 'nug', n: [3, 4], r: [1.5, 2.2] },
    iron: { kind: 'nug', n: [3, 4], r: [1.6, 2.3] }, silver: { kind: 'nug', n: [3, 4], r: [1.6, 2.3] },
    gold: { kind: 'nug', n: [3, 4], r: [1.7, 2.5] }, emerald: { kind: 'gem', shape: 'hex', n: [2, 3], r: [2.2, 3] },
    ruby: { kind: 'gem', n: [2, 3], r: [2, 2.8] }, diamond: { kind: 'gem', n: [2, 2], r: [2.6, 3.2] },
    relic: { kind: 'relic' },
    opal: { kind: 'nug', n: [3, 4], r: [1.7, 2.5] }, sapphire: { kind: 'gem', n: [2, 3], r: [2.2, 3] },
    spore: { kind: 'nug', n: [4, 6], r: [1.2, 2] }, dark: { kind: 'gem', shape: 'hex', n: [2, 2], r: [2.6, 3.2] },
    star: { kind: 'gem', n: [2, 3], r: [2.2, 3] }, heart: { kind: 'heart' },
  };
  function oreOnto(b, key, rng, socket, icon) {
    const o = D.ORES[key], st = ORE_STYLE[key] || ORE_STYLE.iron, P = oreSet(o);
    if (key === 'coal') { P[0] = hex('#0b0b0d'); P[1] = hex('#18181c'); P[2] = hex('#26262c'); P[3] = hex('#3c3f4a'); P[4] = hex('#8a93a8'); }
    if (st.kind === 'heart') {
      const H = ['..11..11..', '.12211221.', '1233222221', '1232222221', '1222222211', '.12222211.', '..122211..', '...1211...', '....11....'];
      H.forEach((row, y) => { for (let x = 0; x < 10; x++) if (row[x] !== '.') b.set(3 + x, 4 + y, P[+row[x] + 1]); });
      return;
    }
    if (st.kind === 'relic') { drawRelic(b, 8, 8, socket); return; }
    if (icon) {
      if (st.kind === 'nug') drawNugget(b, 8, 8.5, 5.6, P, false); else drawGem(b, 8, 8, 6.4, P, false, st.shape);
      if (key === 'copper') { b.set(10, 10, hex('#3fae8a')); b.set(11, 9, hex('#3fae8a')); }
      return;
    }
    const n = st.n[0] + Math.floor(rng() * (st.n[1] - st.n[0] + 1)), placed = [];
    for (let i = 0, tries = 0; i < n && tries < 40; tries++) {
      const r = st.r[0] + rng() * (st.r[1] - st.r[0]), cx = 2.5 + rng() * 11, cy = 2.5 + rng() * 11;
      if (placed.some(p => Math.hypot(p[0] - cx, p[1] - cy) < p[2] + r + 0.8)) continue;
      placed.push([cx, cy, r]); i++;
      if (st.kind === 'nug') drawNugget(b, cx, cy, r, P, socket, rng); else drawGem(b, cx, cy, r, P, socket, st.shape);
      if (key === 'copper' && rng() < 0.7) b.set(Math.round(cx + 1), Math.round(cy), hex('#3fae8a'));
      if (key === 'iron' && rng() < 0.7) b.set(Math.round(cx), Math.round(cy + 1), hex('#8a4a2a'));
    }
  }
  function cellOnto(b) {
    const cap = ['#4a515c', '#8a929e', '#c5ccd6'].map(hex), gl = ['#0f6a88', '#2bb8e0', '#3fe0ff', '#b8f8ff'].map(hex);
    for (let y = 2; y <= 13; y++) for (let x = 4; x <= 11; x++) b.shade(x, y, 0.45);
    for (let y = 3; y <= 12; y++) for (let x = 5; x <= 10; x++) {
      if (y <= 4 || y >= 11) b.set(x, y, cap[x === 5 ? 2 : x === 10 ? 0 : 1]);
      else b.set(x, y, gl[x === 5 || x === 10 ? 0 : x === 6 ? 1 : x === 9 ? 1 : (y & 1 ? 3 : 2)]);
    }
    b.set(7, 2, cap[1]); b.set(8, 2, cap[1]); b.set(6, 6, [255, 255, 255]);
  }
  function gasOnto(b, rng) {
    const P = ['#3a4a1a', '#6f8f3a', '#9bc24a', '#d8f08a'].map(hex);
    b.map(c => mix(c, hex('#3d4a20'), 0.35));
    for (let i = 0; i < 3; i++) {
      const cx = 3 + rng() * 10, cy = 3 + rng() * 10, r = 1.8 + rng() * 1.6;
      for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
        if (d <= r) b.set(x, y, P[d > r - 0.8 ? 0 : (dx + dy < -r * 0.5 ? 3 : dx + dy < 0.3 ? 2 : 1)]);
      }
    }
  }

  // ---- sprites con transparencia ----
  function pickupSprite(kind) {
    const b = new Buf(), box = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) b.set(x, y, hex(c)); };
    if (kind === 'kit') {
      box(6, 3, 9, 4, '#8a929e'); box(2, 5, 13, 13, '#d9dde4'); box(2, 5, 13, 5, '#ffffff'); box(2, 13, 13, 13, '#8a929e');
      box(7, 6, 8, 12, '#e8303a'); box(4, 8, 11, 10, '#e8303a'); box(7, 6, 7, 7, '#ff7a80');
    } else if (kind === 'magnet') {
      box(3, 3, 12, 5, '#d92a34'); box(3, 3, 5, 12, '#d92a34'); box(10, 3, 12, 12, '#a81c28'); box(4, 2, 11, 2, '#ff6a6a');
      box(3, 10, 5, 13, '#e8ecf2'); box(10, 10, 12, 13, '#b8c0cc'); b.set(3, 3, hex('#ff9a9a'));
    } else {
      box(5, 2, 10, 13, '#c8761a'); box(4, 4, 11, 12, '#ff9a2a'); box(4, 4, 5, 12, '#ffc46a'); box(6, 1, 9, 2, '#8a929e');
      const z = ['..11', '.11.', '1111', '..11', '.11.', '.1..']; z.forEach((r, y) => { for (let x = 0; x < 4; x++) if (r[x] === '1') b.set(6 + x, 5 + y, hex('#fff6c0')); });
    }
    return b;
  }
  function chestSprite(v) {
    const b = new Buf();
    const wd = (v ? ['#4a2a12', '#73451f', '#93602e', '#b37d40'] : ['#552f14', '#7d4a22', '#a0652f', '#c4844a']).map(hex);
    const mt = ['#353a44', '#66707e', '#a6afbc'].map(hex), gold = ['#a5741a', '#ffd23f', '#fff3a8'].map(hex);
    for (let y = 4; y <= 14; y++) for (let x = 1; x <= 14; x++) {
      if ((y === 4 || y === 5) && (x === 1 || x === 14)) continue;
      let c = wd[y === 4 ? 3 : y < 8 ? 2 : (y % 3 === 0 ? 0 : 1)];
      if (y === 8) c = wd[0];
      if ((x === 3 || x === 12)) c = mt[1]; if (x === 4 || x === 13) c = mt[0];
      if (y === 14) c = wd[0];
      if (x === 1) c = mix(c, [0, 0, 0], 0.25);
      b.set(x, y, c);
    }
    for (let x = 2; x <= 13; x++) { b.set(x, 3, mt[x < 8 ? 2 : 1]); }
    b.set(1, 4, mt[1]); b.set(14, 4, mt[0]);
    for (let y = 7; y <= 10; y++) for (let x = 7; x <= 8; x++) b.set(x, y, gold[1]);
    b.set(7, 7, gold[2]); b.set(8, 10, gold[0]); b.set(7, 9, hex('#2a1a08'));
    for (let x = 3; x <= 12; x += 9) { b.set(x, 5, mt[2]); b.set(x, 12, mt[2]); }
    return b;
  }
  function boulderSprite() {
    const b = new Buf(), pal = ['#3d342d', '#5e5248', '#857a6e', '#a39888', '#cfc4b0'].map(hex);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = x + 0.5 - 8, dy = y + 0.5 - 8.5, d = Math.hypot(dx, dy * 1.1) + (hash(x, y, 8) - 0.5) * 0.8;
      if (d > 6.8) continue;
      let i = 2.4 - (dx + dy) / 6.8 * 1.5 + (hash(x, y, 3) - 0.5) * 0.7;
      if (d > 6) i = Math.min(i, 0.5);
      b.set(x, y, pal[clamp(Math.round(i), 0, 4)]);
    }
    return b;
  }
  function crackSprite(stage) {
    const b = new Buf(), rng = mulberry(4242), dk = [10, 6, 4], li = [255, 240, 220];
    const branches = [];
    for (let k = 0; k < 7; k++) {
      let x = 7.5, y = 7.5, a = (k / 7) * Math.PI * 2 + rng() * 0.6; const pts = [];
      for (let s = 0; s < 8; s++) { x += Math.cos(a) * 1.25; y += Math.sin(a) * 1.25; a += (rng() - 0.5) * 1.1; pts.push([x | 0, y | 0]); }
      branches.push(pts);
    }
    const nb = Math.min(7, 2 + stage), len = Math.ceil((8 * stage) / 5);
    for (let k = 0; k < nb; k++) for (let s = 0; s < len; s++) {
      const p = branches[k][s]; b.set(p[0], p[1], dk, 0.8); if (b.alpha(p[0] + 1, p[1] + 1) < 0.5) b.set(p[0] + 1, p[1] + 1, li, 0.22);
    }
    b.set(7, 7, dk, 0.9); b.set(8, 8, dk, 0.9); b.set(8, 7, dk, 0.7);
    if (stage >= 4) for (let i = 0; i < 10; i++) { const x = (rng() * 16) | 0, y = (rng() * 16) | 0; b.set(x, y, dk, 0.5); }
    return b;
  }
  function edgeSprite(kind) {
    const b = new Buf(), W = [255, 248, 230], K = [0, 0, 0];
    for (let i = 0; i < 16; i++) {
      if (kind === 'eT') { b.set(i, 0, W, 0.3); b.set(i, 1, W, 0.1); }
      if (kind === 'eB') { b.set(i, 15, K, 0.5); b.set(i, 14, K, 0.22); }
      if (kind === 'eL') { b.set(0, i, W, 0.16); b.set(1, i, W, 0.05); }
      if (kind === 'eR') { b.set(15, i, K, 0.35); b.set(14, i, K, 0.14); }
      for (let k = 0; k < 6; k++) {
        const a = Math.pow(1 - k / 6, 1.6);
        if (kind === 'aoT') b.set(i, k, K, 0.62 * a);
        if (kind === 'aoB') b.set(i, 15 - k, K, 0.3 * a);
        if (kind === 'aoL') b.set(k, i, K, 0.42 * a);
        if (kind === 'aoR') b.set(15 - k, i, K, 0.42 * a);
      }
    }
    return b;
  }
  function lavaSprite(f, top) {
    const b = new Buf(), ph = (f / 8) * Math.PI * 2, P = ['#6a1204', '#a8230a', '#de470f', '#ff7a1a', '#ffb43a', '#ffe27a'].map(hex);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (top) { const hs = 3 + 1.3 * Math.sin((x / 16) * Math.PI * 2 + ph); if (y < hs) continue; if (y < hs + 1) { b.set(x, y, hex('#fff0a0')); continue; } }
      let v = 0.5 + 0.22 * Math.sin((x / 16) * Math.PI * 2 + ph) * Math.cos((y / 16) * Math.PI * 2 + ph * 0.5)
        + 0.18 * Math.sin(((x + y) / 16) * Math.PI * 2 - ph) + (hash(x, y, f) - 0.5) * 0.12;
      if (top) v += Math.max(0, 0.25 - y * 0.03);
      b.set(x, y, P[clamp(Math.floor(v * 6), 0, 5)]);
    }
    return b;
  }

  // ---- decoración de cuevas por bioma (techo / suelo) ----
  function stalactite(b, rng, col, up, glowTip) {
    const P = ramp(col, 5, 0.5, 1.4), n = 1 + (rng() < 0.5 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const cx = 3 + rng() * 10, w = 2 + rng() * 2.5, L = 4 + rng() * 6;
      for (let y = 0; y < L; y++) {
        const half = (w / 2) * (1 - y / L); const yy = up ? 15 - y : y;
        for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) b.set(x, yy, P[x < cx - half * 0.3 ? 3 : x > cx + half * 0.4 ? 0 : 2]);
      }
      const ty = up ? 15 - Math.floor(L) : Math.floor(L);
      b.set(Math.round(cx), ty, glowTip ? hex(glowTip) : P[1]);
      if (glowTip) b.set(Math.round(cx), up ? ty - 1 : ty + 1, hex('#fff0a0'), 0.8);
    }
  }
  function crystals(b, rng, cols, up) {
    for (let k = 0; k < 2 + ((rng() * 2) | 0); k++) {
      const P = ramp(cols[(rng() * cols.length) | 0], 5, 0.5, 1.5), x0 = 2 + ((rng() * 11) | 0), h = 3 + ((rng() * 6) | 0), lean = rng() < 0.5 ? 0 : rng() < 0.5 ? 1 : -1;
      for (let y = 0; y < h; y++) {
        const x = x0 + Math.round((lean * y) / 3), yy = up ? y : 15 - y;
        b.set(x, yy, P[3]); b.set(x + 1, yy, P[1]); if (y < h - 2) b.set(x - 1, yy, P[2]);
      }
      b.set(x0 + Math.round((lean * h) / 3), up ? h : 15 - h, P[4]);
    }
  }
  function mushrooms(b, rng, col) {
    const cap = ramp(col, 4, 0.6, 1.5), stem = ['#a8a090', '#e2dccb'].map(hex);
    for (let k = 0; k < 1 + ((rng() * 2.5) | 0); k++) {
      const x = 2 + ((rng() * 11) | 0), h = 2 + ((rng() * 3) | 0), w = 1 + ((rng() * 2) | 0);
      for (let y = 0; y < h; y++) { b.set(x, 15 - y, stem[1]); b.set(x + 1, 15 - y, stem[0]); }
      for (let dx = -w; dx <= w + 1; dx++) { b.set(x + dx, 15 - h, cap[dx < 0 ? 3 : 2]); b.set(x + dx, 15 - h - 1, cap[Math.abs(dx - 0.5) > w ? 1 : 3]); }
      b.set(x, 15 - h - 1, hex('#ffffff'));
    }
  }
  function smallStuff(b, rng, kind) {
    const n = 2 + ((rng() * 3) | 0);
    for (let i = 0; i < n; i++) {
      const x = 1 + ((rng() * 13) | 0);
      if (kind === 'bone' && i === 0) { const c = hex('#e8e0cc'), d = hex('#a89f88'); for (let k = 0; k < 5; k++) b.set(x + k, 14, c); b.set(x, 13, c); b.set(x, 15, d); b.set(x + 4, 13, c); b.set(x + 4, 15, d); continue; }
      if (kind === 'embers') { b.set(x, 15, hex(rng() < 0.5 ? '#ffb43a' : '#ff6a1a')); b.set(x + 1, 15, hex('#5e1a0a')); continue; }
      if (kind === 'pottery' && i === 0) { const P = ramp('#b07a4a', 4); for (let y = 11; y < 16; y++) for (let k = 0; k < 4; k++) b.set(x + k, y, P[k === 0 ? 3 : k === 3 ? 0 : (y === 12 ? 1 : 2)]); continue; }
      const P = ramp(kind === 'pebblesDark' ? '#4a4e63' : '#8a8078', 4);
      const w = 1 + ((rng() * 2) | 0);
      for (let k = 0; k <= w; k++) { b.set(x + k, 15, P[1]); if (k < w) b.set(x + k, 14, P[k === 0 ? 3 : 2]); }
    }
  }
  function hangers(b, rng, col, leaf) {
    const P = ramp(col, 3, 0.6, 1.3);
    for (let k = 0; k < 2 + ((rng() * 2) | 0); k++) {
      let x = 1 + ((rng() * 14) | 0); const L = 4 + ((rng() * 8) | 0);
      for (let y = 0; y < L; y++) { b.set(x, y, P[1]); if (leaf && rng() < 0.3) b.set(x + (rng() < 0.5 ? -1 : 1), y, P[2]); if (rng() < 0.25) x += rng() < 0.5 ? -1 : 1; }
      if (leaf) b.set(x, L, P[2]);
    }
  }
  const DECOR_DEF = {
    tierra: { ceil: [(b, r) => hangers(b, r, '#3b2414'), (b, r) => hangers(b, r, '#4d2e18')], floor: [(b, r) => smallStuff(b, r, 'pebbles'), (b, r) => smallStuff(b, r, 'bone')] },
    roca: { ceil: [(b, r) => stalactite(b, r, '#7a7a84')], floor: [(b, r) => smallStuff(b, r, 'pebbles'), (b, r) => stalactite(b, r, '#6d6d75', true)] },
    cuevas: { ceil: [(b, r) => stalactite(b, r, '#3b3e50')], floor: [(b, r) => mushrooms(b, r, '#3fc8ff'), (b, r) => mushrooms(b, r, '#4fffc0')], floorGlow: ['#3fc8ff', '#4fffc0'] },
    cristal: { ceil: [(b, r) => crystals(b, r, ['#b07cff', '#7ff3ff'], true)], floor: [(b, r) => crystals(b, r, ['#b07cff', '#ff7ae0', '#7ff3ff'])], ceilGlow: ['#b07cff'], floorGlow: ['#c08cff'] },
    ruinas: { ceil: [(b, r) => hangers(b, r, '#3d6a2a', true)], floor: [(b, r) => smallStuff(b, r, 'pottery'), (b, r) => smallStuff(b, r, 'bone')] },
    magma: { ceil: [(b, r) => stalactite(b, r, '#4a1f14', false, '#ff7a1a')], floor: [(b, r) => smallStuff(b, r, 'embers')], ceilGlow: ['#ff6a1a'], floorGlow: ['#ff6a1a'] },
    hielo: { ceil: [(b, r) => stalactite(b, r, '#9fdcf4'), (b, r) => crystals(b, r, ['#8ad8ff', '#d8f6ff'], true)], floor: [(b, r) => stalactite(b, r, '#8fcfe8', true), (b, r) => crystals(b, r, ['#8ad8ff', '#d8f6ff'])], ceilGlow: ['#8ad8ff'], floorGlow: ['#8ad8ff'] },
    hongos: { ceil: [(b, r) => hangers(b, r, '#4fd88a', true)], floor: [(b, r) => mushrooms(b, r, '#7dff5a'), (b, r) => mushrooms(b, r, '#ff7ad8'), (b, r) => mushrooms(b, r, '#5ad8ff')], ceilGlow: ['#4fd88a'], floorGlow: ['#7dff5a', '#ff7ad8', '#5ad8ff'] },
    vacio: { ceil: [(b, r) => crystals(b, r, ['#7a3aff', '#c08aff'], true)], floor: [(b, r) => smallStuff(b, r, 'bone'), (b, r) => crystals(b, r, ['#5a2ad0', '#a060ff'])], ceilGlow: ['#7a3aff'], floorGlow: [null, '#7a3aff'] },
    nucleo: { ceil: [(b, r) => stalactite(b, r, '#8a5a1a', false, '#ffe27a')], floor: [(b, r) => crystals(b, r, ['#ffd45a', '#fff2b0']), (b, r) => smallStuff(b, r, 'embers')], ceilGlow: ['#ffd45a'], floorGlow: ['#ffd45a', '#ff8a2a'] },
  };
  function tuftSprite(v) {
    const b = new Buf(), rng = mulberry(900 + v), g = ['#357f30', '#4aa53c', '#6cc94d', '#9be36a'].map(hex);
    for (let x = 0; x < 16; x++) {
      if (rng() < 0.35) continue;
      const h = 1 + ((rng() * 4) | 0);
      for (let y = 0; y < h; y++) b.set(x, 15 - y, g[clamp(y + 1, 0, 3)]);
    }
    if (v === 1) { b.set(4, 12, hex('#ff5a6a')); b.set(4, 13, g[1]); b.set(11, 11, hex('#ffe14a')); b.set(11, 12, g[1]); }
    if (v === 2) { b.set(8, 12, hex('#ffffff')); b.set(8, 13, g[1]); }
    return b;
  }
  function backwall(bi, v) {
    const biome = D.BIOMES[bi], host = WALL_HOST[bi];
    const b = genRock(host, v + 40), fog = hex(biome.fog), bg = hex(biome.bg);
    b.map(c => mix(mul(c, 0.34), mix(fog, bg, 0.5), 0.28));
    if ((bi === 0 || bi === 1) && v === 2) { // viga de madera de soporte
      const P = ['#1c120a', '#2e1d10', '#3d2716'].map(hex);
      for (let y = 0; y < 16; y++) { b.set(6, y, P[2]); b.set(7, y, P[1]); b.set(8, y, P[1]); b.set(9, y, P[0]); }
      b.set(7, 4, hex('#555')); b.set(7, 11, hex('#555'));
    }
    return b;
  }

  // =====================================================================
  // Atlas
  // =====================================================================
  let atlas = null, actx = null, slot = 0;
  const SL = 18, ACOLS = 40;
  function put(b) {
    const i = slot++, sx = (i % ACOLS) * SL, sy = Math.floor(i / ACOLS) * SL;
    const id = actx.createImageData(SL, SL);
    for (let Y = 0; Y < SL; Y++) for (let X = 0; X < SL; X++) {
      const s = (clamp(Y - 1, 0, 15) * TX + clamp(X - 1, 0, 15)) * 4, o = (Y * SL + X) * 4;
      id.data[o] = b.d[s]; id.data[o + 1] = b.d[s + 1]; id.data[o + 2] = b.d[s + 2]; id.data[o + 3] = b.d[s + 3] * 255;
    }
    actx.putImageData(id, sx, sy);
    return { x: sx + 1, y: sy + 1 };
  }
  const TEX = {}, ORE_TEX = {}, CELL_TEX = [], GAS_TEX = [], WALL = [], DECOR = [], LAVA = [], LAVA_TOP = [], CRACK = [], EDGE = {}, TUFT = [], CHEST = [], PICKUP = {};
  let BOULDER = null;
  let WALL_HOST, ORE_HOST;
  const NV = 4;

  // sprites suaves de luz
  let lightSpr, coneSpr, glowCache = {};
  function makeLightSprites() {
    lightSpr = mkCanvas(128, 128);
    let c = lightSpr.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.9)'); g.addColorStop(0.75, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    coneSpr = mkCanvas(256, 128); c = coneSpr.getContext('2d');
    g = c.createRadialGradient(0, 64, 0, 0, 64, 256);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.6, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(0, 54); c.lineTo(256, 0); c.lineTo(256, 128); c.lineTo(0, 74); c.closePath(); c.fill();
    c.globalCompositeOperation = 'destination-out'; // bordes suaves del cono
    for (let i = 0; i < 6; i++) { c.strokeStyle = `rgba(0,0,0,${0.25 - i * 0.03})`; c.lineWidth = 10 + i * 6; c.beginPath(); c.moveTo(0, 54); c.lineTo(256, 0); c.moveTo(0, 74); c.lineTo(256, 128); c.stroke(); }
  }
  function glowSpr(col) {
    let s = glowCache[col]; if (s) return s;
    s = mkCanvas(64, 64); const c = s.getContext('2d'), k = hex(col), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, css(k, 1)); g.addColorStop(0.35, css(k, 0.45)); g.addColorStop(1, css(k, 0));
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    return (glowCache[col] = s);
  }
  // nubes y montañas
  let clouds = [], mountains = [], townB = [];
  function makeSky() {
    const rng = mulberry(31337);
    for (let i = 0; i < 4; i++) {
      const cv = mkCanvas(40, 14), c = cv.getContext('2d');
      const blobs = 5 + ((rng() * 4) | 0);
      for (let pass = 0; pass < 2; pass++) for (let k = 0; k < blobs; k++) {
        const r = mulberry(i * 50 + k)(), x = 6 + (k / blobs) * 28, y = 9 - Math.sin((k / (blobs - 1)) * Math.PI) * 4 * (0.6 + r * 0.6), rad = 3 + r * 3;
        c.fillStyle = pass === 0 ? '#c9d6ea' : '#ffffff';
        c.beginPath(); c.arc(x, y - pass * 1, rad, 0, Math.PI * 2); c.fill();
      }
      c.fillStyle = '#c9d6ea'; c.fillRect(3, 11, 34, 2);
      c.globalCompositeOperation = 'destination-out'; c.fillRect(0, 13, 40, 1);
      clouds.push({ cv, x: rng() * 60 - 10, y: 4.5 + rng() * 4, s: 0.6 + rng() * 0.6, sp: 0.08 + rng() * 0.1 });
    }
    for (let L = 0; L < 3; L++) {
      const pts = [], r2 = mulberry(77 + L * 13);
      const a1 = r2() * 6, a2 = r2() * 6, a3 = r2() * 6;
      for (let i = 0; i < 256; i++) {
        const x = i / 4;
        pts.push((L === 0 ? 4.2 : L === 1 ? 2.8 : 1.6) * (0.55 + 0.25 * Math.sin(x * 0.21 + a1) + 0.14 * Math.sin(x * 0.53 + a2) + 0.06 * Math.sin(x * 1.7 + a3)));
      }
      mountains.push(pts);
    }
    const rt = mulberry(555);
    let x = -30;
    while (x < 55) {
      const w = 1.6 + rt() * 2.2, h = 1.2 + rt() * 2.4;
      if (Math.abs(x + w / 2 - 12) > 4.5) townB.push({ x, w, h, roof: rt() < 0.65, chim: rt() < 0.4, win: rt(), tall: rt() < 0.12 });
      x += w + 0.3 + rt() * 1.5;
    }
  }

  // =====================================================================
  // init
  // =====================================================================
  let ready = false;
  R.init = function () {
    if (ready) return;
    D = G.Data; T = D.T; TILES = D.TILES; MPT = D.METERS_PER_TILE; COLS = D.COLS;
    WALL_HOST = [T.DIRT, T.STONE, T.BASALT, T.CRYSTALROCK, T.BRICK, T.MAGMAROCK, T.ICE, T.FUNGUS, T.VOIDROCK, T.COREROCK];
    ORE_HOST = [T.DIRT, T.STONE, T.BASALT, T.CRYSTALROCK, T.CRYSTALROCK, T.MAGMAROCK, T.ICE, T.FUNGUS, T.VOIDROCK, T.COREROCK];
    atlas = mkCanvas(ACOLS * SL, ACOLS * SL); actx = atlas.getContext('2d');
    const rockIds = [T.GRASS, T.DIRT, T.CLAY, T.STONE, T.HARDSTONE, T.BASALT, T.CRYSTALROCK, T.BRICK, T.MAGMAROCK, T.BEDROCK, T.LOOSEROCK, T.ICE, T.FUNGUS, T.VOIDROCK, T.COREROCK];
    for (const id of rockIds) { TEX[id] = []; for (let v = 0; v < NV; v++) TEX[id].push(put(genRock(id, v))); }
    for (let bi = 0; bi < D.BIOMES.length; bi++) {
      WALL[bi] = []; CELL_TEX[bi] = []; GAS_TEX[bi] = [];
      for (let v = 0; v < 3; v++) {
        WALL[bi].push(put(backwall(bi, v)));
        let b = genRock(ORE_HOST[bi], v + 60); cellOnto(b); CELL_TEX[bi].push(put(b));
        b = genRock(ORE_HOST[bi], v + 70); gasOnto(b, mulberry(bi * 9 + v)); GAS_TEX[bi].push(put(b));
      }
      const dd = DECOR_DEF[D.BIOMES[bi].key] || DECOR_DEF.roca;
      DECOR[bi] = { ceil: [], floor: [] };
      for (const side of ['ceil', 'floor']) for (let v = 0; v < 4; v++) {
        const fns = dd[side], b = new Buf(), rng = mulberry(bi * 101 + v * 7 + (side === 'ceil' ? 1 : 2));
        const fi = v % fns.length; fns[fi](b, rng);
        const glows = dd[side + 'Glow'];
        DECOR[bi][side].push({ s: put(b), glow: glows ? glows[fi % glows.length] : null });
      }
    }
    for (const key in D.ORES) {
      const o = D.ORES[key]; ORE_TEX[o.tile] = [];
      for (let bi = 0; bi < D.BIOMES.length; bi++) {
        ORE_TEX[o.tile][bi] = [];
        for (let v = 0; v < 3; v++) { const b = genRock(ORE_HOST[bi], v + 20); oreOnto(b, key, mulberry(hashStr(key) + bi * 7 + v * 131), true); ORE_TEX[o.tile][bi].push(put(b)); }
      }
    }
    for (let f = 0; f < 8; f++) { LAVA.push(put(lavaSprite(f, false))); LAVA_TOP.push(put(lavaSprite(f, true))); }
    for (let s = 1; s <= 5; s++) CRACK.push(put(crackSprite(s)));
    for (const k of ['eT', 'eB', 'eL', 'eR', 'aoT', 'aoB', 'aoL', 'aoR']) EDGE[k] = put(edgeSprite(k));
    for (let v = 0; v < 3; v++) TUFT.push(put(tuftSprite(v)));
    CHEST.push(put(chestSprite(0)), put(chestSprite(1)));
    BOULDER = put(boulderSprite());
    for (const k of ['kit', 'magnet', 'boost']) PICKUP[T[k.toUpperCase()]] = put(pickupSprite(k));
    makeLightSprites();
    makeSky();
    wireEvents();
    ready = true;
  };

  // =====================================================================
  // Estado de render por bajada
  // =====================================================================
  let lastRun = null, rt = 0;
  const cam = { x: 12, y: 0, look: 0.8, init: false };
  let shakeT = 0, flashes = [], parts = [], texts = [], fx = [], lights = [];
  let explored = new Map(), dug = new Set(), deadDone = false, happyT = 0, dangerKick = 0, landSquash = 0;
  let curBg = [42, 26, 16], curFog = [18, 10, 5];
  let S = 64, ox = 0, oy = 0, Wd = 0, Hd = 0;
  const PULLEY = { x: 12.5, y: -5.05 };

  function resetRun(run) {
    lastRun = run;
    parts.length = 0; texts.length = 0; fx.length = 0; lights.length = 0; flashes.length = 0;
    explored = new Map(); dug = new Set();
    deadDone = false; happyT = 0; dangerKick = 0; shakeT = 0; cam.init = false;
  }
  function markExplored(tx, ty) {
    if (ty < 0 || tx < 0 || tx >= COLS) return;
    let row = explored.get(ty); if (!row) { row = new Uint8Array(COLS); explored.set(ty, row); }
    row[tx] = 1;
  }
  function isExplored(tx, ty) { if (ty < 0) return true; const row = explored.get(ty); return !!(row && tx >= 0 && tx < COLS && row[tx]); }

  // =====================================================================
  // Partículas y efectos
  // =====================================================================
  const MAXP = 1400;
  function P(o) { if (parts.length < MAXP) parts.push(o); }
  const rnd = (a, b) => a + Math.random() * (b - a);
  function tileColor(id) { const d = TILES[id]; return hex((d && d.color) || '#777'); }
  function biomeIdxRow(ty) { const m = Math.max(0, ty) * MPT; let k = 0; for (let i = 0; i < D.BIOMES.length; i++) if (m >= D.BIOMES[i].fromM) k = i; return k; }
  function hostColor(ty) { return tileColor(ORE_HOST[biomeIdxRow(ty)]); }
  function chips(x, y, n, col, sp, up) {
    for (let i = 0; i < n; i++) {
      const c = Array.isArray(col) ? col[(Math.random() * col.length) | 0] : col;
      P({ t: 'chip', x, y, vx: rnd(-sp, sp), vy: rnd(-sp, sp * 0.3) - (up || 0), g: 22, life: rnd(0.45, 1), max: 1, s: rnd(0.05, 0.11), c: css(mix(hex(c), [0, 0, 0], Math.random() * 0.35)), bounce: true });
    }
  }
  function dust(x, y, n, col, sp) {
    for (let i = 0; i < n; i++) P({ t: 'dust', x: x + rnd(-0.3, 0.3), y: y + rnd(-0.2, 0.2), vx: rnd(-sp, sp), vy: rnd(-sp * 0.6, 0.1), g: -0.4, drag: 2.5, life: rnd(0.5, 1.1), max: 1.1, s: rnd(0.15, 0.32), c: col || 'rgba(170,150,130,1)', a: 0.35 });
  }
  function sparks(x, y, n, col, sp) {
    for (let i = 0; i < n; i++) P({ t: 'spark', x, y, vx: rnd(-sp, sp), vy: rnd(-sp, sp * 0.4), g: 14, life: rnd(0.15, 0.45), max: 0.45, c: col || '#ffd27a' });
  }
  function glints(x, y, n, col, sp) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = rnd(sp * 0.4, sp); P({ t: 'glint', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6, g: 1.5, drag: 2.5, life: rnd(0.5, 1.0), max: 1, s: rnd(0.12, 0.22), c: col }); }
  }
  function fire(x, y, n, sp) {
    for (let i = 0; i < n; i++) P({ t: 'fire', x: x + rnd(-0.2, 0.2), y: y + rnd(-0.2, 0.2), vx: rnd(-sp, sp), vy: rnd(-sp, sp * 0.5) - 0.5, g: -2, drag: 2.2, life: rnd(0.3, 0.8), max: 0.8, s: rnd(0.18, 0.45) });
  }
  function smoke(x, y, n, sp) {
    for (let i = 0; i < n; i++) P({ t: 'dust', x: x + rnd(-0.3, 0.3), y: y + rnd(-0.3, 0.3), vx: rnd(-sp, sp), vy: rnd(-sp, 0) - 0.3, g: -0.8, drag: 1.5, life: rnd(0.9, 1.8), max: 1.8, s: rnd(0.3, 0.6), c: 'rgba(40,36,34,1)', a: 0.55 });
  }
  function ring(x, y, r1, col, dur, w) { fx.push({ t: 'ring', x, y, r1, c: col, dur: dur || 0.5, w: w || 0.12, age: 0 }); }
  function light(x, y, r, dur, col) { lights.push({ x, y, r, dur, age: 0, c: col }); }
  function text(x, y, s, col, size, dur) { texts.push({ x, y, s, c: col, size: size || 0.36, dur: dur || 1.2, age: 0, vy: -0.9 }); }
  function flash(col, a) { flashes.push({ c: hex(col), a, age: 0, dur: 0.35 + a * 0.6 }); }
  function shake(a) { shakeT = Math.min(1.3, shakeT + a); }
  R.flash = flash; R.shake = shake;

  function boom(x, y, rad) {
    rad = rad || 2;
    flash('#ffd9a0', 0.55); shake(1.0);
    ring(x, y, rad + 1.2, '#ffe2a0', 0.45, 0.25); ring(x, y, rad + 2.5, '#ff8a3a', 0.7, 0.12);
    light(x, y, rad + 5, 0.9, '#ff9a4a');
    fire(x, y, 70, 6); sparks(x, y, 40, '#ffd27a', 12); smoke(x, y, 26, 2.5);
    chips(x, y, 30, [hostColor(Math.floor(y)), '#3a3a3a'], 9, 3);
  }

  const RAR = {
    comun: { c: '#e0a84a', n: 8, len: 1.8, label: 'Cofre', size: 0.34 },
    raro: { c: '#4fa8ff', n: 10, len: 2.6, label: 'RARO', size: 0.42 },
    epico: { c: '#c060ff', n: 12, len: 3.4, label: '¡ÉPICO!', size: 0.5 },
    legendario: { c: '#ffd23f', n: 18, len: 5.5, label: '¡LEGENDARIO!', size: 0.66 },
  };

  function wireEvents() {
    if (!G.on) return;
    G.on('run:start', d => { if (d && d.run) resetRun(d.run); });
    G.on('dig:hit', d => {
      const run = G.run; if (!run) return;
      const rb = run.robot, cx = d.tx + 0.5, cy = d.ty + 0.5, rx = rb.x + 0.5, ry = rb.y + 0.5;
      const fx_ = cx + (rx - cx) * 0.5, fy = cy + (ry - cy) * 0.5;
      const def = TILES[d.tile] || {};
      const cols = def.ore ? [D.ORES[def.ore].color, css(hostColor(d.ty))] : [def.color || '#888'];
      chips(fx_, fy, 3, cols, 3.5, 1.5);
      if ((def.hardness || 1) >= 2) sparks(fx_, fy, 2 + ((def.hardness / 2) | 0), '#ffcf6a', 6);
      if (Math.random() < 0.3) dust(fx_, fy, 1, null, 0.6);
      shake(0.035 + (def.hardness || 1) * 0.008);
    });
    G.on('dig:done', d => {
      const def = TILES[d.tile] || {}, cx = d.tx + 0.5, cy = d.ty + 0.5;
      dug.add(d.ty * 64 + d.tx);
      const cols = def.ore ? [D.ORES[def.ore].color, css(hostColor(d.ty)), D.ORES[def.ore].color] : [def.color || '#888'];
      chips(cx, cy, 14, cols, 4.5, 2);
      dust(cx, cy, 4, null, 1);
      shake(0.08);
    });
    G.on('ore', d => {
      const o = D.ORES[d.ore] || {}, cx = d.tx + 0.5, cy = d.ty + 0.5, c = o.glow || o.color || '#fff';
      glints(cx, cy, 14, c, 4); glints(cx, cy, 5, '#ffffff', 3);
      ring(cx, cy, 1.1, o.color || '#fff', 0.4, 0.08); light(cx, cy, 2.5, 0.5, c);
      text(cx, cy - 0.2, '+$' + (d.value || 0), o.color === '#2b2b2b' ? '#cfd3dc' : o.color, 0.38);
      if (d.first) { text(cx, cy - 0.75, '¡NUEVO: ' + (o.name || d.ore) + '!', '#ffffff', 0.32, 1.8); flash(o.color || '#fff', 0.12); }
      happyT = 0.9;
    });
    G.on('explode', d => boom(d.tx + 0.5, d.ty + 0.5, d.radius));
    G.on('land', d => { const run = G.run; if (!run) return; const rb = run.robot; dust(rb.x + 0.5, rb.y + 0.95, 6, null, 1.6); landSquash = 1; shake(0.08); });
    G.on('rock:land', d => { dust(d.x + 0.5, d.y + 0.95, 10, null, 2); chips(d.x + 0.5, d.y + 0.9, 6, '#857a6e', 3, 1); shake(0.28); });
    G.on('rock:fall', d => { chips(d.x + 0.5, d.y + 0.2, 5, '#857a6e', 1.5, 0); dust(d.x + 0.5, d.y, 3, null, 0.6); });
    G.on('chest', d => {
      const r = RAR[d.rarity] || RAR.comun, cx = d.tx + 0.5, cy = d.ty + 0.5, leg = d.rarity === 'legendario';
      fx.push({ t: 'rays', x: cx, y: cy, c: r.c, n: r.n, len: r.len, dur: leg ? 2.6 : 1.3, age: 0, rot: Math.random() * 6 });
      light(cx, cy, r.len + 2, leg ? 2.4 : 1.2, r.c);
      glints(cx, cy, leg ? 40 : 14, r.c, leg ? 6 : 3.5);
      for (let i = 0; i < (leg ? 30 : d.rarity === 'epico' ? 14 : 6); i++) P({ t: 'coin', x: cx, y: cy, vx: rnd(-4, 4), vy: rnd(-7, -2), g: 18, life: rnd(0.8, 1.5), max: 1.5, s: 0.1, bounce: true });
      chips(cx, cy, 10, ['#7d4a22', '#a0652f', '#66707e'], 4, 2);
      let label = r.label; if (d.reward && d.reward.money) label += '  +$' + d.reward.money;
      text(cx, cy - 0.6, label, r.c, r.size, leg ? 2.6 : 1.6);
      if (d.reward && d.reward.battery) text(cx, cy - 0.05, '+' + d.reward.battery + ' ⚡', '#3fe0ff', 0.3, 1.6);
      if (leg) { flash('#ffd23f', 0.4); shake(0.6); ring(cx, cy, 6, '#fff2b0', 0.9, 0.2); }
      else if (d.rarity === 'epico') { flash('#c060ff', 0.22); shake(0.25); ring(cx, cy, 3, '#e0b0ff', 0.6, 0.12); }
      else ring(cx, cy, 1.6, r.c, 0.45, 0.08);
      happyT = 1.2;
    });
    G.on('relic', d => {
      const cx = d.tx + 0.5, cy = d.ty + 0.5;
      fx.push({ t: 'rays', x: cx, y: cy, c: '#ffe08a', n: 16, len: 5, dur: 2.6, age: 0, rot: 0 });
      light(cx, cy, 7, 2.6, '#ffe08a'); glints(cx, cy, 36, '#fff2c0', 5); flash('#ffe08a', 0.4); shake(0.4);
      ring(cx, cy, 5, '#fff2c0', 0.9, 0.18);
      text(cx, cy - 0.7, d.name || 'Reliquia', '#ffe08a', 0.42, 3);
      happyT = 1.5;
    });
    G.on('hurt', d => {
      flash('#ff1a2a', 0.38); shake(0.5);
      const run = G.run; if (run) { const rb = run.robot; sparks(rb.x + 0.5, rb.y + 0.5, 10, '#ffb070', 6); chips(rb.x + 0.5, rb.y + 0.5, 5, ['#e9a92a', '#3b414d'], 4, 2); }
    });
    G.on('cell', d => {
      const cx = d.tx + 0.5, cy = d.ty + 0.5;
      flash('#3fe0ff', 0.2); ring(cx, cy, 2.2, '#9ff3ff', 0.5, 0.14); glints(cx, cy, 18, '#7ff3ff', 4); light(cx, cy, 4, 0.8, '#3fe0ff');
      text(cx, cy - 0.5, '+' + Math.round(d.amount || 0) + ' ⚡', '#7ff3ff', 0.38);
      happyT = 0.9;
    });
    G.on('kit', d => { const cx = d.tx + 0.5, cy = d.ty + 0.5; ring(cx, cy, 2, '#ff9aa4', 0.5, 0.14); glints(cx, cy, 14, '#ff9aa4', 4); text(cx, cy - 0.5, d.healed ? '+1 ❤' : '+' + Math.round(d.amount || 0) + ' ⚡', '#ff9aa4', 0.4); happyT = 0.9; });
    G.on('magnet', d => { const cx = d.tx + 0.5, cy = d.ty + 0.5; ring(cx, cy, 3.6, '#ff6a6a', 0.8, 0.14); glints(cx, cy, 14, '#ff9a9a', 4); text(cx, cy - 0.5, '¡IMÁN!', '#ff8a8a', 0.45, 1.8); happyT = 0.9; });
    G.on('boost', d => { const cx = d.tx + 0.5, cy = d.ty + 0.5; flash('#ffb43a', 0.2); ring(cx, cy, 3, '#ffd27a', 0.6, 0.18); fire(cx, cy, 12, 4); text(cx, cy - 0.5, '¡TURBO!', '#ffc23a', 0.5, 1.8); happyT = 0.9; });
    G.on('magnet:pull', d => { dug.add(d.ty * 64 + d.tx); const run = G.run; if (run) fx.push({ t: 'pull', x: d.tx + 0.5, y: d.ty + 0.5, c: (D.ORES[d.ore] || {}).color || '#fff', dur: 0.28, age: 0 }); });
    G.on('camp', d => {
      const run = G.run; if (!run) return; const rb = run.robot;
      if (d.start) { for (let y = 0; y <= rb.ty; y++) { dug.add(y * 64 + rb.tx); markExplored(rb.tx, y); } return; }
      ring(rb.x + 0.5, rb.y + 0.5, 4, '#ffd98a', 0.9, 0.16); glints(rb.x + 0.5, rb.y + 0.5, 24, '#ffd98a', 5); flash('#ffd98a', 0.2); happyT = 1.6;
    });
    G.on('heart', d => {
      const cx = d.tx + 0.5, cy = d.ty + 0.5; flash('#ff9ad0', 0.6); shake(1.2);
      fx.push({ t: 'rays', x: cx, y: cy, c: '#ff8ac8', n: 20, len: 9, dur: 4, age: 0, rot: 0 }); light(cx, cy, 12, 4, '#ff8ac8');
      ring(cx, cy, 9, '#ffd0ea', 1.4, 0.3); glints(cx, cy, 60, '#ffd0ea', 8); happyT = 4;
    });
    G.on('bat', d => { text(d.x + 0.5, d.y, '!', '#ff8a5a', 0.5, 0.7); });
    G.on('blocked', d => { sparks(d.tx + 0.5, d.ty + 0.5, 8, '#d0d6e0', 5); shake(0.12); });
    G.on('thrust', () => { const run = G.run; if (!run) return; const rb = run.robot; fire(rb.x + 0.5 - rb.dir * 0.45, rb.y + 0.9, 4, 1.5); });
    G.on('battery:danger', () => { dangerKick = 1; flash('#ff0020', 0.15); });
    G.on('depth:record', () => { const run = G.run; if (!run) return; const rb = run.robot; ring(rb.x + 0.5, rb.y + 0.5, 4, '#ffd23f', 0.8, 0.15); glints(rb.x + 0.5, rb.y + 0.5, 30, '#ffd23f', 5); flash('#ffd23f', 0.18); });
    G.on('depth:milestone', () => { const run = G.run; if (!run) return; const rb = run.robot; ring(rb.x + 0.5, rb.y + 0.5, 2.5, '#9fd8ff', 0.6, 0.08); });
    G.on('ascend:start', () => { const run = G.run; if (!run) return; const rb = run.robot; flash('#ffffff', 0.12); ring(rb.x + 0.5, rb.y + 0.5, 2, '#ffffff', 0.4, 0.1); dust(rb.x + 0.5, rb.y + 0.9, 6, null, 2); });
    G.on('rescue', () => { flash('#3fe0ff', 0.4); const run = G.run; if (run) { const rb = run.robot; ring(rb.x + 0.5, rb.y + 0.5, 3, '#9ff3ff', 0.8, 0.2); } });
    G.on('move', () => { const run = G.run; if (!run || Math.random() > 0.35) return; const rb = run.robot; dust(rb.x + 0.5, rb.y + 0.95, 1, null, 0.5); });
  }

  function updateParticles(dt, grid) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      p.vy += (p.g || 0) * dt;
      if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; }
      const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
      if (p.bounce && grid.solidAt(nx, ny)) {
        if (!grid.solidAt(p.x, ny)) { p.vx *= -0.4; }
        else { p.vy *= -0.3; p.vx *= 0.6; if (Math.abs(p.vy) < 0.6) p.vy = 0; }
        continue;
      }
      p.x = nx; p.y = ny;
    }
    for (let i = texts.length - 1; i >= 0; i--) { const t = texts[i]; t.age += dt; t.y += t.vy * dt; t.vy *= Math.max(0, 1 - dt * 1.5); if (t.age >= t.dur) texts.splice(i, 1); }
    for (let i = fx.length - 1; i >= 0; i--) { fx[i].age += dt; if (fx[i].age >= fx[i].dur) fx.splice(i, 1); }
    for (let i = lights.length - 1; i >= 0; i--) { lights[i].age += dt; if (lights[i].age >= lights[i].dur) lights.splice(i, 1); }
    for (let i = flashes.length - 1; i >= 0; i--) { flashes[i].age += dt; if (flashes[i].age >= flashes[i].dur) flashes.splice(i, 1); }
    shakeT = Math.max(0, shakeT - dt * 1.7);
    happyT = Math.max(0, happyT - dt); dangerKick = Math.max(0, dangerKick - dt * 1.5); landSquash = Math.max(0, landSquash - dt * 6);
  }

  // =====================================================================
  // Rejilla de tiles visibles (cache por frame)
  // =====================================================================
  const grid = {
    x0: 0, y0: 0, w: 0, h: 0, a: new Int16Array(0), world: null,
    build(world, x0, y0, x1, y1) {
      this.x0 = x0; this.y0 = y0; this.w = x1 - x0 + 1; this.h = y1 - y0 + 1; this.world = world;
      const n = this.w * this.h; if (this.a.length < n) this.a = new Int16Array(n * 2);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.a[(y - y0) * this.w + (x - x0)] = readTile(world, x, y);
    },
    get(x, y) {
      const gx = x - this.x0, gy = y - this.y0;
      if (gx < 0 || gy < 0 || gx >= this.w || gy >= this.h) return readTile(this.world, x, y);
      return this.a[gy * this.w + gx];
    },
    solidAt(x, y) { const id = this.get(Math.floor(x), Math.floor(y)); const d = TILES[id]; return !!(d && d.solid); },
  };
  function readTile(world, tx, ty) {
    if (ty < 0) return T.AIR;
    if (tx <= 0 || tx >= COLS - 1) return ty === 0 ? T.GRASS : ty <= 3 ? T.DIRT : T.BEDROCK; // terreno fuera de la mina (solo visual)
    if (!world || !G.World || !G.World.getTile) return ty === 0 ? T.GRASS : T.DIRT;
    try { return G.World.getTile(world, tx, ty); } catch (e) { return T.BEDROCK; }
  }
  const isSolidId = id => { const d = TILES[id]; return !!(d && d.solid); };

  // =====================================================================
  // Dibujo de sprites del atlas
  // =====================================================================
  let C = null; // ctx en uso
  function spr(s, x, y, sz) { C.drawImage(atlas, s.x, s.y, 16, 16, x, y, sz || S, sz || S); }

  // =====================================================================
  // Robot
  // =====================================================================
  // Pintura de la carrocería (rectángulo x -6.5…6.5, y -1.5…3)
  function robotPaint(r, kind, hi, lo) {
    if (kind === 'liso') return;
    if (kind === 'rayas') { r(-6.5, -0.6, 13, 0.9, '#ffffff'); r(-6.5, 0.8, 13, 0.9, '#ffffff'); }
    else if (kind === 'cuadros') { for (let y = 0; y < 3; y++) for (let x = 0; x < 10; x++) r(-6.5 + x * 1.3, -0.9 + y * 1.3, 1.3, 1.3, (x + y) & 1 ? '#f4f4f4' : '#1e2026'); }
    else if (kind === 'llamas') {
      const L = [6.5, 4, 8, 5, 7.5, 3.5];
      for (let i = 0; i < 6; i++) { const y = -1.3 + i * 0.7; r(6.5 - L[i], y, L[i], 0.7, '#ff7a1a'); r(6.5 - L[i] * 0.62, y, L[i] * 0.62, 0.7, '#ffc23a'); r(6.5 - L[i] * 0.28, y, L[i] * 0.28, 0.7, '#fff2b0'); }
    } else if (kind === 'estrellas') {
      for (const [x, y] of [[-4.6, -0.4], [-2.4, 1.6], [0.6, -0.2], [2.8, 1.5], [4.8, -0.3]]) { r(x - 1, y - 0.25, 2, 0.5, '#fff6c0'); r(x - 0.25, y - 1, 0.5, 2, '#fff6c0'); r(x - 0.5, y - 0.5, 1, 1, '#ffffff'); }
    } else { for (let k = 0; k < 13; k += 2) r(-6.5 + k, 2, 1, 1, '#2a2622'); r(-6.5, 1.6, 13, 0.4, lo); }
  }
  // Accesorio sobre la cabina (techo en y = -8, x -4.5…3.5)
  function robotHat(c, r, circ, kind, t) {
    if (!kind || kind === 'nada') return;
    const tri = (x1, y1, x2, y2, x3, y3, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.closePath(); c.fill(); };
    if (kind === 'casco') {
      r(-4.4, -10.6, 7.8, 2.4, '#f2c12e'); r(-3.4, -11.6, 5.8, 1, '#f2c12e'); r(-3.4, -11.6, 5.8, 0.5, '#fff0a0'); r(-0.9, -11.9, 0.9, 3.6, '#d99a1a');
      r(-5.3, -8.6, 9.8, 0.9, '#d99a1a'); r(2, -10.4, 1.9, 1.7, '#5d6573'); r(2.5, -10.1, 1.2, 1.1, '#fff8d0');
    } else if (kind === 'gorra') {
      r(-4.4, -10.4, 7.6, 2.3, '#d93a34'); r(-3.4, -11.2, 5.4, 0.8, '#d93a34'); r(-3.4, -11.2, 5.4, 0.4, '#ff8a7a'); r(2.4, -8.8, 4.2, 0.9, '#8f1c20'); r(-1.2, -10.2, 1.8, 1.5, '#ffffff');
    } else if (kind === 'vaquero') {
      r(-7, -8.9, 13, 1.1, '#7a4a22'); r(-7, -9.6, 1.4, 0.9, '#8f5a2c'); r(4.6, -9.6, 1.4, 0.9, '#8f5a2c');
      r(-3.8, -12, 6.6, 3.1, '#8f5a2c'); r(-3.8, -12, 2.4, 0.8, '#b0763c'); r(0.4, -12, 2.4, 0.8, '#b0763c'); r(-3.8, -9.8, 6.6, 0.9, '#2e1a0c'); r(-0.9, -9.8, 0.9, 0.9, '#ffd23f');
    } else if (kind === 'banda') {
      const w = Math.sin(t * 7) * 0.6;
      r(-4.7, -8.2, 8.4, 1.3, '#d9202c'); r(-4.7, -8.2, 8.4, 0.4, '#ff6a6a'); r(-0.9, -8.1, 1.8, 1.1, '#c8ced8');
      tri(-4.5, -8, -8.6, -8.8 + w, -8.2, -7 + w, '#d9202c'); tri(-4.5, -7.4, -7.8, -6 + w * 0.8, -6.9, -5.2 + w * 0.8, '#a81420');
    } else if (kind === 'polar') {
      r(-4.2, -11.2, 7.4, 2.4, '#d93a4a'); r(-3.2, -12, 5.4, 0.9, '#d93a4a'); for (let i = 0; i < 4; i++) r(-3.8 + i * 1.9, -10.6, 0.9, 0.9, '#ffffff');
      r(-5, -9, 9, 1.4, '#f4f8ff'); r(-5, -8, 9, 0.4, '#b8c8dc'); circ(-0.5, -12.9, 1.4, '#ffffff'); circ(-0.1, -12.6, 0.8, '#d0dcec');
    } else if (kind === 'corona') {
      r(-4, -9.6, 7, 1.6, '#ffc92e'); r(-4, -8.4, 7, 0.4, '#b07a0a');
      for (const x of [-4, -1.4, 1.2]) tri(x, -9.5, x + 0.9, -12.2, x + 1.8, -9.5, '#ffc92e');
      for (const x of [-3.1, -0.5, 2.1]) circ(x, -12.2, 0.5, '#fff6c0'); r(-1, -9.3, 1, 0.9, '#ff3b5a'); r(-3.2, -9.2, 0.7, 0.7, '#46e6ff'); r(1.5, -9.2, 0.7, 0.7, '#46e6ff');
    } else if (kind === 'cuernos') {
      tri(-4.4, -7.8, -6, -12.2, -2.2, -8, '#c8281e'); tri(3.4, -7.8, 5, -12.2, 1.2, -8, '#c8281e'); tri(-5.2, -10, -6, -12.2, -4.2, -10, '#ffb08a'); tri(4.2, -10, 5, -12.2, 3.2, -10, '#ffb08a');
    } else if (kind === 'seta') {
      r(-6, -10, 11, 2, '#d92a34'); r(-5, -11.4, 9, 1.4, '#e8404a'); r(-3.2, -12.4, 5.4, 1, '#ff6a70');
      r(-4.6, -10.6, 1.8, 1.4, '#ffffff'); r(-0.6, -12, 1.8, 1.4, '#ffffff'); r(2.4, -10.4, 1.6, 1.3, '#ffffff'); r(-6, -8.2, 11, 0.5, '#8f1c20');
    } else if (kind === 'halo') {
      const y = -13.4 + Math.sin(t * 2.4) * 0.4; c.lineWidth = 1.9; c.strokeStyle = 'rgba(255,230,120,0.3)'; c.beginPath(); c.ellipse(-0.5, y, 4.4, 1.3, 0, 0, 7); c.stroke();
      c.lineWidth = 0.8; c.strokeStyle = '#fff0a0'; c.beginPath(); c.ellipse(-0.5, y, 4.4, 1.3, 0, 0, 7); c.stroke();
    }
  }
  function drawRobotAt(c, cx, cy, size, o) {
    o = o || {};
    const t = o.t != null ? o.t : G.time || 0, u = size / 16, dir = o.dir < 0 ? -1 : 1;
    c.save();
    c.translate(cx, cy + (o.squash ? o.squash * u * 1.2 : 0));
    c.scale(u * dir * (1 + (o.squash || 0) * 0.12), u * (1 - (o.squash || 0) * 0.12));
    if (o.alpha != null) c.globalAlpha *= o.alpha;
    if (o.digging) c.translate((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.5);
    const r = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    const circ = (x, y, rad, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, rad, 0, Math.PI * 2); c.fill(); };
    const LK = G.Data.LOOK, look = Object.assign({}, G.state && G.state.look, o.look);
    const [cHi, cMid, cLo] = (LK.color.items[look.color] || LK.color.items.amarillo).c, eyeCol = (LK.ojos.items[look.ojos] || LK.ojos.items.cian).c;

    // propulsor (mochila trasera)
    if (o.thrust) {
      const fl = 4 + Math.sin(t * 47) * 1.2 + Math.random() * 2;
      c.save(); c.globalCompositeOperation = 'lighter';
      const tri = (w, len, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(-7.5 - w, 6); c.lineTo(-7.5 + w, 6); c.lineTo(-7.5, 6 + len); c.closePath(); c.fill(); };
      tri(2.2, fl + 2, 'rgba(255,80,20,0.85)'); tri(1.5, fl, 'rgba(255,180,60,0.9)'); tri(0.8, fl * 0.55, 'rgba(255,250,210,1)');
      c.restore();
    }
    // contenedor de carga + tobera
    r(-9.5, -1.5, 3.5, 6.5, '#5b616c'); r(-9.5, -1.5, 3.5, 1, '#a3aab5'); r(-9.5, 4, 3.5, 1, '#3e434c'); r(-9.5, -0.5, 0.8, 4.5, '#7d8490');
    r(-8.6, 5, 2.2, 1.2, '#2f333b'); r(-8.3, 5.9, 1.6, 0.5, o.thrust ? '#ffb43a' : '#1c1f25');
    if (o.cargo && o.cargo.length) for (let i = 0; i < Math.min(3, o.cargo.length); i++) { r(-9.2 + i * 1.1, -2.5, 1, 1, o.cargo[i]); r(-9.2 + i * 1.1, -2.5, 0.4, 0.4, '#ffffff'); }
    // orugas
    r(-6.5, 4, 13, 4, '#22252c'); r(-7.5, 5, 15, 2, '#22252c'); r(-6.5, 4, 13, 0.6, '#3a3e48');
    const ph = (o.treadPhase || 0) % 2;
    for (let i = -7; i < 7; i += 2) {
      const a = i + ph, b = i + 2 - ph;
      if (a > -6.6 && a < 6) r(a, 3.6, 1, 0.8, '#4f5560');
      if (b > -6.6 && b < 6) r(b, 7.4, 1, 0.8, '#4f5560');
    }
    const wr = o.treadPhase ? (o.treadPhase / 2.2) : 0;
    for (const wx of [-4.6, 0, 4.6]) {
      circ(wx, 6, 1.7, '#59606b'); circ(wx, 6, 1.1, '#8d95a2');
      c.save(); c.translate(wx, 6); c.rotate(wr); r(-0.25, -1.2, 0.5, 2.4, '#3a3e48'); r(-1.2, -0.25, 2.4, 0.5, '#3a3e48'); c.restore();
      circ(wx, 6, 0.45, '#c9ced6');
    }
    // carrocería
    r(-6.5, -2.5, 13, 6.5, cMid); r(-6.5, -2.5, 13, 1, cHi); r(-6.5, 3, 13, 1, cLo);
    r(-1.2, -1.5, 0.5, 3, cLo);
    robotPaint(r, look.patron, cHi, cLo);
    r(-6, -1.6, 0.7, 0.7, 'rgba(0,0,0,0.4)'); r(5.2, -1.6, 0.7, 0.7, 'rgba(0,0,0,0.4)');
    r(6.5, -2.5, 0.6, 6.5, cLo); r(-6.5, -2.5, 0.6, 6.5, cHi);
    r(-6.5, 4, 13, 0.6, 'rgba(0,0,0,0.35)');
    // cabina
    r(-4.5, -8, 8, 5.5, '#363c47'); r(-4.5, -8, 8, 1, '#5d6573'); r(3, -8, 0.5, 5.5, '#22262d');
    r(-3.5, -7, 6, 3.6, '#08141f');
    r(-3.5, -7, 6, 0.6, 'rgba(160,230,255,0.10)');
    // ojos / expresión
    const ex = o.expression || 'normal';
    const blink = ((t * 0.9 + 0.3) % 3.3) < 0.1;
    if (ex === 'off') { r(-2.5, -5.4, 4, 0.4, 'rgba(80,120,140,0.5)'); }
    else if (ex === 'happy') {
      const e = '#7dffb0'; for (const bx of [-2.6, 0.6]) { r(bx, -5, 0.7, 0.7, e); r(bx + 0.6, -5.6, 0.7, 0.7, e); r(bx + 1.2, -5, 0.7, 0.7, e); }
      r(-0.9, -4.1, 1.4, 0.4, e);
    } else if (ex === 'effort') {
      const e = '#ffc23a';
      r(-2.8, -6.2, 0.8, 0.8, e); r(-2.1, -5.6, 0.8, 0.8, e); r(-2.8, -5.0, 0.8, 0.8, e);
      r(1.2, -6.2, 0.8, 0.8, e); r(0.5, -5.6, 0.8, 0.8, e); r(1.2, -5.0, 0.8, 0.8, e);
      r(-1.2, -4.0, 1.6, 0.4, e);
    } else if (ex === 'scared') {
      const jit = Math.sin(t * 40) * 0.15;
      r(-2.9 + jit, -6.5, 1.8, 2.2, '#ffe0e0'); r(0.3 + jit, -6.5, 1.8, 2.2, '#ffe0e0');
      r(-2.3 + jit, -5.6, 0.8, 0.9, '#ff2a3a'); r(0.9 + jit, -5.6, 0.8, 0.9, '#ff2a3a');
      r(-1.2, -3.9, 1.8, 0.4, '#ff6a6a');
      const sw = (t * 1.5) % 1; r(4, -8 + sw * 3, 0.8, 1.1, `rgba(127,208,255,${1 - sw})`);
    } else {
      const e = eyeCol;
      if (blink) { r(-2.5, -5.2, 1.2, 0.4, e); r(0.6, -5.2, 1.2, 0.4, e); }
      else { r(-2.5, -6.2, 1.2, 1.8, e); r(0.6, -6.2, 1.2, 1.8, e); r(-2.5, -6.2, 0.5, 0.5, '#e8ffff'); r(0.6, -6.2, 0.5, 0.5, '#e8ffff'); }
    }
    // antena y gancho del cable
    r(-3, -11.5, 0.7, 3.5, '#8d95a2');
    const on = ex !== 'off' && Math.sin(t * 5) > 0;
    r(-3.4, -12.6, 1.5, 1.5, on ? '#ff3b3b' : '#6a1a1a'); if (on) r(-3.2, -12.4, 0.5, 0.5, '#ffd0d0');
    r(-0.5, -9.6, 1.2, 1.6, '#6b717d'); r(-0.8, -10.2, 1.8, 0.7, '#9aa1ad');
    robotHat(c, r, circ, look.gorro, t);
    // faro
    r(3.5, -7.4, 2, 2.6, '#454b56'); r(4, -6.9, 1.4, 1.6, ex === 'off' ? '#5a5644' : '#fff4c0');
    // taladro
    const dd = o.drillDir || 'fwd';
    const piv = dd === 'down' ? [0.5, 4.5] : dd === 'up' ? [1.5, -7.5] : [6.5, 1];
    const ang = dd === 'down' ? Math.PI / 2 : dd === 'up' ? -Math.PI / 2 : 0;
    const ext = o.digging ? 1.6 : 0;
    c.save(); c.translate(piv[0], piv[1]); c.rotate(ang);
    r(-1, -2.2, 2.2, 4.4, '#4b515c'); r(-1, -2.2, 2.2, 0.8, '#8a929e');
    c.beginPath(); c.moveTo(1, -2.6); c.lineTo(6.5 + ext, 0); c.lineTo(1, 2.6); c.closePath();
    c.fillStyle = '#aeb5bf'; c.fill();
    c.save(); c.clip();
    const spin = ((o.drillSpin || 0) * 0.9) % 1.8;
    c.fillStyle = '#5f6672';
    for (let k = -2; k < 6; k++) { const x = 1 + k * 1.8 + spin; c.beginPath(); c.moveTo(x, -3); c.lineTo(x + 0.8, -3); c.lineTo(x - 0.6, 3); c.lineTo(x - 1.4, 3); c.closePath(); c.fill(); }
    r(0, -2.8, 8, 0.9, 'rgba(255,255,255,0.35)'); r(0, 1.4, 8, 1.4, 'rgba(0,0,0,0.25)');
    c.restore();
    if (o.digging) { c.globalCompositeOperation = 'lighter'; circ(6.3 + ext, 0, 0.9, 'rgba(255,170,60,0.8)'); c.globalCompositeOperation = 'source-over'; }
    c.restore();
    c.restore();
  }
  R.drawRobot = function (ctx, x, y, scale, opts) { drawRobotAt(ctx, x, y, scale || 64, opts || {}); };

  // =====================================================================
  // Iconos de minerales (HUD)
  // =====================================================================
  const iconCache = {};
  R.oreIcon = function (key, size) {
    size = size || 32;
    const k = key + '@' + size;
    if (iconCache[k]) return iconCache[k];
    if (!D) { D = G.Data; T = D.T; TILES = D.TILES; }
    const b = new Buf();
    if (D.ORES[key]) oreOnto(b, key, mulberry(hashStr(key)), false, true);
    // contorno oscuro
    const out = b.clone();
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (b.alpha(x, y) > 0) continue;
      if (b.alpha(x + 1, y) || b.alpha(x - 1, y) || b.alpha(x, y + 1) || b.alpha(x, y - 1)) out.set(x, y, [16, 10, 8], 0.75);
    }
    const src = toCanvas(out), cv = mkCanvas(size, size), c = cv.getContext('2d');
    c.imageSmoothingEnabled = false; c.drawImage(src, 0, 0, size, size);
    let url = '';
    try { url = cv.toDataURL('image/png'); } catch (e) { url = ''; }
    return (iconCache[k] = url);
  };

  // =====================================================================
  // Cielo, montañas, pueblo y torre
  // =====================================================================
  function drawSky(c) {
    const gy = oy; // y en pantalla del borde superior de la fila 0
    if (gy <= 0) return;
    const g = c.createLinearGradient(0, gy - S * 11, 0, gy);
    g.addColorStop(0, '#1b3570'); g.addColorStop(0.45, '#4a7fc0'); g.addColorStop(0.8, '#e9b27e'); g.addColorStop(1, '#ffd49a');
    c.fillStyle = g; c.fillRect(0, 0, Wd, gy);
    // sol
    const sx = Wd * 0.8 - cam.x * S * 0.04, sy = gy - S * 3.2;
    c.globalCompositeOperation = 'lighter';
    c.drawImage(glowSpr('#ffcf80'), sx - S * 3, sy - S * 3, S * 6, S * 6);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#fff4cf'; c.beginPath(); c.arc(sx, sy, S * 0.75, 0, Math.PI * 2); c.fill();
    // nubes
    c.imageSmoothingEnabled = false;
    for (const cl of clouds) {
      const span = Wd / S + 20;
      let x = (((cl.x + rt * cl.sp - cam.x * 0.15) % span) + span) % span - 8;
      const w = 40 * cl.s * S / 16, h = 14 * cl.s * S / 16;
      c.globalAlpha = 0.9; c.drawImage(cl.cv, Math.round(x * S), Math.round(gy - cl.y * S - (cam.y < 0 ? 0 : 0)), w * 2.4, h * 2.4);
    }
    c.globalAlpha = 1;
    // montañas en parallax
    const MC = ['#8aa0cc', '#5d74a6', '#3d4f7c'], PX = [0.12, 0.25, 0.4];
    for (let L = 0; L < 3; L++) {
      const pts = mountains[L], step = Math.max(2, Math.round(S / 8));
      c.fillStyle = MC[L]; c.beginPath(); c.moveTo(0, gy);
      for (let x = 0; x <= Wd + step; x += step) {
        const wx = (x - Wd / 2) / S + cam.x * PX[L] + L * 40;
        const i = ((Math.floor(wx * 4) % 256) + 256) % 256;
        c.lineTo(x, Math.round(gy - pts[i] * S));
      }
      c.lineTo(Wd, gy); c.closePath(); c.fill();
      if (L === 0) { // nieve
        c.fillStyle = 'rgba(240,246,255,0.75)';
        for (let x = 0; x <= Wd; x += step) {
          const wx = (x - Wd / 2) / S + cam.x * PX[L];
          const i = ((Math.floor(wx * 4) % 256) + 256) % 256, h = pts[i];
          if (h > 3.0) c.fillRect(x, Math.round(gy - h * S), step, Math.round((h - 3.0) * S * 0.6) + 2);
        }
      }
    }
    // pueblo en silueta
    const p = 0.6, gs = S * 0.8;
    for (const b of townB) {
      const x = Wd / 2 + (b.x - cam.x) * S * p, w = b.w * gs, h = b.h * gs * (b.tall ? 1.8 : 1);
      if (x > Wd || x + w < 0) continue;
      const top = gy - h;
      c.fillStyle = '#2b3352'; c.fillRect(x, top, w, h);
      if (b.roof) { c.fillStyle = '#3b2c48'; c.beginPath(); c.moveTo(x - gs * 0.15, top); c.lineTo(x + w / 2, top - gs * 0.7); c.lineTo(x + w + gs * 0.15, top); c.fill(); }
      if (b.chim) {
        c.fillStyle = '#2b3352'; c.fillRect(x + w * 0.7, top - gs * 0.8, gs * 0.22, gs * 0.8);
        for (let k = 0; k < 4; k++) {
          const ph = (rt * 0.35 + k / 4 + b.win) % 1;
          c.fillStyle = `rgba(220,215,230,${0.35 * (1 - ph)})`;
          c.beginPath(); c.arc(x + w * 0.7 + gs * 0.11 + Math.sin(ph * 5 + k) * gs * 0.15 + ph * gs * 0.6, top - gs * 0.9 - ph * gs * 1.6, gs * (0.1 + ph * 0.22), 0, Math.PI * 2); c.fill();
        }
      }
      const ws = Math.max(2, gs * 0.2);
      for (let wy = top + gs * 0.3; wy < gy - gs * 0.4; wy += gs * 0.6) for (let wx = x + gs * 0.25; wx < x + w - ws - gs * 0.1; wx += gs * 0.55) {
        const lit = hash(Math.round(wx), Math.round(wy), 3) < 0.55 + 0.1 * Math.sin(rt * 0.5 + wx);
        c.fillStyle = lit ? '#ffcf6a' : '#1d2338'; c.fillRect(Math.round(wx), Math.round(wy), Math.round(ws), Math.round(ws * 1.2));
      }
    }
  }
  function drawTower(c, run) {
    const X = x => x * S + ox, Y = y => y * S + oy, lw = Math.max(2, Math.round(S / 10));
    const line = (x1, y1, x2, y2, col, w) => { c.strokeStyle = col; c.lineWidth = w || lw; c.beginPath(); c.moveTo(X(x1), Y(y1)); c.lineTo(X(x2), Y(y2)); c.stroke(); };
    c.lineCap = 'square';
    // caseta del cabrestante
    const hx = 14.1, hw = 2.2, hy = -1.35;
    c.fillStyle = '#5a3c24'; c.fillRect(X(hx), Y(hy), hw * S, -hy * S);
    for (let k = 0; k < 4; k++) { c.fillStyle = k % 2 ? '#6b4a2e' : '#4e3420'; c.fillRect(X(hx), Y(hy + k * 0.34), hw * S, 0.17 * S); }
    c.fillStyle = '#8a2f22'; c.beginPath(); c.moveTo(X(hx - 0.2), Y(hy)); c.lineTo(X(hx + hw / 2), Y(hy - 0.8)); c.lineTo(X(hx + hw + 0.2), Y(hy)); c.fill();
    c.fillStyle = '#b8452f'; c.fillRect(X(hx - 0.2), Y(hy) - lw, (hw + 0.4) * S, lw);
    c.fillStyle = '#ffd27a'; c.fillRect(X(hx + 1.3), Y(hy + 0.35), 0.5 * S, 0.4 * S);
    c.fillStyle = '#2a1a10'; c.fillRect(X(hx + 1.53), Y(hy + 0.35), lw / 2, 0.4 * S);
    // tambor
    c.fillStyle = '#3d4350'; c.beginPath(); c.arc(X(hx + 0.5), Y(-0.55), 0.38 * S, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#7b8494'; c.beginPath(); c.arc(X(hx + 0.5), Y(-0.55), 0.18 * S, 0, Math.PI * 2); c.fill();
    // patas y refuerzos de acero
    const steel = '#3d4350', hl = '#7b8494';
    line(11.25, 0, 12.25, -5, steel, lw * 1.4); line(13.75, 0, 12.75, -5, steel, lw * 1.4);
    line(11.25, 0, 12.25, -5, hl, Math.max(1, lw * 0.4));
    for (const yy of [-1.1, -2.3, -3.5]) { const k = -yy / 5; line(11.25 + k, yy, 13.75 - k, yy, steel); }
    line(11.4, -0.1, 13.4, -2.2, steel, lw * 0.7); line(13.6, -0.1, 11.6, -2.2, steel, lw * 0.7);
    line(11.75, -2.4, 13.25, -3.5, steel, lw * 0.7); line(13.25, -2.4, 11.75, -3.5, steel, lw * 0.7);
    c.fillStyle = '#2c313b'; c.fillRect(X(11.9), Y(-5.25), 1.2 * S, 0.3 * S);
    // cable al tambor
    line(PULLEY.x + 0.35, PULLEY.y, hx + 0.5, -0.9, '#18181c', Math.max(1, lw * 0.6));
    // polea giratoria
    const rot = run && run.robot ? run.robot.y * 1.5 : 0;
    c.fillStyle = '#59606b'; c.beginPath(); c.arc(X(PULLEY.x), Y(PULLEY.y), 0.42 * S, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#2a2e36'; c.lineWidth = lw * 0.6;
    for (let k = 0; k < 4; k++) { const a = rot + (k * Math.PI) / 4; c.beginPath(); c.moveTo(X(PULLEY.x) - Math.cos(a) * 0.36 * S, Y(PULLEY.y) - Math.sin(a) * 0.36 * S); c.lineTo(X(PULLEY.x) + Math.cos(a) * 0.36 * S, Y(PULLEY.y) + Math.sin(a) * 0.36 * S); c.stroke(); }
    c.fillStyle = '#c9ced6'; c.beginPath(); c.arc(X(PULLEY.x), Y(PULLEY.y), 0.1 * S, 0, Math.PI * 2); c.fill();
    // bandera
    const fw = Math.sin(rt * 6) * 0.08;
    line(12.5, -5.3, 12.5, -6.4, '#2c313b', Math.max(1, lw * 0.6));
    c.fillStyle = '#e94b3c'; c.beginPath(); c.moveTo(X(12.5), Y(-6.4)); c.lineTo(X(13.25), Y(-6.2 + fw)); c.lineTo(X(12.5), Y(-5.95)); c.fill();
    // cartel
    c.fillStyle = '#4e3420'; c.fillRect(X(9.6), Y(-1.1), lw, 1.1 * S);
    c.fillStyle = '#6b4a2e'; c.fillRect(X(9.1), Y(-1.25), 1.1 * S, 0.45 * S);
    c.fillStyle = '#ffe9b0'; c.font = `900 ${Math.round(S * 0.22)}px "Segoe UI", system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('MINA', X(9.65), Y(-1.02));
  }

  // =====================================================================
  // drawMine
  // =====================================================================
  const emit = [], ores = [], glowList = [], eyes = [];
  let lightCv = null, lctx = null, memCv = null, mctx = null;
  const LS = 0.5;

  function robotOpts(run, rb) {
    let dd = 'fwd';
    if (rb.dig) { const dy = rb.dig.ty - rb.ty; dd = dy > 0 ? 'down' : dy < 0 ? 'up' : 'fwd'; }
    const danger = run.returnCost > 0 && rb.battery < run.returnCost * 1.15;
    const low = rb.maxBattery ? rb.battery / rb.maxBattery < 0.25 : false;
    let ex = 'normal';
    if (run.ended && run.endReason === 'battery') ex = 'off';
    else if (rb.state === 'dead') ex = 'off';
    else if (danger || low || (rb.hp <= 1 && rb.maxHp > 1)) ex = 'scared';
    else if (rb.state === 'dig') ex = 'effort';
    else if (happyT > 0 || rb.state === 'ascend') ex = 'happy';
    const cargo = [];
    if (run.cargo && run.cargo.items) for (const k in run.cargo.items) if (run.cargo.items[k] > 0 && D.ORES[k]) cargo.push(D.ORES[k].color);
    return {
      dir: rb.dir, t: rt, digging: rb.state === 'dig', drillDir: dd, drillSpin: rb.drillAngle || rt * 3,
      thrust: rb.state === 'thrust', expression: ex, treadPhase: rb.x * 16, cargo, squash: landSquash,
      alpha: rb.invuln > 0 && Math.floor(rt * 18) % 2 === 0 ? 0.35 : 1,
    };
  }

  R.drawMine = function (ctx, run, dt) {
    if (!ready) R.init();
    dt = dt || 0;
    rt += dt;
    const DPR = G.DPR || 1;
    Wd = Math.round((G.W || 800) * DPR); Hd = Math.round((G.H || 600) * DPR);
    C = ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (!run || !run.robot) { ctx.fillStyle = '#07060a'; ctx.fillRect(0, 0, Wd, Hd); ctx.restore(); return; }
    if (run !== lastRun) resetRun(run);
    const rb = run.robot, world = run.world;

    // ---- escala y cámara ----
    S = 16 * Math.max(2, Math.round(Hd / 14.5 / 16));
    const vw = Wd / S, vh = Hd / S;
    const ascending = run.ascending || rb.state === 'ascend';
    const lookT = ascending ? -1.2 : rb.state === 'fall' || (rb.dig && rb.dig.ty > rb.ty) ? 1.6 : 0.9;
    cam.look = lerp(cam.look, lookT, 1 - Math.exp(-dt * 3));
    let tx = rb.x + 0.5, ty = rb.y + 0.5 + cam.look;
    const minX = vw / 2 - 1.5, maxX = COLS + 1.5 - vw / 2;
    tx = minX > maxX ? COLS / 2 : clamp(tx, minX, maxX);
    if (!cam.init) { cam.x = tx; cam.y = ty; cam.init = true; }
    const k = ascending ? 22 : 7;
    cam.x += (tx - cam.x) * (1 - Math.exp(-dt * k));
    cam.y += (ty - cam.y) * (1 - Math.exp(-dt * k));
    const slack = vh * (ascending ? 0.2 : 0.45); // en un regreso muy rápido la cámara no se queda atrás
    if (Math.abs(ty - cam.y) > slack) cam.y = ty - Math.sign(ty - cam.y) * slack;
    const sh = shakeT * shakeT * S * 0.32;
    const shx = sh ? (Math.sin(rt * 71) + Math.sin(rt * 37.3)) * 0.5 * sh : 0, shy = sh ? (Math.sin(rt * 63.7) + Math.cos(rt * 41.1)) * 0.5 * sh : 0;
    ox = Math.round(Wd / 2 - cam.x * S + shx); oy = Math.round(Hd / 2 - cam.y * S + shy);
    const tx0 = Math.floor(-ox / S), tx1 = Math.floor((Wd - ox) / S), ty0 = Math.floor(-oy / S), ty1 = Math.floor((Hd - oy) / S);

    // ---- color de bioma suavizado ----
    {
      const m = Math.max(0, cam.y) * MPT; let bi = 0;
      for (let i = 0; i < D.BIOMES.length; i++) if (m >= D.BIOMES[i].fromM) bi = i;
      let bg = hex(D.BIOMES[bi].bg), fog = hex(D.BIOMES[bi].fog);
      const nx = D.BIOMES[bi + 1];
      if (nx && m > nx.fromM - 20) { const f = (m - (nx.fromM - 20)) / 20; bg = mix(bg, hex(nx.bg), f); fog = mix(fog, hex(nx.fog), f); }
      const kk = 1 - Math.exp(-dt * 2.5);
      curBg = mix(curBg, bg, kk); curFog = mix(curFog, fog, kk);
    }

    grid.build(world, tx0 - 1, ty0 - 1, tx1 + 1, ty1 + 1);
    updateParticles(dt, grid);

    // ---- explorado, cable, efectos continuos ----
    const LR = run.lightRadius || 3.2;
    if (rb.state !== 'dead') {
      const cxr = rb.x + 0.5, cyr = rb.y + 0.5, rr = Math.ceil(LR);
      for (let y = Math.floor(cyr) - rr; y <= Math.floor(cyr) + rr; y++) for (let x = Math.floor(cxr) - rr; x <= Math.floor(cxr) + rr; x++) {
        const d = Math.hypot(x + 0.5 - cxr, y + 0.5 - cyr); if (d < LR * 0.92) markExplored(x, y);
      }
    }
    if (dt > 0) {
      if (rb.state === 'thrust' && Math.random() < 0.8) fire(rb.x + 0.5 - rb.dir * 0.47, rb.y + 0.95, 1, 0.8);
      if (rb.state === 'dig' && rb.dig && Math.random() < 0.25) { const dx = rb.dig.tx - rb.tx, dy = rb.dig.ty - rb.ty; sparks(rb.x + 0.5 + dx * 0.55, rb.y + 0.5 + dy * 0.6, 1, '#ffd27a', 4); }
      if (rb.state === 'dead') {
        if (!deadDone) {
          deadDone = true;
          const cx = rb.x + 0.5, cy = rb.y + 0.5;
          if ((run._pendingReason || run.endReason) === 'battery') { sparks(cx, cy, 20, '#9fe8ff', 5); smoke(cx, cy, 6, 1); flash('#000000', 0.25); }
          else {
            boom(cx, cy, 1.5);
            const cols = [...(D.LOOK.color.items[(G.state.look || {}).color] || D.LOOK.color.items.amarillo).c, '#363c47', '#22252c', '#8d95a2', '#5ff0ff'];
            for (let i = 0; i < 26; i++) P({ t: 'piece', x: cx, y: cy, vx: rnd(-7, 7), vy: rnd(-10, -2), g: 22, life: rnd(1.2, 2.2), max: 2.2, s: rnd(0.08, 0.22), c: cols[i % cols.length], rot: rnd(0, 6), vr: rnd(-12, 12), bounce: true });
          }
        }
        if ((run._pendingReason || run.endReason) !== 'battery' && Math.random() < 0.3) smoke(rb.x + 0.5, rb.y + 0.6, 1, 0.5);
      }
      const ents = (world && world.entities) || [];
      for (const e of ents) if (e.type === 'rock' && Math.random() < 0.3) dust(e.x + 0.5, e.y + 0.1, 1, null, 0.3);
    }

    // ---- fondo ----
    ctx.fillStyle = css(curBg); ctx.fillRect(0, 0, Wd, Hd);
    if (oy > 0) drawSky(ctx);
    ctx.imageSmoothingEnabled = false;

    // ---- tiles ----
    emit.length = 0; ores.length = 0; glowList.length = 0;
    const seed = (world && world.seed) | 0;
    const lavaF = Math.floor(rt * 7) % 8;
    const shaking = (world && world.shaking) || {};
    for (let y = ty0; y <= ty1; y++) {
      const bi = biomeIdxRow(y);
      for (let x = tx0; x <= tx1; x++) {
        const id = grid.get(x, y), X = x * S + ox, Y = y * S + oy;
        const h = hash(x, y, seed);
        if (y < 0) {
          if (y === -1 && grid.get(x, 0) === T.GRASS) spr(TUFT[((h * 7) | 0) % 3], X, Y);
          continue;
        }
        const def = TILES[id] || TILES[0];
        if (!def.solid) {
          spr(WALL[bi][(h * 3) | 0], X, Y);
          const up = grid.get(x, y - 1), dn = grid.get(x, y + 1), lf = grid.get(x - 1, y), rg = grid.get(x + 1, y);
          if (isSolidId(up)) spr(EDGE.aoT, X, Y); if (isSolidId(dn)) spr(EDGE.aoB, X, Y);
          if (isSolidId(lf)) spr(EDGE.aoL, X, Y); if (isSolidId(rg)) spr(EDGE.aoR, X, Y);
          if (id === T.LAVA) {
            const lvl = G.World && G.World.lavaLevel ? G.World.lavaLevel(world, x, y) : 3;
            const top = up !== T.LAVA;
            const fr = (lavaF + ((x * 3) & 7)) & 7;
            if (top && lvl > 0 && lvl < 3) {
              const hh = Math.round(S * (lvl === 1 ? 0.45 : 0.75)); // lava parcial
              C.drawImage(atlas, LAVA_TOP[fr].x, LAVA_TOP[fr].y, 16, 16, X, Y + S - hh, S, hh);
            } else spr(top ? LAVA_TOP[fr] : LAVA[fr], X, Y);
            // burbujas
            const bp = (rt * 0.8 + h * 5) % 1;
            if (h < 0.6) { ctx.fillStyle = bp > 0.85 ? '#fff0a0' : '#ffb43a'; const bs = Math.max(2, (S / 16) * (bp > 0.85 ? 2 : 1.5)); ctx.fillRect(X + S * (0.2 + h), Y + S * (0.95 - bp * 0.7), bs, bs); }
            emit.push(x + 0.5, y + 0.5, 2.2, 0.85); glowList.push(x + 0.5, y + 0.5, 1.7, 0.32, '#ff6a1a');
          } else if (y >= 1 && !dug.has(y * 64 + x)) {
            const dd = DECOR[bi];
            if (isSolidId(up) && up !== T.BEDROCK && h > 0.68) {
              const dc = dd.ceil[(h * 97 | 0) % 4]; spr(dc.s, X, Y);
              if (dc.glow) { emit.push(x + 0.5, y + 0.25, 1.1, 0.5); glowList.push(x + 0.5, y + 0.3, 0.9, 0.3, dc.glow); }
            }
            if (isSolidId(dn) && dn !== T.BEDROCK && hash(x, y, seed + 5) > 0.66) {
              const h2 = hash(x, y, seed + 6), dc = dd.floor[(h2 * 97 | 0) % 4]; spr(dc.s, X, Y);
              if (dc.glow) { emit.push(x + 0.5, y + 0.8, 1.3, 0.6); glowList.push(x + 0.5, y + 0.8, 1.0, 0.35, dc.glow); }
            }
          }
          continue;
        }
        // sólido
        let dx = 0, dy = 0;
        if (rb.dig && rb.dig.tx === x && rb.dig.ty === y) { dx = Math.round((Math.random() - 0.5) * S * 0.05); dy = Math.round((Math.random() - 0.5) * S * 0.05); }
        const sk = shaking[x + ',' + y];
        if (sk) { const a = Math.min(1, sk.t / 0.6); dx += Math.round(Math.sin(rt * 60 + x) * S * 0.06 * (0.4 + a)); }
        const v = (h * 4) | 0;
        if (def.ore) { const ot = ORE_TEX[id]; spr(ot[bi][v % 3], X + dx, Y + dy); ores.push(x, y, id); }
        else if (id === T.CELL) { spr(CELL_TEX[bi][v % 3], X + dx, Y + dy); emit.push(x + 0.5, y + 0.5, 1.7, 0.55 + 0.2 * Math.sin(rt * 4 + h * 6)); glowList.push(x + 0.5, y + 0.5, 1.2, 0.3 + 0.2 * Math.sin(rt * 4 + h * 6), '#3fe0ff'); }
        else if (id === T.GAS) {
          spr(GAS_TEX[bi][v % 3], X + dx, Y + dy);
          for (let k2 = 0; k2 < 2; k2++) { const bp = (rt * 0.5 + h * 3 + k2 * 0.5) % 1; ctx.fillStyle = `rgba(200,240,120,${0.7 * (1 - bp)})`; const bs = Math.max(2, S / 16 * 1.5); ctx.fillRect(X + S * (0.25 + k2 * 0.4 + Math.sin(bp * 6) * 0.05), Y + S * (0.85 - bp * 0.7), bs, bs); }
          if (isExplored(x, y)) { emit.push(x + 0.5, y + 0.5, 0.8, 0.2); glowList.push(x + 0.5, y + 0.5, 0.7, 0.08, '#9bdc4a'); }
        } else if (PICKUP[id]) {
          spr(WALL[bi][v % 3], X, Y); const bob = Math.round(Math.sin(rt * 3 + h * 6) * S * 0.04); spr(PICKUP[id], X + dx, Y + dy + bob);
          emit.push(x + 0.5, y + 0.5, 1.1, 0.4); glowList.push(x + 0.5, y + 0.5, 0.95, 0.2 + 0.1 * Math.sin(rt * 4 + h * 6), def.color);
          continue;
        } else if (id === T.CHEST) { spr(WALL[bi][v % 3], X, Y); spr(CHEST[v & 1], X + dx, Y + dy); }
        else {
          const tx_ = TEX[id] || TEX[T.STONE]; spr(tx_[v], X + dx, Y + dy);
          if (id === T.MAGMAROCK && h < 0.3) { emit.push(x + 0.5, y + 0.5, 0.8, 0.2); glowList.push(x + 0.5, y + 0.5, 0.7, 0.1, '#ff5a1a'); }
        }
        // bordes con bisel según vecinos abiertos
        if (!isSolidId(grid.get(x, y - 1))) spr(EDGE.eT, X + dx, Y + dy);
        if (!isSolidId(grid.get(x, y + 1))) spr(EDGE.eB, X + dx, Y + dy);
        if (!isSolidId(grid.get(x - 1, y))) spr(EDGE.eL, X + dx, Y + dy);
        if (!isSolidId(grid.get(x + 1, y))) spr(EDGE.eR, X + dx, Y + dy);
        if (rb.dig && rb.dig.tx === x && rb.dig.ty === y) {
          const st = clamp(Math.floor(rb.dig.progress * 5.999), 0, 4);
          spr(CRACK[st], X + dx, Y + dy);
        }
      }
    }

    // ---- campamentos: faroles, carpa y letrero ----
    for (const cp of D.CAMPS) {
      if (cp.row < ty0 - 1 || cp.row - 4 > ty1) continue;
      const top = (cp.row - 3) * S + oy, base = cp.row * S + oy, u = S / 16;
      for (const lx of [3, 8, 16, 21]) {
        const X = (lx + 0.5) * S + ox, sw = Math.sin(rt * 1.6 + lx) * u;
        ctx.fillStyle = '#1c140c'; ctx.fillRect(X - u / 2, top, u, 8 * u);
        ctx.fillStyle = '#5a4020'; ctx.fillRect(X - 3 * u + sw, top + 8 * u, 6 * u, 8 * u); ctx.fillStyle = '#ffe9a0'; ctx.fillRect(X - 2 * u + sw, top + 9 * u, 4 * u, 6 * u);
        emit.push(lx + 0.5, cp.row - 2.2, 3.6, 0.9); glowList.push(lx + 0.5, cp.row - 2.2, 1.5, 0.4, '#ffb45a');
      }
      const tx_ = 5.5 * S + ox;
      ctx.fillStyle = '#8a3a2a'; ctx.beginPath(); ctx.moveTo(tx_ - S * 1.4, base); ctx.lineTo(tx_, base - S * 1.5); ctx.lineTo(tx_ + S * 1.4, base); ctx.fill();
      ctx.fillStyle = '#b8543a'; ctx.beginPath(); ctx.moveTo(tx_ - S * 1.4, base); ctx.lineTo(tx_, base - S * 1.5); ctx.lineTo(tx_ + S * 0.2, base); ctx.fill();
      ctx.fillStyle = '#1c0e0a'; ctx.beginPath(); ctx.moveTo(tx_ - S * 0.45, base); ctx.lineTo(tx_, base - S * 0.95); ctx.lineTo(tx_ + S * 0.45, base); ctx.fill();
      const sx_ = 18.5 * S + ox;
      ctx.fillStyle = '#3d2716'; ctx.fillRect(sx_ - u, base - S * 1.2, 2 * u, S * 1.2);
      ctx.fillStyle = '#6b4526'; ctx.fillRect(sx_ - S * 1.9, base - S * 1.75, S * 3.8, S * 0.85); ctx.fillStyle = '#8a5c34'; ctx.fillRect(sx_ - S * 1.9, base - S * 1.75, S * 3.8, 2 * u);
      textOut(ctx, 'CAMPAMENTO', sx_, base - S * 1.44, S * 0.32, '#ffe2a8', 1); textOut(ctx, '▼ ' + cp.name, sx_, base - S * 1.1, S * 0.24, '#ffc46a', 1);
      emit.push(18.5, cp.row - 1.2, 2.6, 0.8);
    }

    // ---- torre, cable ----
    if (oy > -S * 2) drawTower(ctx, run);
    if (rb.state !== 'dead' || run._pendingReason === 'battery') {
      const lw = Math.max(2, Math.round(S / 14));
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      const endX = (rb.x + 0.5) * S + ox, endY = (rb.y + 0.5 - 0.6) * S + oy;
      // el cable sigue el mismo camino que recorrerá el regreso
      const cab = run.path || [], nCab = ascending ? cab.length : cab.length - 1, cabCol = (D.LOOK.cable.items[(G.state.look || {}).cable] || D.LOOK.cable.items.acero).c;
      const drawPath = (col, w, off) => {
        ctx.lineWidth = w;
        const rain = col === 'arcoiris'; if (!rain) { ctx.strokeStyle = col; ctx.beginPath(); }
        let px = PULLEY.x * S + ox + off, py = PULLEY.y * S + oy;
        for (let i = 0; i <= nCab; i++) {
          const p = cab[i], qx = i < nCab ? (p.x + 0.5) * S + ox + off : endX + off, qy = i < nCab ? (p.y + 0.4) * S + oy : endY;
          if (Math.max(py, qy) > -S && Math.min(py, qy) < Hd + S) {
            if (rain) { ctx.strokeStyle = `hsl(${(i * 24 - rt * 90) % 360},95%,62%)`; ctx.beginPath(); }
            ctx.moveTo(px, py); ctx.lineTo(qx, qy); if (rain) ctx.stroke();
          }
          px = qx; py = qy;
        }
        if (!rain) ctx.stroke();
      };
      drawPath('#121215', lw, 0); drawPath(cabCol, Math.max(1, lw / (cabCol === '#96907a' ? 3 : 2)), -lw * 0.2);
    }

    // ---- entidades ----
    eyes.length = 0;
    const ents = (world && world.entities) || [];
    for (const e of ents) {
      const ex = (e.x + 0.5) * S + ox, ey = (e.y + 0.5) * S + oy;
      if (ex < -S * 3 || ex > Wd + S * 3 || ey < -S * 3 || ey > Hd + S * 3) continue;
      if (e.type === 'worm') drawWorm(ctx, e);
      else if (e.type === 'rock') {
        ctx.save(); ctx.translate(ex, ey); ctx.rotate((e.t || 0) * 5); ctx.drawImage(atlas, BOULDER.x, BOULDER.y, 16, 16, -S * 0.45, -S * 0.45, S * 0.9, S * 0.9); ctx.restore();
      } else if (e.type === 'bat') {
        const awake = e.awake > 0, u = S / 16, fl = awake ? Math.sin((e.t || 0) * 22) : 0, by = awake ? 0 : -3 * u;
        ctx.save(); ctx.translate(ex, ey + by); ctx.fillStyle = '#3a2440';
        if (awake) for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 2 * u, -u); ctx.lineTo(s * 8 * u, (-4 - fl * 5) * u); ctx.lineTo(s * 6.5 * u, (1 - fl * 2) * u); ctx.lineTo(s * 4 * u, (0.5 - fl) * u); ctx.lineTo(s * 2 * u, 2.5 * u); ctx.fill(); }
        else { ctx.beginPath(); ctx.ellipse(0, 0, 3.6 * u, 5 * u, 0, 0, 7); ctx.fill(); }
        ctx.fillStyle = '#5a3a62'; ctx.beginPath(); ctx.arc(0, 0, 3 * u, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-2.6 * u, -1.5 * u); ctx.lineTo(-2.2 * u, -5 * u); ctx.lineTo(-0.4 * u, -2.6 * u); ctx.moveTo(2.6 * u, -1.5 * u); ctx.lineTo(2.2 * u, -5 * u); ctx.lineTo(0.4 * u, -2.6 * u); ctx.fill();
        if (awake) { ctx.fillStyle = '#ffe14a'; ctx.fillRect(-1.8 * u, -u, 1.2 * u, 1.2 * u); ctx.fillRect(0.6 * u, -u, 1.2 * u, 1.2 * u); eyes.push(ex - u, ey - u, ex + u, ey - u); ctx.fillStyle = '#fff'; ctx.fillRect(-u, 1.2 * u, 0.6 * u, 1.2 * u); ctx.fillRect(0.4 * u, 1.2 * u, 0.6 * u, 1.2 * u); }
        ctx.restore();
      } else if (e.type === 'ghost') {
        const a = Math.min(1, (e.t || 0)) * 0.75, r = S * 0.42, yy = ey + Math.sin((e.t || 0) * 3) * S * 0.08;
        ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#b79aff'; ctx.beginPath(); ctx.arc(ex, yy, r, Math.PI, 0);
        for (let i = 0; i <= 6; i++) ctx.lineTo(ex + r - (i / 6) * 2 * r, yy + r * (1 + (i & 1 ? 0.35 : 0.02) + 0.12 * Math.sin(rt * 6 + i))); ctx.fill();
        ctx.fillStyle = '#180a30'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(ex + s * r * 0.36 + e.dir * r * 0.12, yy - r * 0.1, r * 0.17, r * 0.27, 0, 0, 7); ctx.fill(); }
        ctx.beginPath(); ctx.ellipse(ex + e.dir * r * 0.12, yy + r * 0.45, r * 0.15, r * 0.2, 0, 0, 7); ctx.fill(); ctx.restore();
        emit.push(e.x + 0.5, e.y + 0.5, 1.5, 0.7 * a); glowList.push(e.x + 0.5, e.y + 0.5, 1.3, 0.35 * a, '#9a6aff');
      } else if (e.type !== 'spark') { ctx.fillStyle = '#888'; ctx.beginPath(); ctx.arc(ex, ey, S * 0.2, 0, 7); ctx.fill(); }
    }

    // corazón del mundo: late y se ve desde lejos
    if (D.HEART_ROW > ty0 - 6 && D.HEART_ROW < ty1 + 6 && grid.get(12, D.HEART_ROW) === T.HEART) {
      const b = Math.pow(Math.max(0, Math.sin(rt * 4)), 6) + 0.6 * Math.pow(Math.max(0, Math.sin(rt * 4 - 0.9)), 6);
      emit.push(12.5, D.HEART_ROW + 0.5, 6 + b, 0.9); glowList.push(12.5, D.HEART_ROW + 0.5, 2.4 + b, 0.4 + 0.3 * b, '#ff4fa0');
    }
    // campo del imán y estela del turbo
    if (run.fx && run.fx.magnet > 0 && !run.ended) {
      ctx.strokeStyle = '#ff6a6a'; ctx.lineWidth = Math.max(1.5, S / 26);
      for (let i = 0; i < 3; i++) { const q = 1 - ((rt * 0.9 + i / 3) % 1); ctx.globalAlpha = (1 - q) * 0.6 * Math.min(1, run.fx.magnet); ctx.beginPath(); ctx.arc((rb.x + 0.5) * S + ox, (rb.y + 0.5) * S + oy, q * 3.6 * S, 0, 7); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    if (run.fx && run.fx.boost > 0 && dt > 0 && Math.random() < 0.7) fire(rb.x + rnd(0.2, 0.8), rb.y + rnd(0.1, 0.9), 1, 1);

    // ---- robot ----
    const ro = robotOpts(run, rb);
    if (rb.state !== 'dead' || (run._pendingReason || run.endReason) === 'battery') {
      drawRobotAt(ctx, (rb.x + 0.5) * S + ox, (rb.y + 0.5) * S + oy, S, ro);
    }

    // ---- partículas normales ----
    for (const p of parts) {
      const px = p.x * S + ox, py = p.y * S + oy, f = clamp(p.life / (p.max || 1), 0, 1);
      if (p.t === 'chip') { ctx.globalAlpha = f < 0.3 ? f / 0.3 : 1; ctx.fillStyle = p.c; const s = Math.max(2, Math.round(p.s * S)); ctx.fillRect(Math.round(px - s / 2), Math.round(py - s / 2), s, s); }
      else if (p.t === 'dust') { ctx.globalAlpha = p.a * f; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(px, py, p.s * S * (1.6 - f * 0.6), 0, 7); ctx.fill(); }
      else if (p.t === 'coin') { ctx.globalAlpha = f < 0.3 ? f / 0.3 : 1; const s = Math.max(3, Math.round(p.s * S)), w = Math.max(1, Math.round(s * Math.abs(Math.cos(rt * 12 + p.x * 5)))); ctx.fillStyle = '#c8901a'; ctx.fillRect(px - w / 2, py - s / 2, w, s); ctx.fillStyle = '#ffe14a'; ctx.fillRect(px - w / 2, py - s / 2, Math.max(1, w - 1), s - 1); }
      else if (p.t === 'piece') { ctx.globalAlpha = f < 0.3 ? f / 0.3 : 1; p.rot += p.vr * dt; ctx.save(); ctx.translate(px, py); ctx.rotate(p.rot); const s = p.s * S; ctx.fillStyle = p.c; ctx.fillRect(-s / 2, -s / 3, s, s * 0.66); ctx.restore(); }
    }
    ctx.globalAlpha = 1;

    // ---- oscuridad e iluminación ----
    drawDarkness(ctx, run, rb, LR, tx0, ty0, tx1, ty1);

    // ---- pase aditivo (brillos) ----
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    for (let i = 0; i < glowList.length; i += 5) {
      const gx = glowList[i] * S + ox, gy2 = glowList[i + 1] * S + oy, r = glowList[i + 2] * S;
      ctx.globalAlpha = clamp(glowList[i + 3], 0, 1); ctx.drawImage(glowSpr(glowList[i + 4]), gx - r, gy2 - r, r * 2, r * 2);
    }
    // destellos de minerales (solo los vistos)
    const rcx = rb.x + 0.5, rcy = rb.y + 0.5;
    for (let i = 0; i < ores.length; i += 3) {
      const x = ores[i], y = ores[i + 1], o = D.ORES[TILES[ores[i + 2]].ore];
      const near = Math.hypot(x + 0.5 - rcx, y + 0.5 - rcy) < LR * 1.05;
      if (!near && !isExplored(x, y)) continue;
      const h = hash(x, y, seed + 9), gl = o.glow;
      if (gl && near) { ctx.globalAlpha = 0.16 + 0.08 * Math.sin(rt * 3 + h * 9); const r = S * 0.75; ctx.drawImage(glowSpr(gl), (x + 0.5) * S + ox - r, (y + 0.5) * S + oy - r, r * 2, r * 2); }
      const per = o.value > 100 ? 1.6 : 2.6, ph = (rt + h * 17) % per;
      if (ph < 0.4) {
        const a = Math.sin((ph / 0.4) * Math.PI), sx = (x + 0.2 + hash(x, y, 2) * 0.6) * S + ox, sy = (y + 0.2 + hash(x, y, 4) * 0.6) * S + oy;
        drawStar(ctx, sx, sy, S * 0.22 * a * (o.value > 100 ? 1.4 : 1), gl || '#ffffff', near ? 1 : 0.5);
      }
    }
    for (const p of parts) {
      const px = p.x * S + ox, py = p.y * S + oy, f = clamp(p.life / (p.max || 1), 0, 1);
      if (p.t === 'spark') { ctx.globalAlpha = f; ctx.strokeStyle = p.c; ctx.lineWidth = Math.max(1.5, S / 24); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - p.vx * S * 0.025, py - p.vy * S * 0.025); ctx.stroke(); }
      else if (p.t === 'glint') { drawStar(ctx, px, py, p.s * S * (0.4 + f), p.c, f); }
      else if (p.t === 'fire') { const col = f > 0.6 ? '#ffe27a' : f > 0.3 ? '#ff8a2a' : '#c02a0a'; ctx.globalAlpha = f * 0.9; const r = p.s * S * (0.5 + f * 0.6); ctx.drawImage(glowSpr(col), px - r, py - r, r * 2, r * 2); }
    }
    for (const e of ents) if (e.type === 'spark') {
      const f = 1 - clamp((e.t || 0) / (e.life || 1), 0, 1), r = S * 0.22; ctx.globalAlpha = f;
      ctx.drawImage(glowSpr('#ffb43a'), (e.x) * S + ox - r, (e.y) * S + oy - r, r * 2, r * 2);
      ctx.fillStyle = '#fff0a0'; ctx.fillRect(e.x * S + ox - 1, e.y * S + oy - 1, Math.max(2, S / 20), Math.max(2, S / 20));
    }
    for (let i = 0; i < eyes.length; i += 2) { ctx.globalAlpha = 0.8; const r = S * 0.12; ctx.drawImage(glowSpr('#ffe14a'), eyes[i] - r, eyes[i + 1] - r, r * 2, r * 2); }
    // faro y antena
    if (rb.state !== 'dead' && ro.expression !== 'off') {
      const lx = (rb.x + 0.5 + rb.dir * 0.28) * S + ox, ly = (rb.y + 0.5 - 0.38) * S + oy;
      ctx.globalAlpha = 0.55 + 0.1 * Math.sin(rt * 20); ctx.drawImage(glowSpr('#fff0c0'), lx - S * 0.35, ly - S * 0.35, S * 0.7, S * 0.7);
      if (Math.sin(rt * 5) > 0) { const ax = (rb.x + 0.5 - rb.dir * 0.165) * S + ox, ay = (rb.y + 0.5 - 0.74) * S + oy; ctx.globalAlpha = 0.7; ctx.drawImage(glowSpr('#ff3b3b'), ax - S * 0.15, ay - S * 0.15, S * 0.3, S * 0.3); }
    }
    // efectos: rayos y anillos
    for (const f of fx) {
      const p = f.age / f.dur, X = f.x * S + ox, Y = f.y * S + oy;
      if (f.t === 'ring') {
        ctx.globalAlpha = (1 - p) * 0.9; ctx.strokeStyle = f.c; ctx.lineWidth = Math.max(2, f.w * S * (1 - p));
        ctx.beginPath(); ctx.arc(X, Y, f.r1 * S * (1 - Math.pow(1 - p, 3)), 0, Math.PI * 2); ctx.stroke();
      } else if (f.t === 'pull') {
        const q = p * p, X1 = lerp(X, (rb.x + 0.5) * S + ox, q), Y1 = lerp(Y, (rb.y + 0.5) * S + oy, q), r = S * 0.45;
        ctx.globalAlpha = 1; ctx.drawImage(glowSpr(f.c), X1 - r, Y1 - r, r * 2, r * 2); ctx.fillStyle = f.c; ctx.fillRect(X1 - S * 0.1, Y1 - S * 0.1, S * 0.2, S * 0.2);
      } else if (f.t === 'rays') {
        const a = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85, len = f.len * S * (0.5 + 0.5 * Math.min(1, p * 4));
        ctx.save(); ctx.translate(X, Y); ctx.rotate(f.rot + rt * 0.8);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, len); g.addColorStop(0, css(hex(f.c), 0.9 * a)); g.addColorStop(1, css(hex(f.c), 0));
        ctx.fillStyle = g;
        for (let i = 0; i < f.n; i++) { const an = (i / f.n) * Math.PI * 2, w = 0.09 + (i % 2) * 0.05; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(an - w) * len, Math.sin(an - w) * len); ctx.lineTo(Math.cos(an + w) * len, Math.sin(an + w) * len); ctx.closePath(); ctx.fill(); }
        ctx.globalAlpha = a; const r = S * 1.2; ctx.drawImage(glowSpr(f.c), -r, -r, r * 2, r * 2);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

    // ---- radar ----
    if (run.radarRadius > 0 && rb.state !== 'dead') drawRadar(ctx, run, rb, seed, tx0, ty0, tx1, ty1);

    // ---- marcas de profundidad y récord ----
    drawDepthMarks(ctx, run, ty0, ty1);

    // ---- textos flotantes ----
    for (const t of texts) {
      const p = t.age / t.dur, pop = p < 0.12 ? 1 + (1 - p / 0.12) * 0.6 : 1;
      const a = p > 0.7 ? 1 - (p - 0.7) / 0.3 : 1;
      textOut(ctx, t.s, t.x * S + ox, t.y * S + oy, t.size * S * pop, t.c, a);
    }
    ctx.globalAlpha = 1;

    // ---- pantalla: líneas de velocidad, destellos, viñetas ----
    if (ascending && rb.state !== 'dead') {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = Math.max(1, S / 24);
      const rx = (rb.x + 0.5) * S + ox;
      for (let i = 0; i < 18; i++) {
        const x = rx + (hash(i, 1, 5) - 0.5) * S * 5, y = ((rt * Hd * 2.2 + hash(i, 2, 5) * Hd * 1.3) % (Hd * 1.3)) - Hd * 0.15;
        ctx.globalAlpha = 0.25 + hash(i, 3, 5) * 0.35; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + S * (0.8 + hash(i, 4, 5) * 1.4)); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    for (const f of flashes) { const p = f.age / f.dur; ctx.fillStyle = css(f.c, f.a * (1 - p) * (1 - p)); ctx.fillRect(0, 0, Wd, Hd); }
    // viñeta general
    let vg = ctx.createRadialGradient(Wd / 2, Hd / 2, Math.min(Wd, Hd) * 0.35, Wd / 2, Hd / 2, Math.max(Wd, Hd) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, Wd, Hd);
    // viñeta de peligro (batería)
    const rc = run.returnCost || 0;
    if (!run.ended && rb.state !== 'dead' && !ascending && rc > 0 && (rb.battery < rc * 1.15 || dangerKick > 0)) {
      const inten = clamp(0.3 + (0.7 * (rc * 1.15 - rb.battery)) / (rc * 0.15 + 1e-6), 0.3, 1) + dangerKick * 0.5;
      const pulse = 0.55 + 0.45 * Math.sin(rt * (5 + inten * 5));
      vg = ctx.createRadialGradient(Wd / 2, Hd / 2, Math.min(Wd, Hd) * 0.28, Wd / 2, Hd / 2, Math.max(Wd, Hd) * 0.7);
      vg.addColorStop(0, 'rgba(255,0,30,0)'); vg.addColorStop(1, `rgba(255,0,30,${clamp(0.55 * inten * pulse, 0, 0.8)})`);
      ctx.fillStyle = vg; ctx.fillRect(0, 0, Wd, Hd);
    } else if (rb.maxBattery && rb.battery / rb.maxBattery < 0.25 && !ascending && !run.ended) {
      const pulse = 0.5 + 0.5 * Math.sin(rt * 3);
      vg = ctx.createRadialGradient(Wd / 2, Hd / 2, Math.min(Wd, Hd) * 0.4, Wd / 2, Hd / 2, Math.max(Wd, Hd) * 0.75);
      vg.addColorStop(0, 'rgba(255,120,0,0)'); vg.addColorStop(1, `rgba(255,120,0,${0.18 * pulse})`);
      ctx.fillStyle = vg; ctx.fillRect(0, 0, Wd, Hd);
    }
    ctx.restore();
  };

  function drawStar(c, x, y, r, col, a) {
    if (r <= 0.5) return;
    c.globalAlpha = clamp(a, 0, 1);
    c.fillStyle = col;
    const w = Math.max(1, r * 0.22);
    c.fillRect(x - r, y - w / 2, r * 2, w); c.fillRect(x - w / 2, y - r, w, r * 2);
    c.fillStyle = '#ffffff'; c.fillRect(x - w, y - w, w * 2, w * 2);
    const g = r * 1.4; c.drawImage(glowSpr(col), x - g, y - g, g * 2, g * 2);
  }
  function textOut(c, s, x, y, size, col, a) {
    c.globalAlpha = clamp(a, 0, 1);
    c.font = `900 ${Math.max(8, size | 0)}px "Segoe UI", "Trebuchet MS", system-ui, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = Math.max(3, size * 0.2); c.strokeStyle = 'rgba(12,6,4,0.9)'; c.strokeText(s, x, y);
    c.fillStyle = col; c.fillText(s, x, y);
  }

  function drawWorm(c, e) {
    const dir = e.dir || 1, t = rt + (e.x || 0) * 0.37;
    const pts = [{ x: e.x + 0.5, y: e.y + 0.5 }];
    const tr = e.trail || [];
    for (const p of tr) pts.push({ x: p.x + 0.5, y: p.y + 0.5 });
    const seg = 8, body = [];
    for (let i = 0; i < seg; i++) {
      const f = (i / (seg - 1)) * Math.min(1.6, pts.length - 1 || 0.0001);
      const k = Math.floor(f), fr = f - k, a = pts[Math.min(k, pts.length - 1)], b = pts[Math.min(k + 1, pts.length - 1)];
      let x = lerp(a.x, b.x, fr), y = lerp(a.y, b.y, fr);
      if (pts.length < 2 || (a.x === b.x && a.y === b.y)) x = pts[0].x - dir * i * 0.17;
      y += Math.sin(t * 7 - i * 0.9) * 0.07;
      body.push([x * S + ox, y * S + oy, S * (0.27 - i * 0.017)]);
    }
    for (let i = seg - 1; i >= 0; i--) {
      const [x, y, r] = body[i];
      c.fillStyle = '#4a1a2c'; c.beginPath(); c.arc(x, y + r * 0.12, r * 1.05, 0, 7); c.fill();
      c.fillStyle = i % 2 ? '#9c4a63' : '#b35a74'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,180,200,0.35)'; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.35, r * 0.35, 0, 7); c.fill();
    }
    const [hx, hy, hr] = body[0], hd = body[1] ? Math.sign(hx - body[1][0]) || dir : dir;
    const open = 0.3 + 0.3 * Math.sin(t * 9);
    c.fillStyle = '#2a1a14';
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(hx + hd * hr * 0.6, hy + s * hr * 0.25); c.lineTo(hx + hd * hr * 1.45, hy + s * hr * (0.35 + open)); c.lineTo(hx + hd * hr * 0.9, hy + s * hr * 0.05); c.fill(); }
    c.fillStyle = '#ffe14a'; const es = Math.max(2, hr * 0.22);
    c.fillRect(hx + hd * hr * 0.25 - es / 2, hy - hr * 0.45, es, es); c.fillRect(hx + hd * hr * 0.55 - es / 2, hy - hr * 0.3, es, es);
    eyes.push(hx + hd * hr * 0.4, hy - hr * 0.38);
  }

  function drawDarkness(ctx, run, rb, LR, tx0, ty0, tx1, ty1) {
    const lw = Math.ceil(Wd * LS), lh = Math.ceil(Hd * LS);
    if (!lightCv) { lightCv = mkCanvas(lw, lh); lctx = lightCv.getContext('2d'); memCv = mkCanvas(64, 64); mctx = memCv.getContext('2d'); }
    if (lightCv.width !== lw || lightCv.height !== lh) { lightCv.width = lw; lightCv.height = lh; }
    const lc = lctx, sL = S * LS, oxL = ox * LS, oyL = oy * LS;
    lc.globalCompositeOperation = 'source-over'; lc.globalAlpha = 1;
    lc.clearRect(0, 0, lw, lh);
    const MAXD = 0.965;
    const y0 = 0.5 * sL + oyL, y1 = 9 * sL + oyL;
    if (y1 > 0) {
      const g = lc.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, css(curFog, 0)); g.addColorStop(1, css(curFog, MAXD));
      lc.fillStyle = g; lc.fillRect(0, Math.max(0, y0), lw, lh);
    } else { lc.fillStyle = css(curFog, MAXD); lc.fillRect(0, 0, lw, lh); }
    lc.globalCompositeOperation = 'destination-out';
    // memoria de lo explorado (suave)
    const mw = tx1 - tx0 + 3, mh = ty1 - ty0 + 3;
    if (memCv.width < mw || memCv.height < mh) { memCv.width = Math.max(memCv.width, mw); memCv.height = Math.max(memCv.height, mh); }
    mctx.clearRect(0, 0, memCv.width, memCv.height);
    mctx.fillStyle = 'rgba(0,0,0,0.52)';
    for (let y = Math.max(0, ty0 - 1); y <= ty1 + 1; y++) {
      const row = explored.get(y); if (!row) continue;
      for (let x = Math.max(0, tx0 - 1); x <= Math.min(COLS - 1, tx1 + 1); x++) if (row[x]) mctx.fillRect(x - tx0 + 1, y - ty0 + 1, 1, 1);
    }
    lc.imageSmoothingEnabled = true;
    lc.drawImage(memCv, 0, 0, mw, mh, (tx0 - 1) * sL + oxL - sL * 0, (ty0 - 1) * sL + oyL, mw * sL, mh * sL);
    // emisores
    for (let i = 0; i < emit.length; i += 4) {
      const r = emit[i + 2] * sL; lc.globalAlpha = clamp(emit[i + 3], 0, 1);
      lc.drawImage(lightSpr, emit[i] * sL + oxL - r, emit[i + 1] * sL + oyL - r, r * 2, r * 2);
    }
    for (const l of lights) { const r = l.r * sL * (1 - (l.age / l.dur) * 0.4); lc.globalAlpha = 1 - l.age / l.dur; lc.drawImage(lightSpr, l.x * sL + oxL - r, l.y * sL + oyL - r, r * 2, r * 2); }
    for (const p of parts) if (p.t === 'fire' || p.t === 'glint') { const r = sL * 0.6; lc.globalAlpha = 0.4 * clamp(p.life / p.max, 0, 1); lc.drawImage(lightSpr, p.x * sL + oxL - r, p.y * sL + oyL - r, r * 2, r * 2); }
    // faro del robot
    const dead = rb.state === 'dead';
    const off = dead || (run.ended && run.endReason === 'battery');
    const fl = 1 + 0.02 * Math.sin(rt * 23) + 0.015 * Math.sin(rt * 7.3) + (Math.random() - 0.5) * 0.01;
    const batt = rb.maxBattery ? rb.battery / rb.maxBattery : 1;
    const dim = batt < 0.1 ? 0.75 + 0.25 * (Math.sin(rt * 30) > -0.6 ? 1 : 0) : 1; // parpadeo con batería casi agotada
    const cx = (rb.x + 0.5) * sL + oxL, cy = (rb.y + 0.5) * sL + oyL;
    if (!off) {
      const r = LR * sL * fl * dim;
      lc.globalAlpha = 1; lc.drawImage(lightSpr, cx - r, cy - r, r * 2, r * 2);
      lc.drawImage(lightSpr, cx - r * 0.5, cy - r * 0.5, r, r);
      let ang = rb.dir < 0 ? Math.PI : 0;
      if (rb.dig) { const dy = rb.dig.ty - rb.ty; if (dy > 0) ang = Math.PI / 2; else if (dy < 0) ang = -Math.PI / 2; }
      const len = LR * 1.75 * sL * dim;
      lc.save(); lc.translate(cx, cy - sL * 0.2); lc.rotate(ang); lc.globalAlpha = 0.8;
      lc.drawImage(coneSpr, 0, -len * 0.5, len, len); lc.restore();
    } else if (!dead) {
      const r = sL * 1.2; lc.globalAlpha = 0.5; lc.drawImage(lightSpr, cx - r, cy - r, r * 2, r * 2);
    }
    lc.globalAlpha = 1; lc.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(lightCv, 0, 0, lw, lh, 0, 0, lw / LS, lh / LS);
    ctx.imageSmoothingEnabled = false;
  }

  function drawRadar(ctx, run, rb, seed, tx0, ty0, tx1, ty1) {
    const RR = run.radarRadius, cx = rb.x + 0.5, cy = rb.y + 0.5, LR = run.lightRadius || 3;
    const sweep = (rt % 2.2) / 2.2;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (1 - sweep) * 0.35; ctx.strokeStyle = '#3fe0ff'; ctx.lineWidth = Math.max(1.5, S / 28);
    ctx.beginPath(); ctx.arc(cx * S + ox, cy * S + oy, RR * S * sweep, 0, Math.PI * 2); ctx.stroke();
    const lw = Math.max(1.5, S / 20);
    for (let y = Math.max(0, Math.floor(cy - RR)); y <= Math.ceil(cy + RR); y++) for (let x = Math.max(0, Math.floor(cx - RR)); x <= Math.min(COLS - 1, Math.ceil(cx + RR)); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d > RR || d < LR * 0.8) continue;
      const id = grid.get(x, y), def = TILES[id]; if (!def) continue;
      const col = def.ore === 'coal' ? null : def.ore ? D.ORES[def.ore].color : id === T.CHEST ? '#ffd23f' : id === T.CELL ? '#3fe0ff' : PICKUP[id] ? def.color : null;
      if (!col) continue;
      const wave = Math.max(0, 1 - Math.abs(d / RR - sweep) * 5);
      const pulse = 0.3 + 0.25 * Math.sin(rt * 4 + d) + wave * 0.6;
      ctx.globalAlpha = clamp(pulse * (1 - d / RR * 0.5), 0, 1);
      ctx.strokeStyle = col === '#2b2b2b' ? '#9aa0ac' : col;
      ctx.lineWidth = lw;
      const ins = S * 0.18;
      ctx.strokeRect(x * S + ox + ins, y * S + oy + ins, S - ins * 2, S - ins * 2);
      ctx.fillStyle = ctx.strokeStyle; ctx.globalAlpha *= 0.25; ctx.fillRect(x * S + ox + ins, y * S + oy + ins, S - ins * 2, S - ins * 2);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  function drawDepthMarks(ctx, run, ty0, ty1) {
    const step = 10 / MPT; // filas por marca
    const xl = Math.max(ox + S * 0.08, 6), xr = Math.min(ox + COLS * S - S * 0.08, Wd - 6);
    ctx.textBaseline = 'middle';
    for (let r = Math.max(step, Math.ceil(ty0 / step) * step); r <= ty1 + 1; r += step) {
      const m = Math.round(r * MPT), Y = r * S + oy, major = m % 50 === 0;
      const col = major ? 'rgba(255,190,90,0.85)' : 'rgba(235,225,200,0.5)', tl = major ? S * 0.7 : S * 0.4;
      ctx.fillStyle = col;
      const th = Math.max(2, Math.round(S / (major ? 14 : 20)));
      ctx.fillRect(xl, Y - th / 2, tl, th); ctx.fillRect(xr - tl, Y - th / 2, tl, th);
      ctx.font = `900 ${Math.round(S * (major ? 0.3 : 0.22))}px "Segoe UI", system-ui, sans-serif`;
      ctx.lineWidth = Math.max(2, S / 18); ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.textAlign = 'left'; ctx.strokeText(m + ' m', xl + 2, Y - S * 0.2); ctx.fillText(m + ' m', xl + 2, Y - S * 0.2);
      ctx.textAlign = 'right'; ctx.strokeText(m + ' m', xr - 2, Y - S * 0.2); ctx.fillText(m + ' m', xr - 2, Y - S * 0.2);
    }
    const best = (G.state && G.state.bestDepth) || run.startBestDepth || 0;
    if (best > 0) {
      const row = best / MPT + 1, Y = row * S + oy;
      if (Y > -S && Y < Hd + S) {
        const broken = run.maxDepthM > best;
        const a = broken ? 0.45 : 0.7 + 0.3 * Math.sin(rt * 3);
        ctx.globalAlpha = a;
        ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = Math.max(2, S / 14);
        ctx.setLineDash([S * 0.3, S * 0.2]); ctx.lineDashOffset = -rt * S * 0.6;
        ctx.beginPath(); ctx.moveTo(ox + S, Y); ctx.lineTo(ox + (COLS - 1) * S, Y); ctx.stroke();
        ctx.setLineDash([]);
        // banderín
        const fx_ = Math.max(ox + S * 1.3, S * 0.6), w = Math.sin(rt * 5) * S * 0.05;
        ctx.fillStyle = '#5a4a2a'; ctx.fillRect(fx_, Y - S * 0.9, Math.max(2, S / 16), S * 0.9);
        ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(fx_, Y - S * 0.9); ctx.lineTo(fx_ + S * 0.55, Y - S * 0.75 + w); ctx.lineTo(fx_, Y - S * 0.58); ctx.fill();
        ctx.globalAlpha = 1;
        textOut(ctx, (broken ? 'RÉCORD ANTERIOR ' : 'RÉCORD ') + best + ' m', fx_ + S * 0.75 + S * 1.4, Y - S * 0.32, S * 0.3, '#ffd23f', a);
        ctx.textAlign = 'center';
      }
    }
    ctx.globalAlpha = 1;
  }

  G.Render = R;
})();
