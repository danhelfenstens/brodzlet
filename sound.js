{
  // Sound effects, made with the Web Audio API (no audio files).
  // window.sfx.play(name): click, flip, star, right, wrong, slam, start, brod, streak
  // window.sfx.drone(true/false): the low hum on the title screen.
  const KEY = 'brodzlet:muted';
  let muted = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}
  let ctx = null, master = null, droneNodes = null;

  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.35;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, { type = 'sine', vol = 0.4, at = 0, to = null, attack = 0.005 } = {}) {
    const c = audio(); if (!c) return;
    const t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noise(dur, { vol = 0.25, at = 0, freq = 1200, q = 0.8, sweepTo = null } = {}) {
    const c = audio(); if (!c) return;
    const t = c.currentTime + at;
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t); src.stop(t + dur);
  }

  const sounds = {
    click: () => tone(1100, 0.05, { type: 'triangle', vol: 0.25 }),
    flip: () => noise(0.16, { vol: 0.35, freq: 600, sweepTo: 2600, q: 1.2 }),
    star: () => { tone(1320, 0.12, { type: 'triangle', vol: 0.3 }); tone(1980, 0.18, { type: 'triangle', vol: 0.25, at: 0.07 }); },
    right: () => { tone(784, 0.14, { type: 'triangle', vol: 0.35 }); tone(1175, 0.24, { type: 'triangle', vol: 0.35, at: 0.1 }); },
    wrong: () => { tone(220, 0.32, { type: 'sawtooth', vol: 0.18, to: 110 }); tone(233, 0.32, { type: 'square', vol: 0.08, to: 116 }); },
    slam: () => { tone(110, 0.5, { vol: 0.6, to: 38 }); noise(0.25, { vol: 0.3, freq: 300, q: 0.6 }); },
    start: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, { type: 'triangle', vol: 0.3, at: i * 0.08 })),
    brod: () => [520, 410, 610].forEach((f, i) => tone(f, 0.07, { type: 'square', vol: 0.12, at: i * 0.085 })),
    streak: () => [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.28, at: i * 0.07 }))
  };

  function drone(on) {
    const c = audio(); if (!c) return;
    const t = c.currentTime;
    if (on && !droneNodes) {
      const out = c.createGain(); out.gain.setValueAtTime(0.2, t); out.gain.linearRampToValueAtTime(0.5, t + 0.35);  // audible right away, quick swell
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 2;
      const lfo = c.createOscillator(), lfoGain = c.createGain();
      lfo.frequency.value = 0.18; lfoGain.gain.value = 140;
      lfo.connect(lfoGain).connect(lp.frequency);
      const oscs = [[55, 'sawtooth', 0.32], [55.4, 'sawtooth', 0.32], [82.4, 'triangle', 0.25], [110, 'sine', 0.12]].map(([f, type, v]) => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = type; o.frequency.value = f; g.gain.value = v;
        o.connect(g).connect(lp); o.start(t); return o;
      });
      lp.connect(out).connect(master);
      lfo.start(t);
      droneNodes = { out, oscs, lfo };
    } else if (!on && droneNodes) {
      const n = droneNodes; droneNodes = null;
      n.out.gain.cancelScheduledValues(t);
      n.out.gain.setValueAtTime(Math.max(n.out.gain.value, 0.0001), t);
      n.out.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      n.oscs.concat(n.lfo).forEach(o => o.stop(t + 1.3));
    }
  }

  function setMuted(m) {
    muted = m;
    try { localStorage.setItem(KEY, m ? '1' : '0'); } catch (e) {}
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.35, ctx.currentTime, 0.05);
    document.querySelectorAll('.mute').forEach(b => {
      b.textContent = m ? '🔇' : '🔊';
      b.setAttribute('aria-label', m ? 'Turn sound on' : 'Mute sound');
      b.setAttribute('aria-pressed', m);
    });
  }

  window.sfx = {
    play: name => { if (!muted && sounds[name]) try { sounds[name](); } catch (e) {} },
    drone: on => { try { drone(on); } catch (e) {} },
    unlock: () => audio(),
    get muted() { return muted; },
    setMuted
  };

  // Every plain button clicks, unless it makes its own sound (data-sfx="own").
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('button');
    if (b && !b.disabled && b.dataset.sfx !== 'own') window.sfx.play('click');
  }, true);
  document.addEventListener('click', e => {
    const b = e.target.closest('.mute');
    if (b) { e.stopPropagation(); setMuted(!muted); if (!muted) { audio(); window.sfx.play('click'); } }
  }, true);
  document.addEventListener('DOMContentLoaded', () => setMuted(muted));
  setMuted(muted);
}
