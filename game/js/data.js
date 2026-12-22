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
    hoverCost: 5,            // por segundo al cavar de lado en el aire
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
    diamond: { tile: T.DIAMOND, name: 'Diamante',   value: 900,  weight: 4, minM: 470, hardness: 5.5, tier: 3, color: '#9ff3ff', glow: '#ffffff' },
    relic:   { tile: T.RELIC,   name: 'Reliquia',   value: 1500, weight: 4, minM: 500, hardness: 3,   tier: 3, color: '#e8c070', glow: '#fff2c0' },
    opal:    { tile: T.OPAL,    name: 'Ópalo de fuego',   value: 1400,  weight: 5, minM: 700,  hardness: 6,   tier: 4, color: '#ff7a3a', glow: '#ffd08a' },
    sapphire:{ tile: T.SAPPHIRE,name: 'Zafiro glacial',   value: 2200,  weight: 6, minM: 900,  hardness: 6.5, tier: 5, color: '#3a7aff', glow: '#a8ccff' },
    spore:   { tile: T.SPORE,   name: 'Espora luminosa',  value: 3500,  weight: 7, minM: 1150, hardness: 6.5, tier: 6, color: '#7dff5a', glow: '#dcffb0' },
    dark:    { tile: T.DARK,    name: 'Materia oscura',   value: 6000,  weight: 9, minM: 1400, hardness: 7.5, tier: 7, color: '#a03aff', glow: '#e0a8ff' },
    star:    { tile: T.STAR,    name: 'Esencia estelar',  value: 10000, weight: 11, minM: 1700, hardness: 8,   tier: 7, color: '#ffe66b', glow: '#ffffff' },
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
  // Cada campamento da para unos pocos viajes; se recargan volviendo a llegar a él cavando.
  D.CAMP_TRIPS = 3;
  D.CAMP_CHARGE = 0.5;       // parte de la batería que recarga al llegar
  D.campTrips = (s, i) => (s.campTrips && s.campTrips[i] != null ? s.campTrips[i] : D.CAMP_TRIPS);
  // El campamento elegido o, si se le acabaron los viajes, el anterior que aún tenga (0 = superficie).
  D.usableCamp = function (s, want) {
    for (let i = want || 0; i >= 2; i--) if ((s.camps || []).includes(i) && D.campTrips(s, i) > 0) return i;
    return 0;
  };

  // ---- Presión: zonas hondas que gastan más batería y golpean más fuerte si el traje no las cubre ----
  D.PRESSURE = [700, 900, 1150, 1400, 1700];
  D.PRESSURE_DRAIN = 0.35;   // gasto extra por cada zona sin cubrir
  D.pressureAt = (m, suit) => Math.max(0, D.PRESSURE.filter(p => m >= p).length - (suit || 0));

  D.HEART_ROW = 2000 / D.METERS_PER_TILE - 1;

  // ---- Diseño del robot: casi todo se desbloquea jugando; lo que tiene price se compra con dinero de la mina ----
  // colores: [luz, base, sombra]
  const depth = m => ({ ok: s => s.bestDepth >= m, how: `Llega a ${m} m` });
  const rescue = n => ({ ok: s => ((s.stats && s.stats.lostBots) || 0) >= n, how: n === 1 ? 'Rescata un robot perdido' : `Rescata ${n} robots perdidos` });
  const relics = n => ({ ok: s => (s.relics || []).length >= n, how: `Encuentra ${n} reliquias` });
  const chests = n => ({ ok: s => ((s.stats && s.stats.chests) || 0) >= n, how: `Abre ${n} cofres` });
  const safe = n => ({ ok: s => ((s.stats && s.stats.safeReturns) || 0) >= n, how: `Vuelve con carga ${n} veces` });
  const it = (name, extra, c) => Object.assign(c ? { name, c } : { name }, extra);
  const cost = price => ({ price });
  // lo que se gana en la superficie
  const fish = n => ({ ok: s => Object.keys(s.fish || {}).length >= n, how: `Pesca ${n} especies distintas en las Afueras` });
  const moles = n => ({ ok: s => (s.moleBest || 0) >= n, how: `Haz ${n} puntos en la Feria del Topo` });
  const pets = n => ({ ok: s => (s.pets || 0) >= n, how: `Acaricia a Tuerca ${n} veces` });
  D.LOOK = {
    color: { name: 'Color', items: {
      amarillo: { name: 'Amarillo', c: ['#ffd66b', '#e9a92a', '#b3731a'] },
      rojo:     { name: 'Rojo', c: ['#ff8a7a', '#d93a34', '#8f1c20'] },
      azul:     { name: 'Azul', c: ['#8ac4ff', '#3a7ad9', '#1f4690'] },
      verde:    { name: 'Verde', c: ['#a8e88a', '#4fa53c', '#2c6a26'] },
      rosa:     { name: 'Rosa', c: ['#ffc0de', '#ee6aa8', '#a83a72'] },
      blanco:   { name: 'Blanco', c: ['#ffffff', '#d5dae2', '#939cab'] },
      grafito:  { name: 'Grafito', c: ['#6b7280', '#3a3f4a', '#1f232b'] },
      turquesa: it('Turquesa', null, ['#9af5e6', '#2bb5a5', '#13675f']),
      lila:     it('Lila', null, ['#e6d0ff', '#a884e0', '#64489c']),
      naranja:  it('Naranja', null, ['#ffc08a', '#f0772a', '#9c4210']),
      cafe:     it('Café', null, ['#d0a07a', '#8a5a3a', '#4c2e1c']),
      oro:      Object.assign({ name: 'Oro', c: ['#fff6b8', '#f5c62e', '#b07a0a'] }, depth(500)),
      magma:    Object.assign({ name: 'Magma', c: ['#ffc23a', '#d9380e', '#4a1008'] }, depth(700)),
      hielo:    Object.assign({ name: 'Hielo', c: ['#f0fcff', '#86d4f0', '#3a86b4'] }, depth(900)),
      chatarra: Object.assign({ name: 'Chatarra', c: ['#e0a070', '#a8623a', '#5e3220'] }, rescue(2)),
      esmeralda: it('Esmeralda', relics(6), ['#b0ffd6', '#1fbf74', '#0c6238']),
      bosque:   it('Bosque', depth(1150), ['#d8ff8a', '#3f8f5a', '#143f33']),
      galaxia:  Object.assign({ name: 'Galaxia', c: ['#c08aff', '#4a2a9a', '#1e1048'] }, depth(1400)),
      menta:    it('Menta', null, ['#dafff0', '#7adcb4', '#3a8a6c']), crema: it('Crema', null, ['#fffbe8', '#ecd8a8', '#a88c58']), vino: it('Vino', null, ['#d87a98', '#8a2a4a', '#4a1226']),
      coral:    it('Coral', fish(3), ['#ffd0c0', '#ff7a6a', '#b03a40']), marino: it('Marino', fish(8), ['#7ab8e8', '#1f4a7a', '#0e2440']), medianoche: it('Medianoche', cost(18000), ['#6a7ad0', '#26306a', '#101634']),
      rubi:     it('Rubí', cost(12000), ['#ff9ab0', '#e0204a', '#7a0a26']),
      obsidiana: it('Obsidiana', cost(25000), ['#7a6a9a', '#231c33', '#0b0812']),
      cromo:    it('Cromo', cost(45000), ['#ffffff', '#9fb4c8', '#3d4f66']),
      neon:     it('Neón', cost(80000), ['#f4ffb0', '#b4ff1e', '#3f8a00']),
    } },
    patron: { name: 'Pintura', items: {
      seguridad: { name: 'Seguridad' }, liso: { name: 'Liso' }, rayas: { name: 'Rayas' }, cuadros: { name: 'Cuadros' },
      llamas:   { name: 'Llamas', ok: s => (s.stats.safeReturns || 0) >= 5, how: 'Vuelve con carga 5 veces' },
      estrellas:{ name: 'Estrellas', ok: s => (s.stats.chests || 0) >= 15, how: 'Abre 15 cofres' },
      puntos: it('Puntos'), zigzag: it('Zigzag'), corazones: it('Corazones'),
      camuflaje: it('Camuflaje', safe(20)), circuito: it('Circuito', chests(40)), calavera: it('Calavera', depth(500)),
      runas: it('Runas', relics(8)), escarcha: it('Escarcha', depth(900)),
      parches:  Object.assign({ name: 'Parches' }, rescue(3)),
      escamas: it('Escamas', cost(18000)), tigre: it('Tigre', cost(30000)), cosmos: it('Cosmos', cost(70000)),
      ladrillo: it('Ladrillo'), flores: it('Flores'), ajedrez: it('Damero'), huellas: it('Huellitas', pets(10)), peces: it('Peces', fish(5)), olas: it('Olas', fish(2)),
      panal: it('Panal', cost(12000)), rayos: it('Rayos', cost(24000)), arcoiris: it('Arcoíris', cost(40000)),
    } },
    ojos: { name: 'Ojos', items: {
      cian: { name: 'Cian', c: '#5ff0ff' }, verde: { name: 'Verde', c: '#7dff8a' }, ambar: { name: 'Ámbar', c: '#ffc23a' },
      rosa: { name: 'Rosa', c: '#ff8ad0' }, rojo: { name: 'Rojo', c: '#ff5a4a' }, blanco: { name: 'Blanco', c: '#ffffff' },
      morado: it('Morado', null, '#b98aff'), azul: it('Azul', null, '#5a9aff'), lava: it('Lava', depth(700), '#ff7a1a'), oro: it('Oro', relics(10), '#ffe14a'),
      arcoiris: it('Arcoíris', cost(22000), 'arcoiris'),
    } },
    mirada: { name: 'Mirada', items: {
      normal: it('Normal'), redonda: it('Redonda'), sueno: it('Con sueño'), decidida: it('Decidida'), chispa: it('Emocionada'),
      visor: it('Visor', depth(320)), ciclope: it('Cíclope', depth(500)), equis: it('Equis', { ok: s => ((s.stats && s.stats.lostCargo) || 0) > 0, how: 'Pierde una carga (a todos nos pasa)' }),
      corazon: it('Corazones', cost(9000)), estrella: it('Estrellas', cost(16000)), espiral: it('Digital', cost(28000)),
      contenta: it('Contenta'), guino: it('Guiño'), gato: it('Felina', depth(180)), pixel: it('Pixelada', moles(40)), dinero: it('Signo de peso', cost(35000)),
    } },
    cara: { name: 'Cara', items: {
      nada: it('Nada'), bigote: it('Bigote'), lentes: it('Lentes'), bufanda: it('Bufanda'),
      parche: it('Parche', chests(25)), colmillos: it('Colmillos', depth(500)), payaso: it('Nariz roja', safe(15)), barba: it('Barba', depth(900)),
      sol: it('Lentes de sol', cost(8000)), monoculo: it('Monóculo', cost(20000)), mascara: it('Máscara antigua', relics(12)),
      rubor: it('Mejillas'), bigotitos: it('Bigotes de gato'), antifaz: it('Antifaz', depth(180)), pico: it('Pico de pato', fish(4)), santa: it('Barba blanca', cost(12000)), antigas: it('Máscara antigás', cost(26000)),
    } },
    gorro: { name: 'Accesorio', items: {
      nada: { name: 'Ninguno' }, casco: { name: 'Casco minero' }, gorra: { name: 'Gorra' },
      vaquero: Object.assign({ name: 'Vaquero' }, depth(100)),
      banda:   Object.assign({ name: 'Banda ninja' }, depth(180)),
      polar:   Object.assign({ name: 'Gorro polar' }, depth(320)),
      flor: it('Flor'), orejas: it('Orejas de gato'), fiesta: it('Fiesta', safe(10)), chef: it('Chef', chests(20)),
      pirata: it('Pirata', chests(50)), vikingo: it('Vikingo', depth(500)), audifonos: it('Audífonos', safe(30)),
      corona:  { name: 'Corona', ok: s => (s.relics || []).length >= 3, how: 'Encuentra 3 reliquias' },
      cuernos: Object.assign({ name: 'Cuernos' }, depth(700)),
      seta:    Object.assign({ name: 'Seta' }, depth(1150)),
      antena:  Object.assign({ name: 'Antena' }, rescue(1)),
      halo:    { name: 'Halo', ok: s => !!(s.discovered && s.discovered.heart), how: 'Rescata el Corazón del Mundo' },
      copa: it('Sombrero de copa', cost(15000)), mago: it('Mago', cost(24000)), planta: it('Maceta', cost(10000)), fuego: it('Pelo de fuego', cost(60000)),
      ranita: it('Ranita'), cubeta: it('Cubeta'), pescador: it('Pescador', fish(6)), topo: it('Gorro de topo', moles(75)),
      charro: it('Sombrero charro', cost(16000)), navidad: it('Navideño', cost(9000)), calabaza: it('Calabaza', cost(14000)), pulpo: it('Pulpo', fish(10)), unicornio: it('Unicornio', cost(38000)), astronauta: it('Astronauta', cost(55000)),
    } },
    cable: { name: 'Cable', items: {
      acero: { name: 'Acero', c: '#96907a' }, rojo: { name: 'Rojo', c: '#ff5a4a' }, neon: { name: 'Neón', c: '#46e6ff' },
      verde: it('Verde', null, '#6be36b'), rosa: it('Rosa', null, '#ff8ad0'), oro: it('Oro', depth(500), '#ffd23f'), lava: it('Lava', depth(700), '#ff7a1a'), morado: it('Morado', cost(6000), '#b06aff'), blanco: it('Plata', cost(6000), '#eef4ff'), turquesa: it('Turquesa', null, '#2bd5c0'), naranja: it('Naranja', null, '#ff9a3a'), azul: it('Azul', fish(1), '#4a8aff'),
      arcoiris: Object.assign({ name: 'Arcoíris', c: 'arcoiris' }, depth(320)),
    } },
    // [punta, estría, base]
    taladro: { name: 'Taladro', items: {
      acero: it('Acero', null, ['#aeb5bf', '#5f6672', '#4b515c']), cobre: it('Cobre', null, ['#e09058', '#8a4a24', '#5a3a2a']), negro: it('Negro', null, ['#5a5f6c', '#22252c', '#33363f']),
      hueso: it('Hueso', depth(500), ['#f4ead0', '#b8a478', '#7a6a4a']), magma: it('Magma', depth(700), ['#ff9a2a', '#a81e08', '#4a1410']), hielo: it('Hielo', depth(900), ['#d8f6ff', '#5ab4dc', '#3a6a8a']),
      oro: it('Oro', cost(14000), ['#ffe066', '#b07a0a', '#6e4a10']), rubi: it('Rubí', cost(26000), ['#ff5a7a', '#8f0f30', '#4c1022']), esmeralda: it('Esmeralda', cost(26000), ['#5affa8', '#0f7a48', '#123f2c']),
      madera: it('Madera', null, ['#c8894a', '#7a4422', '#4a2a14']), dulce: it('Dulce', moles(25), ['#ffffff', '#ee4a7a', '#a83a72']), coral: it('Coral', fish(7), ['#ffb0a0', '#e0505a', '#7a2436']), amatista: it('Amatista', cost(20000), ['#d8b0ff', '#6a3ab0', '#3a2060']),
      diamante: it('Diamante', cost(65000), ['#e4fdff', '#6ad4ee', '#3a7a96']),
    } },
    // [banda, relieve, rueda]
    orugas: { name: 'Orugas', items: {
      negras: it('Negras', null, ['#22252c', '#4f5560', '#8d95a2']), rojas: it('Rojas', null, ['#5a1418', '#d93a34', '#ffb0a0']), azules: it('Azules', null, ['#14305a', '#3a7ad9', '#a8d0ff']), cafe: it('Madera', null, ['#3a2414', '#8f5a2c', '#d8a468']),
      musgo: it('Musgo', depth(1150), ['#143f2a', '#5abf5a', '#c8ff9a']), lava: it('Lava', depth(700), ['#3a0c06', '#ff7a1a', '#ffd06a']),
      oro: it('Oro', cost(12000), ['#6e4a10', '#ffd23f', '#fff2b0']), dulce: it('Dulce', cost(12000), ['#a83a72', '#ffffff', '#ffc0de']), neon: it('Neón', cost(35000), ['#0c1a2c', '#46e6ff', '#d8fbff']),
      verdes: it('Verdes', null, ['#1f4a24', '#4fa53c', '#c8f0a8']), moradas: it('Moradas', null, ['#2a1a4a', '#7a5ac8', '#d8c8ff']), hueso: it('Hueso', depth(500), ['#5a4a34', '#d8c8a0', '#fff6e0']), marinas: it('Marinas', fish(9), ['#0e2440', '#2bb5c5', '#ffd0c0']),
    } },
    espalda: { name: 'Espalda', items: {
      nada: it('Nada'), bandera: it('Bandera'), mochila: it('Mochila'), cuerda: it('Llave de cuerda', rescue(1)),
      capa: it('Capa', safe(25)), murcielago: it('Alas de murciélago', depth(320)), caparazon: it('Caparazón', chests(60)), cristales: it('Cristales', relics(5)),
      alas: it('Alas blancas', cost(32000)), mariposa: it('Mariposa', cost(32000)), cohetes: it('Cohetes', cost(50000)), dragon: it('Alas de dragón', cost(90000)),
      globos: it('Globos', moles(55)), cola: it('Cola de dino', depth(700)), aleta: it('Aleta', fish(11)), guitarra: it('Guitarra', cost(18000)), espada: it('Espada', cost(30000)), panel: it('Panel solar', cost(22000)),
    } },
    estela: { name: 'Estela', items: {
      nada: it('Nada'), polvo: it('Polvo dorado', safe(40)), burbujas: it('Burbujas', chests(30)), hojas: it('Hojas', depth(320)), copos: it('Copos', depth(900)),
      corazones: it('Corazones', cost(20000)), estrellas: it('Estrellas', cost(28000)), fuego: it('Fuego', cost(45000)), arcoiris: it('Arcoíris', cost(75000)),
      humo: it('Humo'), huellas: it('Huellitas', pets(30)), peces: it('Pececitos', fish(12)), notas: it('Notas', cost(15000)), rayos: it('Rayos', cost(34000)), monedas: it('Monedas', cost(60000)),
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
    pirata:   { name: 'Pirata',   look: { color: 'cafe', patron: 'calavera', ojos: 'ambar', gorro: 'pirata', cable: 'oro', cara: 'parche', taladro: 'hueso', orugas: 'cafe' } },
    vikingo:  { name: 'Vikingo',  look: { color: 'grafito', patron: 'runas', ojos: 'azul', gorro: 'vikingo', cable: 'acero', cara: 'barba', taladro: 'hielo' } },
    gatito:   { name: 'Gatito',   look: { color: 'rosa', patron: 'corazones', ojos: 'blanco', gorro: 'orejas', cable: 'rosa', mirada: 'redonda', orugas: 'dulce', estela: 'corazones' } },
    chef:     { name: 'Chef',     look: { color: 'blanco', patron: 'liso', ojos: 'cian', gorro: 'chef', cable: 'rojo', cara: 'bigote' } },
    mago:     { name: 'Mago',     look: { color: 'lila', patron: 'cosmos', ojos: 'morado', gorro: 'mago', cable: 'morado', espalda: 'capa', estela: 'estrellas', taladro: 'esmeralda' } },
    dragon:   { name: 'Dragón',   look: { color: 'rubi', patron: 'escamas', ojos: 'lava', gorro: 'cuernos', cable: 'lava', mirada: 'decidida', cara: 'colmillos', espalda: 'dragon', taladro: 'magma', orugas: 'lava', estela: 'fuego' } },
    millonario: { name: 'Millonario', look: { color: 'cromo', patron: 'liso', ojos: 'oro', gorro: 'copa', cable: 'oro', cara: 'monoculo', taladro: 'diamante', orugas: 'oro', estela: 'polvo' } },
    ranita:   { name: 'Ranita',   look: { color: 'verde', patron: 'puntos', ojos: 'blanco', gorro: 'ranita', cable: 'verde', mirada: 'contenta', cara: 'rubor', orugas: 'verdes' } },
    charro:   { name: 'Charro',   look: { color: 'grafito', patron: 'flores', ojos: 'ambar', gorro: 'charro', cable: 'rojo', cara: 'bigote', espalda: 'guitarra', taladro: 'madera', orugas: 'cafe', estela: 'notas' } },
    pescador: { name: 'Pescador', look: { color: 'azul', patron: 'olas', ojos: 'cian', gorro: 'pescador', cable: 'azul', orugas: 'azules', estela: 'burbujas' } },
    sirena:   { name: 'Marino',   look: { color: 'marino', patron: 'peces', ojos: 'cian', gorro: 'pulpo', cable: 'turquesa', espalda: 'aleta', taladro: 'coral', orugas: 'marinas', estela: 'peces' } },
    feria:    { name: 'Feria',    look: { color: 'menta', patron: 'rayas', ojos: 'rosa', gorro: 'topo', cable: 'rosa', mirada: 'pixel', espalda: 'globos', taladro: 'dulce', orugas: 'dulce' } },
    navidad:  { name: 'Navidad',  look: { color: 'rojo', patron: 'escarcha', ojos: 'verde', gorro: 'navidad', cable: 'verde', cara: 'santa', orugas: 'verdes', estela: 'copos' } },
    espanto:  { name: 'Espanto',  look: { color: 'naranja', patron: 'calavera', ojos: 'verde', gorro: 'calabaza', cable: 'morado', cara: 'colmillos', espalda: 'murcielago', orugas: 'moradas', estela: 'humo' } },
    dino:     { name: 'Dino',     look: { color: 'bosque', patron: 'escamas', ojos: 'ambar', cable: 'verde', mirada: 'gato', cara: 'colmillos', espalda: 'cola', taladro: 'hueso', orugas: 'hueso' } },
    unicornio:{ name: 'Unicornio', look: { color: 'blanco', patron: 'arcoiris', ojos: 'arcoiris', gorro: 'unicornio', cable: 'arcoiris', mirada: 'chispa', cara: 'rubor', espalda: 'alas', orugas: 'dulce', estela: 'arcoiris' } },
    astronauta: { name: 'Astronauta', look: { color: 'blanco', patron: 'circuito', ojos: 'azul', gorro: 'astronauta', cable: 'blanco', mirada: 'redonda', espalda: 'cohetes', orugas: 'neon', estela: 'estrellas' } },
    caballero:{ name: 'Caballero', look: { color: 'cromo', patron: 'ajedrez', ojos: 'rojo', gorro: 'cubeta', cable: 'acero', mirada: 'decidida', espalda: 'espada', taladro: 'acero', orugas: 'rojas' } },
  };
  D.LOOK_BASE = { color: 'amarillo', patron: 'seguridad', ojos: 'cian', gorro: 'nada', cable: 'acero', mirada: 'normal', cara: 'nada', espalda: 'nada', taladro: 'acero', orugas: 'negras', estela: 'nada' };
  for (const k in D.STYLES) D.STYLES[k].look = Object.assign({}, D.LOOK_BASE, D.STYLES[k].look);
  D.lookOk = (state, cat, id) => { const it = D.LOOK[cat].items[id]; return !!it && (it.price ? (state.ownedLooks || []).includes(cat + ':' + id) : !it.ok || it.ok(state)); };
  D.unlockedLooks = function (state) {
    const out = [];
    for (const cat in D.LOOK) for (const id in D.LOOK[cat].items) if (D.LOOK[cat].items[id].ok && D.lookOk(state, cat, id)) out.push(cat + ':' + id);
    return out;
  };

  // ---- Mejoras (herrería) ----
  // effect(lvl) devuelve el valor de la estadística. costs[i] = precio para pasar del nivel i al i+1.
  D.UPGRADES = {
    bateria:     { name: 'Batería',            icon: '🔋', desc: 'Más energía por bajada',               costs: [50, 150, 400, 1000, 2500, 6000, 15000, 40000, 60000, 130000], effect: l => 100 + 60 * l, fmt: v => `${v} ⚡` },
    mochila:     { name: 'Mochila',            icon: '🎒', desc: 'Más espacio para minerales',            costs: [40, 120, 350, 900, 2200, 5500, 14000, 35000, 80000, 160000], effect: l => 10 + 6 * l, fmt: v => `${v} de carga` },
    taladro:     { name: 'Taladro',            icon: '⛏️', desc: 'Cava más rápido y rompe rocas más duras', costs: [60, 220, 650, 1700, 4200, 10000, 25000, 60000, 140000], effect: l => l, fmt: v => `Nivel ${v}` },
    casco:       { name: 'Blindaje',           icon: '🛡️', desc: 'Aguanta más golpes',                    costs: [80, 260, 750, 2000, 5200, 30000, 95000],                     effect: l => 3 + l, fmt: v => `${v} ❤` },
    luz:         { name: 'Faro',               icon: '💡', desc: 'Ves más lejos en la oscuridad',          costs: [30, 110, 320, 850, 2100, 18000],                      effect: l => 3.2 + 0.9 * l, fmt: v => `${v.toFixed(1)} bloques` },
    radar:       { name: 'Radar',              icon: '📡', desc: 'Detecta minerales a través de la roca',  costs: [200, 650, 1900, 5200, 28000],                         effect: l => (l === 0 ? 0 : 3 + 2 * l), fmt: v => (v ? `${v} bloques` : 'Sin radar') },
    cabrestante: { name: 'Cabrestante',        icon: '🪝', desc: 'Volver a la superficie cuesta menos',    costs: [100, 350, 1000, 3000, 8000, 35000],                   effect: l => 1 - 0.12 * l, fmt: v => `-${Math.round((1 - v) * 100)}% coste` },
    traje:       { name: 'Traje de presión',   icon: '🤿', desc: 'Sin él, desde 700 m gastas más y te golpean más fuerte', costs: [12000, 28000, 60000, 110000, 180000], effect: l => l, fmt: v => (v >= 5 ? 'Sin límite' : `Aguanta hasta ${D.PRESSURE[v]} m`) },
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
    'Los perros de piedra cuidan las reliquias. Si tomas una, despiertan.',
    'Pasando los 500 m la mina tiembla. Mira al techo.',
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
    const U = D.UPGRADES, st = {
      maxBattery: U.bateria.effect(u.bateria),
      capacity: U.mochila.effect(u.mochila),
      drillTier: D.drillTier(u.taladro),
      drillSpeed: D.drillSpeed(u.taladro),
      suit: u.traje || 0,
      maxHp: U.casco.effect(u.casco),
      lightRadius: U.luz.effect(u.luz),
      radarRadius: U.radar.effect(u.radar),
      returnFactor: U.cabrestante.effect(u.cabrestante),
      sellMultiplier: 1 + (state.relics ? state.relics.length : 0) * D.BUILDINGS.museo.bonusPerRelic,
    };
    return state.runBoosts && state.runBoosts.length && G.Afueras ? G.Afueras.aplicar(st, state.runBoosts) : st; // ayudas de Don Topo
  };

  D.defaultState = function () {
    return {
      version: 1,
      money: 0,
      totalEarned: 0,
      bestDepth: 0,         // metros
      bestRunValue: 0,
      runs: 0,
      upgrades: { bateria: 0, mochila: 0, taladro: 0, casco: 0, luz: 0, radar: 0, cabrestante: 0, traje: 0 },
      elevators: 0,
      buildings: { herreria: 1, banco: 0, museo: 0, taberna: 1 },
      relics: [],           // ids de reliquias encontradas (se exhiben en el museo)
      look: Object.assign({}, D.LOOK_BASE),
      ownedLooks: [],       // piezas compradas, 'categoria:pieza'
      fish: {},             // especie -> cuántas veces
      moleBest: 0,          // récord de la Feria del Topo
      pets: 0,              // caricias a Tuerca
      surf: { day: null, bait: 0, moles: 0, shop: [], sold: [] }, // lo que se renueva cada día en las Afueras
      runBoosts: [],        // las que se están usando en esta bajada
      boosts: [],           // ayudas compradas para la siguiente bajada
      seenLooks: null,      // desbloqueos ya anunciados
      camps: [],            // índices de bioma con campamento descubierto
      campTrips: {},        // viajes que quedan en cada campamento (sin dato = llenos)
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
