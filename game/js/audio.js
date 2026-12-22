// audio.js — G.Audio: todo el sonido sintetizado con WebAudio (sin archivos).
// Efectos por evento, sonidos de UI, música generativa del pueblo, ambiente de mina por bioma
// y capa de tensión (latido) cuando la batería se acerca al coste de regreso.
(function () {
  const G = (window.G = window.G || {});
  const AC = window.AudioContext || window.webkitAudioContext;

  // API no-op por defecto (si no hay WebAudio todo queda así, sin errores)
  const A = (G.Audio = {
    init() {}, play() {}, setVolume() {}, ready: false,
  });
  if (!AC) return;

  let ctx = null;
  let master, comp, sfx, music, townBus, mineBus, tensionBus, revIn, revWet, echoIn;
  let noiseBuf = null;
  let started = false;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[(Math.random() * arr.length) | 0];
  const semi = (f, s) => f * Math.pow(2, s / 12);
  const D = () => G.Data || {};

  // ------------------------------------------------------------------ grafo
  function build() {
    ctx = new AC();
    master = ctx.createGain();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5;
    comp.attack.value = 0.004; comp.release.value = 0.2;
    const limiter = ctx.createGain(); limiter.gain.value = 0.85;
    master.connect(comp); comp.connect(limiter); limiter.connect(ctx.destination);

    sfx = ctx.createGain(); sfx.connect(master);
    music = ctx.createGain(); music.connect(master);
    townBus = ctx.createGain(); townBus.gain.value = 0; townBus.connect(music);
    mineBus = ctx.createGain(); mineBus.gain.value = 0; mineBus.connect(music);
    tensionBus = ctx.createGain(); tensionBus.gain.value = 1; tensionBus.connect(sfx);

    // Ruido blanco compartido (2 s)
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

    // Reverb por convolución con impulso generado (ruido con decaimiento)
    const conv = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 2.8);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (i < 80 ? i / 80 : 1);
      }
    }
    conv.buffer = ir;
    revIn = ctx.createGain(); revIn.gain.value = 1;
    const revLP = ctx.createBiquadFilter(); revLP.type = 'lowpass'; revLP.frequency.value = 4200;
    revWet = ctx.createGain(); revWet.gain.value = 0.18;
    revIn.connect(revLP); revLP.connect(conv); conv.connect(revWet); revWet.connect(master);

    // Eco (delay con realimentación) para la mina
    echoIn = ctx.createGain();
    const delay = ctx.createDelay(2); delay.delayTime.value = 0.43;
    const fb = ctx.createGain(); fb.gain.value = 0.38;
    const eLP = ctx.createBiquadFilter(); eLP.type = 'lowpass'; eLP.frequency.value = 1800;
    echoIn.connect(delay); delay.connect(eLP); eLP.connect(fb); fb.connect(delay);
    const eOut = ctx.createGain(); eOut.gain.value = 0.55;
    eLP.connect(eOut); eOut.connect(mineBus); eOut.connect(revIn);

    buildDrone();
    buildTensionPad();
    setVolume();
  }

  // ------------------------------------------------------------------ utilidades de síntesis
  function out(node, o) {
    node.connect(o.dest || sfx);
    if (o.rev) { const s = ctx.createGain(); s.gain.value = o.rev; node.connect(s); s.connect(revIn); }
    if (o.echo) { const s = ctx.createGain(); s.gain.value = o.echo; node.connect(s); s.connect(echoIn); }
  }

  // Oscilador con envolvente. o: {f, f2, slide, type, t, a, dur, vol, dest, filter:{type,f,f2,q}, detune, rev, echo}
  function tone(o) {
    const t = o.t != null ? o.t : ctx.currentTime;
    const dur = o.dur || 0.2, a = o.a != null ? o.a : 0.005;
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(1, o.f), t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f2), t + (o.slide || dur));
    if (o.detune) osc.detune.value = o.detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.vol || 0.2, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let n = osc;
    if (o.filter) {
      const fl = ctx.createBiquadFilter();
      fl.type = o.filter.type || 'lowpass';
      fl.frequency.setValueAtTime(o.filter.f, t);
      if (o.filter.f2) fl.frequency.exponentialRampToValueAtTime(o.filter.f2, t + dur);
      fl.Q.value = o.filter.q || 1;
      osc.connect(fl); n = fl;
    }
    n.connect(g); out(g, o);
    osc.start(t); osc.stop(t + dur + 0.05);
    osc.onended = () => { try { g.disconnect(); } catch (e) {} };
    return osc;
  }

  // Ráfaga de ruido filtrado. o: {t, dur, vol, type, f, f2, q, a, dest, rev, echo}
  function noise(o) {
    const t = o.t != null ? o.t : ctx.currentTime;
    const dur = o.dur || 0.1;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const fl = ctx.createBiquadFilter();
    fl.type = o.type || 'bandpass';
    fl.frequency.setValueAtTime(o.f || 1000, t);
    if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    fl.Q.value = o.q || 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.vol || 0.2, t + (o.a || 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); out(g, o);
    src.start(t, Math.random() * 1.5, dur + 0.1);
    src.onended = () => { try { g.disconnect(); } catch (e) {} };
    return src;
  }

  // Campana (parciales inarmónicos)
  function bell(f, t, vol, dur, o) {
    o = o || {};
    tone(Object.assign({ f, t, vol, dur, a: 0.002 }, o));
    tone(Object.assign({}, o, { f: f * 2.756, t, vol: vol * 0.35, dur: dur * 0.45, a: 0.002 }));
    tone(Object.assign({}, o, { f: f * 5.404, t, vol: vol * 0.12, dur: dur * 0.25, a: 0.001 }));
  }

  // Pulsación tipo pluck (triangle + armónico)
  function pluck(f, t, vol, dur, o) {
    o = o || {};
    tone(Object.assign({ f, t, vol, dur, type: 'triangle', a: 0.004 }, o));
    tone(Object.assign({}, o, { f: f * 2, t, vol: vol * 0.3, dur: dur * 0.4, type: 'sine', a: 0.002 }));
  }

  // Limitador de polifonía / anti-repetición por nombre
  const lastPlay = {}, active = {};
  let globalVoices = [];
  function gate(key, minGap, maxVoices, dur) {
    const t = ctx.currentTime;
    if (lastPlay[key] != null && t - lastPlay[key] < minGap) return false;
    const arr = (active[key] = (active[key] || []).filter(e => e > t));
    if (arr.length >= maxVoices) return false;
    globalVoices = globalVoices.filter(e => e > t);
    if (globalVoices.length > 40) return false;
    arr.push(t + dur); globalVoices.push(t + dur);
    lastPlay[key] = t;
    return true;
  }

  function tileInfo(tile) {
    const T = D().TILES || {};
    if (tile && typeof tile === 'object') return tile;
    return T[tile] || { hardness: 1 };
  }

  // ------------------------------------------------------------------ efectos del juego
  const SFX = {};

  SFX.digStart = function () {
    if (!gate('digstart', 0.12, 2, 0.25)) return;
    tone({ f: 70, f2: 160, type: 'sawtooth', dur: 0.22, vol: 0.06, filter: { type: 'lowpass', f: 500, f2: 1400, q: 2 } });
  };

  SFX.digHit = function (d) {
    const info = tileInfo(d && d.tile);
    const h = clamp(info.hardness || 1, 0.5, 8);
    if (!gate('dig', 0.045, 4, 0.12)) return;
    const t = ctx.currentTime;
    const v = rnd(0.9, 1.1);
    const base = (420 / Math.sqrt(h)) * v;            // más duro = más grave y metálico
    const prog = d && d.progress != null ? d.progress : 0.5;
    // golpe de taladro: chasquido + tono corto
    noise({ t, dur: 0.05 + h * 0.008, vol: 0.13, type: 'bandpass', f: 900 + 500 * v + prog * 400, q: 1.4 + h * 0.3 });
    tone({ t, f: base * (1 + prog * 0.25), f2: base * 0.6, dur: 0.07, type: 'square', vol: 0.045, filter: { type: 'lowpass', f: 1600 + h * 200, q: 3 } });
    if (h >= 3) tone({ t, f: base * 3.1, f2: base * 2.9, dur: 0.06, type: 'triangle', vol: 0.025 }); // brillo metálico en roca dura
  };

  SFX.digDone = function (d) {
    const info = tileInfo(d && d.tile);
    const h = clamp(info.hardness || 1, 0.5, 8);
    if (!gate('digdone', 0.04, 3, 0.3)) return;
    const t = ctx.currentTime;
    noise({ t, dur: 0.22, vol: 0.2, type: 'lowpass', f: 2400 - h * 150, f2: 180, q: 0.8 });
    for (let i = 0; i < 4; i++) noise({ t: t + 0.015 + i * rnd(0.02, 0.04), dur: 0.035, vol: 0.09, type: 'bandpass', f: rnd(700, 2600), q: 2.5 });
    tone({ t, f: 140 - h * 6, f2: 55, dur: 0.16, vol: 0.12 });
  };

  // Combo de minerales: si caen seguidos, cada uno suena un paso más agudo
  let oreCombo = 0, lastOreT = -10;
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
  SFX.ore = function (d) {
    const value = (d && d.value) || 2;
    const t = ctx.currentTime;
    if (t - lastOreT < 1.3) oreCombo = Math.min(oreCombo + 1, 6); else oreCombo = 0;
    lastOreT = t;
    if (!gate('ore', 0.03, 5, 0.8)) return;
    const idx = clamp(Math.round(Math.log2(value + 1) * 1.4) + oreCombo, 0, PENTA.length - 1);
    const f = semi(523.25, PENTA[idx]);
    bell(f, t, 0.13, 0.9, { rev: 0.35 });
    tone({ t: t + 0.06, f: f * 2, dur: 0.3, vol: 0.05, rev: 0.3 }); // destello
    if (value >= 150) {
      // raro: acorde brillante en arpegio rápido
      [0, 4, 7, 12, 16].forEach((s, i) => bell(semi(f, s), t + 0.05 + i * 0.045, 0.07, 1.3, { rev: 0.5 }));
      noise({ t: t + 0.02, dur: 0.6, vol: 0.04, type: 'highpass', f: 6000, rev: 0.5 });
    }
    if (d && d.first) SFX.fanfare(t + 0.18, 0.8);
  };

  // Fanfarria corta (primer hallazgo / rescate)
  SFX.fanfare = function (t, scale) {
    t = t || ctx.currentTime; scale = scale || 1;
    const r = 392;
    const seq = [[0, 0.1], [4, 0.1], [7, 0.1], [12, 0.45]];
    let tt = t;
    seq.forEach(([s, len]) => {
      const f = semi(r, s);
      tone({ t: tt, f, dur: len + 0.25, type: 'sawtooth', vol: 0.06 * scale, a: 0.01, filter: { type: 'lowpass', f: 2200, q: 1 }, rev: 0.3 });
      tone({ t: tt, f: f * 1.003, dur: len + 0.25, type: 'square', vol: 0.025 * scale, a: 0.01, filter: { type: 'lowpass', f: 1800 } });
      tt += len;
    });
    [0, 4, 7].forEach(s => bell(semi(r * 2, s), tt - 0.45, 0.05 * scale, 1.4, { rev: 0.5 }));
  };

  SFX.chest = function (d) {
    const rar = (d && d.rarity) || 'comun';
    const t = ctx.currentTime;
    // crujido de tapa
    noise({ t, dur: 0.12, vol: 0.12, type: 'bandpass', f: 600, f2: 1400, q: 3 });
    tone({ t, f: 180, f2: 260, dur: 0.12, type: 'sawtooth', vol: 0.03, filter: { type: 'lowpass', f: 900 } });
    const root = 659.25;
    if (rar === 'comun') {
      [0, 7].forEach((s, i) => bell(semi(root, s), t + 0.1 + i * 0.09, 0.1, 0.6, { rev: 0.3 }));
    } else if (rar === 'raro') {
      [0, 4, 7, 12].forEach((s, i) => bell(semi(root, s), t + 0.1 + i * 0.08, 0.1, 0.8, { rev: 0.35 }));
    } else if (rar === 'epico') {
      [0, 3, 7, 10, 12, 15].forEach((s, i) => bell(semi(root * 0.89, s), t + 0.1 + i * 0.07, 0.09, 1.1, { rev: 0.45 }));
      noise({ t: t + 0.1, dur: 0.9, vol: 0.05, type: 'highpass', f: 5000, f2: 9000, rev: 0.6 });
      tone({ t: t + 0.1, f: root / 4, dur: 1.2, type: 'triangle', vol: 0.08, a: 0.05 });
    } else {
      // legendario: arpegio épico de dos octavas + acorde sostenido + destellos
      const r = 523.25;
      const arp = [0, 4, 7, 11, 12, 16, 19, 23, 24];
      arp.forEach((s, i) => bell(semi(r, s), t + 0.12 + i * 0.065, 0.085, 1.4, { rev: 0.55 }));
      const tc = t + 0.12 + arp.length * 0.065;
      [0, 4, 7, 11, 14].forEach(s => {
        tone({ t: tc, f: semi(r / 2, s), dur: 2.4, type: 'sawtooth', vol: 0.035, a: 0.25, filter: { type: 'lowpass', f: 900, f2: 3000, q: 1 }, rev: 0.6 });
      });
      tone({ t: tc, f: r / 4, dur: 2.4, type: 'sine', vol: 0.14, a: 0.05 });
      tone({ t: t + 0.05, f: 55, f2: 40, dur: 0.8, vol: 0.2 }); // golpe grave
      for (let i = 0; i < 10; i++) tone({ t: tc + rnd(0, 1.4), f: rnd(2500, 5500), dur: 0.25, vol: 0.025, rev: 0.7 });
      noise({ t: tc, dur: 1.8, vol: 0.05, type: 'highpass', f: 7000, rev: 0.7 });
    }
  };

  SFX.cell = function () {
    const t = ctx.currentTime;
    tone({ t, f: 90, f2: 420, dur: 0.45, slide: 0.4, type: 'sawtooth', vol: 0.07, filter: { type: 'bandpass', f: 400, f2: 2400, q: 6 } });
    tone({ t, f: 92, f2: 428, dur: 0.45, slide: 0.4, type: 'square', vol: 0.03, filter: { type: 'lowpass', f: 1200 } });
    noise({ t, dur: 0.35, vol: 0.05, type: 'highpass', f: 3000 });
    bell(1318.5, t + 0.38, 0.08, 0.5, { rev: 0.3 });
    bell(1975.5, t + 0.45, 0.06, 0.6, { rev: 0.3 });
  };

  SFX.explode = function (d) {
    const t = ctx.currentTime;
    const r = clamp((d && d.radius) || 2, 1, 5);
    tone({ t, f: 130, f2: 28, dur: 1.0 + r * 0.15, slide: 0.6, vol: 0.5, a: 0.002 });
    tone({ t, f: 65, f2: 22, dur: 1.4, vol: 0.3, type: 'triangle' });
    noise({ t, dur: 1.4 + r * 0.2, vol: 0.45, type: 'lowpass', f: 3000, f2: 90, q: 0.7, rev: 0.5 });
    noise({ t: t + 0.05, dur: 0.5, vol: 0.15, type: 'bandpass', f: 1200, f2: 300, q: 1 });
    for (let i = 0; i < 6; i++) noise({ t: t + 0.15 + rnd(0, 0.7), dur: 0.05, vol: 0.06, type: 'bandpass', f: rnd(800, 3000), q: 3 }); // escombros
  };

  SFX.hurt = function (d) {
    if (!gate('hurt', 0.15, 2, 0.4)) return;
    const t = ctx.currentTime;
    const src = d && d.source;
    tone({ t, f: 340, f2: 110, dur: 0.25, type: 'square', vol: 0.08, filter: { type: 'lowpass', f: 1800 } });
    tone({ t: t + 0.06, f: 300, f2: 90, dur: 0.2, type: 'square', vol: 0.05, filter: { type: 'lowpass', f: 1400 } });
    if (src === 'lava') noise({ t, dur: 0.6, vol: 0.14, type: 'highpass', f: 2500, f2: 6000 });
    else if (src === 'gas') noise({ t, dur: 0.7, vol: 0.12, type: 'bandpass', f: 3500, f2: 1500, q: 0.8 });
    else noise({ t, dur: 0.15, vol: 0.18, type: 'lowpass', f: 1500, f2: 200 });
  };

  SFX.rockFall = function () {
    if (!gate('rockfall', 0.2, 2, 0.6)) return;
    const t = ctx.currentTime;
    noise({ t, dur: 0.6, vol: 0.12, type: 'lowpass', f: 600, f2: 150, a: 0.05, rev: 0.3 });
    for (let i = 0; i < 3; i++) noise({ t: t + i * rnd(0.06, 0.14), dur: 0.05, vol: 0.06, type: 'bandpass', f: rnd(400, 1500), q: 3 });
  };

  SFX.rockLand = function () {
    if (!gate('rockland', 0.08, 3, 0.4)) return;
    const t = ctx.currentTime;
    tone({ t, f: 95, f2: 38, dur: 0.35, vol: 0.32 });
    noise({ t, dur: 0.25, vol: 0.2, type: 'lowpass', f: 1800, f2: 120, rev: 0.35 });
  };

  SFX.land = function () {
    if (!gate('land', 0.1, 2, 0.2)) return;
    const t = ctx.currentTime;
    tone({ t, f: 120, f2: 55, dur: 0.15, vol: 0.12 });
    noise({ t, dur: 0.08, vol: 0.06, type: 'lowpass', f: 900 });
  };

  SFX.move = function () {
    if (!gate('move', 0.06, 2, 0.12)) return;
    const t = ctx.currentTime;
    noise({ t, dur: 0.08, vol: 0.03, type: 'lowpass', f: rnd(450, 650) });
    tone({ t, f: rnd(95, 115), f2: 70, dur: 0.06, type: 'triangle', vol: 0.025 });
    tone({ t: t + 0.045, f: rnd(95, 115), f2: 70, dur: 0.05, type: 'triangle', vol: 0.015 });
  };

  SFX.thrust = function () {
    if (!gate('thrust', 0.08, 2, 0.3)) return;
    const t = ctx.currentTime;
    noise({ t, dur: 0.26, vol: 0.12, type: 'bandpass', f: 500, f2: 1600, q: 1.2, a: 0.02 });
    tone({ t, f: 80, f2: 140, dur: 0.22, type: 'sawtooth', vol: 0.03, filter: { type: 'lowpass', f: 400 } });
  };

  SFX.blocked = function () {
    if (!gate('blocked', 0.3, 1, 0.5)) return;
    const t = ctx.currentTime;
    [523, 1187, 1741, 2633].forEach((f, i) => tone({ t, f: f * rnd(0.98, 1.02), dur: 0.45 - i * 0.08, vol: 0.06 - i * 0.01, type: i ? 'sine' : 'triangle', rev: 0.25 }));
    noise({ t, dur: 0.04, vol: 0.2, type: 'highpass', f: 2500 });
    tone({ t, f: 150, f2: 80, dur: 0.1, type: 'square', vol: 0.05, filter: { type: 'lowpass', f: 700 } });
  };

  SFX.cargoFull = function () {
    if (!gate('cargofull', 1.0, 1, 0.5)) return;
    const t = ctx.currentTime;
    tone({ t, f: 392, dur: 0.14, type: 'square', vol: 0.05, filter: { type: 'lowpass', f: 1500 } });
    tone({ t: t + 0.14, f: 262, dur: 0.25, type: 'square', vol: 0.05, filter: { type: 'lowpass', f: 1200 } });
    tone({ t: t + 0.14, f: 70, dur: 0.25, type: 'sawtooth', vol: 0.03, filter: { type: 'lowpass', f: 300 } });
  };

  SFX.batteryLow = function () {
    const t = ctx.currentTime;
    [0, 0.17].forEach(dt => {
      tone({ t: t + dt, f: 880, dur: 0.12, type: 'square', vol: 0.05, filter: { type: 'lowpass', f: 3000 } });
      tone({ t: t + dt, f: 1760, dur: 0.1, vol: 0.03 });
    });
  };

  SFX.batteryDanger = function () {
    const t = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const tt = t + i * 0.42;
      tone({ t: tt, f: 620, f2: 940, slide: 0.2, dur: 0.38, type: 'sawtooth', vol: 0.05, a: 0.01, filter: { type: 'lowpass', f: 2200 } });
      tone({ t: tt, f: 625, f2: 950, slide: 0.2, dur: 0.38, type: 'square', vol: 0.025, a: 0.01, filter: { type: 'lowpass', f: 1600 } });
    }
  };

  SFX.milestone = function () {
    const t = ctx.currentTime;
    bell(784, t, 0.08, 0.9, { rev: 0.5, echo: 0.2 });
    bell(1174.7, t + 0.12, 0.07, 1.1, { rev: 0.5, echo: 0.2 });
  };

  SFX.record = function () {
    const t = ctx.currentTime;
    const r = 523.25;
    const seq = [[0, 0.11], [0, 0.11], [0, 0.11], [4, 0.24], [2, 0.11], [4, 0.11], [7, 0.6]];
    let tt = t;
    seq.forEach(([s, len]) => {
      const f = semi(r, s);
      tone({ t: tt, f, dur: len + 0.15, type: 'sawtooth', vol: 0.06, a: 0.012, filter: { type: 'lowpass', f: 2600, q: 1.2 }, rev: 0.35 });
      tone({ t: tt, f: f / 2, dur: len + 0.15, type: 'square', vol: 0.03, a: 0.01, filter: { type: 'lowpass', f: 1200 } });
      tt += len;
    });
    const tc = tt - 0.6;
    [0, 4, 7, 12, 16].forEach(s => bell(semi(r, s), tc, 0.05, 1.6, { rev: 0.5 }));
    tone({ t: tc, f: r / 4, dur: 1.4, vol: 0.12, a: 0.02 });
    noise({ t: tc, dur: 1.2, vol: 0.04, type: 'highpass', f: 7000, rev: 0.6 }); // platillo
  };

  SFX.biomeChord = function (bk) {
    const b = BIOME_SND[bk] || BIOME_SND.tierra;
    const t = ctx.currentTime;
    const r = b.root * 4;
    const notes = [0, b.scale[2], b.scale[3], b.scale[1] + 12, b.scale[4] + 12];
    notes.forEach((s, i) => {
      tone({ t: t + i * 0.12, f: semi(r, s), dur: 3.4, a: 0.8, type: 'triangle', vol: 0.045, detune: rnd(-8, 8), rev: 0.8, echo: 0.3, dest: music });
    });
    tone({ t, f: b.root, dur: 3.5, a: 0.5, type: 'sine', vol: 0.15, dest: music });
    noise({ t, dur: 3, a: 1.2, vol: 0.03, type: 'bandpass', f: 1200, f2: 300, q: 4, rev: 0.8, dest: music });
  };

  // Motor/cable subiendo
  let ascendNodes = null;
  SFX.ascendStart = function () {
    stopAscend();
    const t = ctx.currentTime;
    const run = G.run;
    const dur = clamp((run && run.ascendTime) || 1.5, 0.5, 8) + 0.1;
    const osc = ctx.createOscillator(); osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(60, t); osc.frequency.exponentialRampToValueAtTime(240, t + dur);
    const osc2 = ctx.createOscillator(); osc2.type = 'square';
    osc2.frequency.setValueAtTime(30.5, t); osc2.frequency.exponentialRampToValueAtTime(121, t + dur);
    const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 3;
    fl.frequency.setValueAtTime(400, t); fl.frequency.exponentialRampToValueAtTime(1800, t + dur);
    // trinquete del cable: trémolo cuya velocidad sube
    const trem = ctx.createGain(); trem.gain.value = 0.5;
    const lfo = ctx.createOscillator(); lfo.type = 'square';
    lfo.frequency.setValueAtTime(7, t); lfo.frequency.exponentialRampToValueAtTime(24, t + dur);
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.35;
    lfo.connect(lfoG); lfoG.connect(trem.gain);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.08, t + 0.15);
    g.gain.setValueAtTime(0.08, t + dur - 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(fl); osc2.connect(fl); fl.connect(trem); trem.connect(g); g.connect(sfx);
    [osc, osc2, lfo].forEach(o => { o.start(t); o.stop(t + dur + 0.05); });
    tone({ t, f: 200, f2: 90, dur: 0.12, type: 'square', vol: 0.06, filter: { type: 'lowpass', f: 900 } }); // enganche
    noise({ t, dur: 0.4, vol: 0.06, type: 'bandpass', f: 800, f2: 2500, q: 2 });
    ascendNodes = { g, oscs: [osc, osc2, lfo] };
  };
  function stopAscend() {
    if (!ascendNodes || !ctx) return;
    const t = ctx.currentTime;
    try {
      ascendNodes.g.gain.cancelScheduledValues(t);
      ascendNodes.g.gain.setTargetAtTime(0.0001, t, 0.05);
      ascendNodes.oscs.forEach(o => o.stop(t + 0.3));
    } catch (e) {}
    ascendNodes = null;
  }

  SFX.rescue = function () {
    const t = ctx.currentTime;
    [0, 2, 4, 7, 9, 12, 16].forEach((s, i) => bell(semi(587.3, s), t + i * 0.07, 0.07, 1.1, { rev: 0.5 }));
    tone({ t, f: 146.8, dur: 1.5, a: 0.1, type: 'triangle', vol: 0.08 });
  };

  SFX.relic = function () {
    const t = ctx.currentTime;
    [0, 7, 14, 19, 26].forEach((s, i) => tone({ t: t + i * 0.15, f: semi(392, s), dur: 2.2, a: 0.1, type: 'triangle', vol: 0.05, rev: 0.8, echo: 0.3 }));
    noise({ t, dur: 2.5, a: 0.8, vol: 0.04, type: 'bandpass', f: 4000, f2: 900, q: 6, rev: 0.8 });
    SFX.fanfare(t + 0.9, 0.7);
  };

  SFX.cash = function (t) {
    t = t || ctx.currentTime;
    // ka-ching: golpe mecánico + campanilla doble + monedas
    noise({ t, dur: 0.05, vol: 0.18, type: 'bandpass', f: 1800, q: 2 });
    tone({ t, f: 180, f2: 90, dur: 0.08, type: 'square', vol: 0.05, filter: { type: 'lowpass', f: 800 } });
    bell(1568, t + 0.07, 0.1, 0.9, { rev: 0.35 });
    bell(2093, t + 0.13, 0.1, 1.1, { rev: 0.35 });
    for (let i = 0; i < 5; i++) tone({ t: t + 0.18 + i * rnd(0.03, 0.06), f: rnd(3000, 4500), dur: 0.08, vol: 0.03 });
  };

  SFX.powerDown = function () {
    const t = ctx.currentTime;
    const osc = tone({ t, f: 520, f2: 35, slide: 1.4, dur: 1.6, type: 'sawtooth', vol: 0.09, a: 0.01, filter: { type: 'lowpass', f: 2400, f2: 120, q: 4 } });
    // tartamudeo del robot apagándose
    const lfo = ctx.createOscillator(); lfo.frequency.setValueAtTime(14, t); lfo.frequency.linearRampToValueAtTime(3, t + 1.5);
    const lg = ctx.createGain(); lg.gain.value = 30;
    lfo.connect(lg); lg.connect(osc.frequency); lfo.start(t); lfo.stop(t + 1.6);
    tone({ t, f: 440, f2: 330, dur: 0.18, type: 'square', vol: 0.04, filter: { type: 'lowpass', f: 1500 } });
    tone({ t: t + 0.2, f: 330, f2: 220, dur: 0.2, type: 'square', vol: 0.035, filter: { type: 'lowpass', f: 1200 } });
    tone({ t: t + 1.45, f: 60, f2: 30, dur: 0.3, vol: 0.12 }); // clic final
    noise({ t: t + 1.45, dur: 0.05, vol: 0.08, type: 'lowpass', f: 600 });
  };

  SFX.runStart = function () {
    const t = ctx.currentTime;
    tone({ t, f: 150, f2: 70, dur: 0.2, type: 'square', vol: 0.05, filter: { type: 'lowpass', f: 700 } });
    noise({ t, dur: 0.5, vol: 0.06, type: 'bandpass', f: 1200, f2: 400, q: 1.5 });
    tone({ t: t + 0.05, f: 220, f2: 110, dur: 0.6, type: 'triangle', vol: 0.05 });
  };

  // ------------------------------------------------------------------ sonidos de UI
  const UI = {
    click() {
      if (!gate('click', 0.03, 3, 0.08)) return;
      const t = ctx.currentTime;
      tone({ t, f: 1400, f2: 900, dur: 0.05, vol: 0.07 });
      noise({ t, dur: 0.015, vol: 0.04, type: 'highpass', f: 4000 });
    },
    buy() {
      const t = ctx.currentTime;
      [0, 4, 7, 12].forEach((s, i) => bell(semi(784, s), t + i * 0.055, 0.08, 0.7, { rev: 0.3 }));
      tone({ t, f: 196, f2: 392, dur: 0.25, type: 'triangle', vol: 0.08 });
      tone({ t: t + 0.18, f: 98, dur: 0.4, vol: 0.12 });
      for (let i = 0; i < 6; i++) tone({ t: t + 0.2 + i * 0.04, f: rnd(3000, 5500), dur: 0.12, vol: 0.02, rev: 0.4 });
    },
    coin() {
      if (!gate('coin', 0.035, 5, 0.25)) return;
      const t = ctx.currentTime;
      coinStep = (coinStep + 1) % 4;
      const f = [1975.5, 2349.3, 2637, 2349.3][coinStep] * rnd(0.99, 1.01);
      tone({ t, f, dur: 0.18, vol: 0.05, a: 0.001 });
      tone({ t, f: f * 1.5, dur: 0.08, vol: 0.02, a: 0.001 });
    },
    error() {
      if (!gate('error', 0.15, 1, 0.3)) return;
      const t = ctx.currentTime;
      tone({ t, f: 196, dur: 0.12, type: 'square', vol: 0.05, filter: { type: 'lowpass', f: 900 } });
      tone({ t: t + 0.13, f: 147, dur: 0.18, type: 'square', vol: 0.05, filter: { type: 'lowpass', f: 800 } });
    },
    open() {
      const t = ctx.currentTime;
      noise({ t, dur: 0.18, vol: 0.06, type: 'bandpass', f: 500, f2: 2500, q: 1.5, a: 0.03 });
      tone({ t: t + 0.05, f: 880, dur: 0.25, vol: 0.05, rev: 0.25 });
      tone({ t: t + 0.1, f: 1318.5, dur: 0.3, vol: 0.04, rev: 0.25 });
    },
    close() {
      const t = ctx.currentTime;
      noise({ t, dur: 0.16, vol: 0.05, type: 'bandpass', f: 2200, f2: 500, q: 1.5, a: 0.02 });
      tone({ t: t + 0.03, f: 880, f2: 660, dur: 0.18, vol: 0.04 });
    },
    cash() { SFX.cash(); },
    // superficie: solo tonos, sin ruido blanco
    step() { const t = ctx.currentTime; tone({ t, f: 330, f2: 494, dur: 0.12, type: 'triangle', vol: 0.05 }); },
    jump() { if (!gate('jump', 0.1, 2, 0.2)) return; const t = ctx.currentTime; tone({ t, f: 220, f2: 480, dur: 0.13, type: 'square', vol: 0.025, filter: { type: 'lowpass', f: 1400 } }); },
    dog() { const t = ctx.currentTime; for (const d of [0, 0.15]) tone({ t: t + d, f: 520, f2: 880, dur: 0.07, type: 'square', vol: 0.035, filter: { type: 'lowpass', f: 1900 } }); },
    splash() { const t = ctx.currentTime; [620, 470, 760, 540].forEach((f, i) => tone({ t: t + i * 0.045, f, f2: f * 1.7, dur: 0.07, vol: 0.05 })); },
    bite() { const t = ctx.currentTime; bell(1318, t, 0.1, 0.4); bell(1760, t + 0.09, 0.1, 0.5); },
    reel() { const t = ctx.currentTime; tone({ t, f: 1500, dur: 0.02, type: 'triangle', vol: 0.025 }); },
    whack() { const t = ctx.currentTime; tone({ t, f: 260, f2: 90, dur: 0.1, type: 'square', vol: 0.07, filter: { type: 'lowpass', f: 1200 } }); tone({ t: t + 0.02, f: 900, f2: 1300, dur: 0.08, vol: 0.05 }); },
    clank() { const t = ctx.currentTime; bell(1046, t, 0.08, 0.25); tone({ t, f: 300, f2: 200, dur: 0.06, type: 'square', vol: 0.04, filter: { type: 'lowpass', f: 1000 } }); },
    miss() { const t = ctx.currentTime; tone({ t, f: 170, f2: 120, dur: 0.07, type: 'triangle', vol: 0.05 }); },
    boom() { const t = ctx.currentTime; tone({ t, f: 150, f2: 38, dur: 0.4, type: 'triangle', vol: 0.18 }); tone({ t, f: 90, f2: 40, dur: 0.3, type: 'square', vol: 0.06, filter: { type: 'lowpass', f: 400 } }); },
  };
  let coinStep = 0;

  // ------------------------------------------------------------------ ambiente de mina
  const BIOME_SND = {
    tierra:  { root: 55.0,  scale: [0, 3, 5, 7, 10], cut: 420, drip: 0.25, bell: 0.05, rumble: 0.01 },
    roca:    { root: 49.0,  scale: [0, 2, 3, 7, 9],  cut: 320, drip: 0.3,  bell: 0.05, rumble: 0.02 },
    cuevas:  { root: 41.2,  scale: [0, 1, 5, 7, 8],  cut: 260, drip: 0.45, bell: 0.06, rumble: 0.02 },
    cristal: { root: 61.74, scale: [0, 4, 6, 7, 11], cut: 900, drip: 0.3,  bell: 0.14, rumble: 0.0, shimmer: true },
    ruinas:  { root: 46.25, scale: [0, 1, 4, 5, 7],  cut: 360, drip: 0.2,  bell: 0.07, rumble: 0.02 },
    magma:   { root: 36.71, scale: [0, 1, 3, 6, 7],  cut: 220, drip: 0.05, bell: 0.04, rumble: 0.09, hiss: true },
    hielo:   { root: 58.27, scale: [0, 2, 7, 9, 11], cut: 1100, drip: 0.15, bell: 0.16, rumble: 0.0, shimmer: true },
    hongos:  { root: 51.91, scale: [0, 2, 4, 7, 9],  cut: 700, drip: 0.4,  bell: 0.12, rumble: 0.0, shimmer: true },
    vacio:   { root: 32.7,  scale: [0, 1, 6, 7, 10], cut: 180, drip: 0.02, bell: 0.03, rumble: 0.06 },
    nucleo:  { root: 43.65, scale: [0, 4, 7, 9, 11], cut: 620, drip: 0.0,  bell: 0.1,  rumble: 0.07, shimmer: true },
  };
  let curBiome = 'tierra';
  let drone = null;

  function buildDrone() {
    const g = ctx.createGain(); g.gain.value = 0.0;
    const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 400; fl.Q.value = 2;
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth';
    const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.detune.value = 9;
    const o3 = ctx.createOscillator(); o3.type = 'sine';
    const o4 = ctx.createOscillator(); o4.type = 'triangle';
    const g1 = ctx.createGain(); g1.gain.value = 0.25;
    const g3 = ctx.createGain(); g3.gain.value = 0.6;
    const g4 = ctx.createGain(); g4.gain.value = 0.12;
    o1.connect(g1); o2.connect(g1); g1.connect(fl); o3.connect(g3); g3.connect(fl); o4.connect(g4); g4.connect(fl);
    // viento/aire de la cueva
    const ns = ctx.createBufferSource(); ns.buffer = noiseBuf; ns.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 300; nf.Q.value = 0.7;
    const ng = ctx.createGain(); ng.gain.value = 0.06;
    ns.connect(nf); nf.connect(ng); ng.connect(g);
    // LFO lento sobre el filtro
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.06;
    const lg = ctx.createGain(); lg.gain.value = 120;
    lfo.connect(lg); lg.connect(fl.frequency);
    const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.11;
    const lg2 = ctx.createGain(); lg2.gain.value = 180;
    lfo2.connect(lg2); lg2.connect(nf.frequency);
    fl.connect(g); g.connect(mineBus);
    const rs = ctx.createGain(); rs.gain.value = 0.3; g.connect(rs); rs.connect(revIn);
    [o1, o2, o3, o4, ns, lfo, lfo2].forEach(o => o.start());
    drone = { g, fl, o1, o2, o3, o4, nf, ng };
    setDroneBiome('tierra', true);
  }

  function setDroneBiome(key, instant) {
    if (!drone) return;
    const b = BIOME_SND[key] || BIOME_SND.tierra;
    const t = ctx.currentTime, k = instant ? 0.01 : 2.5;
    drone.o1.frequency.setTargetAtTime(b.root, t, k);
    drone.o2.frequency.setTargetAtTime(semi(b.root, 7), t, k);
    drone.o3.frequency.setTargetAtTime(b.root / 2 * 2, t, k);
    drone.o4.frequency.setTargetAtTime(semi(b.root * 4, b.scale[1]), t, k);
    drone.fl.frequency.setTargetAtTime(b.cut, t, k);
    drone.ng.gain.setTargetAtTime(b.hiss ? 0.12 : 0.06, t, k);
    drone.g.gain.setTargetAtTime(0.11, t, k);
  }

  function setBiome(key, withChord) {
    if (!key || !BIOME_SND[key]) return;
    if (key === curBiome && !withChord) return;
    curBiome = key;
    setDroneBiome(key);
    if (withChord) SFX.biomeChord(key);
  }

  function biomeKeyOf(b) {
    if (!b) return null;
    if (typeof b === 'string') return b;
    return b.key || null;
  }

  function mineStep(t) {
    const b = BIOME_SND[curBiome] || BIOME_SND.tierra;
    // gotas
    if (Math.random() < b.drip * 0.3) {
      const f = rnd(900, 2300);
      tone({ t: t + rnd(0, 0.2), f, f2: f * 0.55, slide: 0.05, dur: 0.12, vol: rnd(0.02, 0.045), dest: mineBus, rev: 0.7, echo: 0.5 });
    }
    // notas lejanas de la escala del bioma (eco)
    if (Math.random() < b.bell * 0.45) {
      const s = pick(b.scale) + pick([24, 36, 36, 48]);
      bell(semi(b.root, s), t, 0.025, 2.8, { dest: mineBus, rev: 0.8, echo: 0.6 });
    }
    if (b.shimmer && Math.random() < 0.08) {
      for (let i = 0; i < 3; i++) tone({ t: t + i * 0.09, f: semi(b.root * 32, pick(b.scale)), dur: 1.2, vol: 0.012, dest: mineBus, rev: 0.8 });
    }
    // retumbos lejanos
    if (Math.random() < b.rumble) noise({ t, dur: 2.2, a: 0.6, vol: 0.06, type: 'lowpass', f: 160, f2: 60, dest: mineBus, rev: 0.4 });
    // crujido de la roca
    if (Math.random() < 0.012) noise({ t, dur: 1.1, a: 0.2, vol: 0.025, type: 'bandpass', f: rnd(200, 500), f2: rnd(600, 1200), q: 8, dest: mineBus, rev: 0.6 });
  }

  // ------------------------------------------------------------------ música del pueblo
  const TOWN_ROOT = 130.81; // C3
  const TOWN_CHORDS = [[0, 4, 7, 14], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 16]];
  const TOWN_SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  let melIdx = 4, bar = 0;

  function townStep(step, t, stepDur) {
    const s = step % 8;
    if (s === 0) {
      bar = (step / 8) | 0;
      const ch = TOWN_CHORDS[bar % TOWN_CHORDS.length];
      const len = stepDur * 8 + 0.6;
      ch.forEach(n => {
        tone({ t, f: semi(TOWN_ROOT, n), dur: len, a: 1.0, type: 'triangle', vol: 0.03, detune: -7, dest: townBus, filter: { type: 'lowpass', f: 1100 }, rev: 0.4 });
        tone({ t, f: semi(TOWN_ROOT, n), dur: len, a: 1.2, type: 'sawtooth', vol: 0.012, detune: 7, dest: townBus, filter: { type: 'lowpass', f: 700 }, rev: 0.4 });
      });
      tone({ t, f: semi(TOWN_ROOT / 2, ch[0]), dur: stepDur * 3.5, a: 0.02, vol: 0.11, dest: townBus });
    }
    if (s === 4) {
      const ch = TOWN_CHORDS[bar % TOWN_CHORDS.length];
      tone({ t, f: semi(TOWN_ROOT / 2, ch[0] + 7), dur: stepDur * 3, a: 0.02, vol: 0.07, dest: townBus });
    }
    // descanso de la melodía cada 4º compás para que respire
    const rest = bar % 4 === 3 && s >= 4;
    const chance = s % 2 === 0 ? 0.6 : 0.28;
    if (!rest && Math.random() < chance) {
      melIdx = clamp(melIdx + pick([-2, -1, -1, 1, 1, 2, 0]), 0, TOWN_SCALE.length - 1);
      pluck(semi(TOWN_ROOT * 2, TOWN_SCALE[melIdx]), t + rnd(0, 0.015), 0.06, stepDur * 2.2, { dest: townBus, rev: 0.35 });
    }
    // campanita ocasional arriba
    if (s === 6 && Math.random() < 0.2) bell(semi(TOWN_ROOT * 8, pick([0, 4, 7, 9])), t, 0.015, 1.6, { dest: townBus, rev: 0.6 });
  }

  // ------------------------------------------------------------------ tensión (latido)
  let tension = 0, dangerFlag = false, nextBeat = 0;
  let tPad = null;
  function buildTensionPad() {
    const g = ctx.createGain(); g.gain.value = 0;
    const o1 = ctx.createOscillator(); o1.frequency.value = 466.16; // disonancia
    const o2 = ctx.createOscillator(); o2.frequency.value = 493.88;
    const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1200;
    const trem = ctx.createGain(); trem.gain.value = 0.6;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5;
    const lg = ctx.createGain(); lg.gain.value = 0.4;
    lfo.connect(lg); lg.connect(trem.gain);
    o1.connect(fl); o2.connect(fl); fl.connect(trem); trem.connect(g); g.connect(tensionBus);
    [o1, o2, lfo].forEach(o => o.start());
    tPad = { g, lfo };
  }

  function tensionTarget() {
    const run = G.run;
    if (mode !== 'mine' || !run || run.ended || run.ascending || !run.robot) return 0;
    const rc = Math.max(0.5, run.returnCost || 0);
    const r = run.robot.battery / rc;
    let lvl = clamp((1.6 - r) / 1.1, 0, 1);
    if (dangerFlag) lvl = Math.max(lvl, 0.35);
    if (run.robot.battery <= 0) lvl = 0;
    return lvl;
  }

  function heartbeat(t, lvl) {
    const v = 0.12 + 0.3 * lvl;
    tone({ t, f: 62, f2: 38, dur: 0.18, vol: v, dest: tensionBus });
    noise({ t, dur: 0.05, vol: v * 0.2, type: 'lowpass', f: 300, dest: tensionBus });
    tone({ t: t + 0.2, f: 55, f2: 34, dur: 0.16, vol: v * 0.65, dest: tensionBus });
  }

  // ------------------------------------------------------------------ scheduler (lookahead)
  let mode = 'none';
  let nextT = 0, step = 0;
  const LOOK = 0.15;
  function stepDur() { return mode === 'town' ? 60 / 78 / 2 : 0.25; }

  function setMode(m) {
    if (!ctx || m === mode) return;
    mode = m;
    const t = ctx.currentTime;
    townBus.gain.cancelScheduledValues(t);
    mineBus.gain.cancelScheduledValues(t);
    townBus.gain.setTargetAtTime(m === 'town' ? 1 : 0, t, 0.8);
    mineBus.gain.setTargetAtTime(m === 'mine' ? 1 : 0, t, m === 'mine' ? 1.0 : 0.5);
    revWet.gain.setTargetAtTime(m === 'mine' ? 0.25 : 0.16, t, 1);
    step = 0; nextT = t + 0.1;
    if (m !== 'mine') { dangerFlag = false; stopAscend(); }
  }

  function tick() {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    if (nextT < t) nextT = t + 0.05;
    if (mode !== 'none') {
      while (nextT < t + LOOK) {
        const sd = stepDur();
        if (mode === 'town') townStep(step, nextT, sd);
        else if (mode === 'mine') mineStep(nextT);
        nextT += sd; step++;
      }
    }
    // profundidad → más reverb y bioma
    const run = G.run;
    if (mode === 'mine' && run) {
      const depth = run.depthM || 0;
      revWet.gain.setTargetAtTime(clamp(0.2 + depth / 900, 0.2, 0.6), t, 0.5);
      const bm = D().biomeAt ? D().biomeAt(depth) : null;
      if (bm && bm.key !== curBiome) setBiome(bm.key, false);
    }
    // tensión
    const target = tensionTarget();
    tension += (target - tension) * (target > tension ? 0.08 : 0.04);
    if (tension < 0.005) tension = 0;
    tPad.g.gain.setTargetAtTime(tension * 0.025, t, 0.3);
    tPad.lfo.frequency.setTargetAtTime(4 + tension * 6, t, 0.3);
    if (tension > 0.02) {
      if (nextBeat < t) nextBeat = t + 0.05;
      while (nextBeat < t + LOOK) {
        heartbeat(nextBeat, tension);
        nextBeat += 1.05 - 0.62 * tension; // ~57 → ~140 lpm
      }
    }
  }

  // ------------------------------------------------------------------ volumen
  function setVolume(vol, mus) {
    const st = G.state && G.state.settings;
    if (st) {
      if (typeof vol === 'number') st.volume = clamp(vol, 0, 1);
      if (typeof mus === 'number') st.music = clamp(mus, 0, 1);
    }
    if (!ctx) return;
    const v = st && typeof st.volume === 'number' ? st.volume : 0.7;
    const m = st && typeof st.music === 'number' ? st.music : 0.5;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(v * v * 0.9 + v * 0.1, t, 0.05);
    music.gain.setTargetAtTime(m * 0.8, t, 0.05);
  }

  // ------------------------------------------------------------------ escenas y eventos
  function sceneMode(name) {
    if (name === 'mine') return 'mine';
    if (name === 'title' || name === 'town' || name === 'results') return 'town';
    return 'none';
  }

  function unlock() {
    try {
      if (!ctx) build();
      if (ctx.state === 'suspended') ctx.resume();
      if (!started) {
        started = true;
        A.ready = true;
        setMode(sceneMode(G.sceneName));
      }
    } catch (e) { console.warn('audio', e); }
  }

  function on(ev, fn) {
    G.on(ev, d => { if (ctx && ctx.state === 'running') { try { fn(d || {}); } catch (e) { console.warn('audio', ev, e); } } });
  }

  function init() {
    if (!G.on) return;
    G.on('userGesture', unlock);
    // también con clics en el DOM (paneles de la UI)
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend(); else if (started) ctx.resume();
    });

    G.on('scene', d => {
      if (!ctx) return;
      const name = d && d.name;
      setMode(sceneMode(name));
      if (name === 'mine') setBiome('tierra', false);
    });

    on('run:start', () => { dangerFlag = false; tension = 0; setBiome('tierra', false); SFX.runStart(); });
    on('dig:start', SFX.digStart);
    on('dig:hit', SFX.digHit);
    on('dig:done', SFX.digDone);
    on('ore', SFX.ore);
    on('cargo:full', SFX.cargoFull);
    on('blocked', SFX.blocked);
    on('move', SFX.move);
    on('land', SFX.land);
    on('thrust', SFX.thrust);
    on('hurt', SFX.hurt);
    on('explode', SFX.explode);
    on('rock:fall', SFX.rockFall);
    on('rock:land', SFX.rockLand);
    on('chest', SFX.chest);
    on('cell', SFX.cell);
    on('relic', SFX.relic);
    on('heart', () => SFX.relic({}));
    on('kit', d => SFX.cell(d));
    on('magnet', d => SFX.cell(d));
    on('boost', d => SFX.cell(d));
    on('flood', () => { const t = ctx.currentTime; noise({ t, dur: 1.3, vol: 0.2, type: 'lowpass', f: 2400, f2: 350 }); noise({ t: t + 0.1, dur: 1.6, vol: 0.08, type: 'bandpass', f: 900, f2: 400, q: 2 }); });
    on('splash', d => { if (!gate('splash', 0.25, 2, 0.4)) return; const t = ctx.currentTime; noise({ t, dur: 0.3, vol: d.enter ? 0.11 : 0.05, type: 'bandpass', f: 1300, f2: 500, q: 1.2 }); tone({ t: t + 0.04, f: 420, f2: 760, dur: 0.12, type: 'sine', vol: 0.04 }); });
    on('steam', () => { if (gate('steam', 0.12, 3, 0.7)) noise({ t: ctx.currentTime, dur: 0.7, vol: 0.09, type: 'highpass', f: 2600, f2: 5200 }); });
    on('puff', () => { if (gate('puff', 0.4, 2, 0.5)) tone({ t: ctx.currentTime, f: 160, f2: 420, dur: 0.8, type: 'triangle', vol: 0.04 }); });
    on('spore', d => { const t = ctx.currentTime; noise({ t, dur: 0.45, vol: 0.12, type: 'lowpass', f: 1400, f2: 300 }); if (d.hit) for (let i = 0; i < 4; i++) tone({ t: t + 0.1 + i * 0.13, f: i % 2 ? 520 : 390, f2: i % 2 ? 390 : 520, dur: 0.16, type: 'sine', vol: 0.05, echo: 0.3 }); });
    on('air:pop', d => { const t = ctx.currentTime, f = 380 + (d.left || 0) * 45; tone({ t, f, f2: f * 1.9, dur: 0.09, type: 'sine', vol: d.left < 3 ? 0.13 : 0.08 }); });
    on('mimic', () => { const t = ctx.currentTime; tone({ t, f: 130, f2: 60, dur: 0.35, type: 'sawtooth', vol: 0.1, filter: { type: 'lowpass', f: 900 } }); for (const k of [0.12, 0.24]) noise({ t: t + k, dur: 0.05, vol: 0.18, type: 'highpass', f: 1800 }); });
    on('topo', () => { const t = ctx.currentTime; for (let i = 0; i < 6; i++) noise({ t: t + i * 0.11, dur: 0.07, vol: 0.09, type: 'lowpass', f: 700, f2: 300 }); });
    on('topo:steal', () => { const t = ctx.currentTime; for (let i = 0; i < 4; i++) tone({ t: t + i * 0.07, f: 700 + i * 160, f2: 900 + i * 160, dur: 0.06, type: 'square', vol: 0.03 }); });
    on('topo:caught', d => { SFX.chest({ rarity: 'raro' }); });
    on('topo:gone', () => tone({ t: ctx.currentTime, f: 500, f2: 200, dur: 0.4, type: 'triangle', vol: 0.05 }));
    on('lostbot:near', () => { const t = ctx.currentTime; for (let i = 0; i < 3; i++) tone({ t: t + i * 0.22, f: 1320, dur: 0.1, type: 'sine', vol: 0.06, echo: 0.4 }); });
    on('lostbot', d => SFX.milestone(d));
    on('camp', d => { if (d.start) { const b = D().BIOMES[d.idx - 1]; if (b) setBiome(b.key, false); } else SFX.milestone(d); });
    on('bat', () => { const t = ctx.currentTime; for (let i = 0; i < 3; i++) tone({ t: t + i * 0.07, f: 2600, f2: 1700, dur: 0.05, type: 'square', vol: 0.02 }); });
    // temblor y guardianes: tonos graves, sin ruido blanco
    on('quake', d => { const t = ctx.currentTime, n = d.warn ? 3 : 12; for (let i = 0; i < n; i++) tone({ t: t + i * 0.26, f: 46 + (i % 3) * 7, f2: 32, dur: 0.34, a: 0.05, type: 'triangle', vol: d.warn ? 0.12 : 0.2 }); });
    on('guard:wake', () => { const t = ctx.currentTime; tone({ t, f: 92, f2: 58, dur: 0.8, a: 0.08, type: 'sawtooth', vol: 0.09 }); tone({ t: t + 0.1, f: 138, f2: 80, dur: 0.6, a: 0.05, type: 'triangle', vol: 0.12 }); });
    on('guard:gone', () => { const t = ctx.currentTime; for (let i = 0; i < 4; i++) tone({ t: t + i * 0.07, f: 150 - i * 25, f2: 60, dur: 0.12, type: 'triangle', vol: 0.09 }); });
    on('spit:warn', () => { const t = ctx.currentTime; for (let i = 0; i < 3; i++) tone({ t: t + i * 0.2, f: 180 + i * 50, f2: 260 + i * 60, dur: 0.12, type: 'sine', vol: 0.07 }); });
    on('spit', () => tone({ t: ctx.currentTime, f: 420, f2: 110, dur: 0.35, type: 'triangle', vol: 0.09 }));
    on('pressure', () => { const t = ctx.currentTime; for (let i = 0; i < 2; i++) tone({ t: t + i * 0.45, f: 110, f2: 70, dur: 0.5, a: 0.06, type: 'triangle', vol: 0.12 }); });
    on('ghost', () => tone({ t: ctx.currentTime, f: 330, f2: 180, dur: 1.6, a: 0.5, type: 'sine', vol: 0.07, rev: 0.8, echo: 0.4 }));
    on('battery:low', SFX.batteryLow);
    on('battery:danger', () => { dangerFlag = true; SFX.batteryDanger(); });
    on('depth:milestone', SFX.milestone);
    on('depth:record', SFX.record);
    on('biome', d => { const k = biomeKeyOf(d.biome); if (k) setBiome(k, true); });
    on('ascend:start', () => { dangerFlag = false; SFX.ascendStart(); });
    on('rescue', SFX.rescue);
    on('run:end', d => {
      stopAscend();
      dangerFlag = false;
      if (d.reason === 'return') SFX.cash();
      else if (d.saved) { /* el rescate ya sonó */ }
      else SFX.powerDown();
    });

    setInterval(tick, 25);
  }

  function play(name) {
    if (!ctx || ctx.state !== 'running') return;
    const fn = UI[name] || null;
    try { if (fn) fn(); } catch (e) { console.warn('audio play', name, e); }
  }

  A.init = init;
  A.play = play;
  A.setVolume = setVolume;
  // extras útiles para otros módulos (opcionales)
  A.setScene = name => { if (ctx) setMode(sceneMode(name)); };
  A.isTense = () => tension > 0.05;
})();
