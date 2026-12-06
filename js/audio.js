// === USER SETTINGS (PERSISTED IN LOCALSTORAGE) ===
const GameSettings = (() => {
  const KEY = 'domino_roguelike_settings_v1';
  let data = { volume: 0.75, reduceMotion: false };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (typeof saved.volume === 'number') data.volume = Math.max(0, Math.min(1, saved.volume));
      if (typeof saved.reduceMotion === 'boolean') data.reduceMotion = saved.reduceMotion;
    }
  } catch {}
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
  }
  function apply() {
    document.body.classList.toggle('reduce-motion', !!data.reduceMotion);
  }
  return {
    get volume() { return data.volume; },
    set volume(v) { data.volume = Math.max(0, Math.min(1, v)); save(); },
    get reduceMotion() { return data.reduceMotion; },
    set reduceMotion(b) { data.reduceMotion = !!b; save(); apply(); },
    apply
  };
})();

// === WEB AUDIO SYNTHESIZER (FRUTIGER METRO CHIMES & COMBO ESCALATION) ===
const AudioFX = (() => {
  let ctx = null;
  const scale = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00, 1046.50];

  function init() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function unlock() {
    try {
      init();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {}
  }

  function tone(freq, dur, type = 'sine', vol = 0.12, delaySec = 0) {
    const master = GameSettings.volume;
    if (master <= 0.001) return;
    try {
      init();
      const t0 = ctx.currentTime + delaySec;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(vol * master, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + dur);
    } catch {}
  }

  return {
    unlock,
    clack(step = 0) {
      tone(200 + step * 28, 0.06, 'triangle', 0.16);
      tone(520 + step * 45, 0.05, 'sine', 0.08, 0.015);
    },
    ring(r) {
      const f = scale[r % scale.length];
      tone(f, 0.22, 'triangle', 0.13);
      tone(f * 1.5, 0.14, 'sine', 0.07, 0.02);
    },
    comboHit(step = 0) {
      const f = scale[Math.min(scale.length - 1, step)];
      tone(f * 1.25, 0.12, 'sine', 0.10);
    },
    coin(heads) {
      tone(heads ? 784 : 587.33, 0.10, 'triangle', 0.12);
      tone(heads ? 1046.5 : 739.99, 0.14, 'sine', 0.10, 0.055);
    },
    loop() {
      tone(220, 0.28, 'sawtooth', 0.09);
      tone(523.25, 0.22, 'triangle', 0.14, 0.02);
      tone(659.25, 0.26, 'sine', 0.14, 0.08);
      tone(1046.5, 0.34, 'sine', 0.13, 0.15);
    },
    scoreSlam() {
      tone(392.00, 0.14, 'triangle', 0.14);
      tone(523.25, 0.18, 'triangle', 0.14, 0.06);
      tone(783.99, 0.32, 'sine', 0.16, 0.12);
    },
    bagOpen() {
      tone(330, 0.08, 'triangle', 0.14);
      tone(523.25, 0.12, 'sine', 0.14, 0.06);
      tone(659.25, 0.18, 'sine', 0.12, 0.12);
    },
    popUp(opening = true) {
      const master = GameSettings.volume;
      if (master <= 0.001) return;
      try {
        init();
        const t0 = ctx.currentTime;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        if (opening) {
          o.frequency.setValueAtTime(340, t0);
          o.frequency.exponentialRampToValueAtTime(920, t0 + 0.09);
        } else {
          o.frequency.setValueAtTime(760, t0);
          o.frequency.exponentialRampToValueAtTime(280, t0 + 0.08);
        }
        g.gain.setValueAtTime(0.14 * master, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
        o.connect(g); g.connect(ctx.destination);
        o.start(t0); o.stop(t0 + 0.11);
      } catch {}
    },
    cashTick(step = 0) {
      const f = 660 + Math.min(18, step) * 42;
      tone(f, 0.075, 'triangle', 0.12);
      tone(f * 1.5, 0.06, 'sine', 0.06, 0.015);
    },
    coinToss() {
      const master = GameSettings.volume;
      if (master <= 0.001) return;
      try {
        init();
        const t0 = ctx.currentTime;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(520, t0);
        o.frequency.exponentialRampToValueAtTime(1480, t0 + 0.14);
        g.gain.setValueAtTime(0.16 * master, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
        o.connect(g); g.connect(ctx.destination);
        o.start(t0); o.stop(t0 + 0.16);
      } catch {}
    },
    coinSpinTick(step = 0) {
      const f = 560 + (step % 2 === 0 ? 180 : 0) + Math.min(10, step) * 28;
      tone(f, 0.055, 'triangle', 0.10);
      tone(f * 2, 0.04, 'sine', 0.04, 0.01);
    },
    coinLand(isPositive = true) {
      if (isPositive) {
        tone(523.25, 0.14, 'triangle', 0.16);
        tone(659.25, 0.16, 'triangle', 0.15, 0.05);
        tone(1046.5, 0.30, 'sine', 0.16, 0.10);
      } else {
        tone(311.13, 0.16, 'sawtooth', 0.10);
        tone(233.08, 0.24, 'triangle', 0.15, 0.07);
        tone(164.81, 0.30, 'sine', 0.12, 0.14);
      }
    },
    stampSlam() {
      tone(150, 0.10, 'triangle', 0.18);
      tone(660, 0.12, 'sine', 0.11, 0.03);
      tone(880, 0.18, 'sine', 0.10, 0.07);
    }
  };
})();
