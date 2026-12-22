// world.js — Gameplay: generación del mundo (G.World) y lógica de la bajada (G.Mine).
// Dueño: rol Gameplay. Lee G.Data (data.js). No toca dinero: eso lo hace la escena de resultados.
(function () {
  const G = (window.G = window.G || {});
  const D = G.Data;
  const T = D.T;
  const TILES = D.TILES;
  const MPT = D.METERS_PER_TILE;
  const START = D.START;

  // ---------------- Constantes propias de gameplay ----------------
  const K = {
    GEN_AHEAD: 40,        // filas que se generan por delante del robot
    INIT_ROWS: 60,
    KEEP_ENT: 60,         // entidades más lejos que esto (filas) se eliminan
    SIM_ROWS: 22,         // rango vertical de simulación de peligros
    INVULN: 1.2,
    FALL_DMG_BLOCKS: 6,
    LAVA_DMG_EVERY: 0.7,
    LAVA_TICK: 0.35,
    LAVA_FROM_M: 180,
    LAVA_LEVEL: 3,        // cuánto se puede extender una lava (autómata limitado)
    WORM_FROM_M: 150,
    MAX_WORMS: 16,
    WORM_SPEED: 1.8,
    CAVE_FROM_M: 60,
    ROCK_SHAKE: 0.6,
    ROCK_SCAN: 0.12,
    ROCK_GRAV: 38,
    ROCK_MAXV: 14,
    DIG_HIT_EVERY: 0.08,
    DEAD_TIME: 0.8,
    EXPLODE_R: 2,
    CHAIN_DELAY: 0.18,
    ASC_MIN: 1.0, ASC_MAX: 4.5, // duración del regreso: nunca pasa de ASC_MAX por hondo que estés
    MAGNET_TIME: 14, MAGNET_R: 3.6, BOOST_TIME: 8, BOOST_MULT: 3,
    BAT_FROM_M: 330, BAT_TO_M: 1150, MAX_BATS: 8, BAT_SPEED: 3.4,
    GHOST_SPEED: 1.25, GHOST_LIFE: 15,
    MAX_SPARKS: 40,
    GUARD_WAKE: 0.9, GUARD_SPEED: 2.1, GUARD_LIFE: 12, GUARD_REST: 2.2, GUARD_BITES: 2,
    QUAKE_FROM_M: 500, QUAKE_WARN: 1.4, QUAKE_TIME: 3.2, QUAKE_EVERY: 0.22,
    SPIT_WARN: 0.8, MAX_SPITS: 3,
    WATER_TICK: 0.16, WATER_FULL: 8, WATER_SPREAD: 5, WATER_REACH: 22, WATER_SLOW_LV: 3, WATER_SLOW: 0.5, AIR_BUBBLES: 8, AIR_SEC: 1, AIR_REFILL: 4, DROWN_EVERY: 2,
    SPORE_TIME: 6, PUFF_SWELL: 0.9, PUFF_R: 2.4,
    TOPO_FROM_M: 40, TOPO_COMING: 3, TOPO_FLEE: 6.2, TOPO_LIFE: 11,
    STEP: 1 / 30,         // subpaso máximo de simulación
  };
  // Puertas de progresión: [inicio m, fin m] en que la roca de tier k+1 pasa de 0% a ~90% (100% 50 m después)
  const GATES = [[55, 95], [170, 215], [310, 355], [650, 720], [880, 940], [1130, 1190], [1380, 1440]];
  const ORE_W = { coal: 10, copper: 8, iron: 7, silver: 5.5, gold: 4.2, emerald: 3.2, ruby: 2.4, diamond: 1.6, opal: 2, sapphire: 2, spore: 2, dark: 2, star: 2 };
  const RARITY_MULT = { comun: 1, raro: 3, epico: 8, legendario: 25 };
  const RARITY_ORE_COUNT = { comun: 2, raro: 4, epico: 7, legendario: 10 };
  const RARITY_BATTERY = { comun: 20, raro: 40, epico: 80, legendario: 9999 };

  const RELICS = [
    { id: 'mascara_rey_topo', name: 'Máscara del Rey Topo' },
    { id: 'corona_hollin', name: 'Corona de Hollín' },
    { id: 'reloj_sin_agujas', name: 'Reloj sin Agujas' },
    { id: 'idolo_gran_gusano', name: 'Ídolo del Gran Gusano' },
    { id: 'lampara_eterna', name: 'Lámpara Eterna de los Mineros' },
    { id: 'caliz_basalto', name: 'Cáliz de Basalto' },
    { id: 'brujula_abajo', name: 'Brújula que Apunta Abajo' },
    { id: 'dado_cristal_vivo', name: 'Dado de Cristal Vivo' },
    { id: 'mapa_ciudad_perdida', name: 'Mapa de la Ciudad Perdida' },
    { id: 'llave_puerta_sur', name: 'Llave de la Puerta Sur' },
    { id: 'campana_muda', name: 'Campana Muda' },
    { id: 'espejo_obsidiana', name: 'Espejo de Obsidiana' },
    { id: 'trompo_principe', name: 'Trompo Dorado del Príncipe' },
    { id: 'casco_primer_minero', name: 'Casco del Primer Minero' },
    { id: 'cetro_magma_frio', name: 'Cetro de Magma Frío' },
    { id: 'moneda_imposible', name: 'Moneda Imposible' },
    { id: 'ojo_que_parpadea', name: 'Ojo de Piedra que Parpadea' },
    { id: 'flauta_eco', name: 'Flauta del Eco Profundo' },
    { id: 'tablilla_ley', name: 'Tablilla de la Ley Subterránea' },
    { id: 'muneca_arcilla', name: 'Muñeca de Arcilla Sonriente' },
    { id: 'cuerno_tunel', name: 'Cuerno del Túnel' },
    { id: 'farol_ahogado', name: 'Farol Ahogado' },
    { id: 'anillo_gemelos', name: 'Anillo de los Gemelos' },
    { id: 'escarabajo_jade', name: 'Escarabajo de Jade' },
    { id: 'pluma_ave_ciega', name: 'Pluma del Ave Ciega' },
  ];
  const RELIC_BY_ID = {};
  for (const r of RELICS) RELIC_BY_ID[r.id] = r;

  // ---------------- Utilidades ----------------
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function clamp01(v) { return clamp(v, 0, 1); }
  function smooth(e0, e1, x) { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); }
  function hash(x, y, s) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function vnoise(x, y, s) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, s) { return vnoise(x, y, s) * 0.65 + vnoise(x * 2.1 + 17.3, y * 2.1 + 5.1, s + 97) * 0.35; }
  function stretch(n, k) { return clamp01((n - 0.5) * k + 0.5); }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function tdef(id) { return TILES[id] || TILES[T.AIR]; }
  function isSolid(id) { const d = TILES[id]; return d ? d.solid : false; }
  function emit(n, d) { if (G.emit) G.emit(n, d); }

  // ---------------- Generación ----------------
  function gateFrac(k, m) {
    const g = GATES[k];
    if (m < g[0]) return 0;
    if (m < g[1]) return 0.9 * smooth(g[0], g[1], m);
    return Math.min(1, 0.9 + 0.1 * (m - g[1]) / 50);
  }

  function buildOreTable(m) {
    const list = []; let total = 0;
    for (const key in ORE_W) {
      const o = D.ORES[key];
      if (!o || m < o.minM) continue;
      let w = ORE_W[key] * (0.25 + 0.75 * smooth(o.minM, o.minM + 30, m));
      const excess = m - o.minM;
      if (excess > 420 && key !== 'star') continue;
      if (excess > 160) w *= Math.max(0.12, 1 - (excess - 160) / 260);
      total += w; list.push([key, total]);
    }
    return { list, total };
  }
  function pickOre(table, u) {
    const t = u * table.total;
    for (const e of table.list) if (t < e[1]) return e[0];
    return table.list[table.list.length - 1][0];
  }

  function caveThr(bk, m) {
    switch (bk) {
      case 'roca': return 0.73 - 0.03 * smooth(60, 160, m);
      case 'cuevas': return 0.6;
      case 'cristal': return 0.66;
      case 'ruinas': return 0.7;
      case 'magma': return 0.63;
      case 'hielo': return 0.62;
      case 'hongos': return 0.57;
      case 'vacio': return 0.58;
      case 'nucleo': return 0.64;
      default: return 2; // tierra: sin cuevas
    }
  }

  function matrixTile(w, x, y, m, bk) {
    const s = w.seed;
    const n = stretch(fbm(x * 0.13, y * 0.24, s + 11), 1.8);
    let tier = 0;
    for (let k = 0; k < GATES.length; k++) { const g = gateFrac(k, m); if (g >= 1 || n < g) tier = k + 1; else break; }
    const v = fbm(x * 0.2, y * 0.2, s + 13);
    switch (tier) {
      case 0:
        if (bk === 'tierra') return m > 30 && v > 0.68 ? T.STONE : v > 0.5 ? T.CLAY : T.DIRT;
        return m < 80 && v > 0.62 ? T.CLAY : T.STONE;
      case 1: return T.HARDSTONE;
      case 2: return T.BASALT;
      case 3: return bk === 'ruinas' && v > 0.5 ? T.BRICK : T.CRYSTALROCK;
      case 4: return T.MAGMAROCK;
      case 5: return T.ICE;
      case 6: return T.FUNGUS;
      default: return bk === 'nucleo' ? T.COREROCK : T.VOIDROCK;
    }
  }

  // Habitaciones de la Ciudad Perdida. Devuelve id de tile o -1 si la celda no es parte de una habitación.
  function ruinTile(w, x, y) {
    const s = w.seed, RW = 6, RH = 5;
    const lx0 = x - 1;
    const rx = Math.floor(lx0 / RW), ry = Math.floor(y / RH);
    if (rx * RW + RW > w.cols - 2) return -1; // habitación cortada por el borde
    if (hash(rx, ry, s + 41) >= 0.42) return -1;
    const lx = lx0 - rx * RW, ly = y - ry * RH;
    const wall = lx === 0 || lx === RW - 1 || ly === 0 || ly === RH - 1;
    if (wall) {
      if (ly === RH - 2 && (lx === 0 || lx === RW - 1) && hash(x, y, s + 42) < 0.5) return T.AIR; // puerta
      if (ly === 0 && lx > 0 && lx < RW - 1 && hash(rx, ry, s + 44) < 0.3 && lx === 2) return T.AIR; // trampilla
      return T.BRICK;
    }
    if (ly === RH - 2) {
      const h2 = hash(rx, ry, s + 43);
      if (lx === 2 && h2 < 0.12) return T.RELIC;
      if (lx === 3 && h2 > 0.82) return T.CHEST;
    }
    return T.AIR;
  }

  function pickRelic(w) {
    const owned = (G.state && G.state.relics) || [];
    let pool = RELICS.filter(r => !w.usedRelics[r.id] && owned.indexOf(r.id) < 0);
    if (!pool.length) pool = RELICS.filter(r => !w.usedRelics[r.id]);
    if (!pool.length) pool = RELICS;
    const r = pool[Math.floor(w.rng() * pool.length)];
    w.usedRelics[r.id] = true;
    return r;
  }

  function countType(w, type) { let n = 0; for (const e of w.entities) if (e.type === type) n++; return n; }

  // Zona especial de una fila: 'air' = galería de campamento, 'safe' = techo o suelo sin huecos ni trampas
  function campZone(y) {
    for (const c of D.CAMPS) {
      if (y >= c.row - 3 && y < c.row) return 'air';
      if (y === c.row || y === c.row - 4) return 'safe';
    }
    return null;
  }
  const NO_LAVA = { hielo: 1, hongos: 1, vacio: 1 };

  const WET = { cuevas: 1, cristal: 1, hongos: 1 };

  function genRow(w, y) {
    const C = w.cols, s = w.seed;
    const row = new Uint8Array(C), lv = new Uint8Array(C);
    w.rows[y] = row; w.lv[y] = lv;
    const m = y * MPT;
    const bk = D.biomeAt(m).key;
    const oreTable = buildOreTable(m);
    const zone = campZone(y), HR = D.HEART_ROW;
    for (let x = 0; x < C; x++) {
      if (x === 0 || x === C - 1) { row[x] = T.BEDROCK; continue; }
      if (zone === 'air') { row[x] = T.AIR; continue; }
      if (zone === 'safe') { row[x] = matrixTile(w, x, y, m, bk); continue; }
      if (y >= HR - 4 && y <= HR + 1 && x >= 7 && x <= 17) { // cámara del Corazón del Mundo
        const inside = y >= HR - 3 && y <= HR && x >= 8 && x <= 16;
        row[x] = y === HR && x === 12 ? T.HEART : inside ? T.AIR : T.COREROCK; continue;
      }
      if (y === 0) { row[x] = T.GRASS; continue; }
      if (y <= 3) { row[x] = y === 3 && hash(x, y, s + 7) < 0.12 ? T.COAL : T.DIRT; continue; }

      let id = matrixTile(w, x, y, m, bk);
      const mt = TILES[id].tier;
      let room = false;
      if (bk === 'ruinas') { const r = ruinTile(w, x, y); if (r !== -1) { id = r; room = true; } }

      if (!room && m >= K.CAVE_FROM_M && fbm(x * 0.15, y * 0.19, s + 23) > caveThr(bk, m)) {
        id = T.AIR;
        if (m >= K.LAVA_FROM_M && !NO_LAVA[bk] && vnoise(x * 0.3, y * 0.3, s + 31) > (bk === 'magma' ? 0.6 : bk === 'nucleo' ? 0.75 : 0.8)) id = T.LAVA;
        else if (WET[bk] && vnoise(x * 0.22, y * 0.3, s + 33) > 0.72) id = T.WATER;
      }

      if (id === T.AIR) {
        if (m >= K.WORM_FROM_M && hash(x, y, s + 81) < 0.012 && countType(w, 'worm') < K.MAX_WORMS) {
          w.entities.push({ type: 'worm', x, y, tx: x, ty: y, vx: 0, vy: 0, dir: hash(x, y, s + 82) < 0.5 ? -1 : 1, t: 0, moving: false, wait: 0, trail: [{ x, y }, { x, y }, { x, y }] });
        } else if (m >= K.BAT_FROM_M && m < K.BAT_TO_M && isSolid(y > 0 ? w.rows[y - 1][x] : 0) && hash(x, y, s + 83) < 0.035 && countType(w, 'bat') < K.MAX_BATS) {
          w.entities.push({ type: 'bat', x, y, vx: 0, vy: 0, dir: 1, t: hash(x, y, s + 84) * 5, awake: 0, flee: 0 });
        }
      } else if (!room && id !== T.LAVA && id !== T.WATER) {
        const r = hash(x, y, s + 51);
        if (m >= 30 && r < 0.6 && vnoise(x * 0.5, y * 0.5, s + 53) > 0.86 - 0.05 * clamp01(m / 500)) id = T.GAS;
        else if (m >= 16 && r > 1 - (0.022 + 0.018 * clamp01(m / 400))) id = T.LOOSEROCK;
        else if (m >= 16 && hash(x, y, s + 71) < 0.0016 + 0.0024 * clamp01(m / 600)) id = m >= 60 && hash(x, y, s + 72) < 0.25 ? T.MIMIC : T.CHEST;
        else if (m >= 24 && hash(x, y, s + 73) < 0.0022) id = T.CELL;
        else if (m >= 60 && hash(x, y, s + 74) < (bk === 'hongos' ? 0.003 : 0.0014)) id = T.KIT;
        else if (m >= 90 && hash(x, y, s + 75) < 0.0014) id = T.MAGNET;
        else if (m >= 70 && bk !== 'hielo' && hash(x, y, s + 77) < (bk === 'magma' ? 0.008 : 0.0045)) id = T.AQUIFER;
        else if (bk === 'hongos' && hash(x, y, s + 78) < 0.016) id = T.PUFF;
        else if (m >= 130 && hash(x, y, s + 76) < 0.0014) id = T.BOOST;
        else if (oreTable.total > 0) {
          const on = vnoise(x * 0.45, y * 0.45, s + 61) * 0.65 + hash(x, y, s + 63) * 0.35;
          if (on > 0.6 - 0.05 * clamp01(m / 500) + 0.05 * clamp01((m - 480) / 60) + 0.1 * clamp01((m - 650) / 100)) {
            const u = hash(x, y, s + 67) < 0.18 ? hash(x, y, s + 69) : hash(Math.floor(x / 3), Math.floor(y / 3), s + 65);
            const o = D.ORES[pickOre(oreTable, u)];
            if (o.tier >= mt - 1) id = o.tile;
          }
        }
      }
      if (w.lost && w.lost.x === x && w.lost.y === y) id = T.LOSTBOT;
      row[x] = id;
      if (id === T.LAVA) lv[x] = K.LAVA_LEVEL; else if (id === T.WATER) lv[x] = K.WATER_FULL;
      if (id === T.RELIC) {
        w.relics[x + ',' + y] = pickRelic(w);
        // cada reliquia tiene un guardián dormido a su lado
        if (room) w.entities.push({ type: 'guard', x: x + 2, y, tx: x + 2, ty: y, dir: -1, t: 0, mode: 'sleep', home: { x, y }, bites: 0, rest: 0, life: 0, moving: false });
      }
    }
  }

  function ensureRows(w, upTo) {
    upTo = upTo | 0;
    while (w.rowsGenerated < upTo) { genRow(w, w.rowsGenerated); w.rowsGenerated++; }
  }

  function createWorld(seed, lost) {
    seed = seed | 0;
    const w = {
      cols: D.COLS, seed, rowsGenerated: 0,
      rows: [], lv: [],            // filas (Uint8Array) de tiles y nivel de lava
      entities: [],                // {type:'worm'|'rock'|'spark', x, y, vx, vy, dir, t, ...}
      relics: {},                  // "x,y" -> {id, name} de las reliquias sin recoger
      usedRelics: {},
      lost: lost || null,          // casilla del robot perdido de esta bajada
      swell: {},                   // "x,y" -> {tx, ty, t} vainas de esporas a punto de reventar
      shaking: {},                 // "x,y" -> {tx, ty, t} rocas sueltas a punto de caer (Render: temblar)
      explosions: [],              // explosiones en cadena pendientes
      rng: mulberry32(seed ^ 0x9e3779b9),
    };
    ensureRows(w, K.INIT_ROWS);
    return w;
  }

  function getTile(w, tx, ty) {
    tx = Math.floor(tx); ty = Math.floor(ty);
    if (!(tx >= 0 && tx < w.cols)) return T.BEDROCK;
    if (!(ty >= 0)) return T.AIR;
    if (ty >= w.rowsGenerated) ensureRows(w, ty + 1);
    return w.rows[ty][tx];
  }
  function setTile(w, tx, ty, id, level) {
    if (tx < 0 || tx >= w.cols || ty < 0) return;
    if (ty >= w.rowsGenerated) ensureRows(w, ty + 1);
    w.rows[ty][tx] = id;
    w.lv[ty][tx] = id === T.LAVA || id === T.WATER ? (level || 1) : 0;
  }
  function lavaLevel(w, tx, ty) {
    if (tx < 0 || tx >= w.cols || ty < 0 || ty >= w.rowsGenerated) return 0;
    return w.lv[ty][tx];
  }

  G.World = {
    K, GATES, RELICS,
    create: createWorld,
    ensureRows,
    getTile,
    setTile,
    lavaLevel,
    isSolid,
    tileDef: tdef,
    relicName: id => (RELIC_BY_ID[id] ? RELIC_BY_ID[id].name : id),
    biomeAtRow: ty => D.biomeAt(Math.max(0, ty) * MPT),
  };

  // ---------------- La bajada ----------------
  function start(params) {
    params = params || {};
    const st = G.stats();
    const seed = params.seed != null ? params.seed : (Math.random() * 0x7fffffff) | 0;
    const campIdx = params.camp != null ? params.camp : D.usableCamp(G.state || {}, G.state && G.state.startCamp);
    const world = createWorld(seed, params.lost !== undefined ? params.lost : pickLost(seed, campIdx));
    const robot = {
      tx: START.tx, ty: START.ty, x: START.tx, y: START.ty,
      dir: 1, state: 'idle', dig: null,
      hp: st.maxHp, maxHp: st.maxHp,
      battery: st.maxBattery, maxBattery: st.maxBattery,
      invuln: 0, drillAngle: 0,
      moving: false, speed: 0, fallDist: 0, lavaT: 0, deadT: 0, digHitT: 0, ascV: 0,
    };
    const run = {
      world, robot,
      cargo: { items: {}, weight: 0, capacity: st.capacity, value: 0, money: 0 },
      depthM: 0, maxDepthM: 0,
      returnCost: 0,
      time: 0, ended: false, ascending: false, endReason: null,
      stats: { chests: 0, ores: 0, relics: [] },
      recordBroken: false, startBestDepth: (G.state && G.state.bestDepth) || 0,
      lightRadius: st.lightRadius, radarRadius: st.radarRadius,
      drillTier: st.drillTier, drillSpeed: st.drillSpeed, returnFactor: st.returnFactor,
      biome: D.biomeAt(0).key,
      rescued: false,
      air: K.AIR_BUBBLES, airMax: K.AIR_BUBBLES, under: false, _drownT: 0, // burbujas de aire bajo el agua
      fx: { magnet: 0, boost: 0, spore: 0 },   // segundos restantes de cada efecto
      path: [{ x: START.tx, y: START.ty }], // camino del cable: casillas recorridas, sin bucles
      ascendTime: 0,
      lostBot: false,                // lleva remolcado un robot perdido
      suit: st.suit, pressure: 0,    // zonas de presión que el traje no cubre
      quake: 0, _quakeT: 14 + Math.random() * 14, _quakeStep: 0, _spitT: 2,
      _waterT: 0, _topoT: 25, _lostNear: false, _wet: false,
      // internos
      _pathIdx: new Map([[START.ty * 64 + START.tx, 0]]), _asc: null, _camps: {}, _magT: 0, _ghostT: 6, _baseLight: st.lightRadius,
      _found: {}, _flags: { low: false, danger: false, record: false }, _milestone: 0,
      _rockT: 0, _lavaT: 0, _fullT: 0, _blockT: 0, _blockKey: '', _pendingReason: null,
    };
    G.run = run;
    emit('run:start', { run });
    const camp = D.CAMPS.find(c => c.i === campIdx);
    if (camp && G.state.camps && G.state.camps.indexOf(camp.i) >= 0) {
      const S = G.state;
      if (params.camp == null) { S.campTrips = S.campTrips || {}; S.campTrips[camp.i] = D.campTrips(S, camp.i) - 1; S.startCamp = camp.i; }
      startAtCamp(run, camp);
    }
    return run;
  }

  // A veces hay un robot perdido, a una profundidad que el jugador ya conoce o está a punto de conocer.
  function pickLost(seed, camp) {
    const S = G.state || {}, got = (S.stats && S.stats.lostBots) || 0, rnd = mulberry32(seed ^ 0x51ab);
    if (rnd() > (got ? 0.35 : 0.6)) return null;
    const c = D.CAMPS.find(q => q.i === camp), from = Math.max(60, c ? c.row * MPT + 20 : 0);
    const to = Math.min(1900, Math.max(from + 60, (S.bestDepth || 0) + 40));
    for (let i = 0; i < 20; i++) {
      const y = Math.round((from + rnd() * (to - from)) / MPT), x = 3 + Math.floor(rnd() * (D.COLS - 6));
      if (!campZone(y) && !campZone(y + 1)) return { x, y };
    }
    return null;
  }

  // Empieza en un campamento ya descubierto: el cable baja recto por un pozo hasta él.
  function startAtCamp(run, camp) {
    const w = run.world, r = run.robot, bottom = camp.row - 1;
    ensureRows(w, bottom + K.GEN_AHEAD);
    for (let y = 0; y <= bottom; y++) { setTile(w, START.tx, y, T.AIR); trackPath(run, START.tx, y); }
    r.ty = r.y = bottom;
    run.maxDepthM = run.depthM = run.startM = bottom * MPT;
    run._milestone = Math.floor(run.maxDepthM / 50);
    run.biome = D.biomeAt(run.depthM).key;
    run._camps[camp.i] = true;
    emit('camp', { idx: camp.i, name: camp.name, start: true, left: D.campTrips(G.state, camp.i) });
  }

  // Recuerda el camino de bajada. Si el robot pisa una casilla por la que ya pasó, el cable se recoge hasta ahí.
  function trackPath(run, tx, ty) {
    const p = run.path, last = p[p.length - 1];
    if (last && last.x === tx && last.y === ty) return;
    const key = ty * 64 + tx, i = run._pathIdx.get(key);
    if (i != null) while (p.length > i + 1) { const q = p.pop(); run._pathIdx.delete(q.y * 64 + q.x); }
    else { run._pathIdx.set(key, p.length); p.push({ x: tx, y: ty }); }
  }

  function hurt(run, amount, source) {
    const r = run.robot;
    if (run.ended || r.state === 'dead' || run.ascending || r.invuln > 0) return;
    if (run.pressure > 0) amount++; // sin traje, la presión hace que todo pegue más fuerte
    r.hp = Math.max(0, r.hp - amount);
    r.invuln = K.INVULN;
    emit('hurt', { amount, source, hp: r.hp });
    if (r.hp <= 0) kill(run, 'destroyed');
  }

  function kill(run, reason) {
    const r = run.robot;
    if (r.state === 'dead' || run.ended) return;
    r.state = 'dead'; r.dig = null; r.moving = false;
    r.deadT = K.DEAD_TIME;
    run._pendingReason = reason;
    if (G.state && G.state.elevators > 0) {
      G.state.elevators--;
      run.rescued = true;
      emit('rescue', {});
    }
  }

  function finish(run, reason) {
    if (run.ended) return;
    run.ended = true; run.endReason = reason;
    const r = run.robot;
    const saved = reason === 'return' || run.rescued;
    const c = run.cargo;
    const S = G.state;
    const previousBest = S.bestDepth || 0;
    const lostValue = saved ? 0 : c.value;
    const stats = { chests: run.stats.chests, ores: run.stats.ores, relics: saved ? run.stats.relics.slice() : [], lostRelics: saved ? [] : run.stats.relics.slice(), lostBot: saved && run.lostBot, lostBotGone: !saved && run.lostBot };
    if (!saved) run.stats.relics = [];

    S.bestDepth = Math.max(previousBest, run.maxDepthM);
    S.runs = (S.runs || 0) + 1;
    S.discovered = S.discovered || {};
    for (const k in run._found) S.discovered[k] = true;
    S.stats = S.stats || { ores: 0, chests: 0, safeReturns: 0, lostCargo: 0 };
    if (saved) S.stats.ores += run.stats.ores;
    S.stats.chests += run.stats.chests;
    if (saved && run.lostBot) S.stats.lostBots = (S.stats.lostBots || 0) + 1;
    if (reason === 'return' && c.value > 0) S.stats.safeReturns++;
    S.stats.lostCargo += lostValue;

    if (r.state !== 'dead' && reason === 'return') r.state = 'idle';
    emit('run:end', {
      reason, saved, rescued: run.rescued,
      cargo: { items: Object.assign({}, c.items), weight: c.weight, capacity: c.capacity, value: c.value, money: c.money },
      value: saved ? c.value : 0,
      depthM: run.depthM, maxDepthM: run.maxDepthM, startM: run.startM || 0,
      previousBest, recordBroken: run.maxDepthM > previousBest,
      stats, time: run.time, lostValue,
    });
  }

  // ---- Carga y recompensas ----
  function addOre(run, key, tx, ty) {
    const o = D.ORES[key], c = run.cargo;
    if (c.weight + o.weight > c.capacity) {
      if (run._fullT <= 0) { emit('cargo:full', {}); run._fullT = 1.5; }
      return false;
    }
    c.items[key] = (c.items[key] || 0) + 1;
    c.weight += o.weight; c.value += o.value;
    run.stats.ores++;
    const first = !(G.state.discovered && G.state.discovered[key]) && !run._found[key];
    run._found[key] = true;
    emit('ore', { ore: key, tx, ty, value: o.value, first });
    if (key === 'heart') emit('heart', { tx, ty });
    return true;
  }

  function addBattery(run, amt) {
    const r = run.robot;
    const before = r.battery;
    r.battery = Math.min(r.maxBattery, r.battery + amt);
    return Math.round(r.battery - before);
  }

  function bestOreAt(m) {
    let best = 'coal';
    for (const key in ORE_W) if (D.ORES[key].minM <= m && D.ORES[key].minM >= D.ORES[best].minM) best = key;
    return best;
  }

  function openChest(run, tx, ty) {
    const m = Math.max(0, ty) * MPT;
    const roll = Math.random();
    const rarity = roll < 0.01 ? 'legendario' : roll < 0.08 ? 'epico' : roll < 0.30 ? 'raro' : 'comun';
    const mult = RARITY_MULT[rarity];
    const reward = {};
    const c = run.cargo;
    const giveMoney = () => {
      const v = Math.round((25 + m * 1.1) * mult * (0.8 + Math.random() * 0.4));
      reward.money = (reward.money || 0) + v; c.money += v; c.value += v;
    };
    const giveBattery = () => { reward.battery = addBattery(run, RARITY_BATTERY[rarity]); };
    const giveOre = () => {
      const key = bestOreAt(m), o = D.ORES[key];
      const want = RARITY_ORE_COUNT[rarity];
      let added = 0;
      for (let i = 0; i < want; i++) {
        if (c.weight + o.weight > c.capacity) break;
        c.items[key] = (c.items[key] || 0) + 1; c.weight += o.weight; c.value += o.value; added++;
      }
      run.stats.ores += added;
      if (added) { reward.ore = key; reward.count = added; run._found[key] = true; }
      const left = want - added;
      if (left > 0) { const v = left * o.value; reward.money = (reward.money || 0) + v; c.money += v; c.value += v; }
    };
    if (rarity === 'legendario') { giveMoney(); giveOre(); giveBattery(); }
    else {
      const k = Math.random();
      if (k < 0.55) giveMoney(); else if (k < 0.8) giveBattery(); else giveOre();
    }
    run.stats.chests++;
    emit('chest', { tx, ty, rarity, reward });
  }

  function pickupRelic(run, tx, ty) {
    const w = run.world, key = tx + ',' + ty;
    const info = w.relics[key] || pickRelic(w);
    delete w.relics[key];
    const o = D.ORES.relic, c = run.cargo;
    // las reliquias siempre caben (pero se pierden si no vuelves)
    c.items.relic = (c.items.relic || 0) + 1; c.weight += o.weight; c.value += o.value;
    run.stats.relics.push(info.id);
    run._found.relic = true;
    emit('relic', { id: info.id, name: info.name, tx, ty });
  }

  function explode(run, tx, ty) {
    const w = run.world, R = K.EXPLODE_R, r = run.robot;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dy * dy > R * R + 0.5) continue;
      const x = tx + dx, y = ty + dy;
      if (y < 0 || x <= 0 || x >= w.cols - 1) continue;
      const id = getTile(w, x, y);
      if (id === T.BEDROCK || id === T.AIR || id === T.LOSTBOT) continue;
      if (id === T.GAS && (dx || dy)) w.explosions.push({ tx: x, ty: y, t: K.CHAIN_DELAY });
      if (id === T.RELIC) delete w.relics[x + ',' + y];
      setTile(w, x, y, T.AIR);
      if (id === T.AQUIFER) openSpring(run, x, y);
      delete w.shaking[x + ',' + y];
    }
    emit('explode', { tx, ty, radius: R });
    const ddx = r.x - tx, ddy = r.y - ty;
    if (ddx * ddx + ddy * ddy <= (R + 0.5) * (R + 0.5)) hurt(run, 1, 'gas');
  }

  const waterAt = (w, x, y) => (getTile(w, x, y) === T.WATER ? w.lv[y][x] : 0); // unidades de agua: 8 = bloque lleno

  function openSpring(run, tx, ty) {
    setTile(run.world, tx, ty, T.WATER, K.WATER_FULL);
    emit('flood', { tx, ty });
  }

  function burstPuff(run, tx, ty) {
    const r = run.robot, hit = Math.hypot(r.x - tx, r.y - ty) <= K.PUFF_R;
    delete run.world.swell[tx + ',' + ty];
    if (hit) run.fx.spore = K.SPORE_TIME;
    emit('spore', { tx, ty, hit, time: K.SPORE_TIME });
  }

  function handleBroken(run, tile, tx, ty) {
    const d = tdef(tile);
    if (tile === T.RELIC) pickupRelic(run, tx, ty);
    else if (d.ore) addOre(run, d.ore, tx, ty);
    else if (tile === T.CHEST) openChest(run, tx, ty);
    else if (tile === T.CELL) {
      const amount = addBattery(run, 25 + Math.round(Math.random() * 15));
      emit('cell', { tx, ty, amount });
    } else if (tile === T.KIT) {
      const r = run.robot, healed = r.hp < r.maxHp;
      if (healed) r.hp++;
      const amount = healed ? 0 : addBattery(run, 20);
      emit('kit', { tx, ty, healed, amount });
    } else if (tile === T.MAGNET) { run.fx.magnet = K.MAGNET_TIME; emit('magnet', { tx, ty, time: K.MAGNET_TIME }); }
    else if (tile === T.BOOST) { run.fx.boost = K.BOOST_TIME; emit('boost', { tx, ty, time: K.BOOST_TIME }); }
    else if (tile === T.GAS) explode(run, tx, ty);
    else if (tile === T.AQUIFER) openSpring(run, tx, ty);
    else if (tile === T.PUFF) burstPuff(run, tx, ty);
    else if (tile === T.MIMIC) { emit('mimic', { tx, ty }); hurt(run, 1, 'mimic'); }
    else if (tile === T.LOSTBOT) { run.lostBot = true; emit('lostbot', { tx, ty }); }
  }

  // ---- Robot ----
  function moveTo(run, tx, ty, speed, state) {
    const r = run.robot, w = run.world;
    const wet = waterAt(w, r.tx, r.ty) >= K.WATER_SLOW_LV || waterAt(w, tx, ty) >= K.WATER_SLOW_LV;
    if (wet) { speed *= K.WATER_SLOW; r.fallDist = 0; } // el agua frena y amortigua la caída
    r.tx = tx; r.ty = ty; r.speed = speed; r.moving = true; r.state = state;
  }

  function startDig(run, tx, ty, dirKey) {
    const r = run.robot, w = run.world;
    const id = getTile(w, tx, ty), d = tdef(id);
    if (!d.solid) return false;
    if (d.tier > run.drillTier) {
      r.state = 'idle';
      const key = tx + ',' + ty;
      if (id !== T.BEDROCK && (run._blockT <= 0 || run._blockKey !== key)) {
        emit('blocked', { tx, ty, tile: id, need: d.tier });
        run._blockT = 0.7; run._blockKey = key;
      }
      return false;
    }
    r.dig = { tx, ty, progress: 0, tile: id, dirKey, time: Math.max(0.05, d.hardness * D.BASE_DIG_TIME / (run.drillSpeed * (run.fx.boost > 0 ? K.BOOST_MULT : 1))) };
    r.state = 'dig'; r.digHitT = 0;
    emit('dig:start', { tx, ty, tile: id });
    return true;
  }

  function finishDig(run) {
    const r = run.robot, w = run.world, dig = r.dig;
    r.dig = null;
    const d = tdef(dig.tile);
    setTile(w, dig.tx, dig.ty, T.AIR);
    // un taladro mejor también gasta menos energía por bloque; con turbo cavar es gratis
    if (run.fx.boost <= 0) r.battery -= d.hardness * D.BATTERY.digCostPerHardness / (1 + 0.08 * run.drillTier);
    emit('dig:done', { tx: dig.tx, ty: dig.ty, tile: dig.tile });
    handleBroken(run, dig.tile, dig.tx, dig.ty);
    if (r.state === 'dead' || run.ended) return;
    if ((dig.dirKey === 'side' || dig.dirKey === 'down') && !isSolid(getTile(w, dig.tx, dig.ty))) {
      moveTo(run, dig.tx, dig.ty, 1 / D.MOVE_TIME, 'move');
      r.battery -= D.BATTERY.moveCost;
      emit('move', { tx: dig.tx, ty: dig.ty });
    } else r.state = 'idle';
  }

  function updateRobot(run, dt) {
    const r = run.robot, w = run.world;
    if (r.moving) {
      const dx = r.tx - r.x, dy = r.ty - r.y;
      const dist = Math.sqrt(dx * dx + dy * dy), step = r.speed * dt;
      if (dist <= step) { r.x = r.tx; r.y = r.ty; r.moving = false; }
      else { r.x += (dx / dist) * step; r.y += (dy / dist) * step; return; }
    }
    const up = !!G.held.up(), down = !!G.held.down(), sp = run.fx.spore > 0;
    const left = !!(sp ? G.held.right() : G.held.left()), right = !!(sp ? G.held.left() : G.held.right()); // con esporas, al revés

    if (r.dig) {
      const dig = r.dig;
      const held = dig.dirKey === 'down' ? down : dig.dirKey === 'up' ? up : (r.dir < 0 ? left : right);
      const piso = isSolid(getTile(w, r.tx, r.ty + 1)), groundOk = dig.dirKey === 'up' || piso || (dig.dirKey === 'side' && up);
      r.hover = !piso && dig.dirKey === 'side' && groundOk; // cavar de lado flotando con el propulsor
      if (!held || !groundOk || getTile(w, dig.tx, dig.ty) !== dig.tile) { r.dig = null; r.state = 'idle'; }
      else {
        dig.progress = Math.min(1, dig.progress + dt / dig.time);
        r.drillAngle += dt * 30;
        if (r.hover) { r.battery -= D.BATTERY.hoverCost * dt; emit('thrust', { tx: r.tx, ty: r.ty }); }
        r.digHitT -= dt;
        if (r.digHitT <= 0) { r.digHitT = K.DIG_HIT_EVERY; emit('dig:hit', { tx: dig.tx, ty: dig.ty, tile: dig.tile, progress: dig.progress }); }
        if (dig.progress >= 1) finishDig(run);
        return;
      }
    }

    const below = getTile(w, r.tx, r.ty + 1), above = getTile(w, r.tx, r.ty - 1);
    r.hover = false;
    // En el aire también se puede ir a los lados: con el propulsor encendido o justo al soltarlo
    if (left !== right && r.ty > START.ty && (up ? !isSolid(above) || !isSolid(below) : r.state === 'thrust' && !isSolid(below))) {
      const d = left ? -1 : 1, nx = r.tx + d, side = getTile(w, nx, r.ty);
      if (nx >= 1 && nx <= w.cols - 2 && !(up && r.lastSide && !isSolid(above))) { // en lo abierto alterna lado y arriba: sube en diagonal
        r.dir = d;
        if (!isSolid(side)) {
          r.fallDist = 0; r.lastSide = true;
          moveTo(run, nx, r.ty, 1 / D.MOVE_TIME, 'move');
          r.battery -= D.BATTERY.moveCost;
          emit('move', { tx: nx, ty: r.ty });
          return;
        }
        if (up && startDig(run, nx, r.ty, 'side')) { r.fallDist = 0; return; }
      }
    }
    r.lastSide = false;
    // Propulsor
    if (up && !isSolid(above) && r.ty > START.ty) {
      r.fallDist = 0;
      moveTo(run, r.tx, r.ty - 1, 1 / D.THRUST_TIME, 'thrust');
      r.battery -= D.BATTERY.thrustCost;
      emit('thrust', { tx: r.tx, ty: r.ty });
      return;
    }
    // Gravedad
    if (!isSolid(below)) {
      r.fallDist++;
      moveTo(run, r.tx, r.ty + 1, 1 / D.FALL_TIME, 'fall');
      return;
    }
    // Aterrizaje
    if (r.fallDist > 0) {
      const fell = r.fallDist; r.fallDist = 0;
      emit('land', { tx: r.tx, ty: r.ty });
      if (fell > K.FALL_DMG_BLOCKS) hurt(run, 1, 'fall');
      if (r.state === 'dead') return;
    }
    if (left !== right) {
      const d = left ? -1 : 1;
      r.dir = d;
      const nx = r.tx + d;
      if (nx < 1 || nx > w.cols - 2) { r.state = 'idle'; return; }
      const t = getTile(w, nx, r.ty);
      if (!isSolid(t)) {
        moveTo(run, nx, r.ty, 1 / D.MOVE_TIME, 'move');
        r.battery -= D.BATTERY.moveCost;
        emit('move', { tx: nx, ty: r.ty });
      } else startDig(run, nx, r.ty, 'side');
      return;
    }
    if (down) { startDig(run, r.tx, r.ty + 1, 'down'); return; }
    if (up && isSolid(above)) { startDig(run, r.tx, r.ty - 1, 'up'); return; }
    r.state = 'idle';
    r.drillAngle += dt * 2;
  }

  // ---- Regreso: recorre al revés el camino de bajada ----
  function beginAscend(run) {
    const r = run.robot, p = run.path;
    run.ascending = true; r.dig = null; r.moving = false; r.state = 'ascend';
    let L = 0, x = r.x, y = r.y;
    for (let i = p.length - 1; i >= 0; i--) { L += Math.hypot(p[i].x - x, p[i].y - y); x = p[i].x; y = p[i].y; }
    // Cuanto más hondo, más rápido: el tiempo crece poco y tiene tope.
    const T_ = clamp(0.9 + 0.13 * Math.sqrt(L), K.ASC_MIN, K.ASC_MAX);
    run.ascendTime = T_;
    run._asc = { L, T: T_, t: 0, done: 0, cost: run.returnCost };
  }
  function ascEase(p) { // arranque y frenado suaves, velocidad constante en medio
    const a = 0.2, v = 1 / (1 - a);
    return p < a ? v * p * p / (2 * a) : p > 1 - a ? 1 - v * (1 - p) * (1 - p) / (2 * a) : v * (p - a / 2);
  }
  function updateAscend(run, dt) {
    const r = run.robot, w = run.world, A = run._asc, p = run.path;
    A.t += dt;
    const target = A.t >= A.T ? A.L : A.L * ascEase(A.t / A.T);
    let step = target - A.done;
    r.ascV = step / dt;
    if (A.L > 0) r.battery -= A.cost * (step / A.L);
    A.done = target;
    while (p.length) {
      const n = p[p.length - 1], dx = n.x - r.x, dy = n.y - r.y, d = Math.hypot(dx, dy);
      if (Math.abs(dx) > 0.01) r.dir = dx < 0 ? -1 : 1;
      if (d > step + 1e-6) { r.x += dx / d * step; r.y += dy / d * step; break; }
      step = Math.max(0, step - d); r.x = n.x; r.y = n.y;
      if (isSolid(getTile(w, n.x, n.y))) setTile(w, n.x, n.y, T.AIR); // una roca caída no corta el regreso
      p.pop();
    }
    r.tx = Math.round(r.x); r.ty = Math.max(START.ty, Math.round(r.y));
    if (A.t >= A.T || !p.length) { r.x = r.tx = START.tx; r.y = r.ty = START.ty; r.battery = Math.max(0, r.battery); finish(run, 'return'); return; }
    if (r.battery <= 0) { r.battery = 0; kill(run, 'battery'); }
  }

  // ---- Campamentos, imán y ambiente de cada capa ----
  function updateExtras(run, dt) {
    const r = run.robot, w = run.world, fx = run.fx;
    for (const c of D.CAMPS) {
      if (run._camps[c.i] || r.ty < c.row - 3 || r.ty >= c.row) continue;
      run._camps[c.i] = true;
      const S = G.state; S.camps = S.camps || [];
      const first = S.camps.indexOf(c.i) < 0;
      if (first) S.camps.push(c.i);
      S.campTrips = S.campTrips || {}; S.campTrips[c.i] = D.CAMP_TRIPS;
      r.battery = Math.min(r.maxBattery, r.battery + r.maxBattery * D.CAMP_CHARGE); r.hp = Math.min(r.maxHp, r.hp + 1);
      run._flags.low = run._flags.danger = false;
      emit('camp', { idx: c.i, name: c.name, first });
    }
    const wet = getTile(w, r.tx, r.ty) === T.WATER;
    if (wet !== run._wet) { run._wet = wet; emit('splash', { x: r.tx, y: r.ty, enter: wet }); }
    if (w.lost && !run._lostNear && !run.lostBot && Math.hypot(w.lost.x - r.tx, w.lost.y - r.ty) < 13 && getTile(w, w.lost.x, w.lost.y) === T.LOSTBOT) {
      run._lostNear = true; emit('lostbot:near', { tx: w.lost.x, ty: w.lost.y, dx: w.lost.x - r.tx, dy: w.lost.y - r.ty });
    }
    if ((run._topoT -= dt) <= 0) { run._topoT = 28 + Math.random() * 25; spawnTopo(run); }
    for (const k in fx) if (fx[k] > 0) fx[k] = Math.max(0, fx[k] - dt);
    if (fx.magnet > 0 && (run._magT -= dt) <= 0) {
      run._magT = 0.12;
      const R = Math.ceil(K.MAGNET_R); let best = null, bd = K.MAGNET_R;
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const d = Math.sqrt(dx * dx + dy * dy); if (d >= bd) continue;
        const def = tdef(getTile(w, r.tx + dx, r.ty + dy));
        if (!def.ore || def.ore === 'relic' || def.ore === 'heart' || def.tier > run.drillTier) continue;
        if (run.cargo.weight + D.ORES[def.ore].weight > run.cargo.capacity) continue;
        bd = d; best = { x: r.tx + dx, y: r.ty + dy, ore: def.ore };
      }
      if (best) { setTile(w, best.x, best.y, T.AIR); addOre(run, best.ore, best.x, best.y); emit('magnet:pull', { tx: best.x, ty: best.y, ore: best.ore }); }
    }
    const k = run.biome === 'vacio' ? 0.7 : run.biome === 'hongos' ? 1.25 : 1;
    run.lightRadius += (run._baseLight * k - run.lightRadius) * Math.min(1, dt * 1.5);
    if (run.biome === 'vacio' && (run._ghostT -= dt) <= 0) {
      run._ghostT = 13 + Math.random() * 8;
      if (countType(w, 'ghost') < 2) {
        const a = Math.random() * Math.PI * 2;
        w.entities.push({ type: 'ghost', x: clamp(r.x + Math.cos(a) * 8, 1, w.cols - 2), y: r.y + Math.sin(a) * 6, vx: 0, vy: 0, dir: 1, t: 0 });
        emit('ghost', {});
      }
    }
  }

  // ---- Peligros y entidades ----
  function updateRocks(run, dt) {
    const w = run.world, r = run.robot;
    run._rockT -= dt;
    if (run._rockT <= 0) {
      run._rockT = K.ROCK_SCAN;
      const y0 = Math.max(0, r.ty - 14), y1 = Math.min(w.rowsGenerated - 2, r.ty + 14);
      for (let y = y0; y <= y1; y++) {
        const row = w.rows[y];
        for (let x = 1; x < w.cols - 1; x++) {
          if (row[x] !== T.LOOSEROCK) continue;
          const key = x + ',' + y;
          if (!w.shaking[key] && !isSolid(w.rows[y + 1][x])) w.shaking[key] = { tx: x, ty: y, t: 0 };
        }
      }
    }
    for (const key in w.shaking) {
      const s = w.shaking[key];
      if (getTile(w, s.tx, s.ty) !== T.LOOSEROCK || isSolid(getTile(w, s.tx, s.ty + 1))) { delete w.shaking[key]; continue; }
      s.t += dt;
      if (s.t >= K.ROCK_SHAKE) {
        delete w.shaking[key];
        setTile(w, s.tx, s.ty, T.AIR);
        w.entities.push({ type: 'rock', x: s.tx, y: s.ty, vx: 0, vy: 0, dir: 1, t: 0 });
        emit('rock:fall', { x: s.tx, y: s.ty });
      }
    }
  }

  // ---- Temblor: avisa, sacude y suelta rocas del techo cerca del robot ----
  function plainRock(id) { const d = tdef(id); return d.solid && !d.ore && !d.hazard && !d.pickup && id !== T.LOSTBOT && id !== T.BEDROCK; }
  function updateQuake(run, dt) {
    const w = run.world, r = run.robot;
    if (run.quake <= 0) {
      if (run.depthM < K.QUAKE_FROM_M || campZone(r.ty)) return;
      if ((run._quakeT -= dt) > 0) return;
      run._quakeT = 26 + Math.random() * 18;
      run.quake = K.QUAKE_WARN + K.QUAKE_TIME; run._quakeStep = 0;
      emit('quake', { warn: true });
      return;
    }
    const was = run.quake; run.quake = Math.max(0, run.quake - dt);
    if (run.quake > K.QUAKE_TIME) return;
    if (was > K.QUAKE_TIME) emit('quake', {});
    if ((run._quakeStep -= dt) > 0) return;
    run._quakeStep = K.QUAKE_EVERY;
    for (let k = 0; k < 6; k++) { // busca un techo: roca normal con aire debajo
      const x = clamp(r.tx + Math.round((Math.random() + Math.random() - 1) * 7), 1, w.cols - 2);
      let y = r.ty - 1 + Math.round(Math.random() * 3);
      if (isSolid(getTile(w, x, y))) continue;
      for (let n = 0; n < 7 && y > 1 && !isSolid(getTile(w, x, y - 1)); n++) y--;
      if (y < 2 || campZone(y - 1) || !plainRock(getTile(w, x, y - 1))) continue;
      setTile(w, x, y - 1, T.LOOSEROCK);
      break;
    }
  }

  // ---- Bolas de fuego: la lava burbujea un momento y escupe hacia el robot ----
  function updateSpit(run, dt) {
    const w = run.world, r = run.robot;
    if (run.biome !== 'magma' && run.biome !== 'nucleo') return;
    if ((run._spitT -= dt) > 0) return;
    run._spitT = 0.5;
    if (campZone(r.ty) || countType(w, 'spit') >= K.MAX_SPITS) return;
    const c = [];
    for (let y = Math.max(1, r.ty - 5); y <= r.ty + 7; y++) for (let x = Math.max(1, r.tx - 7); x <= Math.min(w.cols - 2, r.tx + 7); x++) {
      if (getTile(w, x, y) === T.LAVA && getTile(w, x, y - 1) === T.AIR && Math.abs(x - r.tx) > 1) c.push(x, y);
    }
    if (!c.length) return;
    const i = Math.floor(Math.random() * c.length / 2) * 2;
    run._spitT = 1.8 + Math.random() * 1.8;
    w.entities.push({ type: 'spit', x: c[i], y: c[i + 1] - 0.4, vx: 0, vy: 0, dir: 1, t: 0, fly: false });
    emit('spit:warn', { x: c[i], y: c[i + 1] });
  }
  function updateSpitBall(run, e, dt) { // devuelve true si hay que quitarla
    const w = run.world, r = run.robot;
    if (!e.fly) {
      if (e.t < K.SPIT_WARN) return getTile(w, e.x, Math.round(e.y + 0.4)) !== T.LAVA;
      const T_ = 0.95; // tiempo de vuelo hasta donde está el robot al disparar
      e.fly = true; e.vx = clamp((r.x - e.x) / T_, -8, 8); e.vy = clamp((r.y - e.y) / T_ - 0.5 * 15 * T_, -14, -4);
      emit('spit', { x: e.x, y: e.y });
      return false;
    }
    e.vy += 15 * dt; e.x += e.vx * dt; e.y += e.vy * dt;
    if (!run.ascending && r.state !== 'dead' && Math.hypot(e.x - r.x, e.y - r.y) < 0.62) { hurt(run, 1, 'fire'); return true; }
    if (isSolid(getTile(w, Math.round(e.x), Math.round(e.y))) || (e.t > 1.2 && getTile(w, Math.round(e.x), Math.round(e.y)) === T.LAVA) || e.t > 5) { emit('spit:hit', { x: e.x, y: e.y }); return true; }
    return false;
  }

  // ---- Guardián de piedra: despierta al llevarte la reliquia y te sigue por los túneles ----
  function guardOpen(w, x, y) {
    if (x < 1 || x > w.cols - 2 || y < 1 || campZone(y)) return false;
    const id = getTile(w, x, y); return id === T.AIR || id === T.WATER;
  }
  function guardStep(w, e, r) { // siguiente casilla del camino más corto hasta el robot
    const X0 = 1, W = w.cols, y0 = Math.min(e.ty, r.ty) - 10, H = Math.abs(e.ty - r.ty) + 21, key = (x, y) => (y - y0) * W + x - X0;
    if (H > 60) return null;
    const from = new Int16Array(W * H).fill(-1), q = [r.tx, r.ty], goal = key(e.tx, e.ty);
    from[key(r.tx, r.ty)] = 0;
    for (let i = 0; i < q.length; i += 2) {
      const x = q[i], y = q[i + 1];
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (ny < y0 || ny >= y0 + H || nx < 1 || nx > w.cols - 2 || from[key(nx, ny)] >= 0) continue;
        if (key(nx, ny) === goal) return { x, y };
        if (!guardOpen(w, nx, ny)) continue;
        from[key(nx, ny)] = 1; q.push(nx, ny);
      }
    }
    return null;
  }
  function updateGuard(run, e, dt) { // devuelve true si se convierte en polvo
    const w = run.world, r = run.robot, d = Math.hypot(r.x - e.x, r.y - e.y);
    if (e.mode === 'sleep') {
      if (getTile(w, e.home.x, e.home.y) !== T.RELIC) { e.mode = 'wake'; e.t = 0; if (d < 14) emit('guard:wake', { x: e.x, y: e.y }); }
      return false;
    }
    if (e.mode === 'wake') { if (e.t >= K.GUARD_WAKE) e.mode = 'hunt'; return false; }
    if (run.ascending) return false;
    e.life += dt;
    if (e.life > K.GUARD_LIFE || e.bites >= K.GUARD_BITES) { emit('guard:gone', { x: e.x, y: e.y }); return true; }
    if ((e.rest -= dt) > 0) return false;
    if (d < 0.85 && r.state !== 'dead' && r.invuln <= 0) { hurt(run, 1, 'guard'); e.bites++; e.rest = K.GUARD_REST; return false; }
    if (!e.moving) {
      const n = guardStep(w, e, r);
      if (!n) { e.rest = 0.3; return false; }
      if (n.x !== e.tx) e.dir = n.x > e.tx ? 1 : -1;
      e.tx = n.x; e.ty = n.y; e.moving = true;
    }
    const dx = e.tx - e.x, dy = e.ty - e.y, m = Math.hypot(dx, dy), st = K.GUARD_SPEED * dt;
    if (m <= st) { e.x = e.tx; e.y = e.ty; e.moving = false; } else { e.x += dx / m * st; e.y += dy / m * st; }
    return false;
  }

  function updateLava(run, dt) {
    const w = run.world, r = run.robot;
    run._lavaT -= dt;
    if (run._lavaT > 0) return;
    run._lavaT = K.LAVA_TICK;
    const lo = Math.max(0, r.ty - K.SIM_ROWS), hi = Math.min(w.rowsGenerated - 2, r.ty + K.SIM_ROWS);
    const acts = [];
    for (let y = hi; y >= lo; y--) {
      const row = w.rows[y];
      for (let x = 1; x < w.cols - 1; x++) {
        if (row[x] !== T.LAVA) continue;
        const lv = w.lv[y][x] || 1;
        const b = w.rows[y + 1][x];
        if (b === T.AIR) acts.push(x, y, x, y + 1, lv, 1);
        else if (lv > 1) {
          const s = Math.random() < 0.5 ? -1 : 1;
          if (row[x + s] === T.AIR) acts.push(x, y, x + s, y, lv - 1, 0);
          else if (row[x - s] === T.AIR) acts.push(x, y, x - s, y, lv - 1, 0);
        }
        // chispas decorativas cerca del robot
        if (y > 0 && Math.abs(y - r.ty) < 10 && w.rows[y - 1][x] === T.AIR && Math.random() < 0.04 && countType(w, 'spark') < K.MAX_SPARKS) {
          w.entities.push({ type: 'spark', x: x + 0.2 + Math.random() * 0.6, y: y - 0.1, vx: (Math.random() - 0.5) * 1.5, vy: -2 - Math.random() * 2, dir: 1, t: 0, life: 0.7 + Math.random() * 0.5 });
        }
      }
    }
    for (let i = 0; i < acts.length; i += 6) {
      const sx = acts[i], sy = acts[i + 1], dx = acts[i + 2], dy = acts[i + 3], lv = acts[i + 4], isMove = acts[i + 5];
      if (w.rows[dy][dx] !== T.AIR) continue;
      if (isMove && w.rows[sy][sx] !== T.LAVA) continue;
      // la lava se vuelve roca al llegar a un campamento o a una capa fría
      if (campZone(dy) || NO_LAVA[D.biomeAt(dy * MPT).key]) { if (sx !== r.tx || sy !== r.ty) setTile(w, sx, sy, T.BASALT); continue; }
      setTile(w, dx, dy, T.LAVA, lv);
      if (isMove) setTile(w, sx, sy, T.AIR);
    }
  }

  // Aire: solo se gasta con agua también encima; con una sola capa el robot respira.
  function updateAir(run, dt) {
    const r = run.robot, w = run.world;
    const under = !run.ascending && waterAt(w, r.tx, r.ty) >= 6 && waterAt(w, r.tx, r.ty - 1) >= 2;
    if (under !== run.under) { run.under = under; if (under) emit('air:under', {}); }
    if (!under) { run._drownT = 0; run.air = Math.min(K.AIR_BUBBLES, run.air + K.AIR_REFILL * dt); return; }
    const was = Math.ceil(run.air);
    run.air = Math.max(0, run.air - dt / K.AIR_SEC);
    if (Math.ceil(run.air) < was) emit('air:pop', { left: Math.ceil(run.air), x: r.tx, y: r.ty });
    if (run.air <= 0 && (run._drownT -= dt) <= 0) { run._drownT = K.DROWN_EVERY; hurt(run, 1, 'drown'); }
  }

  // Agua: cada bloque guarda de 1 a 8 unidades que se MUEVEN (caen, se reparten a los lados), nunca se crean.
  // Una pared de agua rota es exactamente un bloque (8). Solo se pierde al enfriar lava o al llegar a un campamento.
  function updateWater(run, dt) {
    const w = run.world, r = run.robot, FULL = K.WATER_FULL;
    if ((run._waterT -= dt) > 0) return;
    run._waterT = K.WATER_TICK;
    const put = (x, y, n) => setTile(w, x, y, n > 0 ? T.WATER : T.AIR, n);
    const open = id => id === T.AIR || id === T.WATER;
    const lo = Math.max(0, r.ty - K.SIM_ROWS), hi = Math.min(w.rowsGenerated - 2, r.ty + K.SIM_ROWS);
    for (let y = hi; y >= lo; y--) {
      const row = w.rows[y], lvr = w.lv[y], under = w.rows[y + 1], flip = Math.random() < 0.5, camp = campZone(y);
      for (let i = 1; i < w.cols - 1; i++) {
        const x = flip ? w.cols - 1 - i : i;
        if (row[x] !== T.WATER) continue;
        let lv = lvr[x];
        for (const [ax, ay] of [[x, y + 1], [x - 1, y], [x + 1, y], [x, y - 1]]) {
          if (lv <= 0 || ay < 0 || w.rows[ay][ax] !== T.LAVA) continue;
          setTile(w, ax, ay, ax === r.tx && ay === r.ty ? T.AIR : T.BASALT); lv--;
          if (Math.abs(ay - r.ty) < 10) emit('steam', { tx: ax, ty: ay });
        }
        if (lv > 0 && open(under[x])) { // primero cae y llena lo de abajo
          const bl = waterAt(w, x, y + 1), mv = Math.min(lv, FULL - bl);
          if (mv > 0) { if (!campZone(y + 1)) put(x, y + 1, bl + mv); lv -= mv; }
        }
        if (lv > 0 && !camp) { // luego se reparte: 8 con sitio a los dos lados queda en 6 y da 1 a cada uno
          const s = Math.random() < 0.5 ? -1 : 1;
          for (const d of [s, -s]) {
            if (lv <= 0 || !open(row[x + d])) continue;
            const nl = waterAt(w, x + d, y);
            if ((lv - nl >= 2 && (nl > 0 || lv >= K.WATER_SPREAD)) || (nl === 0 && open(under[x + d]))) { const mv = Math.max(1, Math.floor((lv - nl) / 4)); put(x + d, y, nl + mv); lv -= mv; continue; }
            if (lv - nl !== 1 || nl === 0) continue; // casi parejo: busca más allá un hueco, para que la superficie quede plana
            for (let k = 2; k <= K.WATER_REACH; k++) {
              const X = x + d * k; if (!open(row[X])) break;
              const n = waterAt(w, X, y);
              if (n <= lv - 2 && (n > 0 || lv >= K.WATER_SPREAD)) { put(X, y, n + 1); lv--; break; }
              if (n === 0) break;
            }
          }
        }
        put(x, y, lv);
      }
    }
  }

  // Vainas de esporas: se hinchan si te quedas cerca y revientan.
  function updatePuffs(run, dt) {
    if (run.biome !== 'hongos') return;
    const w = run.world, r = run.robot;
    for (let y = r.ty - 1; y <= r.ty + 1; y++) for (let x = r.tx - 1; x <= r.tx + 1; x++) {
      if (y < 0 || getTile(w, x, y) !== T.PUFF || w.swell[x + ',' + y]) continue;
      w.swell[x + ',' + y] = { tx: x, ty: y, t: 0 }; emit('puff', { tx: x, ty: y });
    }
    for (const key in w.swell) {
      const s = w.swell[key];
      if (getTile(w, s.tx, s.ty) !== T.PUFF) { delete w.swell[key]; continue; }
      const near = Math.hypot(r.x - s.tx, r.y - s.ty) < 1.8;
      s.t += near ? dt : -dt * 0.6;
      if (s.t <= 0) delete w.swell[key];
      else if (s.t >= K.PUFF_SWELL) { setTile(w, s.tx, s.ty, T.AIR); burstPuff(run, s.tx, s.ty); }
    }
  }

  // ---- Topo ladrón ----
  function stealable(run) {
    const out = [], it = run.cargo.items;
    for (const k in it) if (it[k] > 0 && k !== 'relic' && k !== 'heart') out.push(k);
    return out.sort((a, b) => D.ORES[b].value - D.ORES[a].value);
  }
  function spawnTopo(run) {
    const w = run.world, r = run.robot;
    if (run.depthM < K.TOPO_FROM_M || campZone(r.ty) || countType(w, 'topo') || run.cargo.weight < 3 || !stealable(run).length) return;
    const s = r.tx < w.cols / 2 ? 1 : -1;
    w.entities.push({ type: 'topo', x: clamp(r.tx + s * 7, 1, w.cols - 2), y: r.ty + 2, tx: 0, ty: 0, dir: -s, t: 0, mode: 'coming', ore: null, rest: 0, run: 0, moving: false });
    emit('topo', {});
  }
  function topoCan(run, x, y) {
    const w = run.world;
    if (x < 1 || x > w.cols - 2 || y < 1 || campZone(y)) return false;
    const id = getTile(w, x, y), d = tdef(id);
    if (id === T.AIR || id === T.WATER) return true;
    return d.solid && !d.ore && !d.hazard && !d.pickup && id !== T.LOSTBOT && id !== T.BEDROCK && id !== T.BRICK && d.tier <= run.drillTier;
  }
  function updateTopo(run, e, dt) { // devuelve true si hay que quitarlo
    const w = run.world, r = run.robot, dx = r.x - e.x, dy = r.y - e.y, d = Math.hypot(dx, dy) || 1, c = run.cargo;
    if (run.ascending || r.state === 'dead') return e.mode === 'coming' || run.ascending;
    if (e.mode === 'coming') { // llega bajo tierra, atravesando la roca
      if (e.t > 9) return true;
      e.x += dx / d * K.TOPO_COMING * dt; e.y += dy / d * K.TOPO_COMING * dt; e.dir = dx < 0 ? -1 : 1;
      if (d > 0.7) return false;
      const key = stealable(run)[0]; if (!key) return true;
      const o = D.ORES[key];
      if (--c.items[key] <= 0) delete c.items[key];
      c.weight = Math.max(0, c.weight - o.weight); c.value = Math.max(0, c.value - o.value); run.stats.ores = Math.max(0, run.stats.ores - 1);
      e.mode = 'flee'; e.ore = key; e.t = 0; e.x = e.tx = r.tx; e.y = e.ty = r.ty; e.dir = r.tx < w.cols / 2 ? 1 : -1; e.grace = 1.5;
      emit('topo:steal', { ore: key, x: e.x, y: e.y });
      return false;
    }
    e.grace -= dt;
    if (e.grace <= 0 && d < 0.8) {
      const o = D.ORES[e.ore], prize = Math.round(o.value * 0.5 + 15 + run.depthM * 0.4);
      c.items[e.ore] = (c.items[e.ore] || 0) + 1; c.weight += o.weight; c.value += o.value + prize; c.money += prize; run.stats.ores++;
      emit('topo:caught', { ore: e.ore, prize, x: e.x, y: e.y });
      return true;
    }
    if (e.t > K.TOPO_LIFE) { emit('topo:gone', { ore: e.ore, x: e.x, y: e.y }); return true; }
    if (e.moving) {
      const mx = e.tx - e.x, my = e.ty - e.y, md = Math.hypot(mx, my), st = K.TOPO_FLEE * dt;
      if (md <= st) { e.x = e.tx; e.y = e.ty; e.moving = false; if (++e.run >= 6) { e.run = 0; e.rest = 0.7; } }
      else { e.x += mx / md * st; e.y += my / md * st; }
      return false;
    }
    if ((e.rest -= dt) > 0) return false; // se para a tomar aire: es el momento de atraparlo
    let nx = e.tx + e.dir, ny = e.ty;
    if (!isSolid(getTile(w, e.tx, e.ty + 1)) && topoCan(run, e.tx, e.ty + 1)) { nx = e.tx; ny = e.ty + 1; }
    else if (!topoCan(run, nx, ny)) {
      if (topoCan(run, e.tx, e.ty + 1)) { nx = e.tx; ny = e.ty + 1; }
      else { e.dir = -e.dir; e.rest = 0.15; return false; }
    }
    if (isSolid(getTile(w, nx, ny))) { emit('topo:dig', { tx: nx, ty: ny, tile: getTile(w, nx, ny) }); setTile(w, nx, ny, T.AIR); }
    e.tx = nx; e.ty = ny; e.moving = true;
    return false;
  }

  function batFree(w, x, y) { return getTile(w, Math.round(x), Math.round(y)) === T.AIR && Math.round(y) >= 0; }
  function updateBat(run, e, dt) {
    const w = run.world, r = run.robot, dx = r.x - e.x, dy = r.y - e.y, d = Math.hypot(dx, dy) || 1;
    if (e.awake <= 0) {
      e.rest = Math.max(0, (e.rest || 0) - dt);
      if (d < 5.5 && !e.rest && r.state !== 'dead') { e.awake = 6; emit('bat', { x: e.x, y: e.y }); }
      return;
    }
    e.awake -= dt; e.flee = Math.max(0, e.flee - dt);
    if (e.awake <= 0) { e.rest = 4; e.vx = e.vy = 0; return; }
    const s = e.flee > 0 ? -1 : 1, k = Math.min(1, dt * 4);
    e.vx += (dx / d * s * K.BAT_SPEED - e.vx) * k;
    e.vy += (dy / d * s * K.BAT_SPEED + Math.sin(e.t * 7) * 1.5 - e.vy) * k;
    if (batFree(w, e.x + e.vx * dt, e.y)) e.x += e.vx * dt; else e.vx *= -0.6;
    if (batFree(w, e.x, e.y + e.vy * dt)) e.y += e.vy * dt; else e.vy *= -0.6;
    e.dir = e.vx < 0 ? -1 : 1;
    if (e.flee <= 0 && d < 0.75 && r.state !== 'dead') { hurt(run, 1, 'bat'); e.flee = 1.6; }
  }

  function wormPassable(w, x, y) { return y >= 0 && getTile(w, x, y) === T.AIR; }

  function updateEntities(run, dt) {
    const w = run.world, r = run.robot, ents = w.entities;
    for (let i = ents.length - 1; i >= 0; i--) {
      const e = ents[i];
      if (Math.abs(e.y - r.y) > K.KEEP_ENT) { ents.splice(i, 1); continue; }
      e.t += dt;
      if (e.type === 'rock') {
        e.vy = Math.min(K.ROCK_MAXV, e.vy + K.ROCK_GRAV * dt);
        const ny = e.y + e.vy * dt;
        if (r.state !== 'dead' && !run.ascending && Math.abs(e.x - r.x) < 0.7 && ny + 1 > r.y + 0.2 && ny < r.y + 1) {
          hurt(run, 1, 'rock');
          emit('rock:land', { x: e.x, y: e.y });
          ents.splice(i, 1); continue;
        }
        const cellBelow = Math.floor(ny) + 1;
        if (isSolid(getTile(w, e.x, cellBelow))) {
          const ly = cellBelow - 1;
          if (!isSolid(getTile(w, e.x, ly)) && getTile(w, e.x, ly) !== T.LAVA) setTile(w, e.x, ly, T.LOOSEROCK);
          emit('rock:land', { x: e.x, y: ly });
          ents.splice(i, 1); continue;
        }
        e.y = ny;
      } else if (e.type === 'worm') {
        if (Math.abs(e.y - r.y) > 30) continue;
        if (e.moving) {
          const dx = e.tx - e.x, dy = e.ty - e.y, dist = Math.sqrt(dx * dx + dy * dy), step = K.WORM_SPEED * dt;
          if (dist <= step) { e.x = e.tx; e.y = e.ty; e.moving = false; }
          else { e.x += (dx / dist) * step; e.y += (dy / dist) * step; }
        } else if ((e.wait -= dt) <= 0) {
          let nx = e.tx + e.dir, ny = e.ty;
          if (!wormPassable(w, nx, ny)) {
            const vs = Math.random() < 0.5 ? [-1, 1] : [1, -1];
            if (wormPassable(w, e.tx, e.ty + vs[0])) { nx = e.tx; ny = e.ty + vs[0]; }
            else if (wormPassable(w, e.tx, e.ty + vs[1])) { nx = e.tx; ny = e.ty + vs[1]; }
            else { e.dir = -e.dir; nx = e.tx + e.dir; if (!wormPassable(w, nx, ny)) { nx = e.tx; e.wait = 0.5; } }
          }
          if (nx !== e.tx || ny !== e.ty) {
            e.vx = nx - e.tx; e.vy = ny - e.ty;
            e.trail.unshift({ x: e.tx, y: e.ty }); e.trail.length = 3;
            e.tx = nx; e.ty = ny; e.moving = true;
          }
        }
        if (r.state !== 'dead' && Math.abs(e.x - r.x) < 0.75 && Math.abs(e.y - r.y) < 0.75) hurt(run, 1, 'worm');
      } else if (e.type === 'bat') {
        if (!run.ascending) updateBat(run, e, dt);
      } else if (e.type === 'topo') {
        if (updateTopo(run, e, dt)) ents.splice(i, 1);
      } else if (e.type === 'guard') {
        if (updateGuard(run, e, dt)) ents.splice(i, 1);
      } else if (e.type === 'spit') {
        if (updateSpitBall(run, e, dt)) ents.splice(i, 1);
      } else if (e.type === 'ghost') {
        const dx = r.x - e.x, dy = r.y - e.y, d = Math.hypot(dx, dy) || 1, sp = K.GHOST_SPEED * Math.min(1, e.t) * dt;
        e.x += dx / d * sp; e.y += dy / d * sp; e.dir = dx < 0 ? -1 : 1;
        if (e.t > K.GHOST_LIFE || run.ascending || run.biome !== 'vacio') { ents.splice(i, 1); continue; }
        if (d < 0.7 && r.state !== 'dead') { hurt(run, 1, 'ghost'); ents.splice(i, 1); }
      } else if (e.type === 'spark') {
        e.vy += 6 * dt; e.x += e.vx * dt; e.y += e.vy * dt;
        if (e.t > (e.life || 1)) ents.splice(i, 1);
      }
    }
  }

  function updateExplosions(run, dt) {
    const w = run.world;
    if (!w.explosions.length) return;
    const due = [];
    w.explosions = w.explosions.filter(x => { x.t -= dt; if (x.t <= 0) { due.push(x); return false; } return true; });
    for (const x of due) explode(run, x.tx, x.ty);
  }

  function updateLavaContact(run, dt) {
    const r = run.robot, w = run.world;
    r.lavaT -= dt;
    const tx = Math.round(r.x), ty = Math.round(r.y);
    if (getTile(w, tx, ty) === T.LAVA || getTile(w, tx, ty + 1) === T.LAVA) {
      if (r.lavaT <= 0) { r.lavaT = K.LAVA_DMG_EVERY; hurt(run, 1, 'lava'); }
    }
  }

  function updateDepth(run) {
    const r = run.robot;
    run.depthM = Math.max(0, Math.round(r.y)) * MPT;
    if (run.depthM > run.maxDepthM) {
      run.maxDepthM = run.depthM;
      const ms = Math.floor(run.maxDepthM / 50);
      while (run._milestone < ms) { run._milestone++; emit('depth:milestone', { depthM: run._milestone * 50 }); }
      if (run.maxDepthM > run.startBestDepth) {
        run.recordBroken = true;
        if (!run._flags.record && run.startBestDepth > 0) { run._flags.record = true; emit('depth:record', { depthM: run.maxDepthM, previous: run.startBestDepth }); }
      }
    }
    const b = D.biomeAt(run.depthM);
    if (b.key !== run.biome) { run.biome = b.key; emit('biome', { biome: b.key, name: b.name }); }
    const p = campZone(r.ty) ? 0 : D.pressureAt(run.depthM, run.suit);
    if (p !== run.pressure) { const up = p > run.pressure; run.pressure = p; if (up && !run.ascending) emit('pressure', { level: p }); }
    run.returnCost = Math.max(0, r.ty) * D.BATTERY.returnCostPerTile * run.returnFactor;
  }

  function updateBatteryFlags(run) {
    const r = run.robot, f = run._flags;
    if (!f.low && r.battery < r.maxBattery * D.BATTERY.lowFraction) { f.low = true; emit('battery:low', {}); }
    else if (f.low && r.battery > r.maxBattery * (D.BATTERY.lowFraction + 0.07)) f.low = false;
    if (!f.danger && r.ty > 2 && r.battery < run.returnCost * 1.15) { f.danger = true; emit('battery:danger', {}); }
    else if (f.danger && r.battery > run.returnCost * 1.4 + 2) f.danger = false;
  }

  function step(run, dt) {
    const r = run.robot, w = run.world;
    run.time += dt;
    ensureRows(w, Math.max(0, r.ty) + K.GEN_AHEAD);
    r.invuln = Math.max(0, r.invuln - dt);
    run._fullT -= dt; run._blockT -= dt;

    if (r.state === 'dead') {
      r.deadT -= dt;
      updateEntities(run, dt);
      if (r.deadT <= 0) finish(run, run._pendingReason || 'battery');
      return;
    }

    if (!run.ascending && G.tapped && G.tapped.ascend && G.tapped.ascend()) {
      beginAscend(run);
      emit('ascend:start', {});
    }

    if (run.ascending) updateAscend(run, dt);
    else {
      const b0 = r.battery;
      updateRobot(run, dt);
      if (run.fx.boost <= 0) r.battery -= D.BATTERY.idleDrainPerSec * (run.biome === 'hielo' ? 2.5 : 1) * dt;
      if (r.battery < b0) r.battery -= (b0 - r.battery) * run.pressure * D.PRESSURE_DRAIN;
      trackPath(run, r.tx, r.ty);
      if (r.state !== 'dead') updateExtras(run, dt);
      if (r.state !== 'dead') updateLavaContact(run, dt);
      if (r.state !== 'dead') updatePuffs(run, dt);
    }
    if (run.ended) return;

    if (!run.ascending && r.state !== 'dead') { updateQuake(run, dt); updateSpit(run, dt); }
    updateRocks(run, dt);
    updateLava(run, dt);
    updateWater(run, dt);
    if (r.state !== 'dead') updateAir(run, dt);
    updateExplosions(run, dt);
    updateEntities(run, dt);

    if (!run.ascending && r.state !== 'dead' && r.battery <= 0) { r.battery = 0; kill(run, 'battery'); }
    r.battery = Math.max(0, r.battery);
    updateDepth(run);
    if (!run.ascending) updateBatteryFlags(run);
  }

  function update(dt) {
    const run = G.run;
    if (!run || run.ended) return;
    dt = Math.min(dt || 0, 0.25);
    while (dt > 1e-6 && !run.ended) {
      const s = Math.min(dt, K.STEP);
      step(run, s);
      dt -= s;
    }
  }

  G.Mine = { start, update, hurt: (amount, source) => G.run && hurt(G.run, amount, source) };
})();
