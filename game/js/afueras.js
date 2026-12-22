// afueras.js — Vida en la superficie: pasear con el robot, Tuerca (la perrita), y las Afueras
// con el lago (pesca), Don Topo (mercader) y la Feria del Topo. G.Afueras.
(function () {
  const G = (window.G = window.G || {});
  const D = () => G.Data, PZ = () => G.Piezas;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  let ui = null; // ayudantes que presta ui.js

  // =====================================================================
  //  Datos
  // =====================================================================
  const FORMA = {
    chico: ['.........', 'A..AAAa..', 'aAAaaaaka', '.aaBBBBa.', 'a..bbb...'],
    alto: ['....AAA...', 'A..AAAAa..', 'aAAAaaaaa.', '.AaaCaaaka', '.aaaCaaaaa', 'aaaBBBBBa.', 'a..BBBbb..', '....bbb...'],
    largo: ['..............', 'A...AAAAAAa...', 'aA.AAaaaaaaaa.', '.aAaaCaaCaaaka', '.aaaaaaaaaaaaa', 'aa.BBBBBBBBBb.', 'a...bbbbbbb...'],
    bagre: ['....AA........', 'A..AAAAAAAa...', 'aAAAaaaaaaaa..', '.aaaaaaaaaakaC', 'aaBBBBBBBBaaC.', 'a..bbbbbbb..C.'],
    globo: ['...C.C.C..', '..AAAAAa.C', 'A.AAaaaaa.', 'aAAaaaakaa', 'aaaBBBBaaa', 'a.BBBBBBb.', '.C.bbbb.C.', '...C.C....'],
    anguila: ['....AAA.......', '...AaaaA...AAa', 'A.Aaa.aaA.Aaka', 'aAaa...aaAaaaa', '.aa.....aaaBB.'],
    ajolote: ['.........C.C..', '..........CaaC', 'A...AAAAAAaaaa', 'aAAAaaaaaaakak', '.aaaaaaaaaaaaa', '...a.a..a.aBB.', '..a..a..a..a..'],
    abuelo: ['.....AAAAA......', 'A...AAAAAAAa....', 'aA.AAaaCaaaaaa..', 'aAAAaaaCaaaaaaa.', '.AaaaCaaaCaaakaa', '.aaaaCaaaCaaaaaa', 'aAaBBBBBBBBBaCC.', 'aa.BBBBBBBBBb.CC', 'a...bbbbbbb..C..'],
  };
  const col = (A, a, B, b, C) => ({ A, a, B, b, C: C || A });
  const PECES = {
    charal:   { name: 'Charal', w: 20, dif: 0.7, $: 20, f: 'chico', c: col('#e8f0f8', '#a8b8c8', '#ffffff', '#c8d4e0') },
    mojarra:  { name: 'Mojarra', w: 18, dif: 0.9, $: 30, f: 'alto', c: col('#b8d88a', '#6a9a4a', '#f0f4c8', '#c8cc90', '#3f6a30') },
    carpa:    { name: 'Carpa', w: 15, dif: 1, $: 40, f: 'largo', c: col('#d8a868', '#a87038', '#f4dca8', '#c8a468', '#704418') },
    bagre:    { name: 'Bagre', w: 13, dif: 1.15, $: 60, f: 'bagre', c: col('#7a8494', '#4a5262', '#c4c8cc', '#9298a2', '#c4c8cc') },
    trucha:   { name: 'Trucha', w: 12, dif: 1.3, $: 80, f: 'largo', c: col('#8ac0b0', '#4a8a80', '#ffc0b0', '#e09080', '#d8506a') },
    ajolote:  { name: 'Ajolote', w: 9, dif: 1.35, $: 150, f: 'ajolote', c: col('#ffd8e4', '#f0a0b8', '#fff0f4', '#e8b0c0', '#d8406a') },
    globo:    { name: 'Pez globo', w: 8, dif: 1.5, $: 180, f: 'globo', c: col('#ffe08a', '#e0a838', '#ffffff', '#d8d8c8', '#a06a18') },
    anguila:  { name: 'Anguila', w: 7, dif: 1.6, $: 220, f: 'anguila', c: col('#8a90e0', '#4a4aa0', '#c8ccff', '#9094d0') },
    linterna: { name: 'Pez linterna', w: 6, dif: 1.65, $: 300, f: 'bagre', c: col('#5a4a8a', '#2e2454', '#7a6ab0', '#4a3c78', '#b0ff6a') },
    cristal:  { name: 'Pez de cristal', w: 5, dif: 1.8, $: 500, f: 'alto', c: col('#e8fdff', '#7adcf0', '#ffffff', '#b0ecf8', '#c8a0ff') },
    dorado:   { name: 'Pez dorado', w: 4, dif: 1.92, $: 800, f: 'alto', c: col('#fff6b0', '#ffc92e', '#fffbe0', '#e0a01a', '#ffffff') },
    abuelo:   { name: 'El Abuelo', w: 3, dif: 2.08, $: 2000, f: 'abuelo', c: col('#6a9a8a', '#33604f', '#c8d8b0', '#8aa880', '#e8f0e0') },
  };
  const AYUDAS = {
    pila:    { name: 'Pila extra', icon: '🔋', desc: '+25% de batería', base: 260 },
    chaleco: { name: 'Chaleco', icon: '🛡️', desc: '+2 corazones', base: 240 },
    aceite:  { name: 'Aceite fino', icon: '🛢️', desc: 'El regreso gasta 25% menos', base: 220 },
    lupa:    { name: 'Lupa', icon: '🔍', desc: 'El radar llega 4 bloques más lejos', base: 180 },
    cafe:    { name: 'Café cargado', icon: '☕', desc: 'Cavas 25% más rápido', base: 230 },
    trebol:  { name: 'Trébol', icon: '🍀', desc: 'Vendes todo 12% más caro', base: 280 },
  };
  const CEBOS = 8, CEBO_PAQ = 5, CEBO_PRECIO = 600, PREMIOS = 3;
  const precioAyuda = k => Math.round(AYUDAS[k].base * (1 + (G.state.bestDepth || 0) / 250) / 10) * 10;

  function hoy() { // lo que se renueva cada día
    const s = G.state, day = ui.todayKey();
    if (!s.surf || s.surf.day !== day) {
      const ks = Object.keys(AYUDAS).sort(() => Math.random() - 0.5).slice(0, 3), L = D().LOOK, ropa = [];
      for (const c in L) for (const id in L[c].items) if (L[c].items[id].price && !(s.ownedLooks || []).includes(c + ':' + id)) ropa.push(c + ':' + id);
      s.surf = { day, bait: CEBOS, moles: PREMIOS, shop: ks, sold: [], ropa: ropa.length ? ropa[Math.floor(Math.random() * ropa.length)] : null };
    }
    return s.surf;
  }
  const verDinero = () => { const b = document.querySelector('#modal-panel .pf-money b'); if (b) b.textContent = ui.fmt$(G.state.money); };
  function ganar(v) { G.state.money += v; G.state.totalEarned += v; verDinero(); }
  // avisa si algo de lo hecho en la superficie desbloqueó piezas
  function conEstreno(fn) {
    const antes = D().unlockedLooks(G.state); fn();
    const nue = D().unlockedLooks(G.state).filter(k => !antes.includes(k));
    if (nue.length) {
      if (Array.isArray(G.state.seenLooks)) G.state.seenLooks.push(...nue.filter(k => !G.state.seenLooks.includes(k)));
      ui.toast('🎨 ¡Nuevo para tu robot! <b>' + nue.map(k => { const [c, id] = k.split(':'); return D().LOOK[c].items[id].name; }).join(', ') + '</b>', 'good'); ui.snd('buy');
    }
    G.save(); return nue;
  }

  // =====================================================================
  //  Paseo por el pueblo
  // =====================================================================
  const P = { x: 0, y: 0, vy: 0, dir: 1, zona: 0, paso: 0, listo: false, anda: 0 };
  const T = { x: 0, y: 0, vy: 0, dir: 1, paso: 0, quieta: 0, ladra: 0, feliz: 0 };
  let corazones = [], cerca = null, salto = 0;
  const LUGAR = { pesca: ['Lago', 0.2], mercader: ['Don Topo', 0.52], feria: ['Feria del Topo', 0.81] };

  function entrar(L) { // al llegar al pueblo el robot espera junto a la mina
    P.x = L.mina - L.bw * 0.62; P.y = 0; P.vy = 0; P.dir = 1; P.zona = 0; P.listo = true; T.x = P.x - L.bw * 0.4; T.y = 0; T.dir = 1; corazones = []; hoy();
    G.state.runBoosts = [];
  }
  function cambiar(z) { P.zona = z; P.x = z ? 44 : G.W - 44; T.x = P.x + (z ? -30 : 30); P.dir = z ? 1 : -1; ui.fundido(); ui.snd('step'); }
  function acariciar() {
    if (T.feliz > 0) return;
    T.feliz = 1.4; T.vy = -170; ui.snd('dog');
    for (let i = 0; i < 5; i++) corazones.push({ x: T.x + (Math.random() - 0.5) * 30, y: -40 - Math.random() * 14, vy: -26 - Math.random() * 20, l: 1.2 });
    conEstreno(() => { G.state.pets = (G.state.pets || 0) + 1; });
  }
  function pasear(dt, L, rects) {
    const k = G.held, p = G.input.pressed, v = L.bw * 1.5;
    const mx = (k.right() ? 1 : 0) - (k.left() ? 1 : 0);
    if (mx) { P.x += mx * v * dt; P.dir = mx; P.paso += dt * 14; P.anda = 0.12; if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); } else P.anda = Math.max(0, P.anda - dt);
    if ((p.ArrowUp || p.KeyW) && P.y === 0) { P.vy = -L.bw * 2.3; salto = 1; ui.snd('jump'); }
    P.vy += L.bw * 7 * dt; P.y = Math.min(0, P.y + P.vy * dt); if (P.y === 0) P.vy = 0;
    if (P.zona === 0) { P.x = Math.max(24, P.x); if (P.x > G.W - 12) return cambiar(1); } else { P.x = Math.min(G.W - 30, P.x); if (P.x < 12) return cambiar(0); }
    // Tuerca sigue al robot, se sienta si él se queda quieto y a veces ladra
    const d = P.x - P.dir * L.bw * 0.36 - T.x;
    if (Math.abs(d) > 7) { const w = Math.sign(d) * Math.min(Math.abs(d) * 4, v * 1.1); T.x += w * dt; T.dir = Math.sign(d); T.paso += Math.abs(w) * dt * 0.12; T.quieta = 0; } else { T.quieta += dt; if (T.quieta > 0.3) T.dir = P.x > T.x ? 1 : -1; }
    T.vy += 760 * dt; T.y = Math.min(0, T.y + T.vy * dt); if (T.y === 0 && T.vy > 0) T.vy = 0;
    T.feliz = Math.max(0, T.feliz - dt);
    for (const h of corazones) { h.y += h.vy * dt; h.l -= dt; } corazones = corazones.filter(h => h.l > 0);
    if (p.KeyF) acariciar();
    cerca = null; let dm = L.bw * 0.5;
    for (const q in rects) if (q !== 'robot' && q !== 'perra' && q !== 'ir') { const r = rects[q], e = Math.abs(r.x + r.w / 2 - P.x); if (e < dm) { dm = e; cerca = q; } }
    if (cerca && (p.KeyE || p.ArrowDown || p.KeyS)) return cerca;
  }

  const PERRA = [
    ['.........n.n..', 'n........NNNN.', '.n......nNNkNN', '.nNNNNNNNNNNNk', '..NnnnnnyyYii.', '..Nnnnnnnoo...', '..nnmmmnnn....', '..n.m..n.m....', '..n.m..n.m....'],
    ['.........n.n..', '.........NNNN.', 'nn......nNNkNN', '..NNNNNNNNNNNk', '..NnnnnnyyYii.', '..Nnnnnnnoo...', '..nnmmmnnn....', '.n..m.n...m...', '.n...mn....m..'],
    ['.........n.n..', '........NNNNN.', '.......nNNkNNk', '.......NNNNNN.', 'n.....NNyyYi..', '.n...NNnnno...', '..nNNNnnnn....', '..Nnnnm.n.....', '..nnnnm.nn....'],
  ];
  function pintarPaseo(ctx, L, gy, t, rects) {
    const u = L.u, e = Math.max(0.9, L.bw / 150);
    const f = T.quieta > 1.2 && T.y === 0 ? 2 : T.quieta > 0 ? 0 : Math.floor(T.paso) & 1, m = PERRA[f], w = m[0].length * u, h = m.length * u;
    PZ().dibujo(ctx, T.x - w / 2, gy + 4 + T.y - h, f === 2 && Math.sin(t * 8) > 0 ? m.map((r, i) => (i === 4 ? '.' + r.slice(1) : i === 3 ? 'n' + r.slice(1) : r)) : m, u, null, T.dir < 0);
    rects.perra = { x: T.x - w / 2 - 6, y: gy - h - 10, w: w + 12, h: h + 16 };
    ui.drawRobot(ctx, P.x, gy + 4 + P.y, e, { dir: P.dir, treadPhase: P.anda > 0 ? P.paso : 0, expression: P.y < 0 || T.feliz > 0 ? 'happy' : 'normal' });
    const lk = G.state.look.estela; // la estela también se luce en el pueblo
    if (lk && lk !== 'nada' && P.anda > 0) for (let i = 0; i < 4; i++) { const q = (t * 1.6 + i / 4) % 1; ctx.globalAlpha = 1 - q; PZ().estela(ctx, lk, P.x - P.dir * (L.bw * 0.2 + q * L.bw * 0.5), gy - 14 - (i % 3) * 12 + P.y, 7 * u * 0.8, i); } ctx.globalAlpha = 1;
    rects.robot = { x: P.x - 34 * L.s, y: gy - 62 * L.s + P.y, w: 68 * L.s, h: 62 * L.s };
    for (const c of corazones) { ctx.globalAlpha = clamp(c.l * 2, 0, 1); PZ().estela(ctx, 'corazones', c.x, gy + c.y, 7 * Math.max(1, u - 1), 0); } ctx.globalAlpha = 1;
  }

  // =====================================================================
  //  Dibujo de las Afueras (en el lienzo pequeño: 1 unidad = 1 pixel del pueblo)
  // =====================================================================
  const q4 = (c, x, y, w, h, k) => { c.fillStyle = k; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const tabla = (c, x, y, w, h, p) => { q4(c, x, y, w, h, p[1]); q4(c, x, y, w, 1, p[0]); q4(c, x, y + h - 1, w, 1, p[2]); };
  const MAD = ['#c8894a', '#8f5a2c', '#5a3418'];
  const TOPO = ['...NNnnn...', '..NnnnnnnM.', '.NnwknwknM.', '.NnkknkknM.', '.NnnpppnnM.', '.nnnwwwnnM.', 'PNnnnnnnnMp', '.pnnnnnnMp.'];
  const M2 = { M: '#5a3418' };
  function lago(c, X, Y, t) {
    const R = 46;
    for (let j = 0; j < 15; j++) { const w = Math.round(R * Math.sqrt(1 - ((j - 1) / 14) ** 2 * 0.85)); q4(c, X - w - 2, Y + 1 + j, w * 2 + 4, 1, '#5a4030'); q4(c, X - w, Y + 1 + j, w * 2, 1, j < 1 ? '#a8ecf8' : j < 4 ? '#4ab4d8' : j < 9 ? '#2f88b8' : '#1f5f90'); }
    for (let i = 0; i < 9; i++) { const a = Math.sin(t * 0.8 + i * 1.7) * 3; q4(c, X - 38 + i * 9 + a, Y + 4 + (i * 5) % 9, 4 + (i % 3), 1, i % 2 ? '#8adcf0' : '#6ac4e4'); }
    for (const [x, y] of [[-26, 5], [-14, 9], [22, 8]]) { q4(c, X + x, Y + y, 8, 2, '#4fa53c'); q4(c, X + x + 1, Y + y, 5, 1, '#a8e88a'); q4(c, X + x + 5, Y + y, 1, 2, '#2f88b8'); } q4(c, X - 12, Y + 7, 3, 2, '#ffc0de'); q4(c, X - 11, Y + 7, 1, 1, '#ffc92e');
    for (const [x, h] of [[-47, 13], [-44, 17], [-41, 11], [42, 12], [45, 16]]) { const s = Math.round(Math.sin(t * 1.2 + x) * 0.8); q4(c, X + x, Y + 3 - h, 1, h, '#4f8a3a'); q4(c, X + x + s, Y + 1 - h, 1, 3, '#4f8a3a'); q4(c, X + x + s - 1, Y - h - 2, 3, 5, '#7a4a22'); q4(c, X + x + s - 1, Y - h - 2, 1, 5, '#a86a38'); }
    // muelle
    for (const x of [2, 14, 26]) { q4(c, X + x, Y - 3, 2, 13, '#5a3418'); q4(c, X + x, Y - 3, 1, 13, '#7a4a22'); }
    tabla(c, X - 1, Y - 4, 44, 3, MAD); for (let x = 4; x < 44; x += 6) q4(c, X - 1 + x, Y - 4, 1, 3, '#5a3418');
    tabla(c, X + 30, Y - 12, 8, 8, ['#a3aab5', '#6b717d', '#3e434c']); q4(c, X + 31, Y - 14, 6, 2, '#4ab4d8'); // cubeta
    q4(c, X + 4, Y - 26, 1, 22, '#8f5a2c'); for (let i = 0; i < 16; i++) q4(c, X + 4 - i, Y - 26 - Math.round(Math.sin(i / 16 * 1.6) * 5), 1, 1, '#c8894a'); q4(c, X - 12, Y - 30, 1, 34 + Math.round(Math.sin(t * 2)), '#e8edf4'); q4(c, X - 13, Y + 4 + Math.round(Math.sin(t * 2)), 3, 2, '#d93a34');
    const s = (t % 7) / 0.9; if (s < 1) { const x = X - 34 + s * 16, y = Y + 2 - Math.sin(s * Math.PI) * 16; PZ().dibujo(c, x, y, FORMA.chico, 1, PECES.carpa.c); }
  }
  function carreta(c, X, Y, t) {
    for (let i = 0; i < 14; i++) { const o = i & 1, w = 4; q4(c, X - 28 + i * w, Y - 42, w, 9, o ? '#f4ead0' : '#4a8a5a'); q4(c, X - 28 + i * w, Y - 33, w, 2, o ? '#d8c8a0' : '#2c6a3c'); q4(c, X - 27 + i * w, Y - 31, w - 2, 1, o ? '#d8c8a0' : '#2c6a3c'); q4(c, X - 28 + i * w, Y - 42, w, 1, o ? '#ffffff' : '#7ac08a'); }
    for (const x of [-26, 24]) { q4(c, X + x, Y - 33, 2, 20, '#7a4a22'); q4(c, X + x, Y - 33, 1, 20, '#a86a38'); }
    q4(c, X - 24, Y - 31, 48, 16, 'rgba(30,16,30,.55)');
    PZ().dibujo(c, X - 6, Y - 25 + Math.round(Math.sin(t * 2)), TOPO, 1, M2); q4(c, X - 5, Y - 28 + Math.round(Math.sin(t * 2)), 10, 2, '#5a3a78'); q4(c, X - 3, Y - 31 + Math.round(Math.sin(t * 2)), 6, 3, '#7a54a0');
    tabla(c, X - 29, Y - 16, 58, 11, MAD); for (let x = 6; x < 58; x += 8) q4(c, X - 29 + x, Y - 15, 1, 9, '#5a3418');
    for (const [x, a, b] of [[-23, '#ff8a7a', '#d93a34'], [-17, '#8ac4ff', '#3a7ad9'], [12, '#fff2a0', '#ffc92e'], [18, '#a8e88a', '#4fa53c']]) { q4(c, X + x, Y - 21, 4, 5, b); q4(c, X + x, Y - 21, 1, 5, a); q4(c, X + x + 1, Y - 23, 2, 2, '#c4cede'); }
    for (const x of [-18, 18]) { for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { const d = i * i + j * j; if (d <= 38 && (d > 20 || !i || !j)) q4(c, X + x + i, Y - 5 + j, 1, 1, d > 30 ? '#3a2414' : '#a86a38'); } q4(c, X + x - 1, Y - 6, 3, 3, '#ffc92e'); }
    q4(c, X + 21, Y - 31, 1, 4, '#22262d'); q4(c, X + 19, Y - 27, 5, 6, '#ffc92e'); q4(c, X + 20, Y - 26, 3, 3, '#fff6c0');
  }
  function carpa(c, X, Y, t) {
    for (let j = 0; j < 16; j++) { const w = 5 + j * 1.65; for (let i = -Math.round(w); i < w; i++) q4(c, X + i, Y - 58 + j, 1, 1, Math.floor((i / w + 1) * 4) & 1 ? (j < 2 ? '#ffffff' : '#f4ead0') : (i < -w * 0.5 ? '#ff6a5a' : '#d93a34')); }
    for (let i = 0; i < 9; i++) { q4(c, X - 31 + i * 7, Y - 42, 7, 3, i & 1 ? '#f4ead0' : '#d93a34'); q4(c, X - 30 + i * 7, Y - 39, 5, 2, i & 1 ? '#d8c8a0' : '#8f1c20'); }
    q4(c, X, Y - 66, 1, 8, '#8f5a2c'); const f = Math.round(Math.sin(t * 5)); q4(c, X + 1, Y - 66, 5, 2, '#ffc92e'); q4(c, X + 5, Y - 66 + f, 3, 2, '#e0a020');
    for (const x of [-29, 27]) { q4(c, X + x, Y - 40, 3, 40, '#8f5a2c'); q4(c, X + x, Y - 40, 1, 40, '#c8894a'); }
    q4(c, X - 26, Y - 38, 53, 22, '#3a2050'); for (let i = 0; i < 8; i++) q4(c, X - 24 + i * 7, Y - 36, 2, 2, ['#ffe14a', '#ff8a7a', '#8ac4ff', '#a8e88a'][(i + Math.floor(t * 3)) % 4]);
    for (let i = 0; i < 3; i++) { const h = Math.max(0, Math.sin(t * 1.7 + i * 2.1)) * 9, x = X - 21 + i * 16; if (h > 1) { c.save(); c.beginPath(); c.rect(Math.round(x) - 1, Y - 33, 13, 17); c.clip(); PZ().dibujo(c, x, Math.round(Y - 16 - h), TOPO, 1, M2); c.restore(); } }
    tabla(c, X - 30, Y - 17, 61, 17, ['#ff8a7a', '#b8302c', '#6a1418']); for (let i = 0; i < 6; i++) { q4(c, X - 26 + i * 10, Y - 13, 4, 4, '#ffc92e'); q4(c, X - 25 + i * 10, Y - 12, 2, 2, '#fff2a0'); q4(c, X - 21 + i * 10, Y - 7, 4, 4, '#f4ead0'); }
  }
  function pintarZona(pctx, L, gy, t, rects) {
    const u = L.u, Y = Math.round(gy / u) + 1, W = G.W / u;
    pctx.save(); pctx.setTransform(1, 0, 0, 1, 0, 0);
    lago(pctx, Math.round(W * LUGAR.pesca[1]), Y, t); carreta(pctx, Math.round(W * LUGAR.mercader[1]), Y, t); carpa(pctx, Math.round(W * LUGAR.feria[1]), Y, t);
    pctx.restore();
    for (const k in LUGAR) { const h = (k === 'feria' ? 68 : k === 'pesca' ? 34 : 46) * u, w = (k === 'pesca' ? 96 : 66) * u; rects[k] = { x: G.W * LUGAR[k][1] - w / 2, y: gy - h, w, h: h + (k === 'pesca' ? 16 * u : 0) }; }
  }

  // =====================================================================
  //  Minijuegos: lienzo de 240×136 ampliado, con el mismo reloj del juego
  // =====================================================================
  const MW = 240, MH = 136; let juego = null;
  const raton = { x: 0, y: 0, down: false, click: false };
  function lienzo(body) {
    const cv = document.createElement('canvas'); cv.width = MW; cv.height = MH; cv.className = 'mini-cv'; body.appendChild(cv);
    { const r = window.devicePixelRatio || 1, n = Math.floor(cv.getBoundingClientRect().width * r / MW); if (n >= 1) cv.style.width = n * MW / r + 'px'; } // escala entera: pixeles parejos
    const pos = e => { const r = cv.getBoundingClientRect(); raton.x = (e.clientX - r.left) / r.width * MW; raton.y = (e.clientY - r.top) / r.height * MH; };
    cv.addEventListener('mousemove', pos); cv.addEventListener('mousedown', e => { pos(e); raton.down = raton.click = true; });
    raton.down = raton.click = false; if (document.activeElement) document.activeElement.blur();
    return cv;
  }
  window.addEventListener('mouseup', () => { raton.down = false; });
  function mini(dt) { if (!juego) return; if (!juego.cv.isConnected) { juego = null; return; } juego.tick(dt); if (juego) juego.draw(juego.cv.getContext('2d')); raton.click = false; }
  const letras = new Map();
  function texto(c, s, x, y, k, al) { // letra sin suavizar, para que combine con el dibujo
    k = k || '#fff2d8'; const id = k + s; let cv = letras.get(id);
    if (!cv) {
      if (letras.size > 300) letras.clear();
      cv = document.createElement('canvas'); let q = cv.getContext('2d', { willReadFrequently: true }); q.font = '10px "Profundo", monospace'; cv.width = Math.ceil(q.measureText(s).width) + 3; cv.height = 16;
      q = cv.getContext('2d', { willReadFrequently: true }); q.font = '10px "Profundo", monospace'; q.fillStyle = k; q.fillText(s, 1, 11);
      const d = q.getImageData(0, 0, cv.width, 16), n = document.createElement('canvas'); n.width = cv.width; n.height = 16; const m = n.getContext('2d');
      for (const [o, col] of [[1, '#1a0f0a'], [0, k]]) { m.fillStyle = col; for (let j = 0; j < 16; j++) for (let i = 0; i < cv.width; i++) if (d.data[(j * cv.width + i) * 4 + 3] > 120) m.fillRect(i + o, j + o, 1, 1); }
      cv = n; letras.set(id, cv);
    }
    c.drawImage(cv, Math.round(al === 'left' ? x : al === 'right' ? x - cv.width : x - cv.width / 2), Math.round(y) - 11);
  }

  // ---------- Pesca ----------
  function picar() { // las especies que faltan salen más
    const f = G.state.fish || {}, ks = Object.keys(PECES), pesos = ks.map(k => PECES[k].w * (f[k] ? 1 : 1.8)); let r = Math.random() * pesos.reduce((a, b) => a + b, 0);
    for (let i = 0; i < ks.length; i++) if ((r -= pesos[i]) <= 0) return ks[i]; return ks[0];
  }
  function nuevaPelea(k) { return { k, y: 0.4, v: 0, z: 0.35, zv: 0, prog: 0.38, meta: 0.5, cambio: 0, d: PECES[k].dif }; }
  // un paso de la pelea; devuelve 1 si lo sacaste, -1 si se fue
  function pelear(p, dt, aprieta) {
    p.cambio -= dt; if (p.cambio <= 0) { p.cambio = (0.35 + Math.random() * 1.1) / p.d; p.meta = clamp(p.y + (Math.random() - 0.5) * (0.5 + p.d * 0.38), 0.04, 0.96); }
    p.v += ((p.meta - p.y) * 9 * p.d - p.v * 4) * dt; p.y = clamp(p.y + p.v * dt, 0, 1);
    p.zv += (aprieta ? 2.6 : -2.3) * dt; p.z += p.zv * dt; const m = p.media = 0.155 - p.d * 0.018;
    if (p.z < m) { p.z = m; p.zv = Math.max(0, -p.zv * 0.3); } if (p.z > 1 - m) { p.z = 1 - m; p.zv = Math.min(0, -p.zv * 0.3); }
    p.dentro = Math.abs(p.y - p.z) <= m + 0.02; p.prog += (p.dentro ? 0.24 : -0.2 - p.d * 0.03) * dt;
    return p.prog >= 1 ? 1 : p.prog <= 0 ? -1 : 0;
  }
  function panelPesca(body) {
    const dia = hoy(), cv = lienzo(body), info = ui.el('div', 'mini-info'), alb = ui.el('div', 'album'); body.append(info, alb);
    let fase = 'lista', t = 0, espera = 0, pez = null, pelea = null, msg = '', tg = 0, tic = 0;
    const pie = () => {
      const f = G.state.fish || {}, n = Object.keys(f).length;
      info.innerHTML = `<span>🪱 Carnada: <b>${dia.bait}</b></span><span>Especies: <b>${n}/${Object.keys(PECES).length}</b></span><button class="btn btn-amber" data-act="cebo">+${CEBO_PAQ} lombrices ${ui.fmt$(CEBO_PRECIO)}</button>`;
      info.querySelector('button').addEventListener('click', e => { e.currentTarget.blur(); if (ui.spend(CEBO_PRECIO)) { dia.bait += CEBO_PAQ; verDinero(); ui.snd('buy'); G.save(); pie(); } });
      alb.innerHTML = '';
      for (const k in PECES) {
        const p = PECES[k], tiene = f[k], d = ui.el('div', 'pez' + (tiene ? '' : ' falta')), c = document.createElement('canvas'), m = FORMA[p.f]; c.width = 16; c.height = 10;
        const neg = {}; for (const a of 'AaBbCk') neg[a] = '#4a3a30'; PZ().dibujo(c.getContext('2d'), (16 - m[0].length) >> 1, (10 - m.length) >> 1, m, 1, tiene ? p.c : neg);
        d.append(c, ui.el('span', '', tiene ? `${p.name} <small>×${tiene}</small>` : '???')); d.title = tiene ? `Se vende en ${ui.fmt$(p.$)}` : 'Aún no lo pescas'; alb.appendChild(d);
      }
    };
    const fin = m => { msg = m; fase = 'lista'; t = 0; pie(); };
    juego = {
      cv, estado: () => ({ fase, pelea, pez }),
      tick(dt) {
        t += dt; tg += dt; const pulsa = G.input.pressed.Space || raton.click, sigue = G.input.keys.Space || raton.down;
        if (fase === 'lista' && pulsa && t > 0.35) { if (dia.bait <= 0) { msg = 'Sin carnada: mañana hay más'; ui.snd('error'); return; } dia.bait--; G.save(); pie(); fase = 'agua'; t = 0; msg = ''; espera = 1.4 + Math.random() * 3; pez = picar(); ui.snd('splash'); }
        else if (fase === 'agua') { if (pulsa && t > 0.4) { ui.snd('error'); fin('¡Muy pronto! Espera el tirón'); } else if (t > espera) { fase = 'pica'; t = 0; ui.snd('bite'); } }
        else if (fase === 'pica') { if (pulsa) { fase = 'pelea'; t = 0; pelea = nuevaPelea(pez); ui.snd('splash'); } else if (t > 0.75) { ui.snd('error'); fin('Se llevó la carnada…'); } }
        else if (fase === 'pelea') {
          const r = pelear(pelea, dt, sigue); if ((tic -= dt) < 0 && pelea.dentro) { tic = 0.12; ui.snd('reel'); }
          if (r > 0) {
            const p = PECES[pez], nueva = !(G.state.fish || {})[pez]; conEstreno(() => { G.state.fish = Object.assign({}, G.state.fish); G.state.fish[pez] = (G.state.fish[pez] || 0) + 1; ganar(p.$); });
            fase = 'gana'; t = 0; msg = nueva ? '¡ESPECIE NUEVA!' : '¡Lo tienes!'; ui.snd('cash'); pie();
          } else if (r < 0) { ui.snd('error'); fin('¡Se escapó!'); }
        } else if (fase === 'gana' && t > 0.8 && pulsa) { fase = 'lista'; t = 0; msg = ''; }
      },
      draw(c) {
        const R = (x, y, w, h, k) => q4(c, x, y, w, h, k), T_ = tg;
        ['#2a4a8a', '#3f6ab0', '#6a9ad0', '#a8cce8', '#ffd8a8'].forEach((k, i) => R(0, i * 10, MW, 10, k));
        for (let x = 0; x < MW; x += 4) { const h = 10 + Math.round(Math.sin(x * 0.04) * 6 + Math.sin(x * 0.13) * 3); R(x, 50 - h, 4, h, '#4a7a6a'); R(x, 50 - h, 4, 1, '#6a9a80'); }
        R(0, 50, MW, 3, '#a8ecf8'); ['#4ab4d8', '#3a9ac8', '#2f80b0', '#246898', '#1a4f7c', '#143e64'].forEach((k, i) => R(0, 53 + i * 14, MW, 14, k));
        for (let i = 0; i < 22; i++) R(((i * 47 + T_ * (6 + i % 4 * 3)) % (MW + 20)) - 10, 56 + (i * 13) % 74, 5 + i % 4, 1, i % 2 ? '#6ac4e4' : '#4fa8d0');
        for (let i = 0; i < 4; i++) { const k = ['chico', 'largo', 'alto', 'chico'][i], x = ((T_ * (9 + i * 4) + i * 80) % (MW + 40)) - 20, m = FORMA[k], s = {}; for (const a of 'AaBbCk') s[a] = '#1c4c74'; PZ().dibujo(c, x, 80 + i * 13 + Math.sin(T_ + i) * 2, m, 1, s); }
        for (let i = 0; i < 7; i++) { const x = 12 + i * 34, h = 10 + i % 3 * 6; for (let j = 0; j < h; j++) R(x + Math.round(Math.sin(j * 0.4 + T_ * 1.5 + i)), MH - j, 2, 1, j % 3 ? '#2c7a5a' : '#4aa878'); }
        R(0, 42, 62, 5, '#8f5a2c'); R(0, 42, 62, 1, '#c8894a'); R(0, 46, 62, 1, '#5a3418'); for (const x of [10, 34, 56]) R(x, 47, 3, 34, '#5a3418');
        c.save(); c.imageSmoothingEnabled = false; G.Render.drawRobot(c, 36, 26, 32, { t: T_, dir: 1, expression: fase === 'gana' ? 'happy' : fase === 'pica' ? 'scared' : 'normal' }); c.restore();
        const tira = fase === 'pelea' || fase === 'pica', px = 74, py = tira ? 16 + Math.sin(T_ * 30) : 10, bx = 118, by = fase === 'pica' ? 57 + Math.sin(T_ * 40) * 2 : 52 + Math.sin(T_ * 3);
        for (let i = 0; i < 24; i++) R(50 + i, 30 + (py - 30) * (i / 24) ** 0.8, 1, 2, '#c8894a');
        if (fase !== 'lista' && fase !== 'gana') { for (let i = 0; i <= 44; i++) R(px + i, py + (by - py) * (i / 44) ** (tira ? 1 : 2.2), 1, 1, '#f4f8ff'); if (fase !== 'pelea') { R(bx - 2, by - 2, 5, 3, '#ff6a5a'); R(bx - 2, by + 1, 5, 2, '#ffffff'); } else for (let i = 0; i < 5; i++) R(bx - 8 + (i * 7 + T_ * 40) % 18, 49 - (i * 3 + T_ * 30) % 6, 2, 2, '#e8fbff'); }
        if (fase === 'pica') { texto(c, '¡AHORA!', bx, 38, '#ffe14a'); }
        if (fase === 'pelea') { // barra: mantén el pez dentro de la zona verde
          const x = 196, y0 = 14, h = 108, p = pelea, zy = y0 + h - (p.z + p.media) * h; R(x - 2, y0 - 2, 18, h + 4, '#1a0f0a'); R(x, y0, 14, h, '#1a4f7c');
          R(x, zy, 14, p.media * 2 * h, p.dentro ? '#5ad46a' : '#c8a03a'); R(x, zy, 14, 1, p.dentro ? '#c8ffc0' : '#ffe08a');
          const m = FORMA.chico, s = {}; for (const a of 'AaBbCk') s[a] = '#ffffff'; PZ().dibujo(c, x + 2, y0 + h - p.y * h - 3, m, 1, s);
          R(x + 18, y0 - 2, 8, h + 4, '#1a0f0a'); const ph = clamp(p.prog, 0, 1) * h; R(x + 20, y0 + h - ph, 4, ph, p.prog < 0.25 ? '#e8403a' : '#ffc92e');
        }
        if (fase === 'gana') { const p = PECES[pez], m = FORMA[p.f]; R(66, 24, 128, 74, '#1a0f0a'); R(68, 26, 124, 70, '#3a281c'); R(68, 26, 124, 1, '#c8894a'); texto(c, msg, 130, 40, '#ffe14a'); PZ().dibujo(c, 130 - m[0].length * 1.5, 46, m, 3, p.c); texto(c, p.name, 130, 82); texto(c, '+' + ui.fmt$(p.$), 130, 93, '#8dff9a'); }
        if (fase === 'lista') { if (msg) texto(c, msg, 140, 72, '#ffe08a'); texto(c, dia.bait > 0 ? 'ESPACIO o clic: lanzar' : 'Vuelve mañana por carnada', 140, 90); }
        if (fase === 'agua') texto(c, 'Espera el tirón…', 140, 90); if (fase === 'pelea' && t < 3) texto(c, 'Mantén ESPACIO para subir', 112, 118);
      },
    };
    pie();
  }

  // ---------- Feria del Topo ----------
  const DURA = 30;
  const TIPO = { topo: { v: 1, g: 1 }, casco: { v: 3, g: 2 }, oro: { v: 5, g: 1 }, bomba: { v: -5, g: 1 } };
  function nuevaFeria() { return { t: 0, pts: 0, prox: 0.4, racha: 0, hoyos: Array.from({ length: 9 }, () => null) }; }
  function pasoFeria(f, dt) {
    f.t += dt; const a = clamp(f.t / DURA, 0, 1);
    if ((f.prox -= dt) <= 0) {
      f.prox = 0.78 - a * 0.42; const lib = f.hoyos.map((h, i) => (h ? -1 : i)).filter(i => i >= 0);
      if (lib.length) { const r = Math.random(), k = r < 0.12 + a * 0.12 ? 'bomba' : r < 0.32 + a * 0.1 ? 'casco' : r < 0.39 + a * 0.1 ? 'oro' : 'topo'; f.hoyos[lib[Math.floor(Math.random() * lib.length)]] = { k, t: 0, vida: (k === 'oro' ? 0.75 : 1.25) - a * 0.45, g: TIPO[k].g, fuera: 0 }; }
    }
    for (let i = 0; i < 9; i++) { const h = f.hoyos[i]; if (!h) continue; if (h.fuera) { if ((h.fuera -= dt) <= 0) f.hoyos[i] = null; continue; } h.t += dt; if (h.t > h.vida) { if (h.k !== 'bomba') f.racha = 0; f.hoyos[i] = null; } }
    return f.t >= DURA;
  }
  function golpe(f, i) { // devuelve los puntos, 0 si solo aflojó el casco, null si falló
    const h = f.hoyos[i]; if (!h || h.fuera) { f.racha = 0; return null; }
    if (--h.g > 0) { h.t = Math.max(0, h.t - 0.25); return 0; }
    h.fuera = 0.22; if (h.k === 'bomba') { f.racha = 0; f.pts = Math.max(0, f.pts - 5); return -5; }
    f.racha++; const v = TIPO[h.k].v + (f.racha % 10 === 0 ? 3 : 0); f.pts += v; return v;
  }
  function panelFeria(body) {
    const dia = hoy(), cv = lienzo(body), info = ui.el('div', 'mini-info'); body.append(info);
    let fase = 'lista', f = nuevaFeria(), tg = 0, pops = [], mazo = 0, mx = 120, my = 70, res = '', tf = 1;
    const HX = i => 60 + (i % 3) * 60, HY = i => 56 + Math.floor(i / 3) * 34;
    const pie = () => { info.innerHTML = `<span>🏆 Récord: <b>${G.state.moleBest || 0}</b></span><span>🎟 Partidas con premio hoy: <b>${dia.moles}</b></span><span>También con el teclado numérico <kbd>1</kbd>-<kbd>9</kbd></span>`; };
    const dar = i => {
      mazo = 0.16; mx = HX(i); my = HY(i) - 8; const v = golpe(f, i);
      if (v === null) { ui.snd('miss'); return; } if (v < 0) { ui.snd('boom'); pops.push({ x: mx, y: my - 10, s: '-5', k: '#ff6a5a', l: 0.8 }); return; }
      ui.snd(v ? 'whack' : 'clank'); if (v) pops.push({ x: mx, y: my - 10, s: '+' + v, k: v > 3 ? '#ffe14a' : '#ffffff', l: 0.7 });
    };
    juego = {
      cv,
      tick(dt) {
        tg += dt; tf += dt; mazo = Math.max(0, mazo - dt); if (!mazo) { mx = raton.x; my = raton.y; } for (const p of pops) { p.l -= dt; p.y -= dt * 22; } pops = pops.filter(p => p.l > 0);
        if (fase === 'lista') { if (tf > 0.7 && (G.input.pressed.Space || raton.click)) { f = nuevaFeria(); fase = 'juega'; ui.snd('open'); } return; }
        if (raton.click) { let m = 26, b = -1; for (let i = 0; i < 9; i++) { const d = Math.hypot(raton.x - HX(i), (raton.y - HY(i) + 9) * 1.2); if (d < m) { m = d; b = i; } } if (b >= 0) dar(b); }
        for (let n = 1; n <= 9; n++) if (G.input.pressed['Numpad' + n] || G.input.pressed['Digit' + n]) dar((2 - Math.floor((n - 1) / 3)) * 3 + (n - 1) % 3);
        if (pasoFeria(f, dt)) {
          fase = 'lista'; tf = 0; const rec = f.pts > (G.state.moleBest || 0); let premio = 0;
          if (dia.moles > 0) { dia.moles--; premio = f.pts * 8; }
          conEstreno(() => { if (premio) ganar(premio); if (rec) G.state.moleBest = f.pts; }); res = `${rec ? '¡RÉCORD! ' : ''}${f.pts} puntos${premio ? '  +' + ui.fmt$(premio) : ''}`; ui.snd(rec || premio ? 'cash' : 'close'); pie();
        }
      },
      draw(c) {
        const R = (x, y, w, h, k) => q4(c, x, y, w, h, k);
        R(0, 0, MW, MH, '#3a7a3a'); for (let i = 0; i < 130; i++) R((i * 53) % MW, 26 + (i * 37) % 110, 2, 1, i % 2 ? '#4f9a48' : '#2f6830');
        for (let i = 0; i < 24; i++) { R(i * 10, 0, 10, 16, i & 1 ? '#f4ead0' : '#d93a34'); R(i * 10, 16, 10, 3, i & 1 ? '#d8c8a0' : '#8f1c20'); R(i * 10 + 1, 19, 8, 2, i & 1 ? '#d8c8a0' : '#8f1c20'); }
        for (let i = 0; i < 9; i++) {
          const x = HX(i), y = HY(i), h = f.hoyos[i]; for (let j = -5; j <= 5; j++) { const w = Math.round(20 * Math.sqrt(1 - (j / 6) ** 2)); R(x - w, y + j, w * 2, 1, j < -2 ? '#7a4a22' : '#5a3418'); } for (let j = -4; j <= 3; j++) { const w = Math.round(16 * Math.sqrt(1 - (j / 5) ** 2)); R(x - w, y + j, w * 2, 1, '#1a0f0a'); }
          if (h && fase === 'juega') {
            const up = h.fuera ? h.fuera / 0.22 * 0.7 : Math.min(1, h.t / 0.12, (h.vida - h.t) / 0.12), a = Math.round(clamp(up, 0, 1) * 18);
            c.save(); c.beginPath(); c.rect(x - 18, y - 30, 36, 32); c.clip();
            if (h.k === 'bomba') { for (let j = -8; j <= 8; j++) for (let k = -8; k <= 8; k++) if (j * j + k * k <= 66) R(x + k, y + 9 - a + j, 1, 1, k + j < -6 ? '#6a6f7e' : k + j > 7 ? '#15161c' : '#2e313c'); R(x - 1, y - 2 - a, 3, 3, '#8d95a2'); R(x + 1, y - 5 - a, 2, 3, '#c8894a'); R(x + 2, y - 7 - a, 2, 2, Math.sin(tg * 30) > 0 ? '#ffe14a' : '#ff7a1a'); }
            else { PZ().dibujo(c, x - 11, y + 3 - a, TOPO, 2, h.k === 'oro' ? { N: '#fff2a0', n: '#ffc92e', M: '#b07a0a' } : M2); if (h.k === 'casco' && h.g > 1) { R(x - 8, y - 1 - a, 16, 5, '#ffc92e'); R(x - 6, y - 4 - a, 12, 3, '#ffc92e'); R(x - 6, y - 4 - a, 12, 1, '#fff2a0'); R(x - 10, y + 3 - a, 20, 2, '#b07a0a'); R(x - 2, y - 2 - a, 4, 4, '#f4ead0'); } if (h.fuera) { R(x - 9, y - 4 - a, 3, 3, '#ffe14a'); R(x + 6, y - 5 - a, 3, 3, '#ffe14a'); } }
            c.restore();
          }
          for (let j = 2; j <= 5; j++) { const w = Math.round(20 * Math.sqrt(1 - (j / 6) ** 2)); R(x - w, y + j, w * 2, 1, j === 2 ? '#a86a38' : '#7a4a22'); }
        }
        const g = mazo > 0.08; c.save(); c.translate(Math.round(mx), Math.round(my)); if (g) { R(-10, -7, 18, 11, '#5a3418'); R(-9, -6, 16, 9, '#b0702c'); R(-9, -6, 16, 2, '#e0a058'); R(7, -2, 16, 3, '#8f5a2c'); } else { R(2, -18, 11, 16, '#5a3418'); R(3, -17, 9, 14, '#b0702c'); R(3, -17, 2, 14, '#e0a058'); R(6, -3, 3, 15, '#8f5a2c'); } c.restore();
        for (const p of pops) texto(c, p.s, p.x, p.y, p.k);
        if (fase === 'juega') { texto(c, f.pts + ' pts', 8, 32, '#ffffff', 'left'); texto(c, Math.ceil(DURA - f.t) + ' s', 232, 32, DURA - f.t < 6 ? '#ff8a7a' : '#ffffff', 'right'); if (f.racha > 3) texto(c, 'racha ' + f.racha, 120, 32, '#ffe14a'); }
        else { R(34, 40, 172, 60, '#1a0f0a'); R(36, 42, 168, 56, '#3a281c'); R(36, 42, 168, 1, '#c8894a'); texto(c, res || '¡PÉGALE AL TOPO!', 120, 57, '#ffe14a'); texto(c, 'Casco: 2 golpes · Bomba: -5', 120, 73); texto(c, 'ESPACIO o clic: jugar', 120, 90, '#8dff9a'); }
      },
    };
    pie();
  }

  // ---------- Mercader ----------
  const FRASES = ['«Todo usado una sola vez… por otro robot que ya no está.»', '«Yo cavaba más hondo que tú. Con las uñas.»', '«¿Rebaja? La rebaja es que te lo vendo.»', '«Lleva algo, abajo hace frío. Y calor. Las dos.»'];
  let frase = 0;
  function panelMercader(body) {
    const s = G.state, dia = hoy(); s.boosts = s.boosts || [];
    const g = ui.el('div', 'tienda');
    const carta = (icono, nombre, desc, precio, vendido, alComprar) => {
      const d = ui.el('div', 'oferta' + (vendido ? ' vendida' : '')); d.appendChild(typeof icono === 'string' ? ui.el('div', 'of-ic', icono) : icono);
      d.appendChild(ui.el('div', 'of-n', nombre)); d.appendChild(ui.el('div', 'of-d', desc));
      const b = ui.el('button', 'btn ' + (vendido ? 'btn-off' : s.money >= precio ? 'btn-green' : 'btn-off'), vendido ? 'Vendido' : ui.fmt$(precio));
      b.addEventListener('click', () => { if (vendido) return; if (!ui.spend(precio)) { ui.toast(`Te faltan <b>${ui.fmt$(precio - s.money)}</b>`, 'warn'); return; } alComprar(); ui.snd('buy'); G.save(); ui.render(); });
      d.appendChild(b); g.appendChild(d);
    };
    for (const k of dia.shop) { const a = AYUDAS[k]; carta(a.icon, a.name, a.desc, precioAyuda(k), dia.sold.includes(k), () => { dia.sold.push(k); s.boosts.push(k); }); }
    if (dia.ropa) {
      const [c, id] = dia.ropa.split(':'), it = D().LOOK[c].items[id], cv = ui.thumb(Object.assign({}, s.look, { [c]: id }), 72);
      carta(cv, it.name, `${D().LOOK[c].name} · <s>${ui.fmt$(it.price)}</s> hoy −35%`, Math.round(it.price * 0.65 / 100) * 100, (s.ownedLooks || []).includes(dia.ropa), () => { s.ownedLooks = (s.ownedLooks || []).concat(dia.ropa); s.look[c] = id; });
    }
    body.append(ui.el('div', 'tb-title', FRASES[frase % FRASES.length]), g);
    body.appendChild(ui.el('div', 'mini-info', s.boosts.length ? '<span>Para tu próxima bajada: <b>' + s.boosts.map(k => AYUDAS[k].icon + ' ' + AYUDAS[k].name).join(' · ') + '</b></span>' : '<span>Las ayudas duran <b>una sola bajada</b>. La mercancía cambia cada día.</span>'));
  }

  G.Afueras = {
    P, T, LUGAR, AYUDAS, PECES, hoy, entrar, cambiar, pasear, pintarPaseo, pintarZona, mini, acariciar, precioAyuda,
    cerca: () => cerca,
    avisar: () => { const d = G.state.surf; return !!(d && (d.bait >= CEBOS || d.moles >= PREMIOS)); },
    // para las pruebas
    _: { nuevaPelea, pelear, nuevaFeria, pasoFeria, golpe, picar, juego: () => juego },
    // efecto de las ayudas compradas sobre las estadísticas de la bajada
    aplicar(st, bs) {
      for (const k of bs || []) {
        if (k === 'pila') st.maxBattery = Math.round(st.maxBattery * 1.25); else if (k === 'chaleco') st.maxHp += 2; else if (k === 'aceite') st.returnFactor *= 0.75;
        else if (k === 'lupa') st.radarRadius += 4; else if (k === 'cafe') st.drillSpeed *= 1.25; else if (k === 'trebol') st.sellMultiplier += 0.12;
      }
      return st;
    },
    init(ayuda) {
      ui = ayuda;
      ui.PANELS.pesca = { icon: '🎣', title: () => 'EL LAGO', sub: () => 'Lanza, espera el tirón y no dejes que el pez se salga de la zona verde.', build: panelPesca };
      ui.PANELS.feria = { icon: '🔨', title: () => 'FERIA DEL TOPO', sub: () => '30 segundos. Cada 10 seguidos sin fallar, puntos extra.', build: panelFeria };
      ui.PANELS.mercader = { icon: '🛒', title: () => 'DON TOPO', sub: () => 'Ayudas para una bajada y una prenda rebajada al día.', build: body => panelMercader(body) };
      const abrir = ui.PANELS.mercader.build; let ult = 0; ui.PANELS.mercader.build = b => { if (G.time - ult > 1) frase++; ult = G.time; abrir(b); };
    },
  };
})();
