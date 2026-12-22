// data.js — datos compartidos y balance. Lo leen todos los módulos.
(function () {
  const G = (window.G = window.G || {});

  const D = {};
  D.TILE = 32;              // px de un bloque en el mundo (antes del zoom de cámara)
  D.COLS = 24;              // ancho de la mina en bloques (columnas 0 y 23 son roca madre)
  D.METERS_PER_TILE = 2;    // profundidad en metros = fila * 2
  D.SURFACE_ROW = 0;        // fila 0 = césped. Filas < 0 = cielo. El robot empieza en (12, -1)
  D.START = { tx: 12, ty: -1 };

  // ---- Batería y movimiento ----
  D.BATTERY = {
    idleDrainPerSec: 0.35,   // gasto pasivo
    digCostPerHardness: 0.9, // al terminar de cavar un bloque: hardness * esto
    moveCost: 0.08,          // por bloque caminado
    thrustCost: 1.6,         // por bloque subido con propulsor
    returnCostPerTile: 0.22, // coste de regreso = filaActual * esto * returnFactor
    lowFraction: 0.25,
  };
  D.MOVE_TIME = 0.11;        // seg para moverse un bloque
  D.FALL_TIME = 0.07;        // seg por bloque al caer
  D.THRUST_TIME = 0.16;
  D.BASE_DIG_TIME = 0.32;    // seg para cavar dureza 1 con taladro nivel 0 (tiempo = hardness*BASE/drillSpeed)
  D.ASCEND_SPEED = 28;       // bloques/seg al subir con el cable (animación de regreso)

  // ---- Tipos de bloque ----
  // tier = nivel de taladro mínimo para romperlo. solid: bloquea movimiento. ore: id de mineral.
  D.T = {
    AIR: 0, DIRT: 1, CLAY: 2, STONE: 3, HARDSTONE: 4, BASALT: 5, CRYSTALROCK: 6, BRICK: 7,
    MAGMAROCK: 8, BEDROCK: 9, LAVA: 10, GAS: 11, LOOSEROCK: 12, CHEST: 13, CELL: 14, GRASS: 15,
    ICE: 16, FUNGUS: 17, VOIDROCK: 18, COREROCK: 19,
    COAL: 20, COPPER: 21, IRON: 22, SILVER: 23, GOLD: 24, EMERALD: 25, RUBY: 26, DIAMOND: 27, RELIC: 28,
    OPAL: 29, SAPPHIRE: 30, SPORE: 31, DARK: 32, STAR: 33, HEART: 34,
    KIT: 40, MAGNET: 41, BOOST: 42,
    WATER: 43, AQUIFER: 44, PUFF: 45, MIMIC: 46, LOSTBOT: 47,
  };
  const T = D.T;
  D.TILES = {};
  function def(id, o) { D.TILES[id] = Object.assign({ id, solid: true, hardness: 1, tier: 0, ore: null }, o); }
  def(T.AIR,        { key: 'air', name: 'Aire', solid: false, hardness: 0 });
  def(T.GRASS,      { key: 'grass', name: 'Césped', hardness: 0.8, color: '#4caf50' });
  def(T.DIRT,       { key: 'dirt', name: 'Tierra', hardness: 1, color: '#7a4e2d' });
  def(T.CLAY,       { key: 'clay', name: 'Arcilla', hardness: 1.4, color: '#a0603a' });
  def(T.STONE,      { key: 'stone', name: 'Piedra', hardness: 2, color: '#6d6d75' });
  def(T.HARDSTONE,  { key: 'hardstone', name: 'Roca dura', hardness: 3, tier: 1, color: '#4f4f5c' });
  def(T.BASALT,     { key: 'basalt', name: 'Basalto', hardness: 4, tier: 2, color: '#2f3140' });
  def(T.CRYSTALROCK,{ key: 'crystalrock', name: 'Roca de cristal', hardness: 5, tier: 3, color: '#3b2f5c' });
  def(T.BRICK,      { key: 'brick', name: 'Ladrillo antiguo', hardness: 5, tier: 3, color: '#6b5a3a' });
  def(T.MAGMAROCK,  { key: 'magmarock', name: 'Roca de magma', hardness: 6, tier: 4, color: '#4a1f14' });
  def(T.BEDROCK,    { key: 'bedrock', name: 'Roca madre', hardness: 999, tier: 99, color: '#151518' });
  def(T.LAVA,       { key: 'lava', name: 'Lava', solid: false, hardness: 0, color: '#ff5a1f', hazard: 'lava' });
  def(T.GAS,        { key: 'gas', name: 'Bolsa de gas', hardness: 1.2, color: '#6f8f3a', hazard: 'gas' });
  def(T.LOOSEROCK,  { key: 'looserock', name: 'Roca suelta', hardness: 1.5, color: '#857a6e', hazard: 'fall' });
  def(T.CHEST,      { key: 'chest', name: 'Cofre', hardness: 1, color: '#c8902e', pickup: 'chest' });
  def(T.CELL,       { key: 'cell', name: 'Celda de energía', hardness: 0.6, color: '#3fe0ff', pickup: 'cell' });

  def(T.ICE,        { key: 'ice', name: 'Hielo eterno', hardness: 6.5, tier: 5, color: '#5f9fc4' });
  def(T.FUNGUS,     { key: 'fungus', name: 'Raíz fósil', hardness: 7, tier: 6, color: '#2f5a4a' });
  def(T.VOIDROCK,   { key: 'voidrock', name: 'Piedra del vacío', hardness: 7.5, tier: 7, color: '#2a2246' });
  def(T.COREROCK,   { key: 'corerock', name: 'Corteza del núcleo', hardness: 8, tier: 7, color: '#7a5a2a' });
  def(T.KIT,        { key: 'kit', name: 'Kit de reparación', hardness: 0.6, color: '#ff6a7a', pickup: 'kit' });
  def(T.MAGNET,     { key: 'magnet', name: 'Imán antiguo', hardness: 0.6, color: '#ff4a4a', pickup: 'magnet' });
  def(T.BOOST,      { key: 'boost', name: 'Turbo', hardness: 0.6, color: '#ffb43a', pickup: 'boost' });
  def(T.WATER,      { key: 'water', name: 'Agua', solid: false, hardness: 0, color: '#3aa0e0' });
  def(T.AQUIFER,    { key: 'aquifer', name: 'Pared húmeda', hardness: 1.2, color: '#4f8fb0', hazard: 'water' });
  def(T.PUFF,       { key: 'puff', name: 'Vaina de esporas', hardness: 0.6, color: '#c77dff', hazard: 'spore' });
  def(T.MIMIC,      { key: 'mimic', name: 'Cofre', hardness: 1, color: '#c8902e', hazard: 'mimic' });
  def(T.LOSTBOT,    { key: 'lostbot', name: 'Robot perdido', hardness: 0.6, color: '#7dff8a' });

  // ---- Minerales ----
  // minM = profundidad mínima (m), weight = peso en la mochila, value = precio base de venta
  D.ORES = {
    coal:    { tile: T.COAL,    name: 'Carbón',     value: 2,    weight: 1, minM: 0,   hardness: 1.3, tier: 0, color: '#2b2b2b', glow: null },
    copper:  { tile: T.COPPER,  name: 'Cobre',      value: 5,    weight: 1, minM: 12,  hardness: 1.8, tier: 0, color: '#d9793a', glow: '#ff9a55' },
    iron:    { tile: T.IRON,    name: 'Hierro',     value: 11,   weight: 2, minM: 40,  hardness: 2.4, tier: 0, color: '#b8a08e', glow: '#e6cbb5' },
    silver:  { tile: T.SILVER,  name: 'Plata',      value: 26,   weight: 2, minM: 90,  hardness: 2.8, tier: 1, color: '#d8e2ea', glow: '#ffffff' },
    gold:    { tile: T.GOLD,    name: 'Oro',        value: 60,   weight: 3, minM: 160, hardness: 3.2, tier: 1, color: '#ffd23f', glow: '#fff09a' },
    emerald: { tile: T.EMERALD, name: 'Esmeralda',  value: 150,  weight: 2, minM: 260, hardness: 4,   tier: 2, color: '#2ee68a', glow: '#8affc2' },
    ruby:    { tile: T.RUBY,    name: 'Rubí',       value: 360,  weight: 2, minM: 380, hardness: 4.6, tier: 3, color: '#ff2d55', glow: '#ff8aa0' },
    diamond: { tile: T.DIAMOND, name: 'Diamante',   value: 900,  weight: 3, minM: 470, hardness: 5.5, tier: 3, color: '#9ff3ff', glow: '#ffffff' },
    relic:   { tile: T.RELIC,   name: 'Reliquia',   value: 2500, weight: 4, minM: 500, hardness: 3,   tier: 3, color: '#e8c070', glow: '#fff2c0' },
    opal:    { tile: T.OPAL,    name: 'Ópalo de fuego',   value: 1400,  weight: 3, minM: 700,  hardness: 6,   tier: 4, color: '#ff7a3a', glow: '#ffd08a' },
    sapphire:{ tile: T.SAPPHIRE,name: 'Zafiro glacial',   value: 2200,  weight: 3, minM: 900,  hardness: 6.5, tier: 5, color: '#3a7aff', glow: '#a8ccff' },
    spore:   { tile: T.SPORE,   name: 'Espora luminosa',  value: 3500,  weight: 3, minM: 1150, hardness: 6.5, tier: 6, color: '#7dff5a', glow: '#dcffb0' },
    dark:    { tile: T.DARK,    name: 'Materia oscura',   value: 6000,  weight: 4, minM: 1400, hardness: 7.5, tier: 7, color: '#a03aff', glow: '#e0a8ff' },
    star:    { tile: T.STAR,    name: 'Esencia estelar',  value: 10000, weight: 4, minM: 1700, hardness: 8,   tier: 7, color: '#ffe66b', glow: '#ffffff' },
    heart:   { tile: T.HEART,   name: 'Corazón del Mundo', value: 50000, weight: 0, minM: 2000, hardness: 5,  tier: 7, color: '#ff4fa0', glow: '#ffffff' },
  };
  for (const [key, o] of Object.entries(D.ORES)) {
    def(o.tile, { key, name: o.name, hardness: o.hardness, tier: o.tier, ore: key, color: o.color, glow: o.glow });
  }

  // ---- Biomas por profundidad (metros) ----
  D.BIOMES = [
    { key: 'tierra',  name: 'Tierra Blanda',     fromM: 0,   base: [T.DIRT, T.CLAY],            bg: '#2a1a10', fog: '#120a05' },
    { key: 'roca',    name: 'Las Rocas',         fromM: 60,  base: [T.STONE, T.HARDSTONE],      bg: '#1c1c22', fog: '#09090c' },
    { key: 'cuevas',  name: 'Cuevas de Basalto', fromM: 180, base: [T.BASALT, T.HARDSTONE],     bg: '#12141f', fog: '#06070c' },
    { key: 'cristal', name: 'Jardín de Cristal', fromM: 320, base: [T.CRYSTALROCK, T.BASALT],   bg: '#170f2a', fog: '#080512' },
    { key: 'ruinas',  name: 'La Ciudad Perdida', fromM: 500, base: [T.BRICK, T.CRYSTALROCK],    bg: '#1f1a10', fog: '#0c0905' },
    { key: 'magma',   name: 'Corazón de Magma',  fromM: 700, base: [T.MAGMAROCK, T.BASALT],     bg: '#2a0c06', fog: '#120402' },
    { key: 'hielo',   name: 'Abismo Helado',     fromM: 900, base: [T.ICE],       bg: '#0f2436', fog: '#050d16', note: 'El frío gasta tu batería más rápido' },
    { key: 'hongos',  name: 'Bosque Luminoso',   fromM: 1150, base: [T.FUNGUS],   bg: '#0c2a20', fog: '#04110c', note: 'Aquí tu faro alumbra más lejos' },
    { key: 'vacio',   name: 'El Vacío',          fromM: 1400, base: [T.VOIDROCK], bg: '#120a24', fog: '#05020c', note: 'Algo atraviesa las paredes…' },
    { key: 'nucleo',  name: 'El Núcleo',         fromM: 1700, base: [T.COREROCK], bg: '#3a2608', fog: '#160c02', note: 'A 2000 m late el Corazón del Mundo' },
  ];
  D.biomeAt = function (meters) {
    let b = D.BIOMES[0];
    for (const x of D.BIOMES) if (meters >= x.fromM) b = x;
    return b;
  };

  // ---- Campamentos: una galería segura justo antes de cada capa (desde las Cuevas) ----
  D.CAMPS = D.BIOMES.map((b, i) => ({ i, m: b.fromM, row: b.fromM / D.METERS_PER_TILE, name: b.name })).filter(c => c.i >= 2);
  D.HEART_ROW = 2000 / D.METERS_PER_TILE - 1;

  // ---- Diseño del robot: nada se compra, se desbloquea jugando ----
  // colores: [luz, base, sombra]
  const depth = m => ({ ok: s => s.bestDepth >= m, how: `Llega a ${m} m` });
  const rescue = n => ({ ok: s => ((s.stats && s.stats.lostBots) || 0) >= n, how: n === 1 ? 'Rescata un robot perdido' : `Rescata ${n} robots perdidos` });
  D.LOOK = {
    color: { name: 'Color', items: {
      amarillo: { name: 'Amarillo', c: ['#ffd66b', '#e9a92a', '#b3731a'] },
      rojo:     { name: 'Rojo', c: ['#ff8a7a', '#d93a34', '#8f1c20'] },
      azul:     { name: 'Azul', c: ['#8ac4ff', '#3a7ad9', '#1f4690'] },
      verde:    { name: 'Verde', c: ['#a8e88a', '#4fa53c', '#2c6a26'] },
      rosa:     { name: 'Rosa', c: ['#ffc0de', '#ee6aa8', '#a83a72'] },
      blanco:   { name: 'Blanco', c: ['#ffffff', '#d5dae2', '#939cab'] },
      grafito:  { name: 'Grafito', c: ['#6b7280', '#3a3f4a', '#1f232b'] },
      oro:      Object.assign({ name: 'Oro', c: ['#fff6b8', '#f5c62e', '#b07a0a'] }, depth(500)),
      magma:    Object.assign({ name: 'Magma', c: ['#ffc23a', '#d9380e', '#4a1008'] }, depth(700)),
      hielo:    Object.assign({ name: 'Hielo', c: ['#f0fcff', '#86d4f0', '#3a86b4'] }, depth(900)),
      chatarra: Object.assign({ name: 'Chatarra', c: ['#e0a070', '#a8623a', '#5e3220'] }, rescue(2)),
      galaxia:  Object.assign({ name: 'Galaxia', c: ['#c08aff', '#4a2a9a', '#1e1048'] }, depth(1400)),
    } },
    patron: { name: 'Pintura', items: {
      seguridad: { name: 'Seguridad' }, liso: { name: 'Liso' }, rayas: { name: 'Rayas' }, cuadros: { name: 'Cuadros' },
      llamas:   { name: 'Llamas', ok: s => (s.stats.safeReturns || 0) >= 5, how: 'Vuelve con carga 5 veces' },
      estrellas:{ name: 'Estrellas', ok: s => (s.stats.chests || 0) >= 15, how: 'Abre 15 cofres' },
      parches:  Object.assign({ name: 'Parches' }, rescue(3)),
    } },
    ojos: { name: 'Ojos', items: {
      cian: { name: 'Cian', c: '#5ff0ff' }, verde: { name: 'Verde', c: '#7dff8a' }, ambar: { name: 'Ámbar', c: '#ffc23a' },
      rosa: { name: 'Rosa', c: '#ff8ad0' }, rojo: { name: 'Rojo', c: '#ff5a4a' }, blanco: { name: 'Blanco', c: '#ffffff' },
    } },
    gorro: { name: 'Accesorio', items: {
      nada: { name: 'Ninguno' }, casco: { name: 'Casco minero' }, gorra: { name: 'Gorra' },
      vaquero: Object.assign({ name: 'Vaquero' }, depth(100)),
      banda:   Object.assign({ name: 'Banda ninja' }, depth(180)),
      polar:   Object.assign({ name: 'Gorro polar' }, depth(320)),
      corona:  { name: 'Corona', ok: s => (s.relics || []).length >= 3, how: 'Encuentra 3 reliquias' },
      cuernos: Object.assign({ name: 'Cuernos' }, depth(700)),
      seta:    Object.assign({ name: 'Seta' }, depth(1150)),
      antena:  Object.assign({ name: 'Antena' }, rescue(1)),
      halo:    { name: 'Halo', ok: s => !!(s.discovered && s.discovered.heart), how: 'Rescata el Corazón del Mundo' },
    } },
    cable: { name: 'Cable', items: {
      acero: { name: 'Acero', c: '#96907a' }, rojo: { name: 'Rojo', c: '#ff5a4a' }, neon: { name: 'Neón', c: '#46e6ff' },
      arcoiris: Object.assign({ name: 'Arcoíris', c: 'arcoiris' }, depth(320)),
    } },
  };
  D.STYLES = {
    clasico:  { name: 'Clásico',  look: { color: 'amarillo', patron: 'seguridad', ojos: 'cian', gorro: 'nada', cable: 'acero' } },
    minero:   { name: 'Minero',   look: { color: 'azul', patron: 'liso', ojos: 'ambar', gorro: 'casco', cable: 'acero' } },
    corredor: { name: 'Corredor', look: { color: 'rojo', patron: 'rayas', ojos: 'blanco', gorro: 'gorra', cable: 'rojo' } },
    ninja:    { name: 'Ninja',    look: { color: 'grafito', patron: 'liso', ojos: 'rojo', gorro: 'banda', cable: 'rojo' } },
    polar:    { name: 'Polar',    look: { color: 'hielo', patron: 'liso', ojos: 'cian', gorro: 'polar', cable: 'neon' } },
    rey:      { name: 'Rey',      look: { color: 'oro', patron: 'estrellas', ojos: 'rosa', gorro: 'corona', cable: 'arcoiris' } },
    diablo:   { name: 'Diablo',   look: { color: 'magma', patron: 'llamas', ojos: 'ambar', gorro: 'cuernos', cable: 'rojo' } },
    rescatado:{ name: 'Rescatado', look: { color: 'chatarra', patron: 'parches', ojos: 'verde', gorro: 'antena', cable: 'neon' } },
    cosmico:  { name: 'Cósmico',  look: { color: 'galaxia', patron: 'estrellas', ojos: 'blanco', gorro: 'halo', cable: 'arcoiris' } },
  };
  D.lookOk = (state, cat, id) => { const it = D.LOOK[cat].items[id]; return !!it && (!it.ok || it.ok(state)); };
  D.unlockedLooks = function (state) {
    const out = [];
    for (const cat in D.LOOK) for (const id in D.LOOK[cat].items) if (D.LOOK[cat].items[id].ok && D.lookOk(state, cat, id)) out.push(cat + ':' + id);
    return out;
  };

  // ---- Mejoras (herrería) ----
  // effect(lvl) devuelve el valor de la estadística. costs[i] = precio para pasar del nivel i al i+1.
  D.UPGRADES = {
    bateria:     { name: 'Batería',            icon: '🔋', desc: 'Más energía por bajada',               costs: [50, 150, 400, 1000, 2500, 6000, 15000, 40000], effect: l => 100 + 60 * l, fmt: v => `${v} ⚡` },
    mochila:     { name: 'Mochila',            icon: '🎒', desc: 'Más espacio para minerales',            costs: [40, 120, 350, 900, 2200, 5500, 14000],         effect: l => 10 + 6 * l, fmt: v => `${v} de carga` },
    taladro:     { name: 'Taladro',            icon: '⛏️', desc: 'Cava más rápido y rompe rocas más duras', costs: [60, 220, 650, 1700, 4200, 10000, 25000],        effect: l => l, fmt: v => `Nivel ${v}` },
    casco:       { name: 'Blindaje',           icon: '🛡️', desc: 'Aguanta más golpes',                    costs: [80, 260, 750, 2000, 5200],                     effect: l => 3 + l, fmt: v => `${v} ❤` },
    luz:         { name: 'Faro',               icon: '💡', desc: 'Ves más lejos en la oscuridad',          costs: [30, 110, 320, 850, 2100],                      effect: l => 3.2 + 0.9 * l, fmt: v => `${v.toFixed(1)} bloques` },
    radar:       { name: 'Radar',              icon: '📡', desc: 'Detecta minerales a través de la roca',  costs: [200, 650, 1900, 5200],                         effect: l => (l === 0 ? 0 : 3 + 2 * l), fmt: v => (v ? `${v} bloques` : 'Sin radar') },
    cabrestante: { name: 'Cabrestante',        icon: '🪝', desc: 'Volver a la superficie cuesta menos',    costs: [100, 350, 1000, 3000, 8000],                   effect: l => 1 - 0.12 * l, fmt: v => `-${Math.round((1 - v) * 100)}% coste` },
  };
  // Taladro: velocidad y tier
  D.drillSpeed = l => 1 + 0.4 * l;
  D.drillTier = l => l;

  // Consumible: ascensor de emergencia (si la batería llega a 0 o el robot se destruye, te salva la carga una vez)
  D.ELEVATOR = { name: 'Ascensor de emergencia', icon: '🚡', price: 150, max: 3 };

  // ---- Edificios del pueblo ----
  D.BUILDINGS = {
    herreria: { name: 'Herrería', desc: 'Mejora tu robot', buildCost: 0 },
    banco:    { name: 'Banco', desc: 'Genera dinero aunque no juegues', costs: [400, 1500, 5000, 15000, 45000], incomePerHour: l => Math.round(40 * Math.pow(l, 1.6)), capHours: 8 },
    museo:    { name: 'Museo', desc: 'Cada reliquia exhibida: +3% al precio de todo', buildCost: 1200, bonusPerRelic: 0.03 },
    taberna:  { name: 'Taberna', desc: 'Misiones diarias, racha y rumores', buildCost: 0 },
  };

  D.RUMORS = [
    'Dicen que a 160 m el oro brilla como el sol.',
    'Un minero juró ver esmeraldas pasando los 260 m.',
    'Cuidado con la roca suelta: cae cuando le quitas el suelo.',
    'Las bolsas de gas verde explotan al tocarlas.',
    'Los gusanos de las cuevas odian la luz… pero muerden.',
    'A 500 m hay una ciudad perdida. Nadie ha vuelto con sus reliquias… todavía.',
    'Más allá de los 700 m, la roca sangra fuego.',
    'Bajo el magma hay hielo. Nadie sabe por qué.',
    'Hay un bosque que brilla sin sol, a más de mil metros.',
    'En el Vacío las paredes no te protegen.',
    'Dicen que a 2000 m algo late. Como un corazón.',
    'Los cofres antiguos a veces guardan fortunas. A veces, polvo.',
    'Si un cofre te parpadea… no es un cofre.',
    'Hay paredes que gotean. Detrás, el agua espera.',
    'La lava teme al agua: se vuelve piedra.',
    'Las vainas moradas del bosque marean: izquierda es derecha.',
    'Un topo anda robando minerales. Corre más lento que tú.',
    'Allá abajo hay robots perdidos pidiendo ayuda. Sigue su luz verde.',
  ];

  D.DAILY_STREAK_REWARDS = [50, 80, 120, 180, 260, 380, 1000]; // día 1..7 (luego repite el 7)
  D.MISSION_POOL = [
    { id: 'depth',  text: d => `Baja hasta ${d} m`,                 target: s => Math.max(40, Math.round((s.bestDepth * 0.8) / 10) * 10), reward: 120 },
    { id: 'ores',   text: d => `Recoge ${d} minerales en total`,   target: () => 40, reward: 100 },
    { id: 'sell',   text: d => `Vende $${d} en una sola bajada`,    target: s => Math.max(100, Math.round(s.bestRunValue * 0.7 / 50) * 50), reward: 150 },
    { id: 'chests', text: d => `Abre ${d} cofres`,                  target: () => 2, reward: 120 },
    { id: 'safe',   text: d => `Vuelve con carga ${d} veces`,       target: () => 3, reward: 90 },
  ];

  // ---- Estadísticas calculadas desde el save ----
  D.getStats = function (state) {
    const u = state.upgrades;
    const U = D.UPGRADES;
    return {
      maxBattery: U.bateria.effect(u.bateria),
      capacity: U.mochila.effect(u.mochila),
      drillTier: D.drillTier(u.taladro),
      drillSpeed: D.drillSpeed(u.taladro),
      maxHp: U.casco.effect(u.casco),
      lightRadius: U.luz.effect(u.luz),
      radarRadius: U.radar.effect(u.radar),
      returnFactor: U.cabrestante.effect(u.cabrestante),
      sellMultiplier: 1 + (state.relics ? state.relics.length : 0) * D.BUILDINGS.museo.bonusPerRelic,
    };
  };

  D.defaultState = function () {
    return {
      version: 1,
      money: 0,
      totalEarned: 0,
      bestDepth: 0,         // metros
      bestRunValue: 0,
      runs: 0,
      upgrades: { bateria: 0, mochila: 0, taladro: 0, casco: 0, luz: 0, radar: 0, cabrestante: 0 },
      elevators: 0,
      buildings: { herreria: 1, banco: 0, museo: 0, taberna: 1 },
      relics: [],           // ids de reliquias encontradas (se exhiben en el museo)
      look: { color: 'amarillo', patron: 'seguridad', ojos: 'cian', gorro: 'nada', cable: 'acero' },
      seenLooks: null,      // desbloqueos ya anunciados
      camps: [],            // índices de bioma con campamento descubierto
      startCamp: 0,         // desde dónde empieza la bajada (0 = superficie)
      discovered: {},       // ore key -> true (para el "catálogo")
      bank: { stored: 0, lastTick: Date.now() },
      daily: { lastDay: null, streak: 0, missions: [], claimedStreakToday: false },
      stats: { ores: 0, chests: 0, safeReturns: 0, lostCargo: 0, lostBots: 0 },
      settings: { volume: 0.7, music: 0.5 },
      lastSeen: Date.now(),
    };
  };

  G.Data = D;
})();
