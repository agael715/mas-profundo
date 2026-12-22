// ui.js — Interfaz: G.UI, G.HUD y escenas title, town, results.
(function () {
  const G = (window.G = window.G || {});

  // =====================================================================
  //  Utilidades
  // =====================================================================
  const D = () => G.Data;
  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function fmt$(n) {
    n = Math.floor(n || 0);
    const s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (n < 0 ? '-$' : '$') + s;
  }
  function snd(name) { try { if (G.Audio && G.Audio.play) G.Audio.play(name); } catch (e) { /* nada */ } }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function todayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function keyToDate(k) { const p = String(k).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function dayDiff(a, b) { return Math.round((keyToDate(b) - keyToDate(a)) / 86400000); }
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function hexToRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mixColor(a, b, t) { const A = hexToRgb(a), B = hexToRgb(b); return 'rgb(' + A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',') + ')'; }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function stats() { try { return G.stats(); } catch (e) { return { sellMultiplier: 1 }; } }
  function mult() { return stats().sellMultiplier || 1; }
  // Valor de venta de una carga: minerales × bono del museo + dinero de cofres tal cual
  function cargoSellValue(cargo) {
    if (!cargo) return 0;
    const money = cargo.money || 0, ores = Math.max(0, (cargo.value || 0) - money);
    return Math.round(ores * mult() + money);
  }
  function relicName(id) {
    try { if (G.World && G.World.relicName) return G.World.relicName(id); } catch (e) { /* nada */ }
    return (G.state.relicNames && G.state.relicNames[id]) || String(id);
  }
  function relicTotal() { return (G.World && Array.isArray(G.World.RELICS)) ? G.World.RELICS.length : 8; }

  // ---------- Iconos de minerales ----------
  const iconCache = {};
  function fallbackIcon(key, size) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const x = c.getContext('2d'); const o = (D().ORES[key]) || { color: '#888', glow: '#fff' };
    const s = size, m = s / 2;
    x.save(); x.translate(m, m);
    if (o.glow) { x.shadowColor = o.glow; x.shadowBlur = s * 0.25; }
    x.beginPath();
    const pts = [[-0.32, -0.12], [-0.16, -0.36], [0.16, -0.36], [0.32, -0.12], [0, 0.38]];
    pts.forEach((p, i) => (i ? x.lineTo(p[0] * s, p[1] * s) : x.moveTo(p[0] * s, p[1] * s))); x.closePath();
    x.fillStyle = o.color; x.fill(); x.shadowBlur = 0;
    x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = s * 0.04; x.stroke();
    x.fillStyle = 'rgba(255,255,255,.45)';
    x.beginPath(); x.moveTo(-0.16 * s, -0.36 * s); x.lineTo(0, -0.12 * s); x.lineTo(-0.32 * s, -0.12 * s); x.closePath(); x.fill();
    x.fillStyle = 'rgba(0,0,0,.22)';
    x.beginPath(); x.moveTo(0.32 * s, -0.12 * s); x.lineTo(0, 0.38 * s); x.lineTo(0, -0.12 * s); x.closePath(); x.fill();
    x.restore();
    return c.toDataURL();
  }
  function oreIconSrc(key, size) {
    const ck = key + '@' + size;
    if (iconCache[ck]) return iconCache[ck];
    let src = null;
    try {
      if (G.Render && G.Render.oreIcon) {
        const r = G.Render.oreIcon(key, size * 2);
        if (typeof r === 'string') src = r;
        else if (r && r.toDataURL) src = r.toDataURL();
      }
    } catch (e) { src = null; }
    if (!src) return fallbackIcon(key, size * 2);
    iconCache[ck] = src;
    return src;
  }
  function oreIconHTML(key, size, extraCls) {
    return `<img class="ore-ic ${extraCls || ''}" src="${oreIconSrc(key, size)}" width="${size}" height="${size}" alt="">`;
  }
  function oreName(key) { const o = D().ORES[key]; return o ? o.name : key; }

  // ---------- Robot ----------
  function drawRobot(ctx, x, y, scale, opts) {
    opts = opts || {};
    if (G.Render && G.Render.drawRobot) {
      // Render usa (centroX, centroY, tamañoPx); aquí y es la base del robot y scale×32 su tamaño
      const size = scale * 32 * 1.15;
      try {
        ctx.save();
        G.Render.drawRobot(ctx, x, y - size / 2, size, Object.assign({ state: opts.drill ? 'dig' : 'idle', drilling: !!opts.drill }, opts));
        ctx.restore();
        return;
      } catch (e) { ctx.restore(); /* uso el mío */ }
    }
    const s = scale * 32, t = G.time || 0;
    ctx.save(); ctx.translate(x, y); if ((opts.dir || 1) < 0) ctx.scale(-1, 1);
    const bob = Math.sin(t * 6) * s * 0.02;
    ctx.fillStyle = '#26262c'; rr(ctx, -s * 0.5, -s * 0.22, s * 0.95, s * 0.22, s * 0.1); ctx.fill();
    ctx.fillStyle = '#4a4a55';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-s * 0.36 + i * s * 0.24, -s * 0.11, s * 0.07, 0, 7); ctx.fill(); }
    ctx.translate(0, bob);
    const g = ctx.createLinearGradient(0, -s * 0.8, 0, -s * 0.2);
    g.addColorStop(0, '#ffcf4a'); g.addColorStop(1, '#d48a16');
    ctx.fillStyle = g; rr(ctx, -s * 0.45, -s * 0.78, s * 0.82, s * 0.58, s * 0.1); ctx.fill();
    ctx.strokeStyle = '#6b3f0a'; ctx.lineWidth = s * 0.04; ctx.stroke();
    ctx.fillStyle = '#2b2b2b';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-s * 0.4 + i * s * 0.16, -s * 0.26); ctx.lineTo(-s * 0.32 + i * s * 0.16, -s * 0.26); ctx.lineTo(-s * 0.26 + i * s * 0.16, -s * 0.34); ctx.lineTo(-s * 0.34 + i * s * 0.16, -s * 0.34); ctx.fill(); }
    ctx.fillStyle = '#163a4a'; rr(ctx, -s * 0.05, -s * 0.7, s * 0.34, s * 0.26, s * 0.06); ctx.fill();
    ctx.fillStyle = '#5ff0ff'; ctx.shadowColor = '#5ff0ff'; ctx.shadowBlur = s * 0.2;
    rr(ctx, s * 0.0, -s * 0.66, s * 0.24, s * 0.17, s * 0.04); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(s * 0.03, -s * 0.64, s * 0.05, s * 0.05);
    ctx.fillStyle = '#fff6c0'; ctx.beginPath(); ctx.arc(-s * 0.36, -s * 0.66, s * 0.05, 0, 7); ctx.fill();
    const da = opts.drill ? Math.sin(t * 40) * 0.05 : 0;
    ctx.save(); ctx.translate(s * 0.37, -s * 0.48); ctx.rotate(da);
    const dg = ctx.createLinearGradient(0, -s * 0.12, 0, s * 0.12);
    dg.addColorStop(0, '#e8eef4'); dg.addColorStop(1, '#7c8894');
    ctx.fillStyle = dg; ctx.beginPath(); ctx.moveTo(0, -s * 0.14); ctx.lineTo(s * 0.34, 0); ctx.lineTo(0, s * 0.14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = s * 0.02;
    const off = (t * 3) % 1;
    for (let i = 0; i < 3; i++) { const px = ((i + off) / 3) * s * 0.3; ctx.beginPath(); ctx.moveTo(px, -s * 0.14 * (1 - px / (s * 0.34))); ctx.lineTo(px + s * 0.05, s * 0.14 * (1 - px / (s * 0.34))); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = '#333'; ctx.lineWidth = s * 0.03; ctx.beginPath(); ctx.moveTo(-s * 0.3, -s * 0.78); ctx.lineTo(-s * 0.34, -s * 0.98); ctx.stroke();
    ctx.fillStyle = (Math.sin(t * 4) > 0) ? '#ff3b3b' : '#7a1010'; ctx.beginPath(); ctx.arc(-s * 0.34, -s * 0.99, s * 0.045, 0, 7); ctx.fill();
    ctx.restore();
  }

  // ---------- Cielo y paisaje compartidos ----------
  const SKY_KEYS = [
    [0, '#05070f', '#121a35'], [5, '#070a18', '#1a1f40'], [6.3, '#2b2d5e', '#f0905e'], [7.5, '#4b86cf', '#ffd9a8'],
    [9, '#3f8ad6', '#bfe3ff'], [16.5, '#3a7fcc', '#cde8ff'], [18.3, '#3b3470', '#ff9150'], [19.6, '#1a1840', '#c2506a'],
    [21, '#070a1a', '#1d1f44'], [24, '#05070f', '#121a35'],
  ];
  function skyAt(h) {
    for (let i = 0; i < SKY_KEYS.length - 1; i++) {
      const a = SKY_KEYS[i], b = SKY_KEYS[i + 1];
      if (h >= a[0] && h <= b[0]) { const t = (h - a[0]) / (b[0] - a[0]); return [mixColor(a[1], b[1], t), mixColor(a[2], b[2], t)]; }
    }
    return ['#05070f', '#121a35'];
  }
  function nightness(h) {
    if (h >= 21 || h < 5) return 1;
    if (h < 7.5) return 1 - (h - 5) / 2.5;
    if (h > 18) return (h - 18) / 3;
    return 0;
  }
  let STARS = null;
  function stars() {
    if (!STARS) { const r = rng(777); STARS = []; for (let i = 0; i < 220; i++) STARS.push({ x: r(), y: r(), s: r() * 1.4 + 0.3, p: r() * 6.28 }); }
    return STARS;
  }
  function drawStars(ctx, W, H, alpha, t) {
    if (alpha <= 0.01) return;
    for (const s of stars()) {
      const a = alpha * (0.5 + 0.5 * Math.sin(t * 2 + s.p));
      ctx.fillStyle = `rgba(255,250,235,${a})`;
      ctx.fillRect(s.x * W, s.y * H * 0.65, s.s, s.s);
    }
  }
  // =====================================================================
  //  DOM principal
  // =====================================================================
  let root, modal, modalPanel, toasts;
  let currentPanel = null;

  function buildDOM() {
    root = document.getElementById('ui');
    root.innerHTML = '';

    const title = el('div', 'screen', `
      <div class="ti-wrap">
        <div class="ti-sub">Un robot. Una mina. Ningún fondo.</div>
        <h1 class="ti-logo"><span class="ti-l1">MÁS</span><span class="ti-l2">PROFUNDO</span></h1>
        <button class="btn btn-big btn-play" id="ti-play">JUGAR</button>
        <div class="ti-rec" id="ti-rec"></div>
        <div class="ti-hint">Pulsa <kbd>Enter</kbd> para empezar</div>
        <div class="ti-ver">versión ${G.VERSION_NAME || G.VERSION || 1}</div>
      </div>`);
    title.id = 'scr-title';
    root.appendChild(title);

    const town = el('div', 'screen', `
      <div class="t-top">
        <div class="t-money plate" id="t-money-box"><span class="t-coin">$</span><span id="t-money">0</span></div>
        <div class="t-stat plate"><span class="t-stat-l">RÉCORD</span><span id="t-rec">0 m</span></div>
        <div class="t-stat plate"><span class="t-stat-l">BAJADAS</span><span id="t-runs">0</span></div>
        <div class="t-spacer"></div>
        <button class="btn t-look" id="t-look" title="Diseña tu robot (R)">🎨 Mi robot</button>
        <button class="btn btn-icon" id="t-gear" title="Ajustes">⚙</button>
      </div>
      <div class="t-goal plate" id="t-goal">
        <div class="t-goal-txt" id="t-goal-txt"></div>
        <div class="bar"><div class="bar-fill" id="t-goal-fill"></div></div>
      </div>
      <div class="t-hint" id="t-hint"><kbd>←</kbd> <kbd>→</kbd> caminar · <kbd>↑</kbd> saltar · <kbd>E</kbd> entrar · <kbd>F</kbd> acariciar a Tuerca</div>
      <div class="t-bottom">
        <div class="t-camps hidden" id="t-camps"></div>
        <button class="btn btn-dive" id="btn-dive"><span>BAJAR</span> <span class="dive-ic">⛏</span></button>
      </div>`);
    town.id = 'scr-town';
    root.appendChild(town);

    const res = el('div', 'screen');
    res.id = 'scr-results';
    root.appendChild(res);

    const hud = el('div', '', `
      <div class="hud-vig"></div>
      <div class="hud-top">
        <div class="hud-bat plate">
          <div class="hud-lbl"><span>⚡ BATERÍA</span><span id="hud-bat-num">100</span></div>
          <div class="bat-bar">
            <div class="bat-fill" id="hud-bat-fill"></div>
            <div class="bat-ticks"></div>
            <div class="bat-mark" id="hud-bat-mark"><span>REGRESO</span></div>
          </div>
          <div class="hud-return" id="hud-return"><kbd>Espacio</kbd> volver a la superficie</div>
        </div>
        <div class="hud-depth">
          <div class="depth-num"><span id="hud-depth">0</span><small>m</small></div>
          <div class="depth-rec" id="hud-rec">Récord: 0 m</div>
        </div>
        <div class="hud-right plate">
          <div class="hud-hearts" id="hud-hearts"></div>
          <div class="hud-cargo">
            <div class="hud-lbl"><span>🎒 CARGA</span><span id="hud-cargo-num">0/10</span></div>
            <div class="bar cargo-bar"><div class="bar-fill" id="hud-cargo-fill"></div></div>
            <div class="hud-value" id="hud-value">$0</div>
          </div>
          <div class="hud-elev" id="hud-elev"></div>
          <div class="hud-fx" id="hud-fx"></div>
        </div>
      </div>
      <div id="hud-pops"></div>
      <div id="hud-feed"></div>
      <div id="hud-banner"></div>
      <div id="hud-alert"></div>
      <div id="hud-help" class="hidden">
        <div class="help-row"><span class="keys"><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd> o <kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span> moverte y cavar</div>
        <div class="help-row"><span class="keys"><kbd>↑</kbd> / <kbd>W</kbd></span> propulsor (con <kbd>←</kbd> <kbd>→</kbd> vas o cavas de lado en el aire)</div>
        <div class="help-row"><span class="keys"><kbd>Espacio</kbd></span> volver y vender</div>
        <div class="help-row help-warn">Si la batería pasa la marca <b>REGRESO</b>… pierdes toda la carga.</div>
      </div>
      <div id="hud-pause" class="hidden">
        <div class="panel pause-panel">
          <div class="panel-head"><span class="panel-title">PAUSA</span></div>
          <div class="panel-body">
            <button class="btn btn-big btn-green" id="pz-cont">Continuar</button>
            <button class="btn btn-big btn-amber" id="pz-up">Volver a la superficie</button>
            <div class="pz-vol" id="pz-vol"></div>
          </div>
        </div>
      </div>`);
    hud.id = 'hud';
    hud.className = 'hidden';
    root.appendChild(hud);

    modal = el('div', 'hidden', `<div class="panel" id="modal-panel"></div>`);
    modal.id = 'modal';
    root.appendChild(modal);
    modalPanel = modal.querySelector('#modal-panel');
    modal.addEventListener('mousedown', e => { if (e.target === modal) closeModal(); });

    toasts = el('div', '');
    toasts.id = 'toasts';
    root.appendChild(toasts);

    title.querySelector('#ti-play').addEventListener('click', startFromTitle);
    town.querySelector('#btn-dive').addEventListener('click', dive);
    town.querySelector('#t-look').addEventListener('click', () => openPanel('robot'));
    town.querySelector('#t-gear').addEventListener('click', () => openPanel('ajustes'));
    hud.querySelector('#pz-cont').addEventListener('click', () => { snd('click'); HUD.togglePause(false); });
    hud.querySelector('#pz-up').addEventListener('click', forceAscend);

    root.addEventListener('mousedown', () => { if (G.emit) G.emit('userGesture'); });
  }

  function showScreen(id) {
    for (const s of root.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id);
  }

  function toast(html, cls) {
    const t = el('div', 'toast ' + (cls || ''), html);
    toasts.appendChild(t);
    setTimeout(() => t.classList.add('out'), 2600);
    setTimeout(() => t.remove(), 3100);
  }

  // =====================================================================
  //  Progreso: mejoras, banco, diarias
  // =====================================================================
  function upgradeInfo(key) {
    const u = D().UPGRADES[key], lvl = G.state.upgrades[key] || 0;
    const max = lvl >= u.costs.length;
    return { key, u, lvl, max, cost: max ? Infinity : u.costs[lvl] };
  }
  function allUpgrades() { return Object.keys(D().UPGRADES).map(upgradeInfo); }
  function affordableUpgrades() { return allUpgrades().filter(i => !i.max && i.cost <= G.state.money); }
  function nextGoal() {
    const list = allUpgrades().filter(i => !i.max && i.cost > G.state.money).sort((a, b) => a.cost - b.cost);
    return list[0] || null;
  }

  function bankLevel() { return G.state.buildings.banco || 0; }
  function bankIncome(l) { l = l == null ? bankLevel() : l; return l > 0 ? D().BUILDINGS.banco.incomePerHour(l) : 0; }
  function bankCap() { return bankIncome() * D().BUILDINGS.banco.capHours; }
  function tickBank() {
    const b = G.state.bank, now = Date.now();
    if (!b.lastTick) b.lastTick = now;
    let add = 0;
    if (bankLevel() > 0) {
      const h = Math.max(0, (now - b.lastTick) / 3.6e6);
      add = Math.min(Math.max(0, bankCap() - b.stored), bankIncome() * h);
      b.stored += add;
    }
    const elapsed = now - b.lastTick;
    b.lastTick = now;
    return { add, elapsed };
  }

  function ensureDaily() {
    const d = G.state.daily, today = todayKey();
    if (!Array.isArray(d.missions)) d.missions = [];
    if (d.missionsDay !== today || d.missions.length === 0) {
      const pool = D().MISSION_POOL.slice();
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      d.missions = pool.slice(0, 3).map(m => ({ id: m.id, target: m.target(G.state), progress: 0, reward: m.reward, claimed: false }));
      d.missionsDay = today;
    }
    d.claimedStreakToday = d.lastDay === today;
  }
  function streakInfo() {
    const d = G.state.daily, today = todayKey(), R = D().DAILY_STREAK_REWARDS;
    const claimed = d.lastDay === today;
    const diff = d.lastDay ? dayDiff(d.lastDay, today) : 999;
    const next = claimed ? d.streak : (diff === 1 ? d.streak + 1 : 1);
    const lost = !claimed && diff > 1 && d.streak > 1 ? d.streak : 0;
    const reward = R[Math.min(Math.max(next, 1), R.length) - 1];
    return { claimed, next, lost, reward, streak: d.streak };
  }
  function missionDef(id) { return D().MISSION_POOL.find(m => m.id === id); }
  function missionsReady() { return (G.state.daily.missions || []).filter(m => !m.claimed && m.progress >= m.target).length; }

  function notifyFlags() {
    const s = G.state;
    return {
      herreria: affordableUpgrades().length > 0 || (s.money >= D().ELEVATOR.price && (s.elevators || 0) < D().ELEVATOR.max && s.runs >= 3),
      banco: bankLevel() > 0 ? s.bank.stored >= Math.max(1, bankIncome() * 0.5) : s.money >= D().BUILDINGS.banco.costs[0],
      museo: !s.buildings.museo ? s.money >= D().BUILDINGS.museo.buildCost : false,
      taberna: !streakInfo().claimed || missionsReady() > 0,
    };
  }

  // =====================================================================
  //  Paneles (modal)
  // =====================================================================
  const PANELS = {};
  function openPanel(key) {
    const p = PANELS[key]; if (!p) return;
    currentPanel = { key };
    snd('open');
    modal.classList.remove('hidden');
    modalPanel.className = 'panel panel-' + key;
    renderPanel(true);
  }
  function renderPanel(anim) {
    if (!currentPanel) return;
    const p = PANELS[currentPanel.key];
    const old = modalPanel.querySelector('.panel-body');
    const scroll = old ? old.scrollTop : 0;
    modalPanel.innerHTML = `
      <div class="panel-head"><span class="panel-ic">${p.icon}</span><span class="panel-title">${p.title()}</span>
        <button class="btn btn-close" data-act="close">✕</button></div>
      <div class="panel-sub">${p.sub ? p.sub() : ''}</div>
      <div class="panel-body"></div>
      <div class="panel-foot"><span class="pf-money">Tienes <b>${fmt$(G.state.money)}</b></span></div>`;
    const body = modalPanel.querySelector('.panel-body');
    p.build(body);
    body.scrollTop = scroll;
    if (anim) { modalPanel.classList.remove('pop-in'); void modalPanel.offsetWidth; modalPanel.classList.add('pop-in'); }
    modalPanel.querySelector('[data-act=close]').addEventListener('click', closeModal);
  }
  function closeModal() {
    if (!modal || modal.classList.contains('hidden')) return;
    snd('close');
    modal.classList.add('hidden');
    currentPanel = null;
  }
  function modalOpen() { return modal && !modal.classList.contains('hidden'); }

  function spend(cost) {
    if (G.state.money < cost) { snd('error'); return false; }
    G.state.money -= cost; return true;
  }
  function flashBody(sel) {
    const n = modalPanel.querySelector(sel); if (!n) return;
    n.classList.remove('flash'); void n.offsetWidth; n.classList.add('flash');
  }
  function shakeEl(n) { n.classList.remove('shake'); void n.offsetWidth; n.classList.add('shake'); }

  // ----- Herrería -----
  PANELS.herreria = {
    icon: '⚒', title: () => 'HERRERÍA', sub: () => 'Mejora tu robot. Cada nivel te lleva más hondo.',
    build(body) {
      const grid = el('div', 'up-grid');
      for (const i of allUpgrades()) {
        const u = i.u, can = !i.max && G.state.money >= i.cost;
        const card = el('div', 'up-card' + (i.max ? ' maxed' : can ? ' can' : ''));
        card.dataset.k = i.key;
        let pips = '';
        for (let n = 0; n < u.costs.length; n++) pips += `<i class="${n < i.lvl ? 'on' : ''}"></i>`;
        const now = u.fmt(u.effect(i.lvl));
        const nxt = i.max ? '' : u.fmt(u.effect(i.lvl + 1));
        const pct = i.max ? 100 : clamp(G.state.money / i.cost * 100, 0, 100);
        card.innerHTML = `
          <div class="up-ic">${u.icon}</div>
          <div class="up-main">
            <div class="up-name">${u.name} <span class="up-lvl">Nv ${i.lvl}</span></div>
            <div class="up-desc">${u.desc}</div>
            <div class="up-pips">${pips}</div>
            <div class="up-val">${i.max ? `<b>${now}</b>` : `${now} <span class="arrow">→</span> <b>${nxt}</b>`}</div>
          </div>
          <div class="up-buy">
            ${i.max ? '<div class="up-max">MÁXIMO</div>' :
              `<button class="btn ${can ? 'btn-green' : 'btn-off'}" data-buy="${i.key}">${can ? 'Mejorar' : 'Faltan'}<b>${can ? fmt$(i.cost) : fmt$(i.cost - G.state.money)}</b></button>
               ${can ? '' : `<div class="bar mini"><div class="bar-fill" style="width:${pct}%"></div></div><div class="up-cost">${fmt$(i.cost)}</div>`}`}
          </div>`;
        grid.appendChild(card);
      }
      const E = D().ELEVATOR, have = G.state.elevators || 0, canE = G.state.money >= E.price && have < E.max;
      const ec = el('div', 'up-card elev' + (canE ? ' can' : ''));
      ec.dataset.k = 'elev';
      ec.innerHTML = `
        <div class="up-ic">${E.icon}</div>
        <div class="up-main">
          <div class="up-name">${E.name} <span class="up-lvl">${have}/${E.max}</span></div>
          <div class="up-desc">Si te quedas sin batería o te destruyen, te salva la carga. Se gasta al usarse.</div>
          <div class="up-pips">${Array.from({ length: E.max }, (_, n) => `<i class="${n < have ? 'on' : ''}"></i>`).join('')}</div>
        </div>
        <div class="up-buy">${have >= E.max ? '<div class="up-max">LLENO</div>' :
          `<button class="btn ${canE ? 'btn-green' : 'btn-off'}" data-buy="elev">${canE ? 'Comprar' : 'Faltan'}<b>${canE ? fmt$(E.price) : fmt$(E.price - G.state.money)}</b></button>`}</div>`;
      grid.appendChild(ec);
      body.appendChild(grid);
      body.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', () => buyUpgrade(b.dataset.buy)));
    },
  };
  function buyUpgrade(key) {
    if (key === 'elev') {
      const E = D().ELEVATOR;
      if ((G.state.elevators || 0) >= E.max || !spend(E.price)) { snd('error'); shakeEl(modalPanel); return; }
      G.state.elevators = (G.state.elevators || 0) + 1;
      snd('buy'); G.save(); renderPanel(); flashBody('[data-k=elev]');
      toast(`${E.icon} ¡Ascensor comprado! (${G.state.elevators}/${E.max})`, 'good');
      return;
    }
    const i = upgradeInfo(key);
    if (i.max || !spend(i.cost)) { snd('error'); shakeEl(modalPanel); return; }
    G.state.upgrades[key] = i.lvl + 1;
    snd('buy'); G.save(); renderPanel(); flashBody(`[data-k=${key}]`);
    toast(`${i.u.icon} <b>${i.u.name}</b> mejorado a nivel ${i.lvl + 1}: ${i.u.fmt(i.u.effect(i.lvl + 1))}`, 'good');
  }

  // ----- Banco -----
  PANELS.banco = {
    icon: '🏦', title: () => 'BANCO', sub: () => 'Genera dinero aunque no estés jugando.',
    build(body) {
      const B = D().BUILDINGS.banco, l = bankLevel();
      if (l === 0) {
        const c = B.costs[0], can = G.state.money >= c;
        body.innerHTML = `
          <div class="build-box">
            <div class="build-art">🏗️</div>
            <p>Un banco hace crecer tu dinero <b>cada hora</b>, aunque cierres el juego.</p>
            <p class="dim">Nivel 1: <b>${fmt$(B.incomePerHour(1))}/hora</b> · guarda hasta ${B.capHours} h</p>
            <button class="btn btn-big ${can ? 'btn-green' : 'btn-off'}" data-act="build">Construir ${fmt$(c)}</button>
            ${can ? '' : `<div class="dim">Te faltan ${fmt$(c - G.state.money)}</div>`}
          </div>`;
        body.querySelector('[data-act=build]').addEventListener('click', () => {
          if (!spend(c)) { shakeEl(modalPanel); return; }
          G.state.buildings.banco = 1; G.state.bank.stored = 0; G.state.bank.lastTick = Date.now();
          snd('buy'); G.save(); renderPanel(); toast('🏦 ¡Banco construido! Empieza a generar dinero.', 'good');
        });
        return;
      }
      const inc = bankIncome(), cap = bankCap(), st = G.state.bank.stored;
      const maxed = l >= B.costs.length, nc = maxed ? 0 : B.costs[l], canUp = !maxed && G.state.money >= nc;
      body.innerHTML = `
        <div class="bank-box">
          <div class="bank-lvl">Nivel ${l}</div>
          <div class="bank-inc"><span>${fmt$(inc)}</span>/hora</div>
          <div class="bank-vault">
            <div class="dim">Acumulado</div>
            <div class="bank-stored" id="bank-stored">${fmt$(st)}</div>
            <div class="bar big"><div class="bar-fill gold" id="bank-fill" style="width:${cap ? st / cap * 100 : 0}%"></div></div>
            <div class="dim" id="bank-cap">Tope: ${fmt$(cap)} (${B.capHours} h)${st >= cap - 0.5 ? ' — <b class="red">¡LLENO! Cobra ya</b>' : ''}</div>
          </div>
          <button class="btn btn-big ${st >= 1 ? 'btn-gold' : 'btn-off'}" data-act="collect">Cobrar ${fmt$(st)}</button>
          <div class="bank-up">
            ${maxed ? '<div class="up-max">BANCO AL MÁXIMO</div>' :
              `<div>Mejorar a nivel ${l + 1}: <b>${fmt$(B.incomePerHour(l + 1))}/hora</b></div>
               <button class="btn ${canUp ? 'btn-green' : 'btn-off'}" data-act="up">${canUp ? 'Mejorar' : 'Faltan'} <b>${canUp ? fmt$(nc) : fmt$(nc - G.state.money)}</b></button>`}
          </div>
        </div>`;
      body.querySelector('[data-act=collect]').addEventListener('click', collectBank);
      const up = body.querySelector('[data-act=up]');
      if (up) up.addEventListener('click', () => {
        tickBank();
        if (!spend(nc)) { shakeEl(modalPanel); return; }
        G.state.buildings.banco = l + 1; snd('buy'); G.save(); renderPanel();
        toast(`🏦 Banco nivel ${l + 1}: ${fmt$(bankIncome())}/hora`, 'good');
      });
    },
  };
  function collectBank() {
    tickBank();
    const v = Math.floor(G.state.bank.stored);
    if (v < 1) { snd('error'); return; }
    G.state.bank.stored -= v; G.state.money += v; G.state.totalEarned += v;
    snd('cash'); G.save();
    if (currentPanel) renderPanel();
    toast(`💰 Cobraste <b>${fmt$(v)}</b> del banco`, 'gold');
    moneyBump();
  }

  // ----- Museo -----
  PANELS.museo = {
    icon: '🏛', title: () => 'MUSEO', sub: () => 'Exhibe reliquias: cada una sube el precio de TODO lo que vendes.',
    build(body) {
      const M = D().BUILDINGS.museo, s = G.state;
      if (!s.buildings.museo) {
        const can = s.money >= M.buildCost;
        body.innerHTML = `
          <div class="build-box">
            <div class="build-art">🏗️</div>
            <p>${M.desc}.</p>
            <p class="dim">Las reliquias aparecen pasados los 500 m. Valen una fortuna.</p>
            <button class="btn btn-big ${can ? 'btn-green' : 'btn-off'}" data-act="build">Construir ${fmt$(M.buildCost)}</button>
            ${can ? '' : `<div class="dim">Te faltan ${fmt$(M.buildCost - s.money)}</div>`}
          </div>`;
        body.appendChild(catalogEl());
        body.querySelector('[data-act=build]').addEventListener('click', () => {
          if (!spend(M.buildCost)) { shakeEl(modalPanel); return; }
          s.buildings.museo = 1; snd('buy'); G.save(); renderPanel(); toast('🏛 ¡Museo inaugurado!', 'good');
        });
        return;
      }
      const relics = s.relics || [];
      const bonus = Math.round((mult() - 1) * 100);
      const total = Math.max(8, relicTotal(), relics.length);
      body.appendChild(el('div', 'mu-head', `<div>Bono actual de venta</div><div class="mu-bonus">+${bonus}%</div><div class="dim">${relics.length}/${total} reliquias · +${Math.round(M.bonusPerRelic * 100)}% cada una</div>`));
      const grid = el('div', 'mu-grid');
      for (let n = 0; n < total; n++) {
        const id = relics[n];
        const v = el('div', 'vitrina' + (id != null ? ' full' : ''));
        v.innerHTML = id != null
          ? `<div class="vi-obj">${oreIconHTML('relic', 40)}</div><div class="vi-name">${esc(relicName(id))}</div>`
          : `<div class="vi-obj q">?</div><div class="vi-name">???</div>`;
        grid.appendChild(v);
      }
      body.appendChild(grid);
      body.appendChild(catalogEl());
    },
  };
  function catalogEl() {
    const wrap = el('div', 'cat');
    const keys = Object.keys(D().ORES);
    const found = keys.filter(k => G.state.discovered && G.state.discovered[k]).length;
    wrap.innerHTML = `<div class="cat-title">Catálogo de minerales <span>${found}/${keys.length}</span></div>`;
    const g = el('div', 'cat-grid');
    for (const k of keys) {
      const o = D().ORES[k], d = G.state.discovered && G.state.discovered[k];
      g.appendChild(el('div', 'cat-it' + (d ? ' on' : ''), d
        ? `${oreIconHTML(k, 34)}<div class="cat-n">${o.name}</div><div class="cat-v">${fmt$(o.value)}</div>`
        : `<div class="cat-q">?</div><div class="cat-n">???</div><div class="cat-v">desde ${o.minM} m</div>`));
    }
    wrap.appendChild(g);
    return wrap;
  }

  // ----- Taberna -----
  PANELS.taberna = {
    icon: '🍺', title: () => 'TABERNA', sub: () => 'Vuelve cada día: la racha y las misiones dan premios.',
    build(body) {
      ensureDaily();
      const si = streakInfo(), R = D().DAILY_STREAK_REWARDS;
      const sec = el('div', 'tb-sec');
      const weekStart = Math.floor((Math.max(si.next, 1) - 1) / 7) * 7;
      let cal = '';
      for (let n = 1; n <= 7; n++) {
        const day = weekStart + n, rw = R[Math.min(day, R.length) - 1];
        const done = si.claimed ? day <= si.streak : day < si.next;
        const today = !si.claimed && day === si.next;
        cal += `<div class="day ${done ? 'done' : ''} ${today ? 'today' : ''} ${n === 7 ? 'big' : ''}">
          <div class="day-n">Día ${day}</div><div class="day-ic">${done ? '✔' : n === 7 ? '🎁' : '💰'}</div><div class="day-r">${fmt$(rw)}</div></div>`;
      }
      const cur = si.claimed ? si.streak : Math.max(0, si.next - 1);
      sec.innerHTML = `
        <div class="tb-title">🔥 Racha diaria <span class="streak-n">${cur} día${cur === 1 ? '' : 's'}</span></div>
        ${si.lost ? `<div class="tb-lost">Perdiste tu racha de ${si.lost} días… ¡empieza otra y no faltes mañana!</div>` : ''}
        <div class="cal">${cal}</div>
        ${si.claimed ? '<div class="dim center">Vuelve mañana para el siguiente premio. ¡No rompas la racha!</div>'
          : `<button class="btn btn-big btn-gold pulse" data-act="streak">Reclamar ${fmt$(si.reward)}</button>`}`;
      body.appendChild(sec);
      const sb = sec.querySelector('[data-act=streak]');
      if (sb) sb.addEventListener('click', claimStreak);

      const ms = el('div', 'tb-sec');
      ms.innerHTML = `<div class="tb-title">📜 Misiones de hoy</div>`;
      (G.state.daily.missions || []).forEach((m, idx) => {
        const def = missionDef(m.id); if (!def) return;
        const done = m.progress >= m.target, pct = clamp(m.progress / m.target * 100, 0, 100);
        const row = el('div', 'mis' + (m.claimed ? ' claimed' : done ? ' done' : ''));
        const prog = m.id === 'sell' ? `${fmt$(m.progress)} / ${fmt$(m.target)}` : m.id === 'depth' ? `${Math.floor(m.progress)} / ${m.target} m` : `${m.progress} / ${m.target}`;
        row.innerHTML = `
          <div class="mis-main"><div class="mis-t">${def.text(m.target)}</div>
            <div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div><div class="mis-p">${prog}</div></div>
          <div class="mis-r">${m.claimed ? '<span class="dim">✔ Hecha</span>' : done
            ? `<button class="btn btn-gold pulse" data-mis="${idx}">Cobrar<b>${fmt$(m.reward)}</b></button>`
            : `<div class="mis-rw">${fmt$(m.reward)}</div>`}</div>`;
        ms.appendChild(row);
      });
      ms.appendChild(el('div', 'dim center', 'Nuevas misiones cada día a medianoche.'));
      body.appendChild(ms);
      ms.querySelectorAll('[data-mis]').forEach(b => b.addEventListener('click', () => claimMission(+b.dataset.mis)));

      const r = D().RUMORS[Math.floor(Math.random() * D().RUMORS.length)];
      body.appendChild(el('div', 'tb-sec rumor', `<div class="tb-title">🗣 Rumor del tabernero</div><div class="rumor-t">“${r}”</div>`));
    },
  };
  function claimStreak() {
    const si = streakInfo(); if (si.claimed) return;
    const d = G.state.daily;
    d.streak = si.next; d.lastDay = todayKey(); d.claimedStreakToday = true;
    G.state.money += si.reward; G.state.totalEarned += si.reward;
    snd('cash'); G.save(); renderPanel(); moneyBump();
    toast(`🔥 ¡Día ${si.next} de racha! +${fmt$(si.reward)}`, 'gold');
  }
  function claimMission(idx) {
    const m = G.state.daily.missions[idx];
    if (!m || m.claimed || m.progress < m.target) return;
    m.claimed = true; G.state.money += m.reward; G.state.totalEarned += m.reward;
    snd('cash'); G.save(); renderPanel(); moneyBump();
    toast(`📜 ¡Misión cumplida! +${fmt$(m.reward)}`, 'gold');
  }

  // ----- Ajustes -----
  function volumeControls(container) {
    const s = G.state.settings;
    const v = Math.round((s.volume != null ? s.volume : 0.7) * 100), mu = Math.round((s.music != null ? s.music : 0.5) * 100);
    container.innerHTML = `
      <label class="vol"><span>🔊 Efectos</span><input type="range" min="0" max="100" value="${v}" data-v="volume"><b>${v}</b></label>
      <label class="vol"><span>🎵 Música</span><input type="range" min="0" max="100" value="${mu}" data-v="music"><b>${mu}</b></label>`;
    container.querySelectorAll('input[type=range]').forEach(inp => {
      inp.addEventListener('input', () => {
        s[inp.dataset.v] = inp.value / 100;
        inp.nextElementSibling.textContent = inp.value;
        try { if (G.Audio && G.Audio.setVolume) G.Audio.setVolume(); } catch (e) { /* nada */ }
      });
      inp.addEventListener('change', () => { G.save(); snd('click'); });
      inp.addEventListener('keydown', e => e.stopPropagation());
    });
  }
  PANELS.ajustes = {
    icon: '⚙', title: () => 'AJUSTES', sub: () => '',
    build(body) {
      const v = el('div', 'set-vol'); volumeControls(v); body.appendChild(v);
      const st = G.state.stats || {};
      body.appendChild(el('div', 'set-stats', `
        <div><span>Dinero ganado en total</span><b>${fmt$(G.state.totalEarned)}</b></div>
        <div><span>Mejor bajada</span><b>${fmt$(G.state.bestRunValue)}</b></div>
        <div><span>Minerales recogidos</span><b>${st.ores || 0}</b></div>
        <div><span>Cofres abiertos</span><b>${st.chests || 0}</b></div>
        <div><span>Regresos con carga</span><b>${st.safeReturns || 0}</b></div>
        <div><span>Valor perdido en desastres</span><b>${fmt$(st.lostCargo || 0)}</b></div>`));
      const del = el('div', 'set-del', `<button class="btn btn-red" data-act="del">Borrar partida</button>`);
      body.appendChild(del);
      del.querySelector('[data-act=del]').addEventListener('click', () => {
        del.innerHTML = `<div class="red">¿Seguro? Se pierde TODO el progreso y no se puede deshacer.</div>
          <div class="row"><button class="btn btn-off" data-act="no">Cancelar</button><button class="btn btn-red" data-act="yes">Sí, borrar</button></div>`;
        del.querySelector('[data-act=no]').addEventListener('click', () => renderPanel());
        del.querySelector('[data-act=yes]').addEventListener('click', () => {
          G.resetSave(); shownMoney = 0; closeModal(); G.setScene('title'); toast('Partida borrada');
        });
      });
    },
  };

  // ----- Diseñador del robot (todo se desbloquea jugando, nada se compra) -----
  let lookTab = 'estilos';
  function thumb(look, px) {
    const cv = document.createElement('canvas'); cv.width = cv.height = px * 2; cv.style.width = cv.style.height = px + 'px';
    const c = cv.getContext('2d');
    G.Render.drawRobot(c, px * 1.02, px * 1.2, px * 1.35, { look, t: 1, dir: 1 });
    return cv;
  }
  function startCampSelector() {
    const box = document.getElementById('t-camps'), s = G.state, camps = D().CAMPS.filter(c => (s.camps || []).includes(c.i));
    box.classList.toggle('hidden', !camps.length);
    if (!camps.length) return;
    s.startCamp = D().usableCamp(s, s.startCamp);
    box.innerHTML = '<span>⛺ Empezar en</span>' + [{ i: 0, name: 'Superficie' }].concat(camps)
      .map(c => { const n = c.i ? D().campTrips(s, c.i) : 1; return `<button class="btn camp-b ${c.i === s.startCamp ? 'on' : ''}${n ? '' : ' vacio'}" data-i="${c.i}" title="${c.i ? (n ? `Quedan ${n} viajes` : 'Sin viajes: llega cavando para recargarlo') : 'Siempre disponible'}">${c.name}${c.m ? ` <small>${c.m} m</small> <span class="viajes">${Array.from({ length: D().CAMP_TRIPS }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('')}</span>` : ''}</button>`; }).join('');
    box.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { const i = +b.dataset.i; if (i && !D().campTrips(s, i)) { snd('error'); shakeEl(b); toast('⛺ Este campamento se quedó sin viajes. <b>Llega cavando</b> para recargarlo.', 'warn'); return; } s.startCamp = i; snd('click'); G.save(); startCampSelector(); }));
  }
  PANELS.robot = {
    icon: '🎨', title: () => 'MI ROBOT', sub: () => 'Lo que tiene 🔒 se gana jugando. Lo que tiene precio se compra con tu dinero.',
    build(body) {
      const s = G.state, LK = D().LOOK, look = s.look;
      body.innerHTML = `<div class="rb-wrap">
        <div class="rb-prev"><canvas width="480" height="480"></canvas><button class="btn btn-amber" data-act="rand">🎲 Al azar</button></div>
        <div class="rb-side"><div class="rb-tabs"></div><div class="rb-opts"></div><div class="rb-msg"></div></div></div>`;
      const cv = body.querySelector('canvas'), c = cv.getContext('2d'), opts = body.querySelector('.rb-opts'), tabs = body.querySelector('.rb-tabs'), msg = body.querySelector('.rb-msg');
      let cheer = 0, asked = null;
      const frame = () => {
        if (!cv.isConnected) return;
        const t = performance.now() / 1000; cheer = Math.max(0, cheer - 1 / 60);
        c.clearRect(0, 0, 480, 480);
        const g = c.createRadialGradient(240, 250, 20, 240, 250, 235); g.addColorStop(0, 'rgba(255,200,110,.28)'); g.addColorStop(1, 'rgba(255,200,110,0)'); c.fillStyle = g; c.fillRect(0, 0, 480, 480);
        if (look.estela !== 'nada') for (let i = 0; i < 9; i++) { const q = (t * 0.45 + i / 9) % 1; c.globalAlpha = Math.sin(q * Math.PI); G.Render.trailShape(c, look.estela, 130 - q * 90 + (i % 3) * 14, 330 - (i % 4) * 38 - q * 34, 30, i); } c.globalAlpha = 1;
        const cab = LK.cable.items[look.cable].c; c.lineWidth = 9;
        for (let y = 0; y < 116; y += 6) { c.strokeStyle = cab === 'arcoiris' ? `hsl(${(y * 4 - t * 90) % 360},95%,62%)` : cab; c.beginPath(); c.moveTo(232, y); c.lineTo(232, y + 7); c.stroke(); }
        c.fillStyle = '#5a3e26'; c.fillRect(70, 393, 340, 14); c.fillStyle = '#4c9a4a'; c.fillRect(70, 388, 340, 8);
        G.Render.drawRobot(c, 236, 262 + Math.sin(t * 3) * 3, 256, { t, dir: 1, expression: cheer > 0 ? 'happy' : 'normal', treadPhase: t * 3, drillSpin: t * 3 });
        requestAnimationFrame(frame);
      };
      const apply = l => { Object.assign(look, l); cheer = 0.8; snd('click'); G.save(); paint(); };
      const paint = () => {
        const cats = Object.assign({ estilos: { name: 'Estilos' } }, LK);
        tabs.innerHTML = Object.keys(cats).map(k => `<button class="btn rb-tab ${k === lookTab ? 'on' : ''}" data-k="${k}">${cats[k].name}</button>`).join('');
        tabs.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { lookTab = b.dataset.k; asked = null; msg.textContent = ''; snd('click'); paint(); }));
        opts.innerHTML = '';
        const buy = key => { // el primer clic dice el precio, el segundo compra
          const [cat, id] = key.split(':'), x = LK[cat].items[id];
          if (s.money < x.price) { snd('error'); msg.innerHTML = `<b>${x.name}</b> cuesta ${fmt$(x.price)}. Te faltan <b>${fmt$(x.price - s.money)}</b>`; return; }
          if (asked !== key) { asked = key; snd('click'); msg.innerHTML = `<b>${x.name}</b> cuesta ${fmt$(x.price)}. Pulsa otra vez para comprarlo`; return; }
          asked = null; if (!spend(x.price)) return;
          s.ownedLooks = (s.ownedLooks || []).concat(key); snd('buy'); msg.innerHTML = `¡<b>${x.name}</b> ya es tuyo!`;
          const pm = modalPanel.querySelector('.pf-money b'); if (pm) pm.textContent = fmt$(s.money);
          apply({ [cat]: id });
        };
        const add = (name, on, ok, how, node, pick, key, price) => {
          const b = el('button', 'rb-it' + (on ? ' on' : '') + (ok ? '' : ' lock'));
          b.appendChild(node); b.appendChild(el('span', '', (ok || price ? '' : '🔒 ') + name)); if (price && !ok) b.appendChild(el('span', 'rb-price' + (s.money >= price ? ' can' : ''), fmt$(price))); b.title = ok ? name : how || '';
          b.addEventListener('click', () => { if (ok) { msg.textContent = ''; asked = null; pick(); } else if (price) { buy(key); if (s.money < price) shakeEl(b); } else { msg.innerHTML = `🔒 <b>${name}</b>: ${how}`; snd('error'); shakeEl(b); } });
          opts.appendChild(b);
        };
        if (lookTab === 'estilos') {
          for (const k in D().STYLES) {
            const st = D().STYLES[k], miss = Object.keys(st.look).filter(x => !D().lookOk(s, x, st.look[x]));
            add(st.name, Object.keys(st.look).every(x => look[x] === st.look[x]), !miss.length, miss.map(x => { const q = LK[x].items[st.look[x]]; return q.how || `${q.name} (${LK[x].name}, ${fmt$(q.price)})`; }).filter((x, i, a) => a.indexOf(x) === i).join(' · '), thumb(st.look, 88), () => apply(st.look));
          }
        } else for (const id in LK[lookTab].items) {
          const it = LK[lookTab].items[id]; let node;
          if (lookTab === 'estela') { node = document.createElement('canvas'); node.width = node.height = 128; node.style.width = node.style.height = '64px'; const q = node.getContext('2d'); for (let i = 0; i < 5; i++) G.Render.trailShape(q, id, [30, 92, 62, 26, 100][i], [34, 30, 66, 98, 96][i], 38, i); }
          else if (!['color', 'ojos', 'cable'].includes(lookTab)) node = thumb(Object.assign({}, look, { [lookTab]: id }), 88);
          else {
            node = el('i', 'rb-sw'); const cc = it.c;
            node.style.background = Array.isArray(cc) ? `linear-gradient(${cc[0]} 18%, ${cc[1]} 18% 78%, ${cc[2]} 78%)` : cc === 'arcoiris' ? 'linear-gradient(90deg,#ff5a5a,#ffd23f,#5aff8a,#5ac8ff,#c07aff)' : cc;
          }
          add(it.name, look[lookTab] === id, D().lookOk(s, lookTab, id), it.how, node, () => apply({ [lookTab]: id }), lookTab + ':' + id, it.price);
        }
      };
      body.querySelector('[data-act=rand]').addEventListener('click', () => {
        const l = {}; for (const k in LK) { const ids = Object.keys(LK[k].items).filter(id => D().lookOk(s, k, id)); l[k] = ids[Math.floor(Math.random() * ids.length)]; } apply(l);
      });
      paint(); frame();
    },
  };

  // ----- Popup de ingresos offline -----
  PANELS.offline = {
    icon: '🏦', title: () => '¡BIENVENIDO DE VUELTA!', sub: () => '',
    build(body) {
      const v = PANELS.offline.amount || 0;
      body.innerHTML = `
        <div class="off-box">
          <div class="off-t">Mientras no estabas, el banco generó</div>
          <div class="off-v">${fmt$(v)}</div>
          <div class="coins-rain">${'<i>🪙</i>'.repeat(8)}</div>
          <button class="btn btn-big btn-gold pulse" data-act="go">¡Cobrar!</button>
        </div>`;
      body.querySelector('[data-act=go]').addEventListener('click', () => { collectBank(); closeModal(); });
    },
  };

  // =====================================================================
  //  Dinero animado
  // =====================================================================
  let shownMoney = 0;
  function moneyBump() {
    const b = document.getElementById('t-money-box'); if (!b) return;
    b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
  }
  function updateMoney(dt) {
    const m = G.state.money;
    if (Math.abs(m - shownMoney) < 1) shownMoney = m;
    else shownMoney += (m - shownMoney) * Math.min(1, dt * 7);
    const n = document.getElementById('t-money');
    const txt = String(Math.floor(shownMoney)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    if (n && n.textContent !== txt) n.textContent = txt;
  }

  // =====================================================================
  //  Navegación
  // =====================================================================
  function dive() {
    if (G.sceneName === 'mine') return;
    snd('click');
    closeModal();
    G.setScene('mine');
  }
  function startFromTitle() {
    if (G.sceneName !== 'title') return;
    snd('click');
    if (G.emit) G.emit('userGesture');
    if (!G.state.runs) G.setScene('mine'); // primera vez: directo a cavar
    else G.setScene('town');
  }
  function forceAscend() {
    snd('click');
    HUD.togglePause(false);
    if (G.Mine && G.Mine.forceAscend) { try { G.Mine.forceAscend(); return; } catch (e) { /* fallback */ } }
    setTimeout(() => { G.input.pressed.Space = true; }, 0);
  }

  // =====================================================================
  //  ESCENA: TÍTULO
  // =====================================================================
  const title = (function () {
    let gems = [], embers = [], t0 = 0, back = null;
    function setup() {
      const r = rng(12345); gems = [];
      const oreKeys = Object.keys(D().ORES);
      for (let i = 0; i < 90; i++) {
        const dy = r();
        const idx = clamp(Math.floor(dy * oreKeys.length + (r() - 0.5) * 2), 0, oreKeys.length - 1);
        gems.push({ x: r(), y: dy, k: oreKeys[idx], s: 3 + r() * 5, p: r() * 6.28 });
      }
      embers = [];
    }
    return {
      enter() {
        setup(); t0 = G.time;
        showScreen('scr-title');
        const rec = document.getElementById('ti-rec');
        rec.innerHTML = G.state.bestDepth > 0
          ? `Récord: <b>${G.state.bestDepth} m</b> · ${fmt$(G.state.money)}`
          : 'Tu primera bajada te espera';
        G.canvas.style.cursor = 'default';
      },
      exit() {},
      update(dt) {
        if (G.input.pressed.Enter || G.input.pressed.NumpadEnter) startFromTitle();
        if (Math.random() < dt * 30) embers.push({ x: Math.random(), y: 1.02, vy: -(0.02 + Math.random() * 0.05), vx: (Math.random() - 0.5) * 0.01, l: 1, s: 1 + Math.random() * 2.5 });
        for (const e of embers) { e.y += e.vy * dt; e.x += e.vx * dt + Math.sin(G.time * 2 + e.s) * 0.0004; e.l -= dt * 0.12; }
        embers = embers.filter(e => e.l > 0);
      },
      draw(ctx) {
        const W = G.W, H = G.H, t = G.time;
        const gy = Math.round(H * 0.6);
        const sk = ctx.createLinearGradient(0, 0, 0, gy);
        sk.addColorStop(0, '#0a0b22'); sk.addColorStop(0.45, '#3a1f4f'); sk.addColorStop(0.8, '#c24f4a'); sk.addColorStop(1, '#ffb15c');
        ctx.fillStyle = sk; ctx.fillRect(0, 0, W, gy);
        drawStars(ctx, W, H * 0.8, 0.85, t);
        const sunX = W * 0.72, sunY = gy - H * 0.05;
        const sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, H * 0.35);
        sg.addColorStop(0, 'rgba(255,220,150,.9)'); sg.addColorStop(0.15, 'rgba(255,170,90,.5)'); sg.addColorStop(1, 'rgba(255,120,60,0)');
        ctx.fillStyle = sg; ctx.fillRect(0, 0, W, gy);
        const u = Math.max(2, Math.round(H / 330)), key = W + 'x' + H + '@' + G.DPR;
        G.Render.pxDisc(ctx, sunX, sunY, H * 0.07, u, '#ffd98a'); G.Render.pxDisc(ctx, sunX, sunY, H * 0.056, u, '#fff0c0');
        if (!back || back.key !== key) { // paisaje y capas de la mina, pintados una sola vez
          const c = document.createElement('canvas'); c.width = Math.ceil(W * G.DPR); c.height = Math.ceil(H * G.DPR);
          const x = c.getContext('2d'); x.setTransform(G.DPR, 0, 0, G.DPR, 0, 0);
          G.Render.paintTown(x, W, H, gy, u, 0.5, [0.06, 0.2, 0.34, 0.68, 0.82, 0.96], true); back = { key, c };
        }
        ctx.drawImage(back.c, 0, 0, W, H);
        const bs = 16 * u;
        for (const gm of gems) { // destellos
          const tw = Math.sin(t * 1.6 + gm.p * 3); if (tw < 0.86) continue;
          const x = Math.round(gm.x * W / u) * u, y = Math.round((gy + 20 + gm.y * (H - gy - 30)) / u) * u, n = tw > 0.95 ? 2 : 1;
          ctx.fillStyle = D().ORES[gm.k].glow || '#ffffff'; ctx.fillRect(x - n * u, y, (2 * n + 1) * u, u); ctx.fillRect(x, y - n * u, u, (2 * n + 1) * u); ctx.fillStyle = '#fff'; ctx.fillRect(x, y, u, u);
        }
        const sx = W * 0.5, sw = Math.max(26, bs);
        const shaftBottom = gy + (H - gy) * (0.45 + 0.05 * Math.sin(t * 0.5));
        ctx.fillStyle = 'rgba(5,3,8,.85)'; ctx.fillRect(sx - sw / 2, gy, sw, shaftBottom - gy);
        ctx.strokeStyle = '#a07a3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, gy - H * 0.08); ctx.lineTo(sx, shaftBottom - sw * 0.6); ctx.stroke();
        drawRobot(ctx, sx, shaftBottom, sw / 32 * 0.95, { drill: true, dir: 1 });
        const rl = ctx.createRadialGradient(sx, shaftBottom - sw * 0.4, 0, sx, shaftBottom - sw * 0.4, sw * 3);
        rl.addColorStop(0, 'rgba(255,230,150,.25)'); rl.addColorStop(1, 'rgba(255,230,150,0)');
        ctx.fillStyle = rl; ctx.fillRect(sx - sw * 3, shaftBottom - sw * 3.4, sw * 6, sw * 6);
        ctx.strokeStyle = '#2a1a12'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(sx - sw, gy); ctx.lineTo(sx, gy - H * 0.08); ctx.lineTo(sx + sw, gy); ctx.stroke();
        ctx.save(); ctx.translate(sx, gy - H * 0.08); ctx.rotate(t * 2);
        ctx.strokeStyle = '#3a281c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, sw * 0.4, 0, 7); ctx.stroke();
        for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.moveTo(-sw * 0.4, 0); ctx.lineTo(sw * 0.4, 0); ctx.stroke(); }
        ctx.restore();
        for (const e of embers) {
          ctx.fillStyle = `rgba(255,${120 + e.s * 40 | 0},60,${clamp(e.l, 0, 1) * 0.9})`;
          ctx.fillRect(e.x * W, e.y * H, e.s, e.s);
        }
        const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
        vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.6)');
        ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
        const fi = clamp(1 - (G.time - t0) * 1.5, 0, 1);
        if (fi > 0) { ctx.fillStyle = `rgba(0,0,0,${fi})`; ctx.fillRect(0, 0, W, H); }
      },
    };
  })();

  // =====================================================================
  //  ESCENA: PUEBLO
  // =====================================================================
  const town = (function () {
    let hover = null, rects = {}, smoke = [], chimneys = [], clouds = [], goalTimer = 0, bankTimer = 0, flagsCache = {}, t0 = 0;
    const sparks = [];
    const NAMES = { herreria: 'Herrería', banco: 'Banco', museo: 'Museo', taberna: 'Taberna', pesca: 'Lago', mercader: 'Don Topo', feria: 'Feria del Topo' };
    const A = () => G.Afueras;

    function initClouds() {
      const r = rng(99); clouds = [];
      for (let i = 0; i < 6; i++) clouds.push({ x: i / 6 * 1.3 - 0.2 + r() * 0.1, y: 0.08 + r() * 0.3, s: 0.6 + r() * 0.9, v: 0.004 + r() * 0.008 });
    }
    function lamp(ctx, x, gy, s, night, t) {
      ctx.fillStyle = '#1d1a18'; ctx.fillRect(x - 2 * s, gy - 60 * s, 4 * s, 60 * s);
      ctx.fillRect(x - 8 * s, gy - 4 * s, 16 * s, 4 * s);
      ctx.fillStyle = '#2b2622'; rr(ctx, x - 7 * s, gy - 76 * s, 14 * s, 18 * s, 3 * s); ctx.fill();
      const on = night > 0.25;
      ctx.fillStyle = on ? '#ffdc7a' : '#7a7466'; ctx.fillRect(x - 5 * s, gy - 73 * s, 10 * s, 12 * s);
      if (on) {
        const f = 0.85 + 0.15 * Math.sin(t * 9 + x);
        const g = ctx.createRadialGradient(x, gy - 67 * s, 0, x, gy - 67 * s, 70 * s);
        g.addColorStop(0, `rgba(255,210,120,${0.45 * night * f})`); g.addColorStop(1, 'rgba(255,210,120,0)');
        ctx.fillStyle = g; ctx.fillRect(x - 70 * s, gy - 137 * s, 140 * s, 140 * s);
      }
    }
    function windowRect(ctx, x, y, w, h, night, t, seed) {
      ctx.fillStyle = '#2a1d14'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
      if (night > 0.3) {
        const f = 0.85 + 0.15 * Math.sin(t * 3 + seed * 5);
        ctx.fillStyle = `rgba(255,${190 + (seed * 30 | 0) % 40},90,${0.6 + 0.4 * f})`;
        ctx.shadowColor = '#ffb24a'; ctx.shadowBlur = 12 * night;
      } else ctx.fillStyle = '#7fb4d6';
      ctx.fillRect(x, y, w, h); ctx.shadowBlur = 0;
      ctx.fillStyle = '#2a1d14'; ctx.fillRect(x + w / 2 - 1, y, 2, h); ctx.fillRect(x, y + h / 2 - 1, w, 2);
    }
    function bricks(ctx, x, y, w, h, c1, c2) {
      ctx.fillStyle = c1; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = c2; ctx.lineWidth = 1;
      const bh = Math.max(6, h / 12);
      for (let yy = y + bh, r = 0; yy < y + h; yy += bh, r++) {
        ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke();
        for (let xx = x + (r % 2) * bh; xx < x + w; xx += bh * 2) { ctx.beginPath(); ctx.moveTo(xx, yy - bh); ctx.lineTo(xx, yy); ctx.stroke(); }
      }
    }
    const PF = '"Profundo", "Segoe UI", system-ui';
    function nameplate(ctx, x, y, text, hov, s) {
      const fs_ = s >= 0.8 ? 20 : 10;
      ctx.font = `800 ${fs_}px ${PF}`;
      const w = ctx.measureText(text).width + 26, h = fs_ + 14;
      G.Render.woodSign(ctx, x - w / 2, y - h / 2, w, h, 2);
      if (hov) { ctx.fillStyle = 'rgba(255,220,130,.3)'; ctx.fillRect(Math.round(x - w / 2), Math.round(y - h / 2), Math.round(w), h); }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#2a1608'; ctx.fillText(text, Math.round(x) + 2, Math.round(y) + 3);
      ctx.fillStyle = hov ? '#ffffff' : '#ffe9b0'; ctx.fillText(text, Math.round(x), Math.round(y) + 1);
    }
    // volumen: luz por la izquierda, sombra a la derecha y bajo el alero, y hierba al pie
    function depth(ctx, x, y, w, h) {
      const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, 'rgba(255,236,190,.2)'); g.addColorStop(0.45, 'rgba(255,236,190,0)'); g.addColorStop(1, 'rgba(24,8,40,.42)');
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(20,8,30,.34)'; ctx.fillRect(x, y, w, h * 0.07);
      for (let i = 0; i < 16; i++) { const k = (Math.sin(i * 12.9 + x) + 1) / 2; ctx.fillStyle = k < 0.5 ? '#4f9a3f' : '#7cc850'; ctx.fillRect(x + w * (i / 16), y + h - h * (0.03 + k * 0.05), w * 0.045, h * 0.1); }
    }
    function tiles(ctx, x0, x1, xa, xb, y0, y1, c1, c2, c3) { // tejado de hileras entre la cumbrera (xa..xb) y el alero (x0..x1)
      const n = 8; for (let i = 0; i < n; i++) {
        const k = i / n, k2 = (i + 1) / n, l = lerp(xa, x0, k2), r = lerp(xb, x1, k2), y = lerp(y0, y1, k), hh = (y1 - y0) / n + 0.6;
        ctx.fillStyle = i % 2 ? c1 : c2; ctx.fillRect(l, y, r - l, hh); ctx.fillStyle = c3; ctx.fillRect(l, y + hh * 0.72, r - l, hh * 0.28);
        for (let x = l + (i % 2) * 6; x < r; x += 12) ctx.fillRect(x, y, 2.5, hh);
        ctx.fillStyle = 'rgba(255,230,190,.16)'; ctx.fillRect(l, y, (r - l) * 0.4, hh * 0.6);
      }
    }
    function notifDot(ctx, x, y, s, t) {
      x = Math.round(x); y = Math.round(y + Math.round(Math.sin(t * 5) * 2) * 2); const r = (a, b, p, q, c) => { ctx.fillStyle = c; ctx.fillRect(x + a * 2, y + b * 2, p * 2, q * 2); };
      r(-6, -8, 12, 16, '#1a0f0a'); r(-7, -7, 14, 14, '#1a0f0a'); r(-5, -7, 10, 14, '#e8403a'); r(-6, -6, 12, 12, '#e8403a'); r(-5, -6, 10, 1, '#ff9a84'); r(-5, 5, 10, 1, '#8f1c20');
      r(-1, -4, 2, 5, '#fff'); r(-1, 2, 2, 2, '#fff');
    }

    function drawHerreria(ctx, x, gy, w, h, night, t) {
      const L = x - w / 2;
      ctx.fillStyle = '#4a3b33'; ctx.fillRect(L + w * 0.72, gy - h * 1.2, w * 0.12, h * 0.5);
      ctx.fillStyle = '#2e241f'; ctx.fillRect(L + w * 0.7, gy - h * 1.22, w * 0.16, h * 0.06);
      chimneys.push([L + w * 0.78, gy - h * 1.22, 1.4]);
      bricks(ctx, L, gy - h * 0.72, w, h * 0.72, '#6e6159', '#514640');
      ctx.fillStyle = '#3a2a22'; ctx.beginPath(); ctx.moveTo(L - w * 0.06, gy - h * 0.7); ctx.lineTo(x - w * 0.1, gy - h * 1.05); ctx.lineTo(L + w * 1.06, gy - h * 0.7); ctx.closePath(); ctx.fill();
      tiles(ctx, L - w * 0.06, L + w * 1.06, x - w * 0.14, x - w * 0.06, gy - h * 1.05, gy - h * 0.7, '#54606e', '#66727f', '#363f4b');
      const fx = L + w * 0.12, fw = w * 0.46, fy = gy - h * 0.5;
      ctx.fillStyle = '#1a0e08'; rr(ctx, fx, fy, fw, h * 0.5, 4); ctx.fill();
      const fl = 0.7 + 0.3 * Math.sin(t * 13) * Math.sin(t * 7.3);
      const fg = ctx.createRadialGradient(fx + fw / 2, gy - h * 0.12, 0, fx + fw / 2, gy - h * 0.12, fw * 0.8);
      fg.addColorStop(0, `rgba(255,170,60,${0.95 * fl})`); fg.addColorStop(0.5, `rgba(255,90,20,${0.6 * fl})`); fg.addColorStop(1, 'rgba(120,20,0,0)');
      ctx.fillStyle = fg; ctx.fillRect(fx, fy, fw, h * 0.5);
      ctx.fillStyle = '#1b1b20';
      ctx.fillRect(fx + fw * 0.25, gy - h * 0.2, fw * 0.5, h * 0.07); ctx.fillRect(fx + fw * 0.4, gy - h * 0.13, fw * 0.2, h * 0.13);
      if (Math.random() < 0.3) sparks.push({ x: fx + fw * 0.5, y: gy - h * 0.22, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 60, l: 0.6 });
      windowRect(ctx, L + w * 0.68, gy - h * 0.5, w * 0.2, h * 0.2, night, t, 1);
      ctx.strokeStyle = '#222'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(L + w * 1.02, gy - h * 0.62); ctx.lineTo(L + w * 1.14, gy - h * 0.62); ctx.stroke();
      ctx.fillStyle = '#7a5a2a'; rr(ctx, L + w * 1.04, gy - h * 0.6, w * 0.16, w * 0.14, 3); ctx.fill();
      { const q = w * 0.016, ix = L + w * 1.12, iy = gy - h * 0.6 + w * 0.02; ctx.fillStyle = '#4a2c12'; ctx.fillRect(ix - q * 0.6, iy + q * 2, q * 1.4, q * 5); ctx.fillStyle = '#d6dde8'; ctx.fillRect(ix - q * 3, iy, q * 6, q * 2.4); }
      depth(ctx, L, gy - h * 0.7, w, h * 0.7);
    }
    function drawBanco(ctx, x, gy, w, h, night, t, lvl) {
      const L = x - w / 2;
      ctx.fillStyle = '#d8cfbd'; ctx.fillRect(L, gy - h * 0.72, w, h * 0.72);
      ctx.fillStyle = '#b8ae9a'; ctx.fillRect(L - w * 0.05, gy - h * 0.08, w * 1.1, h * 0.08); ctx.fillRect(L - w * 0.02, gy - h * 0.14, w * 1.04, h * 0.06);
      ctx.fillStyle = '#e8e0cf'; ctx.beginPath(); ctx.moveTo(L - w * 0.06, gy - h * 0.72); ctx.lineTo(x, gy - h * 1.02); ctx.lineTo(L + w * 1.06, gy - h * 0.72); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#9d927c'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#c9a23a'; ctx.beginPath(); ctx.arc(x, gy - h * 0.82, h * 0.08, 0, 7); ctx.fill();
      ctx.fillStyle = '#5a4008'; ctx.font = `900 ${Math.round(h * 0.11)}px "Profundo", "Segoe UI", system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', x, gy - h * 0.815);
      for (let i = 0; i < 4; i++) {
        const cx = L + w * (0.1 + i * 0.26);
        const cg = ctx.createLinearGradient(cx, 0, cx + w * 0.1, 0);
        cg.addColorStop(0, '#f4eee0'); cg.addColorStop(1, '#b3a990');
        ctx.fillStyle = cg; ctx.fillRect(cx, gy - h * 0.66, w * 0.1, h * 0.52);
        ctx.fillStyle = '#c9bfa8'; ctx.fillRect(cx - 3, gy - h * 0.68, w * 0.1 + 6, h * 0.04);
      }
      ctx.fillStyle = '#3a2a1a'; rr(ctx, x - w * 0.09, gy - h * 0.42, w * 0.18, h * 0.28, 3); ctx.fill();
      ctx.fillStyle = '#c9a23a'; ctx.fillRect(x - 1, gy - h * 0.3, 3, 3);
      windowRect(ctx, L + w * 0.2, gy - h * 0.5, w * 0.1, h * 0.14, night, t, 2);
      windowRect(ctx, L + w * 0.7, gy - h * 0.5, w * 0.1, h * 0.14, night, t, 3);
      depth(ctx, L, gy - h * 0.72, w, h * 0.72);
      if (lvl > 0 && G.state.bank.stored >= 1) {
        const n = Math.min(6, 1 + lvl);
        for (let i = 0; i < n; i++) {
          const a = t * 1.5 + i * (6.28 / n);
          const cx = x + Math.cos(a) * w * 0.35, cy = gy - h * 1.12 + Math.sin(a * 2) * 6;
          ctx.fillStyle = '#ffd23f'; ctx.shadowColor = '#fff09a'; ctx.shadowBlur = 8;
          ctx.beginPath(); ctx.ellipse(cx, cy, 5 * Math.abs(Math.cos(t * 3 + i)) + 1, 5, 0, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
        }
      }
    }
    function drawMuseo(ctx, x, gy, w, h, night, t) {
      const L = x - w / 2;
      const dg = ctx.createLinearGradient(x - w * 0.3, 0, x + w * 0.3, 0);
      dg.addColorStop(0, '#5fa39a'); dg.addColorStop(0.5, '#8fd1c6'); dg.addColorStop(1, '#3e7a72');
      ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(x, gy - h * 0.8, w * 0.28, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#c9bfa8'; ctx.fillRect(x - w * 0.32, gy - h * 0.82, w * 0.64, h * 0.05);
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, gy - h * 0.8 - w * 0.28); ctx.lineTo(x, gy - h * 0.8 - w * 0.44); ctx.stroke();
      ctx.fillStyle = '#e04a3a'; ctx.beginPath(); const fw = Math.sin(t * 4) * 3;
      ctx.moveTo(x, gy - h * 0.8 - w * 0.44); ctx.quadraticCurveTo(x + 10, gy - h * 0.8 - w * 0.42 + fw, x + 18, gy - h * 0.8 - w * 0.4); ctx.lineTo(x, gy - h * 0.8 - w * 0.36); ctx.fill();
      ctx.fillStyle = '#e6dfcf'; ctx.fillRect(L, gy - h * 0.78, w, h * 0.78);
      ctx.fillStyle = '#c4baa2'; ctx.fillRect(L - w * 0.04, gy - h * 0.8, w * 1.08, h * 0.06); ctx.fillRect(L - w * 0.05, gy - h * 0.07, w * 1.1, h * 0.07);
      for (let i = 0; i < 5; i++) {
        const cx = L + w * (0.06 + i * 0.2);
        const cg = ctx.createLinearGradient(cx, 0, cx + w * 0.08, 0); cg.addColorStop(0, '#fbf6ea'); cg.addColorStop(1, '#bbb197');
        ctx.fillStyle = cg; ctx.fillRect(cx, gy - h * 0.72, w * 0.08, h * 0.65);
      }
      ctx.fillStyle = '#2d2219'; rr(ctx, x - w * 0.08, gy - h * 0.38, w * 0.16, h * 0.31, 6); ctx.fill();
      depth(ctx, L, gy - h * 0.78, w, h * 0.78);
      const rc = (G.state.relics || []).length;
      for (let i = 0; i < 2; i++) {
        const wx = L + w * (i ? 0.7 : 0.17), wy = gy - h * 0.52;
        windowRect(ctx, wx, wy, w * 0.12, h * 0.18, night, t, 4 + i);
        if (rc > i) { ctx.fillStyle = '#ffe08a'; ctx.shadowColor = '#fff2c0'; ctx.shadowBlur = 12 + 4 * Math.sin(t * 3); ctx.beginPath(); ctx.arc(wx + w * 0.06, wy + h * 0.09, 4, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
      }
    }
    function drawTaberna(ctx, x, gy, w, h, night, t) {
      const L = x - w / 2;
      ctx.fillStyle = '#4a3b33'; ctx.fillRect(L + w * 0.15, gy - h * 1.12, w * 0.1, h * 0.4);
      chimneys.push([L + w * 0.2, gy - h * 1.12, 1]);
      bricks(ctx, L, gy - h * 0.38, w, h * 0.38, '#7d7068', '#5b514b');
      ctx.fillStyle = '#e9dcc0'; ctx.fillRect(L, gy - h * 0.78, w, h * 0.4);
      ctx.strokeStyle = '#4a2e18'; ctx.lineWidth = 4;
      ctx.strokeRect(L, gy - h * 0.78, w, h * 0.4);
      ctx.beginPath(); ctx.moveTo(L, gy - h * 0.78); ctx.lineTo(L + w * 0.25, gy - h * 0.38); ctx.moveTo(L + w * 0.5, gy - h * 0.78); ctx.lineTo(L + w * 0.5, gy - h * 0.38); ctx.moveTo(L + w, gy - h * 0.78); ctx.lineTo(L + w * 0.75, gy - h * 0.38); ctx.stroke();
      ctx.fillStyle = '#7a2e22'; ctx.beginPath(); ctx.moveTo(L - w * 0.08, gy - h * 0.76); ctx.lineTo(L + w * 0.1, gy - h * 1.04); ctx.lineTo(L + w * 0.9, gy - h * 1.04); ctx.lineTo(L + w * 1.08, gy - h * 0.76); ctx.closePath(); ctx.fill();
      tiles(ctx, L - w * 0.08, L + w * 1.08, L + w * 0.1, L + w * 0.9, gy - h * 1.04, gy - h * 0.76, '#9a3a2c', '#b54a36', '#6a2219');
      windowRect(ctx, L + w * 0.1, gy - h * 0.7, w * 0.15, h * 0.18, night, t, 6);
      windowRect(ctx, L + w * 0.75, gy - h * 0.7, w * 0.15, h * 0.18, night, t, 7);
      windowRect(ctx, L + w * 0.08, gy - h * 0.3, w * 0.2, h * 0.16, Math.max(night, 0.5), t, 8);
      ctx.fillStyle = '#4a2a14'; rr(ctx, x - w * 0.1, gy - h * 0.32, w * 0.2, h * 0.32, 8); ctx.fill();
      ctx.fillStyle = '#ffcf6a'; ctx.globalAlpha = 0.3 + night * 0.5; ctx.fillRect(x - w * 0.07, gy - h * 0.28, w * 0.14, h * 0.06); ctx.globalAlpha = 1;
      ctx.fillStyle = '#7a4a22'; rr(ctx, L + w * 0.76, gy - h * 0.18, w * 0.14, h * 0.18, 4); ctx.fill();
      ctx.fillStyle = '#3a3a3a'; ctx.fillRect(L + w * 0.76, gy - h * 0.14, w * 0.14, 2); ctx.fillRect(L + w * 0.76, gy - h * 0.05, w * 0.14, 2);
      const sw = Math.sin(t * 1.6) * 0.12;
      ctx.save(); ctx.translate(L + w * 1.02, gy - h * 0.66); ctx.rotate(sw);
      ctx.strokeStyle = '#222'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-6, 8); ctx.moveTo(6, 0); ctx.lineTo(6, 8); ctx.stroke();
      ctx.fillStyle = '#7a5a2a'; rr(ctx, -w * 0.09, 8, w * 0.18, w * 0.14, 3); ctx.fill();
      { const q = w * 0.016; ctx.fillStyle = '#ffc93a'; ctx.fillRect(-q * 2.5, 8 + q * 2.4, q * 4.4, q * 4.6); ctx.fillStyle = '#fff8e0'; ctx.fillRect(-q * 3, 8 + q * 1.2, q * 5.4, q * 1.8); ctx.fillRect(q * 2, 8 + q * 3.6, q * 1.4, q * 2.4); }
      ctx.restore();
      depth(ctx, L, gy - h * 0.76, w, h * 0.76);
    }
    function drawLot(ctx, x, gy, w, h, t) {
      const L = x - w / 2;
      ctx.fillStyle = '#5a4a3a'; ctx.fillRect(L, gy - h * 0.06, w, h * 0.06);
      ctx.strokeStyle = '#a07040'; ctx.lineWidth = 3;
      for (let i = 0; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(L + w * (0.1 + i * 0.26), gy); ctx.lineTo(L + w * (0.1 + i * 0.26), gy - h * 0.75); ctx.stroke(); }
      for (let j = 1; j <= 3; j++) { ctx.beginPath(); ctx.moveTo(L + w * 0.06, gy - h * 0.25 * j); ctx.lineTo(L + w * 0.94, gy - h * 0.25 * j); ctx.stroke(); }
      ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(L + w * 0.1, gy); ctx.lineTo(L + w * 0.36, gy - h * 0.25); ctx.moveTo(L + w * 0.62, gy - h * 0.25); ctx.lineTo(L + w * 0.88, gy - h * 0.5); ctx.stroke();
      ctx.strokeStyle = '#e0a020'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(L + w * 0.85, gy); ctx.lineTo(L + w * 0.85, gy - h * 1.05); ctx.lineTo(L + w * 0.2, gy - h * 1.05); ctx.stroke();
      const hy = gy - h * (0.7 + 0.08 * Math.sin(t));
      ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(L + w * 0.35, gy - h * 1.05); ctx.lineTo(L + w * 0.35, hy); ctx.stroke();
      ctx.fillStyle = '#8a6a48'; ctx.fillRect(L + w * 0.29, hy, w * 0.12, h * 0.06);
      for (let i = 0; i < 6; i++) {
        const bx = L + w * (0.05 + i * 0.17), by = gy - h * 0.12;
        ctx.fillStyle = '#e8b830'; ctx.fillRect(bx, by, w * 0.13, h * 0.08);
        ctx.fillStyle = '#222'; ctx.fillRect(bx + w * 0.04, by, w * 0.03, h * 0.08);
      }
    }
    function lotSign(ctx, x, gy, w, h, cost, can) {
      const fs_ = w > 112 ? 20 : 10, bw = Math.max(w * 0.8, fs_ * 5.8), bh = fs_ * 2 + 18, top = gy - h * 0.72;
      G.Render.woodSign(ctx, x - bw / 2, top, bw, bh, 2, gy - top - h * 0.12);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `800 ${fs_}px ${PF}`;
      const put = (s, y, c) => { ctx.fillStyle = '#2a1608'; ctx.fillText(s, Math.round(x) + 2, Math.round(y) + 2); ctx.fillStyle = c; ctx.fillText(s, Math.round(x), Math.round(y)); };
      put('Construir', top + 8 + fs_ * 0.55, '#fff3d0'); put(fmt$(cost), top + 11 + fs_ * 1.6, can ? '#a8f08a' : '#ffd23f');
    }
    function drawMineHead(ctx, x, gy, w, h, t) {
      ctx.fillStyle = '#0a0705'; ctx.beginPath(); ctx.moveTo(x - w * 0.22, gy); ctx.lineTo(x + w * 0.22, gy); ctx.lineTo(x + w * 0.18, G.H); ctx.lineTo(x - w * 0.18, G.H); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = 3;
      for (let y = gy + 18; y < G.H; y += 26) { ctx.beginPath(); ctx.moveTo(x - w * 0.21, y); ctx.lineTo(x + w * 0.21, y); ctx.stroke(); }
      const top = gy - h * 1.45;
      ctx.strokeStyle = '#3a2618'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - w * 0.4, gy); ctx.lineTo(x - w * 0.06, top); ctx.moveTo(x + w * 0.4, gy); ctx.lineTo(x + w * 0.06, top); ctx.stroke();
      ctx.lineWidth = 3;
      for (let i = 1; i < 5; i++) {
        const k = i / 5, y = gy - (gy - top) * k, hw = w * 0.4 * (1 - k) + w * 0.06 * k;
        ctx.beginPath(); ctx.moveTo(x - hw, y); ctx.lineTo(x + hw, y); ctx.stroke();
        if (i < 4) { const k2 = (i + 1) / 5, y2 = gy - (gy - top) * k2, hw2 = w * 0.4 * (1 - k2) + w * 0.06 * k2; ctx.beginPath(); ctx.moveTo(x - hw, y); ctx.lineTo(x + hw2, y2); ctx.stroke(); }
      }
      ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x + w * 0.06, top); ctx.lineTo(x + w * 0.62, gy); ctx.stroke(); ctx.lineCap = 'butt';
      const rw = w * 0.2;
      ctx.save(); ctx.translate(x, top); ctx.rotate(t * 1.2);
      ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, rw, 0, 7); ctx.stroke();
      ctx.lineWidth = 2; for (let i = 0; i < 6; i++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(rw, 0); ctx.stroke(); }
      ctx.fillStyle = '#c9a23a'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, 7); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#222'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + rw, top); ctx.lineTo(x + rw * 0.2, G.H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - rw, top); ctx.lineTo(x + w * 0.62, gy); ctx.stroke();
      ctx.fillStyle = '#5a4434'; ctx.fillRect(x + w * 0.5, gy - h * 0.32, w * 0.34, h * 0.32);
      ctx.fillStyle = '#3a2a1e'; ctx.beginPath(); ctx.moveTo(x + w * 0.46, gy - h * 0.32); ctx.lineTo(x + w * 0.67, gy - h * 0.46); ctx.lineTo(x + w * 0.88, gy - h * 0.32); ctx.fill();
      chimneys.push([x + w * 0.78, gy - h * 0.46, 0.8]);
      const blink = Math.sin(t * 4) > 0;
      ctx.fillStyle = blink ? '#ff4040' : '#601010'; ctx.shadowColor = '#ff4040'; ctx.shadowBlur = blink ? 16 : 0;
      ctx.beginPath(); ctx.arc(x, top - rw - 8, 5, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    }
    // Fondo estático del pueblo (cielo, sol/luna, montañas) pintado una vez y reutilizado.
    // Se rehace al cambiar el tamaño de la ventana o cada 5 minutos de reloj real.
    let bgCache = null, frozen = false, pxCv = null, pctx = null;
    const pixelOf = H => Math.max(2, Math.round(H / 330));
    function townBg(W, H, gy, hr, night) {
      const zona = A().P.zona, key = `${W}x${H}@${G.DPR}#${Math.floor(hr * 12)}z${zona}`;
      if (bgCache && bgCache.key === key) return bgCache;
      const mk = () => {
        const c = document.createElement('canvas');
        c.width = Math.ceil(W * G.DPR); c.height = Math.ceil(H * G.DPR);
        const x = c.getContext('2d'); x.setTransform(G.DPR, 0, 0, G.DPR, 0, 0);
        return [c, x];
      };
      const [sky, sx] = mk();
      const [c1, c2] = skyAt(hr);
      const sk = sx.createLinearGradient(0, 0, 0, gy); sk.addColorStop(0, c1); sk.addColorStop(1, c2);
      sx.fillStyle = sk; sx.fillRect(0, 0, W, gy);
      const dayK = (hr - 6) / 13;
      if (dayK > -0.05 && dayK < 1.05) {
        const px = W * (0.05 + 0.9 * dayK), py = gy - Math.sin(clamp(dayK, 0, 1) * Math.PI) * H * 0.55 + 20;
        const g = sx.createRadialGradient(px, py, 0, px, py, 120); g.addColorStop(0, 'rgba(255,240,190,.9)'); g.addColorStop(1, 'rgba(255,200,120,0)');
        sx.fillStyle = g; sx.fillRect(px - 120, py - 120, 240, 240);
        G.Render.pxDisc(sx, px, py, 30, 3, '#ffe08a'); G.Render.pxDisc(sx, px, py, 24, 3, '#fff6cc');
      } else {
        const nk = ((hr + 24 - 19) % 24) / 11;
        const mx = W * (0.05 + 0.9 * clamp(nk, 0, 1)), my = gy - Math.sin(clamp(nk, 0, 1) * Math.PI) * H * 0.5 + 20;
        G.Render.pxDisc(sx, mx, my, 24, 3, '#f2efe0'); G.Render.pxDisc(sx, mx - 6, my + 3, 6, 3, '#cfcadb'); G.Render.pxDisc(sx, mx + 9, my - 6, 4, 3, '#cfcadb'); G.Render.pxDisc(sx, mx + 6, my + 10, 4, 3, '#cfcadb');
      }
      const [land, lx] = mk();
      const chims = G.Render.paintTown(lx, W, H, gy, pixelOf(H), night, zona ? [0.02, 0.365, 0.67, 0.985] : [0.205, 0.405, 0.6, 0.795, 0.995]);
      bgCache = { key, sky, land, chims, clouds: G.Render.townClouds(night) };
      return bgCache;
    }

    function layout() {
      const W = G.W, H = G.H;
      const gy = Math.round(H * 0.72);
      const bw = clamp(Math.min(W * 0.13, H * 0.22), 90, 220);
      const bh = bw * 0.95;
      return { gy, bw, bh, u: pixelOf(H), s: bw / 160, herreria: W * 0.11, banco: W * 0.3, mina: W * 0.5, museo: W * 0.7, taberna: W * 0.89 };
    }

    return {
      fundido() { t0 = G.time; rects = {}; },
      enter() {
        t0 = G.time;
        G.paused = false;
        showScreen('scr-town');
        if (!clouds.length) initClouds();
        shownMoney = Math.max(0, Math.min(shownMoney || 0, G.state.money));
        ensureDaily();
        const off = tickBank();
        G.save();
        document.getElementById('t-rec').textContent = `${G.state.bestDepth} m`;
        document.getElementById('t-runs').textContent = G.state.runs;
        startCampSelector(); A().entrar(layout());
        goalTimer = 0;
        if (off.add >= 1 && off.elapsed > 10 * 60 * 1000) {
          PANELS.offline.amount = G.state.bank.stored;
          setTimeout(() => { if (G.sceneName === 'town' && !modalOpen()) openPanel('offline'); }, 500);
        }
      },
      exit() { closeModal(); G.canvas.style.cursor = 'default'; },
      update(dt) {
        updateMoney(dt);
        bankTimer += dt;
        if (bankTimer > 1) {
          bankTimer = 0; tickBank();
          if (currentPanel && currentPanel.key === 'banco' && bankLevel() > 0) {
            const st = G.state.bank.stored, cap = bankCap();
            const n = document.getElementById('bank-stored'); if (n) n.textContent = fmt$(st);
            const f = document.getElementById('bank-fill'); if (f) f.style.width = (cap ? st / cap * 100 : 0) + '%';
            const b = modalPanel.querySelector('[data-act=collect]'); if (b) { b.textContent = 'Cobrar ' + fmt$(st); b.className = 'btn btn-big ' + (st >= 1 ? 'btn-gold' : 'btn-off'); }
          }
        }
        goalTimer -= dt;
        if (goalTimer <= 0) {
          goalTimer = 0.3;
          flagsCache = notifyFlags();
          const g = nextGoal(), aff = affordableUpgrades().sort((p, q) => p.cost - q.cost);
          const txt = document.getElementById('t-goal-txt'), fill = document.getElementById('t-goal-fill'), box = document.getElementById('t-goal');
          let html, pct, ready;
          if (aff.length) {
            html = `¡Ya puedes comprar <b>${aff[0].u.icon} ${aff[0].u.name} Nv ${aff[0].lvl + 1}</b>! Ve a la Herrería`; pct = 100; ready = true;
          } else if (g) {
            html = `Te faltan <b>${fmt$(g.cost - G.state.money)}</b> para <b>${g.u.icon} ${g.u.name} Nv ${g.lvl + 1}</b>`; pct = clamp(G.state.money / g.cost * 100, 0, 100); ready = false;
          } else { html = '¡Robot al máximo! Quedan los estilos y el fondo del mundo.'; pct = 100; ready = true; }
          if (txt.innerHTML !== html) txt.innerHTML = html;
          fill.style.width = pct + '%'; box.classList.toggle('ready', ready);
        }
        hover = null;
        if (modalOpen()) A().mini(dt);
        else {
          const ir = A().pasear(dt, layout(), rects), m = G.input.mouse;
          if (ir === 'mina') return dive(); if (ir) return openPanel(ir);
          for (const k in rects) { const r = rects[k]; if (m.x >= r.x && m.x <= r.x + r.w && m.y >= r.y && m.y <= r.y + r.h) hover = k; }
          if (m.clicked && hover) {
            if (hover === 'mina') dive();
            else if (hover === 'ir') A().cambiar(A().P.zona ? 0 : 1);
            else if (hover === 'perra') A().acariciar();
            else openPanel(hover);
            hover = null;
          }
        }
        G.canvas.style.cursor = hover ? 'pointer' : 'default';
        for (const s of smoke) { s.x += s.vx * dt; s.y += s.vy * dt; s.vx += 8 * dt; s.r += 6 * dt; s.l -= dt * 0.28; }
        for (let i = smoke.length - 1; i >= 0; i--) if (smoke[i].l <= 0) smoke.splice(i, 1);
        for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 160 * dt; s.l -= dt; }
        for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].l <= 0) sparks.splice(i, 1);
        if (sparks.length > 80) sparks.splice(0, sparks.length - 80);
        for (const c of chimneys) if (Math.random() < dt * 5 * c[2]) smoke.push({ x: c[0], y: c[1], vx: (Math.random() - 0.3) * 6, vy: -14 - Math.random() * 10, r: 4 * c[2] + 2, l: 1 });
        for (const c of clouds) { c.x += c.v * dt; if (c.x > 1.05) c.x = -0.35; }
      },
      draw(ctx) {
        // Con un panel abierto el pueblo queda congelado detrás: no se redibuja (ahorra mucho rendimiento).
        if (modalOpen()) { if (frozen) return; frozen = true; } else frozen = false;
        const W = G.W, H = G.H, t = G.time;
        const now = new Date(), hr = now.getHours() + now.getMinutes() / 60;
        const night = nightness(hr);
        const L = layout(), gy = L.gy;
        chimneys = []; rects = {};
        const bg = townBg(W, H, gy, hr, night);
        ctx.drawImage(bg.sky, 0, 0, W, H);
        drawStars(ctx, W, H, night, t);
        const u = pixelOf(H);
        ctx.imageSmoothingEnabled = false;
        clouds.forEach((c, i) => { const cv = bg.clouds[i % bg.clouds.length], k = u * (0.7 + c.s * 0.45); ctx.drawImage(cv, Math.round(c.x * W), Math.round(c.y * H), Math.round(96 * k), Math.round(34 * k)); });
        ctx.drawImage(bg.land, 0, 0, W, H);
        for (const c of bg.chims) chimneys.push(c);
        // los edificios se pintan en pequeño y se amplían sin suavizar: mismo pixel art que la mina
        const pw = Math.ceil(W / u), ph = Math.ceil(H / u), over = [];
        if (!pxCv) { pxCv = document.createElement('canvas'); pctx = pxCv.getContext('2d'); }
        if (pxCv.width !== pw || pxCv.height !== ph) { pxCv.width = pw; pxCv.height = ph; }
        pctx.setTransform(1, 0, 0, 1, 0, 0); pctx.clearRect(0, 0, pw, ph); pctx.setTransform(1 / u, 0, 0, 1 / u, 0, 0);
        for (const fx of A().P.zona ? [0.37, 0.67, 0.95] : [0.2, 0.4, 0.6, 0.8]) lamp(pctx, W * fx, gy + 4, L.s, night, t);

        const flags = flagsCache;
        const b = G.state.buildings;
        const drawB = (key, fn) => {
          const x = L[key], hov = hover === key;
          pctx.save(); fn(x); pctx.restore();
          rects[key] = { x: x - L.bw * 0.6, y: gy - L.bh * 1.25, w: L.bw * 1.2, h: L.bh * 1.25 };
          over.push(() => {
          if (hov) {
            ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,190,90,.12)';
            rr(ctx, rects[key].x, rects[key].y, rects[key].w, rects[key].h, 10); ctx.fill(); ctx.restore();
            ctx.save(); ctx.strokeStyle = 'rgba(255,200,97,.8)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -t * 20;
            rr(ctx, rects[key].x, rects[key].y, rects[key].w, rects[key].h, 10); ctx.stroke(); ctx.restore();
          }
          nameplate(ctx, x, gy + 32 * L.s + 6, NAMES[key], hov, Math.max(0.85, L.s));
          if (flags[key]) notifDot(ctx, x + L.bw * 0.45, gy - L.bh * 1.15, Math.max(0.8, L.s), t);
          });
        };
        const bc = D().BUILDINGS.banco.costs[0], mc = D().BUILDINGS.museo.buildCost;
        const lot = (x, cost) => { drawLot(pctx, x, gy, L.bw, L.bh, t); over.push(() => lotSign(ctx, x, gy, L.bw, L.bh, cost, G.state.money >= cost)); };
        const zona = A().P.zona;
        if (zona) {
          pctx.save(); A().pintarZona(pctx, L, gy, t, rects); pctx.restore();
          for (const k in A().LUGAR) over.push(() => nameplate(ctx, rects[k].x + rects[k].w / 2, gy + 32 * L.s + (k === 'pesca' ? 14 : 6), NAMES[k], hover === k, 1));
          ctx.imageSmoothingEnabled = false; ctx.drawImage(pxCv, 0, 0, pw * u, ph * u); ctx.imageSmoothingEnabled = true;
          for (const f of over) f();
        } else {
        drawB('herreria', x => drawHerreria(pctx, x, gy, L.bw, L.bh, night, t));
        drawB('banco', x => b.banco ? drawBanco(pctx, x, gy, L.bw, L.bh, night, t, b.banco) : lot(x, bc));
        drawB('museo', x => b.museo ? drawMuseo(pctx, x, gy, L.bw, L.bh, night, t) : lot(x, mc));
        drawB('taberna', x => drawTaberna(pctx, x, gy, L.bw, L.bh, night, t));
        {
          const x = L.mina, hov = hover === 'mina';
          pctx.save(); drawMineHead(pctx, x, gy, L.bw, L.bh, t); pctx.restore();
          ctx.imageSmoothingEnabled = false; ctx.drawImage(pxCv, 0, 0, pw * u, ph * u); ctx.imageSmoothingEnabled = true;
          for (const f of over) f();
          rects.mina = { x: x - L.bw * 0.45, y: gy - L.bh * 1.6, w: L.bw * 0.9, h: L.bh * 1.6 };
          if (hov) {
            ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,190,90,.12)';
            rr(ctx, rects.mina.x, rects.mina.y, rects.mina.w, rects.mina.h, 10); ctx.fill(); ctx.restore();
          }
          nameplate(ctx, x, gy - L.bh * 1.75, '⛏ MINA', hov, Math.max(0.9, L.s));
        }
        }
        A().pintarPaseo(ctx, L, gy, t, rects);
        { // letrero para ir y volver de las Afueras, y aviso de lo que se puede abrir
          const P = A().P, tx = zona ? '◀ Pueblo' : 'Afueras ▶', x = zona ? 84 : W - 84, y = gy - L.bh * 1.75;
          nameplate(ctx, x, y, tx, hover === 'ir', 1); rects.ir = { x: x - 72, y: y - 20, w: 144, h: 40 };
          if (!zona && A().avisar()) notifDot(ctx, x + 60, y - 22, 1, t);
          if (hover === 'robot') nameplate(ctx, P.x, gy - 84 * L.s + P.y, '🎨 MI ROBOT', true, 1);
          else if (hover === 'perra') nameplate(ctx, A().T.x, gy - 60 * L.s, 'Tuerca', true, 1);
          else if (A().cerca() && P.y === 0) nameplate(ctx, P.x, gy - 84 * L.s, 'E · ' + (NAMES[A().cerca()] || 'Bajar'), true, 1);
        }
        for (const s of sparks) { ctx.fillStyle = `rgba(255,${180 + Math.random() * 60 | 0},80,${clamp(s.l * 1.6, 0, 1)})`; ctx.fillRect(s.x, s.y, 2, 2); }
        for (const s of smoke) {
          const a = clamp(s.l, 0, 1) * 0.35;
          ctx.fillStyle = night > 0.5 ? `rgba(120,120,140,${a})` : `rgba(230,230,235,${a})`;
          G.Render.pxPuff(ctx, s.x, s.y, s.r);
        }
        if (night > 0) { ctx.fillStyle = `rgba(10,14,40,${night * 0.28})`; ctx.fillRect(0, 0, W, H); }
        const fi = clamp(1 - (G.time - t0) * 2.5, 0, 1);
        if (fi > 0) { ctx.fillStyle = `rgba(0,0,0,${fi})`; ctx.fillRect(0, 0, W, H); }
      },
    };
  })();

  // =====================================================================
  //  ESCENA: RESULTADOS
  // =====================================================================
  const TIPS = [
    'Vigila la marca REGRESO en la batería: cuando tu energía se acerca, ¡vuelve!',
    'Mejorar el Cabrestante hace que volver cueste menos batería.',
    'Las celdas de energía azules recargan tu batería en plena bajada.',
    'Los minerales valen más cuanto más hondo los encuentres.',
    'La roca suelta cae cuando le quitas el suelo. ¡No te quedes debajo!',
    'Un Ascensor de emergencia salva toda tu carga si algo sale mal.',
    'El Radar revela minerales a través de la roca. Planea tu ruta.',
    'El Banco genera dinero incluso con el juego cerrado.',
    'Vuelve cada día a la Taberna: la racha del día 7 da $1.000.',
    'En las Afueras hay un lago: algunas piezas del robot solo se ganan pescando.',
    'Don Topo vende ayudas que duran una bajada. Cambia de mercancía cada día.',
    'Cada reliquia en el Museo sube un 3% el precio de TODO lo que vendes.',
    'Las bolsas de gas verde explotan. Mejor rodearlas.',
    'Con la mochila llena ya no recoges minerales: vuelve a vender.',
    'Justo antes de cada capa hay un campamento: recarga media batería y te da 3 viajes para empezar desde ahí.',
    'Si un campamento se queda sin viajes, llega cavando para recargarlo.',
    'Los perros de piedra despiertan si tomas su reliquia. Corren por tus túneles, pero se cansan.',
    'Cuando la mina tiemble, no te quedes bajo un techo: caen rocas.',
    'Desde 700 m la presión te gasta. El Traje de presión de la Herrería la aguanta.',
    'Si la lava burbujea, muévete: va a escupir fuego hacia donde estás.',
    'El imán atrae minerales cercanos, incluso a través de la roca.',
    'Con el turbo cavas el triple de rápido y sin gastar batería.',
    'Los murciélagos duermen en el techo de las cuevas. Si te ven, corre.',
    'Si un cofre parpadea, no lo abras: muerde.',
    'Con el agua por encima de ti se gastan las burbujas. ¡Sal a respirar!',
    'Las paredes húmedas esconden agua. Te frena, pero convierte la lava en roca.',
    'Las vainas moradas se hinchan si te quedas cerca. ¡Pasa rápido!',
    'El topo ladrón se para a descansar: ese es el momento de atraparlo.',
    'Rescata robots perdidos para conseguir piezas nuevas para el tuyo.',
    'Pulsa «Mi robot» en el pueblo para cambiarle el estilo.',
    'El juego se actualiza solo al abrirlo con internet. Tu partida no se pierde.',
  ];
  const results = (function () {
    let S = null, t = 0, rows = [], revealed = 0, shown = 0, target = 0, total = 0, phase = 0, confetti = [], dust = [], canKey = 0, mul = 1, chestMoney = 0;
    function rowsFrom(items) {
      return Object.keys(items || {}).filter(k => items[k] > 0)
        .sort((a, b) => (D().ORES[b] ? D().ORES[b].value : 0) - (D().ORES[a] ? D().ORES[a].value : 0))
        .map(k => ({ k, n: items[k], v: (D().ORES[k] ? D().ORES[k].value : 0) * items[k] }));
    }
    function applyRewards(s) {
      const st = G.state;
      mul = mult();
      chestMoney = (s.cargo && s.cargo.money) || 0;
      total = s.saved ? Math.round(Math.max(0, (s.value || 0) - chestMoney) * mul + chestMoney) : 0;
      if (s.saved && total > 0) {
        st.money += total; st.totalEarned += total;
        st.bestRunValue = Math.max(st.bestRunValue || 0, total);
      }
      const newRelics = [];
      if (s.saved && s.stats && Array.isArray(s.stats.relics)) {
        st.relics = st.relics || [];
        for (const r of s.stats.relics) {
          const id = r && typeof r === 'object' ? r.id : r;
          if (id == null || st.relics.includes(id)) continue;
          st.relics.push(id); newRelics.push(relicName(id));
        }
      }
      ensureDaily();
      const done = [];
      const oresCount = (s.stats && typeof s.stats.ores === 'number') ? s.stats.ores : Object.values((s.cargo && s.cargo.items) || {}).reduce((a, b) => a + b, 0);
      for (const m of st.daily.missions) {
        if (m.claimed) continue;
        const was = m.progress >= m.target;
        if (m.id === 'depth' && s.startM && s.maxDepthM <= s.startM) continue; // solo aparecer en un campamento no cuenta
        if (m.id === 'depth') m.progress = Math.max(m.progress, Math.round(s.maxDepthM || s.depthM || 0));
        else if (m.id === 'ores') m.progress += oresCount;
        else if (m.id === 'sell') { if (s.saved) m.progress = Math.max(m.progress, total); }
        else if (m.id === 'chests') m.progress += (s.stats && s.stats.chests) || 0;
        else if (m.id === 'safe') { if (s.saved && (s.value || 0) > 0) m.progress += 1; }
        m.progress = Math.min(m.progress, m.target);
        const def = missionDef(m.id);
        if (!was && m.progress >= m.target && def) done.push(def.text(m.target));
      }
      const have = D().unlockedLooks(st), seen = st.seenLooks || [], looks = have.filter(k => !seen.includes(k));
      st.seenLooks = have;
      G.save();
      return { newRelics, done, looks };
    }
    function lostValue(s) {
      const lv = s.lostValue != null ? s.lostValue : ((s.cargo && s.cargo.value) || 0);
      const money = (s.cargo && s.cargo.money) || 0;
      return Math.round(Math.max(0, lv - money) * mul + Math.min(money, lv));
    }
    function almostLines(s) {
      const out = [];
      const run = G.run || {};
      const depthNow = Math.round(s.depthM != null ? s.depthM : (run.depthM || 0));
      const lost = lostValue(s);
      if (s.reason === 'battery') {
        out.push(`Te quedaste sin batería a <b>${depthNow} m</b> de la superficie.`);
        const rc = run.returnCost != null && run.returnCost > 0 ? run.returnCost : Math.max(1, (depthNow / D().METERS_PER_TILE) * D().BATTERY.returnCostPerTile * (stats().returnFactor || 1));
        out.push(`Volver desde ahí costaba solo <b>${Math.ceil(rc)} ⚡</b>. ¡Unos segundos antes y era tuyo!`);
        const bi = upgradeInfo('bateria');
        if (!bi.max) out.push(`Con <b>🔋 Batería Nv ${bi.lvl + 1}</b> tendrías <b>+${bi.u.effect(bi.lvl + 1) - bi.u.effect(bi.lvl)} ⚡</b>.`);
      } else if (s.reason === 'destroyed') {
        out.push(`Tu robot fue destruido a <b>${depthNow} m</b>.`);
        const ci = upgradeInfo('casco');
        if (!ci.max) out.push(`Con <b>🛡️ Blindaje Nv ${ci.lvl + 1}</b> habrías aguantado un golpe más.`);
      }
      if (s.stats && Array.isArray(s.stats.lostRelics) && s.stats.lostRelics.length) out.push(`Se perdió: <b>🏺 ${s.stats.lostRelics.map(id => esc(relicName(id))).join(', ')}</b>`);
      if (lost > 0 && (G.state.elevators || 0) === 0) out.push(`Un <b>🚡 Ascensor de emergencia</b> (${fmt$(D().ELEVATOR.price)}) habría salvado <b>${fmt$(lost)}</b>.`);
      return out;
    }
    function nextUpgradeHTML() {
      const aff = affordableUpgrades().sort((a, b) => a.cost - b.cost);
      if (aff.length) return `<div class="rs-next ready">¡Ya puedes comprar <b>${aff[0].u.icon} ${aff[0].u.name} Nv ${aff[0].lvl + 1}</b>! <span class="dim">(${fmt$(aff[0].cost)})</span></div>`;
      const g = nextGoal();
      if (!g) return '';
      const pct = clamp(G.state.money / g.cost * 100, 0, 100);
      return `<div class="rs-next"><div>Siguiente mejora: <b>${g.u.icon} ${g.u.name} Nv ${g.lvl + 1}</b> — te faltan <b>${fmt$(g.cost - G.state.money)}</b></div>
        <div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div><div class="dim">${fmt$(G.state.money)} / ${fmt$(g.cost)}</div></div>`;
    }
    function spawnConfetti() {
      const cols = ['#ffd23f', '#ff5a8a', '#3fe0ff', '#8aff7a', '#ffffff', '#ff9a3c'];
      for (let i = 0; i < 160; i++) confetti.push({ x: G.W / 2 + (Math.random() - 0.5) * 200, y: G.H * 0.35, vx: (Math.random() - 0.5) * 900, vy: -300 - Math.random() * 600, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 12, c: cols[i % cols.length], w: 5 + Math.random() * 6, l: 3 + Math.random() * 2 });
    }
    return {
      enter(params) {
        S = params || {}; t = 0; revealed = 0; shown = 0; target = 0; phase = 0; confetti = []; canKey = 0;
        G.paused = false;
        G.canvas.style.cursor = 'default';
        dust = []; for (let i = 0; i < 60; i++) dust.push({ x: Math.random(), y: Math.random(), s: Math.random() * 2 + 0.5, v: 0.01 + Math.random() * 0.03 });
        const info = applyRewards(S);
        rows = S.saved ? rowsFrom(S.cargo && S.cargo.items) : [];
        if (S.saved && chestMoney > 0) rows.push({ k: null, n: 0, v: chestMoney });
        const lostRows = !S.saved ? rowsFrom(S.cargo && S.cargo.items) : [];
        const scr = document.getElementById('scr-results');
        const maxD = Math.round(S.maxDepthM || S.depthM || 0);
        const prev = Math.round(S.previousBest || 0);
        const rec = S.recordBroken
          ? `<div class="rs-rec new">¡NUEVO RÉCORD! <b>${maxD} m</b> ${prev > 0 ? `<span class="dim">(antes ${prev} m)</span>` : ''}</div>`
          : `<div class="rs-rec">Profundidad: <b>${maxD} m</b> · ${prev - maxD > 0 ? `Te faltaron <b class="amber">${prev - maxD} m</b> para tu récord (${prev} m)` : `Récord: ${prev} m`}</div>`;
        const rescued = S.saved && (S.rescued || S.reason !== 'return');
        const tip = TIPS[Math.floor(Math.random() * TIPS.length)];
        let head, body;
        if (S.saved) {
          head = `<div class="rs-title good">${rescued ? '¡RESCATADO!' : (rows.length ? '¡CARGA VENDIDA!' : 'DE VUELTA EN LA SUPERFICIE')}</div>
            ${rescued ? '<div class="rs-sub">🚡 ¡El ascensor de emergencia salvó tu carga!</div>' : ''}`;
          body = `
            <div class="rs-rows">${rows.length ? rows.map((r, i) => r.k ? `
              <div class="rs-row" data-i="${i}">${oreIconHTML(r.k, 30)}<span class="rs-n">${oreName(r.k)}</span><span class="rs-c">×${r.n}</span><span class="rs-v">${fmt$(r.v)}</span></div>` : `
              <div class="rs-row" data-i="${i}"><span class="rs-ic">📦</span><span class="rs-n">Dinero de cofres</span><span class="rs-c"></span><span class="rs-v">${fmt$(r.v)}</span></div>`).join('')
              : '<div class="dim center">No trajiste nada esta vez… ¡baja más hondo!</div>'}</div>
            <div class="rs-mult" id="rs-mult">${mul > 1 ? `🏛 Bono del museo a minerales <b>×${mul.toFixed(2)}</b>` : ''}</div>
            <div class="rs-total"><span>TOTAL</span><span id="rs-total">$0</span></div>`;
        } else {
          const lostV = lostValue(S);
          head = `<div class="rs-title bad">PERDISTE LA CARGA</div>
            <div class="rs-sub">${S.reason === 'destroyed' ? '💥 Tu robot fue destruido' : '🪫 Te quedaste sin batería'}</div>`;
          body = `
            <div class="rs-rows lost">${lostRows.map(r => `
              <div class="rs-row show">${oreIconHTML(r.k, 30, 'gray')}<span class="rs-n">${oreName(r.k)}</span><span class="rs-c">×${r.n}</span><span class="rs-v">${fmt$(r.v)}</span></div>`).join('')}</div>
            ${lostV > 0 ? `<div class="rs-total lost"><span>PERDIDO</span><span><s>${fmt$(lostV)}</s></span></div>` : ''}
            <div class="rs-almost">${almostLines(S).map(l => `<div>${l}</div>`).join('')}</div>`;
        }
        const extra = [];
        info.newRelics.forEach(n => extra.push(`<div class="rs-badge relic">🏺 ¡Reliquia para el museo! <b>${esc(n)}</b>${G.state.buildings.museo ? '' : ' <span class="dim">(construye el Museo para el bono)</span>'}</div>`));
        info.done.forEach(d => extra.push(`<div class="rs-badge mis">📜 ¡Misión completada! ${d} — cóbrala en la Taberna</div>`));
        if (S.stats && S.stats.lostBot) extra.push('<div class="rs-badge look">🤖 ¡Robot perdido rescatado! <b>Ya está en casa</b></div>');
        if (S.stats && S.stats.lostBotGone) extra.push('<div class="rs-badge mis">🤖 El robot perdido se quedó en la mina… otro día será</div>');
        if (info.looks.length) {
          const nm = info.looks.map(k => { const [c, id] = k.split(':'); return D().LOOK[c].items[id].name; });
          extra.push(`<div class="rs-badge look">🎨 ¡Nuevo para tu robot! <b>${nm.slice(0, 5).join(', ')}${nm.length > 5 ? ` y ${nm.length - 5} más` : ''}</b></div>`);
        }
        scr.innerHTML = `
          <div class="rs-card panel ${S.saved ? 'win' : 'lose'}">
            ${head}
            ${body}
            ${extra.join('')}
            ${rec}
            ${nextUpgradeHTML()}
            <div class="rs-tip">💡 ${tip}</div>
            <div class="rs-btns">
              <button class="btn btn-big btn-dive" id="rs-again">BAJAR OTRA VEZ ⛏</button>
              <button class="btn btn-big btn-amber" id="rs-town">Ir al pueblo</button>
            </div>
            <div class="dim center rs-keys"><kbd>Enter</kbd> bajar otra vez</div>
          </div>`;
        scr.querySelector('#rs-again').addEventListener('click', () => { snd('click'); G.setScene('mine'); });
        scr.querySelector('#rs-town').addEventListener('click', () => { snd('click'); G.setScene('town'); });
        showScreen('scr-results');
        if (S.recordBroken) setTimeout(() => { if (G.sceneName === 'results') { spawnConfetti(); snd('cash'); } }, 400);
        if (!S.saved) { snd('error'); scr.querySelector('.rs-card').classList.add('shake'); }
        if (S.saved && !rows.length) phase = 2;
      },
      exit() {},
      update(dt) {
        t += dt; canKey += dt;
        if (canKey > 0.9 && (G.input.pressed.Enter || G.input.pressed.NumpadEnter || G.input.pressed.Space)) { snd('click'); G.setScene('mine'); return; }
        if (S && S.saved) {
          const per = 0.32;
          while (revealed < rows.length && t > 0.35 + revealed * per) {
            const n = document.querySelector(`#scr-results .rs-row[data-i="${revealed}"]`);
            if (n) n.classList.add('show');
            target += rows[revealed].v;
            revealed++; snd('coin');
          }
          if (phase === 0 && revealed >= rows.length && t > 0.35 + rows.length * per + 0.25) {
            phase = 1; target = total;
            const m = document.getElementById('rs-mult'); if (m && mul > 1) m.classList.add('show');
          }
          if (phase === 1 && Math.abs(shown - target) < 1) {
            phase = 2; snd('cash');
            const tt = document.getElementById('rs-total'); if (tt) tt.parentElement.classList.add('done');
          }
          shown += (target - shown) * Math.min(1, dt * 8);
          if (Math.abs(target - shown) < 1) shown = target;
          const tt = document.getElementById('rs-total');
          if (tt) { const s = fmt$(shown); if (tt.textContent !== s) tt.textContent = s; }
        }
        for (const c of confetti) { c.vy += 900 * dt; c.vx *= 0.99; c.vy *= 0.985; c.x += c.vx * dt; c.y += c.vy * dt; c.r += c.vr * dt; c.l -= dt; }
        confetti = confetti.filter(c => c.l > 0 && c.y < G.H + 20);
        for (const d of dust) { d.y -= d.v * dt; if (d.y < -0.02) d.y = 1.02; }
      },
      draw(ctx) {
        const W = G.W, H = G.H;
        const win = S && S.saved;
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, win ? '#1a1206' : '#1a0606'); g.addColorStop(1, '#050304');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        const rg = ctx.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.max(W, H) * 0.6);
        const pulse = 0.5 + 0.5 * Math.sin(G.time * 2);
        rg.addColorStop(0, win ? `rgba(255,190,80,${0.22 + 0.06 * pulse})` : `rgba(255,40,40,${0.18 + 0.08 * pulse})`); rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
        if (win) {
          ctx.save(); ctx.translate(W / 2, H * 0.4); ctx.rotate(G.time * 0.15);
          for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.fillStyle = 'rgba(255,210,120,.035)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.max(W, H), -60); ctx.lineTo(Math.max(W, H), 60); ctx.fill(); }
          ctx.restore();
        }
        for (const d of dust) { ctx.fillStyle = win ? 'rgba(255,210,140,.35)' : 'rgba(255,120,100,.25)'; ctx.fillRect(d.x * W, d.y * H, d.s, d.s); }
        for (const c of confetti) {
          ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.r); ctx.fillStyle = c.c; ctx.globalAlpha = clamp(c.l, 0, 1);
          ctx.fillRect(-c.w / 2, -c.w / 4, c.w, c.w / 2 * Math.abs(Math.cos(c.r * 2)) + 1); ctx.restore();
        }
      },
    };
  })();

  // =====================================================================
  //  HUD de la mina
  // =====================================================================
  const HUD = {};
  let hudEl = null, last = {}, throttle = {}, helpTimer = 0, popStack = 0;
  function $h(id) { return document.getElementById(id); }
  function throttled(key, sec) {
    const now = performance.now();
    if (throttle[key] && now - throttle[key] < sec * 1000) return true;
    throttle[key] = now; return false;
  }
  function pop(html, cls, opts) {
    if (G.sceneName !== 'mine') return null;
    opts = opts || {};
    const p = el('div', 'pop ' + (cls || ''), html);
    const jitter = (Math.random() - 0.5) * 90;
    popStack = (popStack + 1) % 4;
    p.style.left = `calc(50% + ${jitter}px)`;
    p.style.top = `calc(44% - ${popStack * 28}px)`;
    $h('hud-pops').appendChild(p);
    setTimeout(() => p.remove(), opts.life || 1500);
    return p;
  }
  function feed(html, cls, color) {
    if (G.sceneName !== 'mine') return;
    const f = $h('hud-feed');
    const n = el('div', 'feed ' + (cls || ''), html);
    if (color) n.style.color = color;
    f.appendChild(n);
    while (f.children.length > 6) f.firstChild.remove();
    setTimeout(() => { n.classList.add('out'); setTimeout(() => n.remove(), 400); }, 2600);
  }
  let bannerTimer = 0;
  function banner(html, cls, life) {
    if (G.sceneName !== 'mine') return;
    const b = $h('hud-banner');
    const n = el('div', 'ban ' + (cls || ''), html);
    b.innerHTML = ''; b.appendChild(n);
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { n.classList.add('out'); setTimeout(() => n.remove(), 500); }, life || 2400);
  }
  function alertMsg(html, cls, life) {
    if (G.sceneName !== 'mine') return;
    const a = $h('hud-alert');
    const n = el('div', 'alrt ' + (cls || ''), html);
    a.appendChild(n);
    while (a.children.length > 3) a.firstChild.remove();
    setTimeout(() => { n.classList.add('out'); setTimeout(() => n.remove(), 400); }, life || 1800);
  }
  function bumpEl(id, cls) {
    const n = $h(id); if (!n) return;
    cls = cls || 'bump';
    n.classList.remove(cls); void n.offsetWidth; n.classList.add(cls);
  }
  function flashHud(cls) { if (!hudEl) return; hudEl.classList.remove(cls); void hudEl.offsetWidth; hudEl.classList.add(cls); }

  HUD.show = function () {
    hudEl = $h('hud');
    hudEl.classList.remove('hidden', 'danger', 'low', 'paused', 'flash-red', 'flash-gold');
    showScreen(null);
    closeModal();
    last = {}; throttle = {};
    $h('hud-pops').innerHTML = ''; $h('hud-feed').innerHTML = ''; $h('hud-banner').innerHTML = ''; $h('hud-alert').innerHTML = '';
    $h('hud-pause').classList.add('hidden');
    G.paused = false;
    G.canvas.style.cursor = 'none';
    helpTimer = (G.state.runs || 0) < 2 ? 12 : 0;
    $h('hud-help').classList.toggle('hidden', helpTimer <= 0);
  };
  HUD.hide = function () {
    if (!hudEl) hudEl = $h('hud');
    hudEl.classList.add('hidden');
    $h('hud-pause').classList.add('hidden');
    G.paused = false;
    G.canvas.style.cursor = 'default';
  };
  HUD.togglePause = function (force) {
    if (G.sceneName !== 'mine' || !hudEl) return;
    const run = G.run;
    const want = typeof force === 'boolean' ? force : !G.paused;
    if (want && run && (run.ended || run.ascending)) return;
    if (want === G.paused) return;
    G.paused = want;
    $h('hud-pause').classList.toggle('hidden', !want);
    hudEl.classList.toggle('paused', want);
    G.canvas.style.cursor = want ? 'default' : 'none';
    snd(want ? 'open' : 'close');
    if (want) volumeControls($h('pz-vol'));
  };
  HUD.update = function (dt, run) {
    if (!run || !hudEl) return;
    const r = run.robot || {};
    const maxB = r.maxBattery || 100, bat = Math.max(0, r.battery || 0);
    const rc = Math.max(0, run.returnCost || 0);
    const bp = clamp(bat / maxB, 0, 1), mp = clamp(rc / maxB, 0, 1);
    const active = !run.ascending && !run.ended;
    const danger = active && bat <= rc * 1.3 + 1 && (run.depthM || 0) > 4;
    const cant = active && bat < rc;
    const low = bp < 0.25;
    const bk = Math.round(bp * 1000);
    if (last.bk !== bk) { last.bk = bk; $h('hud-bat-fill').style.width = (bp * 100) + '%'; $h('hud-bat-num').textContent = Math.ceil(bat) + ' / ' + maxB; }
    const mk = Math.round(mp * 1000);
    if (last.mk !== mk) { last.mk = mk; $h('hud-bat-mark').style.left = (mp * 100) + '%'; $h('hud-bat-mark').classList.toggle('zero', mp < 0.01); }
    if (last.danger !== danger) { last.danger = danger; hudEl.classList.toggle('danger', danger); }
    if (last.low !== low) { last.low = low; hudEl.classList.toggle('low', low); }
    const retState = run.ascending ? 'asc' : cant ? 'cant' : danger ? 'danger' : 'ok';
    if (last.ret !== retState) {
      last.ret = retState;
      const rt = $h('hud-return');
      rt.className = 'hud-return ' + retState;
      rt.innerHTML = retState === 'asc' ? '⬆ Subiendo a la superficie…'
        : retState === 'cant' ? '⚠ ¡No alcanza la batería para volver! Busca celdas ⚡'
          : retState === 'danger' ? '<kbd>ESPACIO</kbd> ¡VUELVE YA!'
            : '<kbd>Espacio</kbd> volver a la superficie';
    }
    const dm = Math.max(0, Math.round(run.depthM || 0));
    if (last.dm !== dm) { last.dm = dm; $h('hud-depth').textContent = dm; }
    const best = run.startBestDepth != null ? run.startBestDepth : G.state.bestDepth;
    const maxD = run.maxDepthM || 0;
    const broke = maxD > best && best > 0;
    const togo = Math.round(best - maxD);
    const near = !broke && best > 0 && togo > 0 && togo <= 20 ? togo : 0;
    const rk = broke + ':' + best + ':' + near;
    if (last.rk !== rk) {
      last.rk = rk;
      const re = $h('hud-rec');
      re.classList.toggle('broken', broke);
      re.classList.toggle('near', !!near);
      re.innerHTML = broke ? `★ ¡NUEVO RÉCORD! (antes ${best} m)` : near ? `Récord: ${best} m · <b>¡a ${near} m!</b>` : `Récord: ${best} m`;
    }
    const hp = Math.max(0, Math.ceil(r.hp || 0)), mhp = r.maxHp || 3;
    const hk = hp + '/' + mhp;
    if (last.hk !== hk) {
      last.hk = hk;
      let s = ''; for (let i = 0; i < mhp; i++) s += `<span class="heart ${i < hp ? 'on' : ''}">${i < hp ? '❤' : '♡'}</span>`;
      $h('hud-hearts').innerHTML = s;
      $h('hud-hearts').classList.toggle('crit', hp <= 1);
    }
    const cg = run.cargo || {}, w = cg.weight || 0, cap = cg.capacity || 1;
    const ck = w + '/' + cap;
    if (last.ck !== ck) {
      last.ck = ck; $h('hud-cargo-num').textContent = ck;
      const f = $h('hud-cargo-fill'); f.style.width = clamp(w / cap * 100, 0, 100) + '%';
      f.classList.toggle('full', w >= cap);
    }
    const val = cargoSellValue(cg);
    if (last.val !== val) { if (last.val != null && val > last.val) bumpEl('hud-value'); last.val = val; $h('hud-value').textContent = fmt$(val); }
    const ev = G.state.elevators || 0;
    if (last.ev !== ev) { last.ev = ev; $h('hud-elev').innerHTML = ev ? `🚡 ×${ev} <span>ascensor${ev > 1 ? 'es' : ''}</span>` : '<span class="dim">Sin ascensor</span>'; }
    const fx = run.fx || {}, fk = [fx.magnet, fx.boost, fx.spore].map(v => Math.ceil(v || 0)).join('|') + '|' + !!run.lostBot + '|' + run.pressure;
    if (last.fk !== fk) { last.fk = fk; $h('hud-fx').innerHTML = (run.pressure > 0 ? `<b class="fx-p">🤿 Presión ${run.pressure}</b>` : '') + (fx.magnet > 0 ? `<b class="fx-m">🧲 ${Math.ceil(fx.magnet)}s</b>` : '') + (fx.boost > 0 ? `<b class="fx-b">🚀 ${Math.ceil(fx.boost)}s</b>` : '') + (fx.spore > 0 ? `<b class="fx-s">⇄ ${Math.ceil(fx.spore)}s</b>` : '') + (run.lostBot ? '<b class="fx-l">🤖 a salvo contigo</b>' : ''); }
    if (helpTimer > 0) { helpTimer -= G.paused ? 0 : dt; if (helpTimer <= 0) $h('hud-help').classList.add('hidden'); }
  };

  function hookEvents() {
    G.on('run:start', () => { last = {}; });
    G.on('ore', d => {
      const o = D().ORES[d.ore]; if (!o) return;
      const v = Math.round((d.value != null ? d.value : o.value) * mult());
      feed(`${oreIconHTML(d.ore, 20)} <span>${o.name}</span> <b>+${fmt$(v)}</b>`, 'ore', o.glow || o.color);
      if (d.ore === 'relic') return;
      if (d.first) banner(`<small>¡NUEVO MINERAL DESCUBIERTO!</small>${oreIconHTML(d.ore, 40)} ${o.name}`, 'discover', 2600);
    });
    G.on('chest', d => {
      const names = { comun: 'Común', raro: 'Raro', epico: 'Épico', legendario: 'LEGENDARIO' };
      const rw = d.reward || {}, parts = [];
      if (rw.money) parts.push('+' + fmt$(rw.money));
      if (rw.battery) parts.push('+' + Math.round(rw.battery) + ' ⚡');
      if (rw.ore) parts.push(`+${rw.count || 1} ${oreName(rw.ore)}`);
      const txt = parts.join(' · ') || '…polvo';
      const rar = d.rarity || 'comun';
      if (rar === 'legendario') { banner(`<small>COFRE LEGENDARIO</small>💎 ${txt}`, 'legend', 3200); flashHud('flash-gold'); }
      else if (rar === 'epico') banner(`<small>COFRE ÉPICO</small>${txt}`, 'epic', 2400);
      feed(`📦 <span>Cofre ${names[rar] || ''}</span> <b>${txt}</b>`, 'chest r-' + rar);
    });
    G.on('cell', d => feed(`⚡ <span>Celda de energía</span> <b>+${Math.round(d.amount || 0)}</b>`, 'cell'));
    G.on('relic', d => { banner(`<small>¡RELIQUIA ENCONTRADA!</small>🏺 ${esc(d.name || relicName(d.id) || 'Reliquia antigua')}`, 'legend', 3200); flashHud('flash-gold'); });
    G.on('blocked', d => {
      if (throttled('blocked', 1.4)) return;
      const td = d.tile != null && D().TILES[d.tile];
      alertMsg(`⛔ Necesitas <b>Taladro nivel ${d.need}</b>${td ? ' para romper ' + td.name.toLowerCase() : ''}`, 'warn');
    });
    G.on('cargo:full', () => { if (!throttled('full', 2.5)) alertMsg('🎒 ¡Mochila llena! Vuelve a vender (<kbd>Espacio</kbd>)', 'warn', 2400); });
    G.on('battery:low', () => alertMsg('🪫 Batería baja', 'warn', 2400));
    G.on('battery:danger', () => banner('<small>¡PELIGRO!</small>¡VUELVE YA!<kbd>ESPACIO</kbd>', 'danger', 2600));
    G.on('depth:record', d => {
      banner(`<small>¡NUEVO RÉCORD!</small>${Math.round(d.depthM)} m`, 'record', 2600);
      bumpEl('hud-rec', 'bump');
    });
    G.on('depth:milestone', d => { if (!throttled('ms', 1)) pop(`— ${Math.round(d.depthM)} m —`, 'milestone', { life: 1600 }); });
    G.on('biome', d => {
      if (!d) return;
      const key = typeof d.biome === 'string' ? d.biome : (d.biome && d.biome.key);
      const bd = D().BIOMES.find(x => x.key === key);
      const name = d.name || (bd && bd.name) || (d.biome && d.biome.name) || '';
      if (!name || key === 'tierra') return;
      banner(`<small>${bd ? bd.fromM + ' m · ' : ''}ENTRANDO EN</small>${esc(name)}${bd && bd.note ? `<small>${esc(bd.note)}</small>` : ''}`, 'biome', 3400);
    });
    G.on('camp', d => {
      if (d.start) banner(`<small>CAMPAMENTO</small>${esc(d.name)}<small>${d.left ? `Te ${d.left === 1 ? 'queda 1 viaje' : `quedan ${d.left} viajes`} aquí` : 'Era tu último viaje aquí'}</small>`, 'biome', 2600);
      else if (d.first) banner('<small>¡CAMPAMENTO DESCUBIERTO!</small>⛺ +50% de batería<small>Tienes 3 viajes para empezar desde aquí</small>', 'record', 3200);
      else feed('⛺ <span>Campamento</span> <b>+50% de batería · 3 viajes</b>', 'cell');
    });
    G.on('quake', d => { if (d.warn) alertMsg('🪨 ¡La mina tiembla! Cuidado con el techo', 'warn', 2400); });
    G.on('guard:wake', () => alertMsg('🐕 ¡Despertaste al guardián! Corre', 'warn', 2400));
    G.on('guard:gone', () => feed('🐕 <span>El guardián</span> <b>volvió a ser piedra</b>', 'cell'));
    G.on('pressure', d => { if (!throttled('pres' + d.level, 40)) alertMsg(`🤿 <b>¡Presión!</b> Gastas ${Math.round(d.level * D().PRESSURE_DRAIN * 100)}% más y duele más. Mejora tu traje`, 'warn', 3600); });
    G.on('kit', d => feed(`🧰 <span>Kit de reparación</span> <b>${d.healed ? '+1 ❤' : '+' + Math.round(d.amount) + ' ⚡'}</b>`, 'cell'));
    G.on('magnet', () => feed('🧲 <span>Imán</span> <b>atrae minerales</b>', 'cell'));
    G.on('boost', () => feed('🚀 <span>Turbo</span> <b>cavas ×3 sin gastar batería</b>', 'cell'));
    G.on('ghost', () => { if (!throttled('ghost', 20)) alertMsg('👻 Un espectro atraviesa la roca… ¡aléjate!', 'warn', 2400); });
    G.on('flood', () => { if (!throttled('flood', 12)) alertMsg('💧 ¡Se rompió la pared! El agua te frena, pero apaga la lava', 'warn', 2600); });
    G.on('air:under', () => { if (!throttled('air', 45)) alertMsg('💧 ¡Estás bajo el agua! Sal antes de quedarte sin burbujas', 'warn', 2600); });
    G.on('spore', d => { if (d.hit) alertMsg('🍄 ¡Esporas! Izquierda y derecha están al revés', 'warn', 2600); });
    G.on('topo', () => alertMsg('🐾 Algo escarba cerca… viene por tu carga', 'warn', 2200));
    G.on('topo:steal', d => alertMsg(`🐾 ¡Un topo te robó <b>${oreName(d.ore)}</b>! ¡Atrápalo!`, 'warn', 3000));
    G.on('topo:caught', d => feed(`🐾 <span>Topo atrapado: ${oreName(d.ore)}</span> <b>+${fmt$(d.prize)}</b>`, 'cell'));
    G.on('topo:gone', () => feed('🐾 <span>El topo se escapó</span>', 'cell'));
    G.on('lostbot:near', d => { const h = Math.abs(d.dx) < 2 ? '' : d.dx < 0 ? 'a la izquierda' : 'a la derecha', v = Math.abs(d.dy) < 2 ? '' : d.dy < 0 ? 'arriba' : 'abajo'; banner(`<small>SEÑAL DE AUXILIO</small>🤖 Robot perdido<small>${[v, h].filter(Boolean).join(' y ') || 'muy cerca'} — busca la luz verde</small>`, 'biome', 3600); });
    G.on('lostbot', () => banner('<small>¡ROBOT ENCONTRADO!</small>🤖 Llévalo a la superficie', 'record', 2800));
    G.on('heart', () => { banner('<small>¡LO LOGRASTE!</small>💗 EL CORAZÓN DEL MUNDO<small>Ahora… súbelo a la superficie</small>', 'legend', 5200); flashHud('flash-gold'); });
    G.on('hurt', d => {
      bumpEl('hud-hearts', 'hit');
      flashHud('flash-red');
      const src = { lava: '🔥 ¡Lava!', gas: '☁ ¡Gas!', rock: '🪨 ¡Roca!', worm: '🐛 ¡Mordisco!', bat: '🦇 ¡Murciélago!', ghost: '👻 ¡Espectro!', guard: '🐕 ¡Mordida!', fire: '🔥 ¡Bola de fuego!', mimic: ' ', drown: '💧 ¡Sin aire!', fall: '¡Caída!' }[d && d.source] || '¡Golpe!';
      pop(`${src} -${(d && d.amount) || 1} ❤`, 'hurt', { life: 1200 });
    });
    G.on('rescue', () => banner('<small>¡RESCATE!</small>🚡 El ascensor salvó tu carga', 'record', 2600));
    G.on('ascend:start', () => { const h = $h('hud-help'); if (h) h.classList.add('hidden'); helpTimer = 0; });
  }

  // =====================================================================
  //  Teclado global de la interfaz
  // =====================================================================
  function hookKeys() {
    window.addEventListener('keydown', e => {
      if (G.sceneName === 'town') {
        if (e.code === 'Escape') { if (modalOpen()) closeModal(); else openPanel('ajustes'); }
        else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !modalOpen()) dive();
        else if (e.code === 'KeyR' && !modalOpen()) openPanel('robot');
      }
    });
  }

  // =====================================================================
  //  Inicialización
  // =====================================================================
  G.UI = {
    init() {
      buildDOM();
      G.scenes = G.scenes || {};
      G.scenes.title = title;
      G.scenes.town = town;
      G.scenes.results = results;
      G.Afueras.init({ PANELS, el, fmt$, snd, toast, spend, thumb, todayKey, drawRobot, render: () => renderPanel(), fundido: () => town.fundido() });
      hookEvents();
      hookKeys();
      shownMoney = G.state ? G.state.money : 0;
    },
    toast, openPanel, closeModal, fmt$, oreIconHTML,
  };
  G.HUD = HUD;
})();
