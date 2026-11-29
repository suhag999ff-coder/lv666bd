/* =========================================================
   KING3200 Skyjet — Shared Config, Balance & Audio Engine
   Shared by index.html (user) and admin.html (admin)
   ========================================================= */
(function () {
  'use strict';

  const CFG_KEY   = 'skyjet.cfg.v1';
  const BAL_KEY   = 'skyjet.bal.v1';
  const BONUS_KEY = 'skyjet.bonus.v1';

  const DEFAULTS = {
    /* Brand */
    brandName: 'KING3200',
    brandSub : 'SKYJET — SKY CRASH',
    currency : 'BDT',
    /* Game control */
    gameEnabled: true,
    maintenanceMode: false,
    maintenanceMessage: 'The game is temporarily under maintenance. Please try again later.',
    bettingEnabled: true,
    /* Limits */
    minBet: 10,
    maxBet: 10000,
    maxWin: 1000000,
    houseEdge: 3,
    /* Auto cashout */
    autoCashoutEnabled: true,
    autoCashoutMax: 100,
    /* Login bonus */
    loginBonusEnabled: true,
    loginBonusAmount: 100,
    welcomeBalance: 1000,
    /* Audio / Visual */
    soundEnabled: true,
    musicEnabled: true,
    animationEnabled: true,
    /* Round */
    waitingTime: 7,
    crashGrace: 3
  };

  /* ---------------- settings ---------------- */
  function readCfg() {
    try {
      const raw = localStorage.getItem(CFG_KEY);
      if (!raw) return Object.assign({}, DEFAULTS);
      return Object.assign({}, DEFAULTS, JSON.parse(raw));
    } catch (e) { return Object.assign({}, DEFAULTS); }
  }
  function writeCfg(c) {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch (e) {}
    window.dispatchEvent(new CustomEvent('sky-cfg', { detail: c }));
  }
  function setCfg(patch) {
    const c = Object.assign(readCfg(), patch);
    writeCfg(c);
    return c;
  }
  function resetCfg() {
    try { localStorage.removeItem(CFG_KEY); } catch (e) {}
    const c = Object.assign({}, DEFAULTS);
    writeCfg(c);
    return c;
  }

  /* ---------------- balance ---------------- */
  function getBal() {
    const raw = localStorage.getItem(BAL_KEY);
    if (raw === null) {
      const start = Number(readCfg().welcomeBalance) || 0;
      localStorage.setItem(BAL_KEY, String(start));
      return start;
    }
    const n = Number(raw);
    return isFinite(n) ? n : 0;
  }
  function setBal(v) {
    const n = Math.max(0, Math.round(Number(v) * 100) / 100);
    localStorage.setItem(BAL_KEY, String(n));
    window.dispatchEvent(new CustomEvent('sky-bal', { detail: n }));
    return n;
  }
  function addBal(d) { return setBal(getBal() + Number(d)); }

  /* ---------------- login bonus ---------------- */
  function tryLoginBonus() {
    const c = readCfg();
    if (!c.loginBonusEnabled) return { ok: false, reason: 'disabled' };
    const today = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem(BONUS_KEY) === today) return { ok: false, reason: 'claimed' };
    localStorage.setItem(BONUS_KEY, today);
    addBal(c.loginBonusAmount);
    return { ok: true, amount: Number(c.loginBonusAmount) };
  }
  function resetBonus() { try { localStorage.removeItem(BONUS_KEY); } catch (e) {} }

  /* ---------------- audio engine (Web Audio API) ---------------- */
  let _ctx = null, _enabled = true, _musicOn = true, _musicNodes = null;

  function ac() {
    if (!_ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) _ctx = new AC();
    }
    if (_ctx && _ctx.state === 'suspended') _ctx.resume();
    return _ctx;
  }
  function tone(freq, dur, type, vol, when) {
    if (!_enabled) return;
    const c = ac(); if (!c) return;
    const t0 = (when != null) ? when : c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol == null ? 0.1 : vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(dur, vol, filt) {
    if (!_enabled) return;
    const c = ac(); if (!c) return;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filt || 1000;
    const g = c.createGain(); g.gain.value = vol == null ? 0.2 : vol;
    src.connect(f).connect(g).connect(c.destination);
    src.start();
  }

  const Audio = {
    init: ac,
    setEnabled(v) { _enabled = !!v; if (!_enabled) Audio.stopMusic(); },
    setMusicEnabled(v) { _musicOn = !!v; if (v && _enabled) Audio.startMusic(); else Audio.stopMusic(); },
    tick() { tone(1200, 0.05, 'square', 0.04); },
    bet() { tone(660, 0.10, 'triangle', 0.10); setTimeout(() => tone(880, 0.10, 'triangle', 0.08), 60); },
    cancel() { tone(330, 0.12, 'sine', 0.08); },
    cashout() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'sine', 0.10), i * 70)); },
    win() { [784, 988, 1175].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'sine', 0.10), i * 100)); },
    lose() { tone(160, 0.30, 'sawtooth', 0.07); },
    crash() { noise(0.55, 0.30, 700); tone(90, 0.55, 'sawtooth', 0.08); },
    startFlight() { [300, 500, 700].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'sine', 0.08), i * 90)); },
    countdown(n) { tone(440 + n * 80, 0.09, 'square', 0.05); },
    login() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.30, 'sine', 0.10), i * 120)); },
    startMusic() {
      if (!_enabled || !_musicOn || _musicNodes) return;
      const c = ac(); if (!c) return;
      const master = c.createGain(); master.gain.value = 0.028; master.connect(c.destination);
      const freqs = [130.81, 164.81, 196.00, 261.63];
      const oscs = freqs.map((f, i) => {
        const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
        const g = c.createGain(); g.gain.value = 0.25;
        const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.08 + i * 0.03;
        const lg = c.createGain(); lg.gain.value = 0.18;
        lfo.connect(lg).connect(g.gain);
        o.connect(g).connect(master);
        o.start(); lfo.start();
        return { o, lfo };
      });
      _musicNodes = { master, oscs };
    },
    stopMusic() {
      if (!_musicNodes) return;
      try {
        _musicNodes.oscs.forEach(n => { try { n.o.stop(); n.lfo.stop(); } catch (e) {} });
        _musicNodes.master.disconnect();
      } catch (e) {}
      _musicNodes = null;
    }
  };

  /* ---------------- utilities ---------------- */
  const Util = {
    fmt(n) {
      const v = Number(n) || 0;
      return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    },
    clamp(n, a, b) { return Math.max(a, Math.min(b, n)); },
    crashPoint(edgePct) {
      const edge = Math.max(0, Math.min(20, Number(edgePct) || 3)) / 100;
      const u = Math.random();
      const m = (1 - edge) / (1 - u);
      let v = Math.max(1, Math.floor(m * 100) / 100);
      if (v > 5000) v = 5000;
      return v;
    },
    avatar(name) {
      const colors = ['#e50539', '#2fb40f', '#34b4ff', '#913ef8', '#c017b4', '#d9930a'];
      const n = name || 'A';
      const c = colors[n.charCodeAt(0) % colors.length];
      const initial = n.slice(0, 1).toUpperCase();
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill="' + c + '"/><text x="20" y="27" text-anchor="middle" font-family="Arial" font-size="20" font-weight="700" fill="#fff">' + initial + '</text></svg>';
      return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
    }
  };

  window.SkyConfig = {
    DEFAULTS,
    get: readCfg,
    set: setCfg,
    reset: resetCfg,
    getBalance: getBal,
    setBalance: setBal,
    addBalance: addBal,
    tryClaimLoginBonus: tryLoginBonus,
    resetLoginBonus: resetBonus,
    KEYS: { CFG: CFG_KEY, BAL: BAL_KEY, BONUS: BONUS_KEY }
  };
  window.SkyAudio = Audio;
  window.SkyUtil  = Util;
})();