// piezas.js — Accesorios del robot en pixel art: G.Piezas.
// Todo se pinta en una cuadrícula de medio pixel de la mina, con bordes en escalón y tres tonos
// (luz arriba, base, sombra abajo) igual que la carrocería. Cada figura se hornea una vez y se reutiliza.
(function () {
  const G = (window.G = window.G || {});
  // Letras de color de los dibujos: mayúscula = luz, minúscula = base
  const PAL = {
    k: '#1a1418', K: '#3a3f4a', t: '#22262d', T: '#5d6573', s: '#8d95a2', S: '#d5dae2', w: '#ffffff', W: '#c4cede',
    r: '#d93a34', R: '#ff8a7a', e: '#8f1c20', y: '#ffc92e', Y: '#fff2a0', o: '#b07a0a', b: '#3a7ad9', B: '#8ac4ff', d: '#1f4690',
    g: '#4fa53c', G: '#a8e88a', h: '#2c6a26', p: '#ee6aa8', P: '#ffc0de', q: '#a83a72', v: '#6a48c8', V: '#a884e0', u: '#3a2480',
    n: '#8f5a2c', N: '#c8894a', m: '#5a3418', c: '#46d6f0', C: '#d8fbff', a: '#1f86b0', f: '#ff7a1a', F: '#ffc23a', x: '#a81e08',
    i: '#f4ead0', j: '#b8a478', z: '#3d3554', Z: '#7a6ea0', l: '#f0772a', L: '#ffb070', O: '#9c4210',
  };
  const W = 80, H = 72, OX = 20, OY = 20; // medios pixeles; cubre x -20…20, y -20…16
  const TAU = Math.PI * 2;

  class Hoja {
    constructor() { this.p = new Array(W * H).fill(null); }
    set(i, j, col) { if (i >= 0 && j >= 0 && i < W && j < H) this.p[j * W + i] = col; }
    r(x, y, w, h, col) {
      const x0 = Math.round((x + OX) * 2), y0 = Math.round((y + OY) * 2), x1 = Math.max(x0 + 1, Math.round((x + w + OX) * 2)), y1 = Math.max(y0 + 1, Math.round((y + h + OY) * 2));
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) this.set(i, j, col);
    }
    // figura con bordes en escalón de un pixel entero; pal = color o [luz, base, sombra]
    forma(dentro, pal) {
      const n = 40, m = 36, M = new Uint8Array(n * m), at = (i, j) => i >= 0 && j >= 0 && i < n && j < m && M[j * n + i];
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) M[j * n + i] = dentro(i - OX + 1, j - OY + 0.5) ? 1 : 0; // columnas centradas en la cabina
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if (at(i, j)) {
        const col = Array.isArray(pal) ? (!at(i, j - 1) || !at(i - 1, j) ? pal[0] : !at(i, j + 1) || !at(i + 1, j) ? pal[2] : pal[1]) : pal;
        for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) this.set(i * 2 + 1 + a, j * 2 + b, col);
      }
    }
    poly(pal, ...q) {
      this.forma((x, y) => { let d = false; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if ((q[i + 1] > y) !== (q[j + 1] > y) && x < (q[j] - q[i]) * (y - q[i + 1]) / (q[j + 1] - q[i + 1]) + q[i]) d = !d; return d; }, pal);
    }
    disco(x, y, r, pal) { this.forma((a, b) => (a - x) ** 2 + (b - y) ** 2 <= r * r, pal); }
    // dibujo por letras; g = tamaño de cada letra (1 = un pixel de la mina)
    mapa(x, y, filas, g, otra) {
      g = g || 1;
      for (let j = 0; j < filas.length; j++) for (let i = 0; i < filas[j].length; i++) { const k = filas[j][i]; if (k !== '.' && k !== ' ') this.r(x + i * g, y + j * g, g, g, (otra && otra[k]) || PAL[k]); }
    }
    // el mismo dibujo apoyado en la línea `base`
    sobre(x, base, filas, g, otra) { this.mapa(x, base - filas.length * (g || 1), filas, g, otra); }
  }

  const horno = new Map(); let hechas = new Map();
  function hornear(clave, pintar) {
    let cv = horno.get(clave); if (cv !== undefined) return cv;
    if (horno.size > 4000) { horno.clear(); hechas = new Map(); }
    const h = new Hoja(); pintar(h);
    const firma = h.p.join();
    cv = hechas.get(firma);
    if (cv === undefined) {
      cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'); let algo = false;
      for (let j = 0; j < H; j++) for (let i = 0; i < W;) { const col = h.p[j * W + i]; if (!col) { i++; continue; } let e = i + 1; while (e < W && h.p[j * W + e] === col) e++; c.fillStyle = col; c.fillRect(i, j, e - i, 1); algo = true; i = e; }
      if (!algo) cv = null; hechas.set(firma, cv);
    }
    horno.set(clave, cv); return cv;
  }
  function poner(c, clave, t, pintar) { // la animación avanza a 8 cuadros por segundo y se repite cada 2 s
    const n = ((Math.floor(t * 8) % 16) + 16) % 16, cv = hornear(clave + '|' + n, h => pintar(h, k => Math.sin(TAU * k * n / 16), n));
    if (!cv) return;
    const s = c.imageSmoothingEnabled; c.imageSmoothingEnabled = false; c.drawImage(cv, -OX, -OY, W / 2, H / 2); c.imageSmoothingEnabled = s;
  }

  // =====================================================================
  //  Accesorios de la cabeza (techo de la cabina en y -8, x -4.5…3.5)
  // =====================================================================
  const T0 = -4.5;
  const GORRO = {
    casco: h => h.sobre(T0 - 1, -8, ['...yYYy...', '..YyoYyy..', '.YyyoyyTt.', '.yyyoyyTYt', 'yyyyoyyyyo']),
    gorra: h => h.sobre(T0, -8, ['.RRRrr......', 'RrrwwrrE....', 'rrrwwrre....', 'rrrrrreeeeee'], 1, { E: PAL.e }),
    vaquero: h => h.sobre(T0 - 3, -8, ['....NNnNNn....', '....Nnnnnm....', 'N...nnnnnm...N', 'NN..kkkykk..Nn', '.nnnnnnnnnnnm.']),
    banda: (h, s) => { const w = Math.round(s(2)); h.sobre(T0, -7, ['RRRSSRRR', 'rrrsserr']); h.mapa(T0 - 4, -9 + w, ['rr..', '.rRr']); h.mapa(T0 - 3, -7 + w, ['.er', 'ee.']); },
    polar: h => h.sobre(T0 - 1, -7, ['....ww....', '....wW....', '..RRrrrr..', '.RrwrrwrrE', '.RrrrrrrrE', 'rrwrrwrrwE', 'wwwwwwwwWW'], 1, { E: PAL.e }),
    corona: h => h.sobre(T0, -8, ['Y..YY..Y', 'y..yy..o', 'YycyyryO', 'YycyyryO', 'oooooooo'], 1, { O: PAL.o }),
    cuernos: h => h.sobre(T0 - 2, -7, ['i..........i', 'iR........ri', 'Rr........re', '.Rrr....rre.', '..Rr....re..']),
    seta: h => h.sobre(T0 - 1, -8, ['..RRRRRR..', '.RrwwrrrrE', 'RrrwwrrwwE', 'rwwrrrrwwE', '.eeeeeeee.'], 1, { E: PAL.e }),
    antena: (h, s, n) => { const on = n % 6 < 3; h.sobre(T0, -8, ['S......S', 'sSSssSSs', '...sT...', '...sT...']); h.mapa(-1.5, -14, on ? ['GG', 'Gg'] : ['hh', 'hh']); },
    halo: (h, s) => h.mapa(T0 - 1, -13 + Math.round(s(1) * 0.9) / 2, ['..YYYYYY..', 'Yy......yy', '..oyyyyo..']),
    flor: h => h.sobre(-3.5, -8, ['..PPp..', '..Ppp..', 'PPpYpPp', 'PpYyopq', 'ppqopqq', '..ppq..', '..pqqG.', '...hGg.', '...hg..']),
    orejas: (h, s, n) => h.sobre(T0, -8, n === 3 || n === 5 ? ['........', 'TT....TK', 'TpK..KpK', 'KppKKppK'] : ['T......T', 'TT....TK', 'TpK..KpK', 'KppKKppK']),
    fiesta: h => h.sobre(T0, -8, ['...YY...', '...yy...', '...Bb...', '..yyyo..', '..Bbbd..', '.pppppq.', '.Bbbbbd.', 'PPPPPPPq']),
    chef: h => h.sobre(T0 - 1, -8, ['...www.w..', '.wwwwwwwW.', 'wwwwwwwwWW', 'wwWwwWwwWW', '.wwwwwwWW.', '.WWWWWWWW.', '.wwwwwwwW.']),
    pirata: h => { h.sobre(T0 - 2, -8, ['....ZZzz....', '..ZZzzzzzz..', '.Zzzzzzzzzz.', 'Zzzzzzzzzzzz', 'yYYyyyyyyyyo']); h.mapa(-2, -12, ['.wwww.', 'wkwwkw', 'wwwwww', '.wkkw.'], 0.5); },
    vikingo: h => h.sobre(T0 - 3, -8, ['i............i', 'ii..........ij', '.ii..SSss..ij.', '.jiiSSysssiij.', '..jiSsyssTij..', '...SSsyssTT...', '...oyyyyyyo...']),
    audifonos: (h, s, n) => {
      h.mapa(T0 - 2, -11, ['...TTTTKK...', '.TT......KK.', '.T........K.', 'Rr........Re', 'rr........re', 'rr........re', '.e........e.']);
      const q = n % 8, y = -11 - q * 0.5; if (q < 6) h.mapa(6.5 + (q >> 2) * 0.5, y, ['.cc', '.c.', '.c.', 'cc.', 'cc.'], 0.5);
    },
    copa: h => h.sobre(T0 - 1, -8, ['..ZZzzzk..', '..Zzzzzk..', '..Zzzzzk..', '..Zzzzzk..', '..RrrrRe..', 'ZZZzzzzzkk']),
    mago: (h, s, n) => h.sobre(T0 - 2, -8, [n % 8 < 4 ? '..Y.........' : '..w.........', '..Vv........', '...Vvv......', '...Vvvvv....', '...VvYvvu...', '..VvvvvYvu..', '..yYYyyyyo..', 'VVvvvvvvvvuu']),
    planta: (h, s) => { h.sobre(T0 + 1, -8, ['NNNNNn', '.Nnnm.', '.Nnnm.']); h.mapa(T0 + Math.round(s(1) * 0.8) / 2, -15, ['.GG..Gg.', 'GggGGggh', '.hhghhh.', '...gh...']); },
    fuego: (h, s, n) => { const a = [3, 5, 4, 7, 6, 4, 5, 3]; for (let i = 0; i < 8; i++) { const k = Math.max(2, a[i] + Math.round(Math.sin(TAU * n / 8 + i * 2.1) * 1.2)); h.r(T0 + i, -7 - k, 1, k, i % 3 ? PAL.f : PAL.r); h.r(T0 + i, -7 - Math.ceil(k * 0.55), 1, Math.ceil(k * 0.55), PAL.F); h.r(T0 + i, -8, 1, 1, PAL.Y); } },
    // nuevos
    ranita: (h, s, n) => h.sobre(T0 - 1, -7, ['.GGg..GGg.', n === 6 ? '.ggh..ggh.' : '.gwk..gwk.', '.GgggggggH', 'GgggggggGh', 'ghhhhhhhhh', 'g........h'], 1, { H: PAL.h }),
    charro: h => h.sobre(T0 - 4, -7, ['......NNnn......', '.....NNnnnm.....', '.....Nnnnnm.....', 'Y....ryryry....Y', 'Nn..NnnnnnnN..Nn', '.NnnnyNnnyNnnnm.', '..mmmmmmmmmmmm..']),
    navidad: h => h.sobre(T0 - 2, -7, ['...RRRrr....', '..RrrrrrrE..', '.RrerrrrrrE.', '.re.rrrrrrE.', 'ww.wwwwwwwW.', 'wW.wwwwwwWW.'], 1, { E: PAL.e }),
    calabaza: h => h.sobre(T0 - 1, -8, ['....hg....', '....g.....', '.LlLlLlLO.', 'LlkkllkklO', 'LlkllllklO', 'LklkklkklO', '.OlkkkklO.']),
    pulpo: (h, s, n) => { h.sobre(T0, -10, ['..PPpp..', '.PpppppQ', 'PpwkpwkQ', 'PppppppQ', 'PpqppqpQ'], 1, { Q: PAL.q }); for (let i = 0; i < 4; i++) { const w = (n >> 2) + i & 1; h.r(T0 + i * 2 + (w ? 0.5 : 0), -10, 1, 2.5, i & 1 ? PAL.q : PAL.p); } h.r(T0 - 1, -9, 1, 2, PAL.p); h.r(T0 + 8, -9, 1, 2, PAL.q); },
    unicornio: h => { h.sobre(-1.5, -8, ['..Y', '..y', '.Yy', '.pp', 'Yyy', 'ppp']); h.sobre(T0 - 1, -7, ['.cc....', 'cbbc...', 'vvbb...', 'pvv....', 'pp.....']); },
    cubeta: h => h.sobre(T0, -8, ['.TTTTTT.', 'TssssssT', 'SSsssssT', '.Ssssst.', '.Srrrre.', '.Ssssst.', '.SSssst.']),
    astronauta: h => { const q = ['...SSSSSSSS...', '..SwwwwwwwWs..', '.Sw........Ws.', 'Sw..........Ws', 'w............W', 'w............W', 'w............W', 'w............W', 'w............W', 'Ww..........Ws', '.WsssssssssWs.']; h.mapa(T0 - 3, -13, q); h.mapa(T0 - 0.5, -11, ['CCC.', 'C...'], 1); },
    pescador: h => h.sobre(T0 - 2, -8, ['...GGgggg...', '...Ggggrh...', '...gggrwh...', '..iijjjjjj..', '.GGgggggggh.', 'Ggg......ghh']),
    topo: h => h.sobre(T0 - 1, -7, ['..NNnnnn..', '.NnnnnnnM.', 'NnwknnwknM', 'NnnnppnnnM', 'Pp.nwwn.Pp', 'p........p'], 1, { M: PAL.m }),
  };
  // los que tapan el techo esconden la antena y el gancho
  const TAPA = new Set(['casco', 'gorra', 'vaquero', 'polar', 'seta', 'fiesta', 'chef', 'pirata', 'vikingo', 'copa', 'mago', 'planta', 'fuego', 'corona', 'ranita', 'charro', 'navidad', 'calabaza', 'pulpo', 'cubeta', 'pescador', 'topo', 'antena', 'astronauta', 'orejas', 'cuernos', 'halo', 'flor', 'unicornio']);

  // =====================================================================
  //  Espalda (el tanque ocupa x -9.5…-6, y -1.5…5)
  // =====================================================================
  const ALA = [
    ['.3.........', '313........', '3123.......', '321233.....', '32112233...', '322212223..', '3222122223.', '32322122222', '3.3.3212222', '....3.32122', '.......3322', '.........33'],
    ['...........', '...........', '...........', '3..........', '31333......', '3112223333.', '32211222223', '32222112222', '3232.321222', '3.3..3.3222', '........332', '.........33'],
  ];
  const PLUMA = [
    ['.11........', '1222.......', '12222......', '.12222211..', '3222222221.', '.3122222222', '..322222222', '..312222222', '...33222222', '....3332222', '.......3333'],
    ['...........', '...........', '.11........', '1222211....', '12222222211', '31222222222', '.3322222222', '..312222222', '...33222222', '....3332222', '.......3333'],
  ];
  const cristal = (h, x, base, alto, p) => { for (let j = 0; j < alto; j++) { const w = j === 0 ? 1 : 3; if (w === 1) h.r(x, base - alto, 1, 1, p[0]); else { h.r(x - 1, base - alto + j, 1, 1, p[0]); h.r(x, base - alto + j, 1, 1, p[1]); h.r(x + 1, base - alto + j, 1, 1, p[2]); } } };
  const ESPALDA = {
    bandera: (h, s, n) => { h.r(-8.5, -13, 1, 12, PAL.n); h.r(-8.5, -13, 0.5, 12, PAL.N); h.r(-8.5, -14, 1, 1, PAL.y); for (let i = 0; i < 6; i++) { const w = Math.round(Math.sin(TAU * (n / 8 + i / 6))) * 0.5 * (i > 1 ? 1 : 0); h.r(-9.5 - i, -13 + w, 1, 1, PAL.R); h.r(-9.5 - i, -12 + w, 1, 3, PAL.r); h.r(-9.5 - i, -9 + w, 1, 1, PAL.e); if (i === 2 || i === 3) h.r(-9.5 - i, -11.5 + w, 1, 1.5, PAL.w); } },
    cuerda: (h, s, n) => { h.r(-11.5, 1, 2, 1, PAL.o); const q = (n >> 1) & 3; if (q === 0) h.mapa(-14.5, -3, ['.Yy.', 'Y..o', 'Y..o', '.yo.', '.yo.', 'Y..o', 'Y..o', '.yo.'].concat(), 1); else if (q === 2) h.mapa(-12.5, -3, ['Y', 'y', 'y', 'y', 'y', 'y', 'y', 'o']); else h.mapa(-13.5, -3, ['Yy', 'Yo', 'Yo', 'yo', 'yo', 'Yo', 'Yo', 'yo']); },
    capa: (h, s, n) => { const w = Math.round(s(2)) * 0.5; for (let j = 0; j < 11; j++) { const x0 = -7.5 - Math.floor(j * 0.5) - (j > 5 ? w : 0); h.r(x0, -4 + j, -4.5 - x0, 1, PAL.r); h.r(x0, -4 + j, 1, 1, PAL.R); h.r(x0 + 2, -4 + j, 0.5, 1, PAL.e); if (j > 3) h.r(x0 + 4, -4 + j, 0.5, 1, PAL.e); } for (let i = 0; i < 4; i++) h.r(-12.5 - w + i * 2, 7, 1, 1, i & 1 ? PAL.e : PAL.r); h.r(-6.5, -4.5, 2, 1, PAL.y); },
    murcielago: (h, s, n) => h.mapa(-15.5, -9, ALA[n % 8 < 4 ? 0 : 1], 1, { 1: '#b094d0', 2: '#6f569c', 3: '#43326a' }),
    dragon: (h, s, n) => { h.mapa(-15.5, -10, ALA[n % 8 < 4 ? 0 : 1], 1, { 1: PAL.F, 2: PAL.f, 3: '#a01a1e' }); h.mapa(-15.5, n % 8 < 4 ? -5 : -6, ['i']); },
    alas: (h, s, n) => h.mapa(-15.5, -10, PLUMA[n % 8 < 4 ? 0 : 1], 1, { 1: '#ffffff', 2: '#e4ecf8', 3: '#a8bcdc' }),
    mariposa: (h, s, n) => h.mapa(n % 8 < 4 ? -15.5 : -14.5, -10, n % 8 < 4
      ? ['.kkkk......', 'kLLLkk.....', 'kLYYllk....', 'kLYYlllk...', 'klllllllk..', '.kllYllllk.', '..kllllllkk', '...kkkkkkk.', '..kPpppppk.', '.kPYYpppk..', '.kpYYppk...', '.kppppk....', '..kkkk.....']
      : ['.kkk......', 'kLLlk.....', 'kLYllk....', 'kLYlllk...', '.klllllk..', '.klYllllk.', '..klllllkk', '..kkkkkkk.', '.kPppppk..', '.kPYppk...', '.kpYpk....', '..kppk....', '...kk.....'].map(r => r.slice(0))),
    cristales: h => { cristal(h, -13, 5, 6, ['#d8c0ff', '#9a6af0', '#5a36a8']); cristal(h, -8, 2, 12, ['#c8b0ff', '#7a5aff', '#4226b0']); cristal(h, -11, 4, 10, ['#d8fbff', '#46c8ff', '#1f7ab8']); },
    caparazon: h => { h.disco(-7.5, 0, 5.4, ['#7ac25a', '#3f8f3a', '#1f5a2c']); h.mapa(-11.5, -3, ['..GG..', '.GggG.', '......', 'GG..GG', 'Gg..gG', '..GG..', '..Gg..']); },
    // nuevas
    globos: (h, s, n) => { const w = Math.round(s(1)) * 0.5; for (const [x, y, p] of [[-13.5, -13, ['#ff8a7a', '#d93a34', '#8f1c20']], [-9.5, -16, ['#8ac4ff', '#3a7ad9', '#1f4690']], [-6.5, -11, ['#fff2a0', '#ffc92e', '#b07a0a']]]) { for (let j = 0; j < 12; j++) h.r(x + 1.5 + (-7 - x - 1.5) * j / 12, y + 5 + (-1 - y - 5) * j / 12, 0.5, 1, PAL.S); h.mapa(x + w, y, ['.12.', '1w22', '1223', '2223', '.33.'], 1, { 1: p[0], 2: p[1], 3: p[2] }); } },
    espada: h => h.mapa(-15.5, -11, ['Ss..........', 'SSs.........', '.SSs........', '..SSs.......', '...SSs......', '....SSs..o..', '.....SSsoy..', '......Syo...', '......oyn...', '.....oy.Nn..', '.........Nn.', '..........y.']),
    guitarra: h => h.mapa(-14.5, -12, ['KK.......', 'yKK......', '.yNK.....', '...Nm....', '....Nm...', '.....NmLl', '....LlNkl', '...LllkkO', '..LlllkO.', '..LsslllO', '..lllllO.', '...OOOO..']),
    cola: (h, s) => { const w = Math.round(s(1)); h.mapa(-15.5, -3 + w, ['G.......', 'gG......', '.gG..l..', '.gggl.l.', '..ggggGl', '...hgggg', '.....hhh']); h.mapa(-9.5, -4, ['.l.', 'lLl', 'ggg']); },
    panel: h => { h.r(-9, -6, 1, 5, PAL.s); h.mapa(-14.5, -12, ['SSSSSSS...', 'SbBsbbS...', 'SbbsbbsS..', '.SssssssS.', '.SbbsbBsS.', '..SbbsbbS.', '..SSSSSSS.']); },
    aleta: (h, s, n) => h.mapa(-14.5, -6, n % 8 < 4 ? ['cc......', 'Ccc.....', '.Cbc....', '.Cbbcc..', '..cbbbcc', '..cbbbba', '.Cbbca..', 'Cbca....', 'cca.....'] : ['.cc.....', '.Ccc....', '..Cbc...', '..Cbcc..', '..cbbbcc', '..cbbbba', '..Cbca..', '.Cbca...', '.cca....']),
  };
  const ESPALDA_SOBRE = { // van por encima del tanque
    mochila: h => { h.mapa(-11.5, -5, ['.RRRRr.', '.rrrrre', '.NNNNn.', 'NNnnnnm', 'NnnyynM', 'NnnnnnM', 'mNNNnmM', 'mNnnnmM', '.mmmmm.'], 1, { M: PAL.m }); },
    cohetes: (h, s, n, thr) => { for (const x of [-12, -9]) { h.mapa(x, -6, ['.r.', 'Rre', 'wwW', 'wcW', 'wwW', 'rre', 'wwW', 'wwW', 'rwe', 'r.e']); const k = (thr ? 3 : 1) + (n & 1); h.r(x + 1, 3, 1, k, PAL.f); h.r(x + 1, 3, 1, Math.max(1, k - 1), PAL.F); } },
  };

  // =====================================================================
  //  Cara (pantalla x -3.5…2.5, y -7…-3.4)
  // =====================================================================
  const CARA = {
    bigote: h => h.mapa(-3.5, -4.5, ['..nn..nn..', '.nnnnnnnn.', 'mnnnmmnnnm', 'mm......mm'], 0.5),
    lentes: h => { for (const x of [-3.5, 0]) h.mapa(x, -7, ['rrrrrr', 'r....r', 'r....r', 'r....r', 'r....r', 'eeeeee'], 0.5); h.r(-4.5, -6.5, 1, 0.5, PAL.r); h.r(3, -6.5, 0.5, 0.5, PAL.r); },
    sol: h => { h.r(-4.5, -7, 8, 1, PAL.k); for (const x of [-3.5, 0]) h.mapa(x, -6.5, ['kkkkkk', 'kBBkkk', 'kBkkkk', 'kkkkkk', '.kkkk.'], 0.5); },
    bufanda: (h, s) => { const w = Math.round(s(2)) * 0.5; h.mapa(-9.5, -3 + w, ['.rrrr', 'wrrww', 'wree.']); h.mapa(-5.5, -4, ['RRwwRRwwRR', 'rrWWrrWWee']); },
    parche: h => { h.r(-4.5, -7.5, 8, 0.5, PAL.n); h.mapa(0, -7, ['nnnnn', 'nNnnm', 'nnnnm', 'nnnnm', 'nnnmm', '.mmm.'], 0.5); },
    colmillos: h => h.mapa(-3, -4, ['wwwwwwwww', '.wW...wW.', '.w.....w.'], 0.5),
    payaso: h => h.mapa(-2, -5, ['.RRr.', 'RwRrr', 'Rrrre', '.ree.'], 0.5),
    barba: h => h.mapa(T0, -4, ['LlLLLLlO', 'LlnnnnlO', 'LlllLllO', '.LlllLO.', '..LllO..', '...LO...']),
    monoculo: h => { h.mapa(-0.5, -7, ['.yyyy.', 'yY..yy', 'y....y', 'y....y', 'oy..yo', '.oooo.'], 0.5); for (let i = 0; i < 5; i++) h.r(2.5 + (i > 1 ? 0.5 : 0), -4 + i, 0.5, 0.5, PAL.y); h.r(3, 0.5, 0.5, 1, PAL.o); },
    mascara: h => { h.mapa(T0, -8, ['YYYYYYYY', 'yyyyyyyo', 'yyyyyyyo', 'yyyyyyyo', '.yyooyo.', '..yyyo..']); h.mapa(-3.5, -6.5, ['kkkk..kkkk', 'kckk..kckk', '.kkk..kkk.'], 0.5); h.r(-1.5, -4, 2, 0.5, PAL.k); h.r(-1, -6.5, 1, 2, PAL.o); },
    // nuevas
    rubor: h => { for (const x of [-3.5, 1]) h.mapa(x, -4.5, ['ppp', 'PpP'], 0.5); h.mapa(-1.5, -4.5, ['w...w', '.www.'], 0.5); },
    antifaz: h => h.mapa(T0, -7, ['rrrrrrrr', 'r..rr..e', 'r..rr..e', '.ee..ee.']),
    pico: h => h.mapa(-2.5, -5, ['.LlllO.', 'LlkllkO', 'lllllllO', '.OOOOO.'].map(r => r), 0.75),
    bigotitos: h => { h.mapa(-1, -4.5, ['pp', '.p'], 0.5); h.mapa(-1.5, -4, ['w.w.w', '.w.w.'], 0.5); for (const y of [-5, -4]) { h.r(-6.5, y, 2.5, 0.5, PAL.S); h.r(3, y, 2.5, 0.5, PAL.S); } },
    antigas: h => { h.mapa(T0, -5, ['.TTTTTT.', 'KTssssTt', 'KKskksKt', '.KskksK.', '..KKKK..']); h.mapa(-6.5, -4, ['Gg', 'gh', 'gh']); },
    santa: h => h.mapa(T0, -4, ['wwwwwwwW', 'wwWrrWwW', 'wwwwwwWW', 'wwWwwWwW', '.wwwwWW.', '..wWWW..']),
  };

  // =====================================================================
  //  Mirada (e = color de los ojos)
  // =====================================================================
  const OJOS = {
    redonda: ['.ee...ee.', 'ewee.ewee', 'ekke.ekke', 'eeee.eeee', '.ee...ee.'],
    sueno: ['...........', 'aaaa..aaaa', 'eeee..eeee', '.ee....ee.'],
    decidida: ['e........e', 'eee....eee', 'eeee..eeee', '.ewe..ewe.', '..ee..ee..'],
    chispa: ['eeee..eeee', 'wwee..wwee', 'wwee..wwee', 'eeew..eeew', '..........', '...eeee...'],
    ciclope: ['..eeee..', '.ewweee.', 'eewkkeee', 'eeekkeee', '.eeeeee.', '..eeee..'],
    equis: ['e.e....e.e', '.e......e.', 'e.e....e.e'],
    corazon: ['.e.e...e.e.', 'eweee.eweee', 'eeeee.eeeee', '.eee...eee.', '..e.....e..'],
    estrella: ['..e....e..', 'eeeee.eeeee', '.eee...eee.', '.e.e...e.e.'],
    guino: ['........e..', 'ee.......e.', 'we......e..', 'ee.......e.', 'ee......e..'],
    contenta: ['.ee....ee.', 'e..e..e..e', 'e..e..e..e', '..........', '..eeeeee..'],
    gato: ['.ek....ke.', 'eeke..ekee', 'eeke..ekee', '.ek....ke.'],
    dinero: ['.eee..eee.', 'ee....ee..', '.ee....ee.', '..ee....ee', 'eee..eee..'],
    pixel: ['eee....eee', 'ewe....ewe', 'eee....eee', '..........', 'e.eeeeee.e'],
  };

  // =====================================================================
  //  Pintura (26×9 medios pixeles sobre la carrocería, x -6.5…6.5, y -1.5…3)
  // =====================================================================
  const HU = ['.k.k.', 'k.k.k', '.kkk.', '.kkk.'];
  const sello = (m, i, j, x, y) => { const f = m[j - y]; return f && f[i - x] && f[i - x] !== '.' ? f[i - x] : null; };
  const PINTURA = {
    puntos: (i, j) => ((i >> 1) + (j >> 1)) % 3 === 0 && (j >> 1) % 2 === 0 ? '#ffffff' : null,
    zigzag: (i, j, hi, lo) => { const k = Math.abs(((i >> 1) % 6) - 3) * 1; const y = (j >> 1) * 1; return y === k ? '#ffffff' : y === k + 1 ? lo : null; },
    corazones: (i, j) => { const q = sello(['RR.rr', 'Rrrrr', '.rrr.', '..r..'], i % 7, j, 1, (i / 7 | 0) & 1 ? 4 : 1); return q && ({ R: '#ffd0dc', r: '#ff4a7a' })[q]; },
    camuflaje: (i, j) => { const k = (Math.sin((i >> 1) * 1.3 + (j >> 1) * 0.7) + Math.sin((j >> 1) * 1.9 - (i >> 1) * 0.6)) / 2; return k > 0.35 ? '#4a5a2c' : k < -0.4 ? '#2e3a1e' : k > 0 ? '#8a8a4a' : null; },
    circuito: (i, j) => { const f = ['..........................', '.CC......cccccc.....CC....', '.CCccc...c....c.....CCccc.', '.....c...c....c.........c.', '.....ccccc...CC...cccccc..', '.............CC...c.......', '.cccccc...........c..CC...', '......cccccccccccccccCC...'][j]; return f && ({ C: '#d8fff0', c: '#3fd8a0' })[f[i]]; },
    calavera: (i, j) => { const q = sello(['..wwwwww..', '.wwwwwwww.', '.wkkwwkkw.', '.wkkwwkkw.', '.wwwkkwww.', '..wwwwww..', '..w.ww.w..'], i, j, 8, 1); return q ? PAL[q] : (j === 3 || j === 4) && (i === 3 || i === 4 || i === 21 || i === 22) ? '#ffffff' : null; },
    runas: (i, j) => { const m = [['c.c', 'ccc', 'c..', 'c..', 'c..'], ['.c.', 'ccc', '.c.', '.c.', 'c.c'], ['cc.', 'c.c', 'cc.', 'c.c', 'c.c'], ['c.c', 'c.c', '.c.', 'c.c', 'c.c']], n = Math.floor(i / 5); return n < 5 && sello(m[n % 4], i % 5, j, 1, 2) ? '#7fe8ff' : null; },
    escarcha: (i, j) => { const L = [4, 2, 5, 3, 2, 6, 3, 4, 2, 5, 3, 6, 2]; const n = L[i >> 1]; return j < 2 ? '#ffffff' : j < n ? '#e4f8ff' : j < n + 1 ? '#9fdcf4' : null; },
    escamas: (i, j, hi, lo) => { const f = Math.floor(j / 3), x = (i + (f & 1) * 2) % 4, y = j % 3; return y === 2 ? (x === 0 ? null : lo) : y === 0 && x && x < 3 ? hi : x === 0 ? lo : null; },
    tigre: (i, j) => { const x = i % 8; return (j < 5 && (x === 1 || x === 2) && (j < 3 || x === 2)) || (j > 3 && (x === 5 || x === 6) && (j > 5 || x === 5)) ? '#1a120c' : null; },
    cosmos: (i, j) => { const k = Math.sin(i * 0.35 + j * 0.5) + Math.sin(j * 0.9 - i * 0.18), q = (i * 7 + j * 13) % 37; return q === 0 ? '#ffffff' : q === 5 ? '#ffe14a' : k > 1.1 ? '#b04ac0' : k > 0.5 ? '#6a2f9a' : k < -1 ? '#2a3a90' : '#1c1040'; },
    // nuevas
    ladrillo: (i, j, hi, lo) => { const f = Math.floor(j / 3); return j % 3 === 2 || (i + (f & 1) * 3) % 6 === 5 ? lo : j % 3 === 0 && (i + (f & 1) * 3) % 6 === 0 ? hi : null; },
    olas: (i, j) => { const y = j - [0, 0, 1, 2, 2, 2, 1, 0][i % 8]; return y === 1 || y === 2 ? '#ffffff' : y > 2 ? (y > 4 ? '#1f6ab0' : '#3fa4e0') : null; },
    panal: (i, j, hi, lo) => { const f = Math.floor(j / 4), x = (i + (f & 1) * 3) % 6, y = j % 4; return (y === 0 && x > 1 && x < 5) || (y > 0 && (x === 0 || x === 1 && y === 3)) ? lo : y === 1 && x === 2 ? hi : null; },
    flores: (i, j) => { const n = Math.floor(i / 6), q = sello(['.w.', 'wyw', '.w.'], i % 6, j, 1, n & 1 ? 4 : 1); return q ? PAL[q] : sello(['g'], i % 6, j, 4, n & 1 ? 2 : 6) ? PAL.h : null; },
    arcoiris: (i, j) => ['#ff5a5a', '#ff9a3a', '#ffe14a', '#5ad46a', '#4aa4f0', '#9a6af0'][Math.min(5, (j / 1.5) | 0)],
    huellas: (i, j) => { const n = Math.floor(i / 7); return sello(HU, i % 7, j, 1, n & 1 ? 4 : 1) ? '#3a2418' : null; },
    peces: (i, j) => { const n = Math.floor(i / 9), q = sello(['c.CCc.', 'ccccka', 'c.aaa.'], i % 9, j, 1, n & 1 ? 5 : 1); return q ? PAL[q] : null; },
    rayos: (i, j) => { const q = sello(['..Yy', '.Yy.', 'YYyy', '..y.', '.y..', 'y...'], i % 9, j, 2, 1); return q ? PAL[q] : null; },
    ajedrez: (i, j, hi, lo) => ((i >> 1) + (j >> 1)) & 1 ? hi : lo,
  };

  // =====================================================================
  //  Estelas (dibujos de 7×7)
  // =====================================================================
  const ESTELA = {
    corazones: ['.RR.rr.', 'RrrrrrE', 'RrrrrrE', '.rrrrE.', '..rrE..', '...E...'], estrellas: ['...Y...', '...Y...', '.YYYyy.', 'YYyyyyo', '..yyo..', '.yo.yo.', '.o...o.'],
    burbujas: ['..CCC..', '.C...c.', 'C.w...c', 'C.....c', 'c.....a', '.c...a.', '..caa..'], copos: ['...w...', '.w.C.w.', '..wCw..', 'wCCwCCw', '..wCw..', '.w.C.w.', '...w...'],
    polvo: ['...Y...', '..YyY..', '...o...'], fuego: ['...r...', '..rr.r.', '.rffrr.', '.rfFfr.', 'rfFYFfr', 'rfYwYfr', '.rfFfr.'],
    notas: ['..vvvvv', '..VVVVv', '..v...v', '..v...v', '.vv..vv', 'Vvv.Vvv', '.v...v.'], huellas: ['.n...n.', '.n.n.n.', 'n..n..n', 'n.nnn.n', '..nnnn.', '.nnnnn.', '..n.n..'],
    monedas: ['..YYy..', '.Yyyyo.', 'YyoYyyo', 'YyoYyyo', 'YyoYyyo', '.yyyyo.', '..ooo..'], rayos: ['...YYy.', '..YYy..', '.YYy...', 'YYYyyy.', '...Yy..', '..Yy...', '..y....'],
    peces: ['.......', 'c..CCc.', 'cccccck', 'accccca', 'a..aaa.'], humo: ['..SSs..', '.SSsss.', 'SSssssT', 'SssssTT', '.ssTTT.', '..TTT..'],
  };
  const HOJA = [['...Gg..', '..Gggg.', '.GgGggh', '.gGgghh', '.gggh..', 'n......'], ['...Yy..', '..Yyyo.', '.YyYyoo', '.yYyyoo', '.yyoo..', 'n......'], ['...Ll..', '..LllO.', '.LlLlOO', '.lLllOO', '.llOO..', 'n......']];
  const estCv = {};

  G.Piezas = {
    GORRO, ESPALDA, ESPALDA_SOBRE, CARA, OJOS, PINTURA, ESTELA, PAL, Hoja,
    tapa: k => TAPA.has(k),
    pintura(c, kind, hi, lo) { const f = PINTURA[kind]; if (!f) return false; poner(c, 'p' + kind + hi + lo, 0, h => { for (let j = 0; j < 9; j++) for (let i = 0; i < 26; i++) { const col = f(i, j, hi, lo); if (col) h.r(-6.5 + i / 2, -1.5 + j / 2, 0.5, 0.5, col); } }); return true; },
    gorro(c, kind, t) { const f = GORRO[kind]; if (f) poner(c, 'g' + kind, t, f); },
    espalda(c, kind, t) { const f = ESPALDA[kind]; if (f) poner(c, 'e' + kind, t, f); },
    sobre(c, kind, t, thr) { const f = ESPALDA_SOBRE[kind]; if (f) poner(c, 's' + kind + (thr ? 1 : 0), t, (h, s, n) => f(h, s, n, thr)); },
    cara(c, kind, t) { const f = CARA[kind]; if (f) poner(c, 'c' + kind, t, f); },
    ojos(c, kind, e, t) {
      if (kind === 'visor') { poner(c, 'ovisor' + e, t, (h, s) => { h.r(-3, -6, 5, 1.5, e); h.r(-3 + Math.round((s(1) * 0.5 + 0.5) * 8) / 2, -6, 1, 1.5, '#ffffff'); }); return true; }
      if (kind === 'espiral') { poner(c, 'oesp' + e, t, (h, s, n) => { for (let i = 0; i < 6; i++) { const k = 1 + ((i * 7 + n * 3) % 5) * 0.5; h.r(-3.5 + i, -4 - k, 0.5, k, e); } }); return true; }
      const m = OJOS[kind]; if (!m) return false;
      const w = Math.max(...m.map(r => r.length)) / 2, x = -0.5 - Math.round(w) / 2, col = { e, a: '#2f4a5a' };
      poner(c, 'o' + kind + e, t, (h, s, n) => { h.mapa(kind === 'ciclope' ? x + Math.round(s(1)) * 0.5 : x, -6.5, m, 0.5, col); if (kind === 'sueno') h.mapa(4 + (n >> 2) * 0.5, -10 - (n >> 1) * 0.5, ['eee', '.e.', 'eee'], 0.5, col); });
      return true;
    },
    estela(c, kind, x, y, s, n) {
      if (kind === 'arcoiris') { const col = ['#ff5a5a', '#ff9a3a', '#ffe14a', '#5ad46a', '#4aa4f0', '#9a6af0'][n % 6]; c.fillStyle = col; c.fillRect(Math.round(x - s * 0.3), Math.round(y - s * 0.3), Math.round(s * 0.6), Math.round(s * 0.6)); return; }
      const v = kind === 'hojas' ? n % 3 : 0, k = kind + v, m = kind === 'hojas' ? HOJA[v] : ESTELA[kind]; if (!m) return;
      let cv = estCv[k];
      if (!cv) { cv = estCv[k] = document.createElement('canvas'); cv.width = cv.height = 7; const q = cv.getContext('2d'); m.forEach((r, j) => [...r].forEach((a, i) => { if (a !== '.') { q.fillStyle = a === 'E' ? PAL.e : PAL[a]; q.fillRect(i, j, 1, 1); } })); }
      const sm = c.imageSmoothingEnabled; c.imageSmoothingEnabled = false; const z = Math.max(7, Math.round(s)); c.drawImage(cv, Math.round(x - z / 2), Math.round(y - z / 2), z, z); c.imageSmoothingEnabled = sm;
    },
    // dibujo suelto por letras, para el pueblo y los minijuegos: g = lado del pixel
    dibujo(c, x, y, filas, g, otra, espejo) { const w = filas[0].length; for (let j = 0; j < filas.length; j++) for (let i = 0; i < filas[j].length;) { const a = filas[j][i]; if (a === '.' || a === ' ') { i++; continue; } let e = i + 1; while (filas[j][e] === a) e++; c.fillStyle = (otra && otra[a]) || PAL[a] || a; c.fillRect(Math.round(x + (espejo ? w - e : i) * g), Math.round(y + j * g), Math.ceil((e - i) * g), Math.ceil(g)); i = e; } },
  };
})();
