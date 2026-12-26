// ---------------------------------------------------------------- sound
// Synthesised in the browser (no audio files): punchy "neon level-up" style.
const Sound = (() => {
  let ctx = null, master = null, clock = { t: -1, at: 0 };
  let off = null;   // while the countdown track is drawn up (makeTrack): every sound goes there instead of to the speakers
  // iPad/iPhone: Web Audio is muted in silent mode by default. The app has its own sound switch,
  // so it asks for the "playback" audio session (Safari 16.4+), like a video would.
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  function ac() {
    if (off) return off;
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      try {
        ctx = new C(); master = ctx.createGain();
        master.connect(limiter(ctx));
        // Any interruption (screen lock, a call, another app taking the audio): the next tap starts it again from scratch.
        ctx.onstatechange = () => { if (ctx && ctx.state !== 'running') primed = false; };
      } catch (e) { ctx = null; return null; }
    }
    // iOS can leave the audio "running" with a stopped clock after an interruption or a change of the audio output (adapter,
    // AirPlay, Bluetooth): nothing is heard then. A clock that has not moved for 1.5 s means: start over with a fresh context.
    if (ctx.state === 'running') {
      const now = performance.now();
      if (ctx.currentTime !== clock.t) clock = { t: ctx.currentTime, at: now };
      else if (now - clock.at > 1500) { restart(); return ac(); }
    } else if (ctx.state === 'closed') { restart(); return ac(); }
    // "suspended" before the first tap, "interrupted" on iOS after locking the screen or a call.
    if (ctx.state !== 'running') { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
    return ctx;
  }
  // Limiter: sounds that overlap (a point award plus a new leader) are pulled back instead of clipping.
  function limiter(c) {
    try { const l = c.createDynamicsCompressor(); l.threshold.value = -3; l.knee.value = 0; l.ratio.value = 20; l.attack.value = 0.002; l.release.value = 0.15; l.connect(c.destination); return l; } catch (e) { return c.destination; }
  }
  function restart() {
    try { ctx.onstatechange = null; ctx.close(); } catch (e) {}
    ctx = null; master = null; primed = false; clock = { t: -1, at: 0 };
    for (const k in buses) delete buses[k];
  }
  // Safari only starts (or wakes) audio inside a tap or key press: do it on every interaction until it runs,
  // and play one silent sample the first time, which is what reliably unlocks iOS.
  let primed = false;
  function unlock() {
    if (!settings.sound) return;
    unlockTrack();
    if (ctx && ctx.state === 'running' && primed) return;
    const c = ac(); if (!c) return;
    if (!primed) {
      try { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, c.sampleRate); s.connect(c.destination); s.start(0); s.onended = () => { try { s.disconnect(); } catch (e) {} }; primed = true; } catch (e) {}
    }
  }
  ['touchend', 'pointerup', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));
  const wake = () => { if (!document.hidden && ctx && ctx.state !== 'running') { try { ctx.resume().catch(() => {}); } catch (e) {} } };
  document.addEventListener('visibilitychange', wake); window.addEventListener('pageshow', wake); window.addEventListener('focus', wake);
  // Loudness of each sound in dB on top of the gains below. The app is meant to be about as loud as a video or other apps at the
  // same iPad volume, measured like streaming services do (momentary LUFS) but through small speakers (iPad, projector: nothing
  // below ~200 Hz): big moments about -14, a point award -15, normal feedback -18 to -20, the countdown tick -22.
  // Kicks and deep bass stay low: those speakers can't play them, they would only eat up the headroom.
  // tests/test_sound.py measures every sound and keeps the peaks below the limiter (a new sound needs an entry here).
  const LEVEL = {
    fanfare: 9.5, jokerWin: 11.5, tease: 9, award: 15.5, pu_turbo: 15.5, pu_extra: 17.5, pu_second: 14.5, pu_swap: 20, pu_radar: 15.8, radarLost: 16, pu_finale: 15.4, lead: 15,
    flip: 17.5, timeup: 14, none: 14.5, soft: 16.5, undo: 20.5, turn: 20, open: 24.5, drumroll: 19.5, tick: 27, roll: 23
  };
  const buses = {};
  let out = null;
  function tone(f, t, d, o) {
    o = o || {}; const c = ac(); if (!c) return;
    const os = c.createOscillator(), v = c.createGain(), t0 = c.currentTime + t + 0.01;
    os.type = o.type || 'sine'; os.frequency.setValueAtTime(f, t0);
    if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, t0 + (o.glide || d));
    if (o.det) os.detune.value = o.det;
    v.gain.setValueAtTime(0.0001, t0); v.gain.exponentialRampToValueAtTime(o.g || 0.12, t0 + (o.a || 0.006)); v.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    let n = v;
    if (o.lp) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.setValueAtTime(o.lp, t0); if (o.lpTo) l.frequency.exponentialRampToValueAtTime(o.lpTo, t0 + d); v.connect(l); n = l; }
    os.connect(v); const nodes = [os, v]; if (n !== v) nodes.push(n);
    if (o.echo) { const dl = c.createDelay(), fb = c.createGain(); dl.delayTime.value = o.echo; fb.gain.value = 0.3; n.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(out || master); nodes.push(dl, fb); }
    n.connect(out || master); os.start(t0); os.stop(t0 + d + 0.05);
    if (off) return;
    // Release every node once the sound (and its echo tail) has died away, so long lessons don't pile up audio nodes.
    setTimeout(() => nodes.forEach(x => { try { x.disconnect(); } catch (e) {} }), (t + d + (o.echo ? 1.6 : 0.3)) * 1000 + 100);
  }
  function noise(t, d, g, type, freq, to) {
    const c = ac(); if (!c) return;
    const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * d)), c.sampleRate), a = b.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / a.length, 1.5);
    const s = c.createBufferSource(), v = c.createGain(), f = c.createBiquadFilter(), t0 = c.currentTime + t + 0.01;
    f.type = type || 'highpass'; f.frequency.setValueAtTime(freq || 7000, t0); if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + d);
    s.buffer = b; v.gain.value = g; s.connect(f); f.connect(v); v.connect(out || master); s.start(t0);
    s.onended = () => { [s, f, v].forEach(x => { try { x.disconnect(); } catch (e) {} }); };
  }
  const kick = (t, g) => tone(140, t, 0.35, { to: 40, glide: 0.13, g: g || 0.45, a: 0.002 });
  const fx = {
    award() {
      [659.25, 987.77, 1318.5, 1975.5].forEach((f, i) => tone(f, i * 0.06, 0.25, { type: 'sawtooth', g: 0.05, lp: 5000, lpTo: 1500, echo: 0.14 }));
      noise(0, 0.35, 0.05, 'bandpass', 600, 7000); tone(2637, 0.3, 0.5, { g: 0.05, echo: 0.15 }); kick(0, 0.1);
    },
    jokerWin() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093].forEach((f, i) => tone(f, i * 0.045, 0.3, { type: 'triangle', g: 0.07, echo: 0.12 }));
      kick(0.36, 0.2); tone(55, 0.36, 0.8, { g: 0.07 });
      [523.25, 659.25, 783.99, 1046.5].forEach(f => tone(f, 0.36, 1.1, { type: 'sawtooth', g: 0.04, lp: 6000, lpTo: 900, det: 9, echo: 0.19 }));
    },
    // Joker reveal: sparkling glissando up, then a bright "drop" (no noisy riser).
    tease() {
      [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98, 2093].forEach((f, i) => tone(f, i * 0.05, 0.28, { type: 'triangle', g: 0.06, echo: 0.11 }));
      tone(1046.5, 0, 0.55, { g: 0.03, a: 0.4, lp: 3000 });
      kick(0.55, 0.2); tone(55, 0.55, 0.9, { g: 0.07 });
      [261.63, 329.63, 392, 523.25].forEach(f => tone(f * 2, 0.55, 1, { type: 'sawtooth', g: 0.045, lp: 6000, lpTo: 800, det: 10, echo: 0.19 }));
      [2093, 2637, 3136].forEach((f, i) => tone(f, 0.62 + i * 0.07, 0.5, { g: 0.04, echo: 0.15 }));
    },
    none() { tone(392, 0, 0.22, { type: 'triangle', g: 0.09, lp: 1800 }); tone(293.66, 0.14, 0.4, { type: 'triangle', g: 0.09, lp: 1400 }); },
    soft() { tone(880, 0, 0.18, { type: 'triangle', g: 0.07, echo: 0.1 }); tone(1318.5, 0.06, 0.25, { g: 0.05 }); },
    flip() { noise(0, 0.32, 0.05, 'bandpass', 900, 4200); tone(784, 0.12, 0.22, { g: 0.05, echo: 0.1 }); tone(1175, 0.18, 0.3, { g: 0.04 }); },
    open() { noise(0, 0.22, 0.035, 'bandpass', 500, 2600); tone(660, 0.05, 0.16, { g: 0.04 }); },
    tick(t) { tone(1760, t || 0, 0.05, { type: 'square', g: 0.025, lp: 4000 }); },
    timeup(t) { t = t || 0; tone(330, t, 0.25, { type: 'triangle', g: 0.1 }); tone(262, t + 0.22, 0.45, { type: 'triangle', g: 0.1 }); },
    turn() { tone(988, 0, 0.12, { g: 0.05 }); tone(1319, 0.07, 0.18, { g: 0.05 }); },
    roll(k) { tone(880 + 440 * (k || 0), 0, 0.07, { type: 'triangle', g: 0.05, lp: 5000 }); },
    undo() { tone(1046.5, 0, 0.12, { type: 'triangle', g: 0.06 }); tone(784, 0.07, 0.18, { type: 'triangle', g: 0.06 }); },
    // Power-ups, one sound each, in time with their big moment (the coin forms at 1.4 s). Turbo: engine rising into a launch.
    pu_turbo() {
      tone(110, 0, 1.35, { type: 'sawtooth', to: 440, glide: 1.2, g: 0.05, a: 1.1, lp: 1200, lpTo: 5000 });
      noise(0.3, 1.05, 0.06, 'bandpass', 400, 5000); kick(1.4, 0.15);
      [783.99, 1046.5, 1567.98].forEach((f, i) => tone(f, 1.42 + i * 0.05, 0.3, { type: 'triangle', g: 0.06, echo: 0.12 }));
    },
    // Extra turn: the same little run twice ("once more!") while the arrow circles, then a bright ping.
    pu_extra() {
      noise(0.1, 1.1, 0.025, 'bandpass', 700, 3500);
      [0.2, 0.62].forEach(t0 => [659.25, 880, 1318.5].forEach((f, i) => tone(f, t0 + i * 0.055, 0.2, { type: 'triangle', g: 0.065, echo: 0.1 })));
      kick(1.4, 0.08); tone(1760, 1.4, 0.4, { g: 0.04, echo: 0.12 }); tone(2637, 1.47, 0.4, { g: 0.03 });
    },
    // Second chance: two heartbeats with the heart line, then a soft sparkle.
    pu_second() {
      [[0.55, 1], [0.75, 0.7], [1.03, 1], [1.24, 0.7]].forEach(([t, g]) => { kick(t, 0.05 * g); tone(150, t, 0.16, { type: 'triangle', to: 80, g: 0.12 * g, a: 0.004, lp: 1200 }); noise(t, 0.08, 0.12 * g, 'lowpass', 700); });
      [1046.5, 1318.5, 1567.98].forEach((f, i) => tone(f, 1.42 + i * 0.06, 0.35, { g: 0.05, echo: 0.12 }));
    },
    // Joker radar (Tim, 16.12.2026: "weniger wie ein Klingeln, eher ein hohes U-Boot-Sonar"): one long, pure sonar ping with
    // its echoes in the water while the beam sweeps, the faint return ping and two quick blips when the joker is found, then
    // a soft lock-on (small kick, open fifth) instead of a bell arpeggio.
    pu_radar() {
      tone(1480, 0.3, 1.7, { g: 0.055, a: 0.004, echo: 0.33 }); tone(1480, 0.3, 1.2, { g: 0.022, det: 7 });
      noise(0.25, 1.4, 0.012, 'bandpass', 700, 1300);
      tone(1480, 1.12, 0.7, { g: 0.02, a: 0.02, echo: 0.2 });
      // the beam passes the joker at 1.1 s: a clear little "pling" (Tim, 16.12.2026)
      tone(2637, 1.1, 0.3, { g: 0.05, a: 0.002, echo: 0.11 }); tone(3951, 1.1, 0.12, { g: 0.018, a: 0.002 });
      kick(1.4, 0.07); [987.77, 1480].forEach(f => tone(f, 1.4, 0.55, { type: 'triangle', g: 0.028, echo: 0.14 }));
    },
    // Joker radar without any hidden joker left (it becomes a turbo): two sonar pings going down, no echo comes back.
    radarLost() {
      tone(1480, 0, 0.6, { g: 0.05, a: 0.004, echo: 0.26 }); tone(1108.73, 0.42, 0.8, { g: 0.05, a: 0.004, echo: 0.26 });
      tone(392, 0.9, 0.3, { type: 'triangle', g: 0.06, lp: 1800 }); tone(293.66, 1.04, 0.45, { type: 'triangle', g: 0.06, lp: 1400 });
    },
    // Endspurt: a rising rush while the flag goes up, then a short bright call (no victory fanfare: the game goes on).
    pu_finale() {
      noise(0, 1.3, 0.03, 'bandpass', 300, 5000); tone(220, 0.1, 1.25, { type: 'sawtooth', to: 880, glide: 1.15, g: 0.035, a: 1, lp: 1500, lpTo: 6000 });
      kick(1.4, 0.06);
      [[523.25, 659.25, 783.99], [659.25, 783.99, 1046.5]].forEach((ch, j) => ch.forEach(f => tone(f, 1.4 + j * 0.16, j ? 0.6 : 0.14, { type: 'triangle', g: 0.05, echo: j ? 0.14 : 0 })));
      [1567.98, 2093].forEach((f, i) => tone(f, 1.6 + i * 0.07, 0.45, { g: 0.03, echo: 0.12 }));
    },
    // Swap: a swish as the arrows fly in, a whoosh while they circle, a click and a bright ping.
    pu_swap() {
      noise(0, 0.5, 0.06, 'bandpass', 3000, 600); noise(0.45, 0.95, 0.05, 'bandpass', 500, 4000);
      tone(987.77, 1.3, 0.2, { type: 'triangle', g: 0.06 }); tone(1318.5, 1.42, 0.35, { type: 'triangle', g: 0.06, echo: 0.12 });
    },
    lead() { [783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.07, 0.25, { type: 'triangle', g: 0.07, echo: 0.12 })); },
    drumroll(sec) { const n = Math.floor(sec / 0.06); for (let i = 0; i < n; i++) noise(i * 0.06, 0.07, 0.02 + 0.05 * (i / n), 'bandpass', 1800); },
    fanfare() {
      const ch = [[523.25, 659.25, 783.99], [587.33, 739.99, 880], [659.25, 830.61, 987.77]];
      ch.forEach((c, i) => { kick(i * 0.4, 0.16); c.forEach(f => tone(f, i * 0.4, 0.45, { type: 'sawtooth', g: 0.035, lp: 5000, lpTo: 1200, det: 8, echo: 0.18 })); });
      [1046.5, 1318.5, 1567.98, 2093].forEach(f => tone(f, 1.2, 1.6, { type: 'sawtooth', g: 0.03, lp: 6000, lpTo: 1500, det: 9, echo: 0.22 }));
      kick(1.2, 0.2); noise(1.2, 1.3, 0.06, 'highpass', 5000);
    }
  };
  const gainOf = (c, name, dest) => { const b = c.createGain(); b.gain.value = Math.pow(10, (LEVEL[name] || 0) / 20); b.connect(dest); return b; };
  // One gain per sound (made once), so the shape of every sound stays exactly as written.
  function bus(c, name) { return buses[name] || (buses[name] = gainOf(c, name, master)); }

  // The countdown (five ticks and the end sound) is one finished recording, played by the browser's media player like a video's
  // sound. Tim, 16.12. and 26.12.2026, iPad mirrored wirelessly to the classroom board: the beeps came in bunches, also when they
  // were scheduled exactly on the audio clock. Web Audio is made live, in portions of 3 ms on Apple devices, inside the page that is
  // also drawing: every hitch tears the beat. The media player gets the recording as a whole and reads well ahead (docs/spielregeln.md).
  // Web Audio plays the same recording only if the media player does not start.
  const TRACK = { lead: 3, secs: 9.2 };   // seconds: silence first (room for a slow start), ticks at 3…7, end sound at 8
  const track = { buffer: null, el: null, ready: null, unlocked: false };
  function makeTrack() {
    if (track.ready) return track.ready;
    const C = window.OfflineAudioContext, rate = 44100; if (!C) return (track.ready = Promise.resolve(false));
    try {
      const c = off = new C(1, Math.round(rate * TRACK.secs), rate), l = limiter(c);
      out = gainOf(c, 'tick', l); for (let k = 0; k < 5; k++) fx.tick(TRACK.lead + k);
      out = gainOf(c, 'timeup', l); fx.timeup(TRACK.lead + 5);
      track.ready = c.startRendering().then(b => { track.buffer = b; track.el = player(b); return true; }).catch(() => false);
    } catch (e) { track.ready = Promise.resolve(false); }
    off = null; out = null;
    return track.ready;
  }
  function player(b) {
    const d = b.getChannelData(0), v = new DataView(new ArrayBuffer(44 + d.length * 2)), str = (at, x) => { for (let i = 0; i < x.length; i++) v.setUint8(at + i, x.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + d.length * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, d.length * 2, true);
    for (let i = 0; i < d.length; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, d[i])) * 32767), true);
    const el = new Audio(); el.preload = 'auto';
    // stays in the mirrored picture's sound; never handed to an AirPlay device as a stream of its own
    el.disableRemotePlayback = true; el.setAttribute('x-webkit-airplay', 'deny');
    el.src = URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' }));
    return el;
  }
  // iPad: a media player may only start by itself once it has been started inside a tap. The first second is silent, so nobody hears it.
  function unlockTrack() {
    const el = track.el; if (track.unlocked || !el || cd) return;
    track.unlocked = true;
    try { el.currentTime = 0; el.play().then(() => { if (!cd) el.pause(); }).catch(e => { if (e && e.name === 'NotAllowedError') track.unlocked = false; }); } catch (e) {}
  }
  let cd = null;   // the countdown that is playing: { over, how: 'media' | 'webaudio', src, timer }
  function stopCountdown() {
    const p = cd; cd = null; if (!p) return;
    p.over = true; clearTimeout(p.timer);
    if (p.src) { try { p.src.stop(); p.src.disconnect(); } catch (e) {} }
    if (p.how === 'media') { try { track.el.pause(); } catch (e) {} }
  }
  // at(): where in the recording the countdown is now, in seconds (it moves with the clock on the screen)
  function byMedia(p, at) {
    const el = track.el, first = at(); let ahead = 0, tries = 0;
    p.how = 'media';
    const fall = () => { if (p.over || p.how !== 'media') return; try { el.pause(); } catch (e) {} byWebAudio(p, at); };
    // Players start a little late: while it is still silent, move it to the right place; not running before the first tick: Web Audio.
    let seen = -1;
    const look = () => {
      if (p.over || p.how !== 'media') return;
      const want = at(), now = el.currentTime, runs = !el.paused && !el.seeking && seen >= 0 && now > seen; seen = now;
      const quiet = TRACK.lead - want;   // seconds left until the first tick
      if (runs && Math.abs(now - want) > 0.05 && quiet > 0.5 && tries < 4) { tries++; ahead += want - now; seen = -1; el.currentTime = Math.max(0, at() + ahead); }
      else if (quiet < 0.35 && !runs) { if (quiet > 0 || at() - first > 0.6) return fall(); }
      else if (runs && quiet < 0.5) return;
      p.timer = setTimeout(look, 120);
    };
    try { el.currentTime = Math.max(0, first); const r = el.play(); if (r && r.catch) r.catch(fall); p.timer = setTimeout(look, 120); } catch (e) { fall(); }
  }
  function byWebAudio(p, at) {
    p.how = 'webaudio'; const c = ac(); if (!c) return;
    try {
      const s = c.createBufferSource(), t = at(); s.buffer = track.buffer; s.connect(c.destination);
      s.start(c.currentTime + Math.max(0, -t), Math.max(0, t)); p.src = s;
      s.onended = () => { try { s.disconnect(); } catch (e) {} };
    } catch (e) {}
  }
  // Drawn up in a quiet moment after the start, so it is ready before the first question.
  setTimeout(makeTrack, 1000);
  // iPad: the media player would go on ticking in the background, while the countdown on the screen stands still.
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopCountdown(); });
  return {
    play(name, arg) {
      if (!settings.sound || !fx[name]) return;
      const c = ac(); if (!c) return;
      try { out = bus(c, name); } catch (e) { return; }
      try { fx[name](arg); } catch (e) {}
      out = null;
    },
    /** The last seconds of a countdown (called with up to 8 s left): a tick at 5…1 and the end sound when it runs out.
     *  endsAt: when it runs out, on the clock of performance.now().
     *  Returns the countdown ({ over: true } once it was stopped), null when the sound is off. */
    countdown(endsAt) {
      stopCountdown();
      if (!settings.sound) return null;
      const at = () => TRACK.lead + 5 - (endsAt - performance.now()) / 1000, p = cd = { over: false, how: '', src: null, timer: 0, at };
      const go = () => { if (!p.over) byMedia(p, at); };
      makeTrack().then(ok => { if (!ok || p.over) return; if (at() < 0) p.timer = setTimeout(go, -at() * 1000); else go(); });
      return p;
    },
    stopCountdown,
    context() { return ctx; }, track() { return { el: track.el, buffer: track.buffer, lead: TRACK.lead, how: cd && cd.how, at: cd && cd.at() }; }, makeTrack   // for tests
  };
})();

