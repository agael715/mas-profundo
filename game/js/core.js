// core.js — motor base: canvas, bucle, entrada, eventos, escenas, guardado. Se carga AL FINAL.
(function () {
  const G = (window.G = window.G || {});
  const D = G.Data;

  // ---------- Eventos ----------
  const listeners = {};
  G.on = function (name, fn) { (listeners[name] = listeners[name] || []).push(fn); };
  G.emit = function (name, data) {
    for (const fn of listeners[name] || []) { try { fn(data); } catch (e) { console.error('evento', name, e); } }
    for (const fn of listeners['*'] || []) { try { fn(name, data); } catch (e) { console.error(e); } }
  };

  // ---------- Guardado ----------
  const SAVE_KEY = 'masprofundo_save_v1';
  function deepMerge(base, extra) {
    for (const k of Object.keys(extra || {})) {
      if (extra[k] && typeof extra[k] === 'object' && !Array.isArray(extra[k]) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) deepMerge(base[k], extra[k]);
      else base[k] = extra[k];
    }
    return base;
  }
  G.load = function () {
    let s = D.defaultState();
    try { const raw = localStorage.getItem(SAVE_KEY); if (raw) s = deepMerge(s, JSON.parse(raw)); } catch (e) { console.warn('save corrupto', e); }
    G.state = s;
  };
  G.save = function () {
    G.state.lastSeen = Date.now();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.state)); } catch (e) { console.warn(e); }
  };
  G.resetSave = function () { localStorage.removeItem(SAVE_KEY); G.load(); };
  G.stats = function () { return D.getStats(G.state); };

  // ---------- Canvas ----------
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  G.canvas = canvas; G.ctx = ctx;
  function resize() {
    // Tope de resolución interna: en pantallas grandes con escala alta, pintar a 2x es caro y no se nota en pixel-art.
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const maxPixels = 3200000;
    if (window.innerWidth * window.innerHeight * dpr * dpr > maxPixels) dpr = Math.max(1, Math.sqrt(maxPixels / (window.innerWidth * window.innerHeight)));
    G.W = window.innerWidth; G.H = window.innerHeight; G.DPR = dpr;
    canvas.width = Math.floor(G.W * dpr); canvas.height = Math.floor(G.H * dpr);
    canvas.style.width = G.W + 'px'; canvas.style.height = G.H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    G.emit('resize', { w: G.W, h: G.H });
  }
  window.addEventListener('resize', resize);

  // ---------- Entrada ----------
  const input = (G.input = { keys: {}, pressed: {}, mouse: { x: 0, y: 0, down: false, clicked: false } });
  window.addEventListener('keydown', e => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!input.keys[e.code]) input.pressed[e.code] = true;
    input.keys[e.code] = true;
    G.emit('userGesture');
  });
  window.addEventListener('keyup', e => { input.keys[e.code] = false; });
  window.addEventListener('blur', () => { input.keys = {}; });
  canvas.addEventListener('mousemove', e => { input.mouse.x = e.clientX; input.mouse.y = e.clientY; });
  canvas.addEventListener('mousedown', e => { input.mouse.down = true; input.mouse.clicked = true; input.mouse.x = e.clientX; input.mouse.y = e.clientY; G.emit('userGesture'); });
  window.addEventListener('mouseup', () => { input.mouse.down = false; });
  // Ayudantes de controles (el módulo de mina los usa)
  G.held = {
    left: () => input.keys.ArrowLeft || input.keys.KeyA,
    right: () => input.keys.ArrowRight || input.keys.KeyD,
    down: () => input.keys.ArrowDown || input.keys.KeyS,
    up: () => input.keys.ArrowUp || input.keys.KeyW,
  };
  G.tapped = {
    ascend: () => input.pressed.Space || input.pressed.KeyR, // volver a la superficie
    pause: () => input.pressed.Escape || input.pressed.KeyP,
  };

  // ---------- Escenas ----------
  // G.scenes[name] = { enter(params), exit(), update(dt), draw(ctx, dt) }
  G.scenes = G.scenes || {};
  G.scene = null; G.sceneName = null;
  G.setScene = function (name, params) {
    if (G.scene && G.scene.exit) G.scene.exit();
    G.sceneName = name; G.scene = G.scenes[name];
    document.body.dataset.scene = name;
    if (!G.scene) { console.error('escena no existe', name); return; }
    if (G.scene.enter) G.scene.enter(params || {});
    G.emit('scene', { name, params });
  };
  G.paused = false;

  // Escena de mina: combina Mine (gameplay) + Render (gráficos) + HUD (interfaz)
  G.scenes.mine = {
    enter(params) { G.paused = false; G.state.runBoosts = G.state.boosts || []; G.state.boosts = []; G.Mine.start(params); if (G.HUD && G.HUD.show) G.HUD.show(); },
    exit() { if (G.HUD && G.HUD.hide) G.HUD.hide(); },
    update(dt) {
      if (G.tapped.pause() && G.HUD && G.HUD.togglePause) G.HUD.togglePause();
      if (!G.paused) G.Mine.update(dt);
      if (G.HUD && G.HUD.update) G.HUD.update(dt, G.run);
    },
    draw(ctx, dt) { G.Render.drawMine(ctx, G.run, G.paused ? 0 : dt); },
  };
  // Cuando la bajada termina, la mina emite 'run:end' y pasamos a resultados.
  G.on('run:end', summary => {
    setTimeout(() => G.setScene('results', summary), summary.reason === 'return' ? 200 : 1400);
  });

  // ---------- Bucle ----------
  let last = performance.now();
  G.time = 0;
  function frame(now) {
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.1) dt = 0.1;
    G.time += dt;
    try {
      if (G.scene) { G.scene.update(dt); ctx.setTransform(G.DPR, 0, 0, G.DPR, 0, 0); G.scene.draw(ctx, dt); }
    } catch (e) { console.error(e); }
    input.pressed = {}; input.mouse.clicked = false;
    requestAnimationFrame(frame);
  }

  // ---------- Arranque ----------
  window.addEventListener('DOMContentLoaded', () => {
    resize();
    G.load();
    for (const m of ['Render', 'Audio', 'UI']) if (G[m] && G[m].init) G[m].init();
    setInterval(G.save, 15000);
    window.addEventListener('beforeunload', G.save);
    G.setScene('title');
    requestAnimationFrame(frame);
  });
})();
