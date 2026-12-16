"""Sound levels: every sound is rendered offline (no speakers needed) and measured like streaming services measure loudness
(momentary LUFS over 400 ms, K-weighted), here through "small speakers" (nothing below 200 Hz, like an iPad or a projector).
Big moments, normal feedback and the quiet ticks each stay in their range, so the game is about as loud as other apps at the
same volume, and nothing clips: single sounds stay below the limiter and overlapping sounds are caught by it.
The countdown is scheduled on the audio clock: exactly one second between the ticks, also when the screen stutters.
Also: the audio recovers by itself after an interruption (next tap) and after a stopped clock (new context)."""
import asyncio, pathlib, re
from playwright.async_api import async_playwright
from _common import ROOT, URL, CHROME, check
errors = []
SRC = (ROOT / 'src/app/05-sound.js').read_text()
FX = re.findall(r'^    (\w+)\(', SRC.split('const fx = {')[1].split('\n  };')[0], re.M)
LEVELS = re.findall(r'(\w+):\s*-?[\d.]+', SRC.split('const LEVEL = {')[1].split('};')[0])
BIG = {'fanfare', 'jokerWin', 'tease', 'award', 'pu_turbo', 'pu_extra', 'pu_second', 'pu_swap', 'pu_radar', 'pu_finale'}
QUIET = {'tick', 'roll', 'drumroll'}
RANGE = {'big': (-17, -12), 'feedback': (-21, -15.5), 'quiet': (-27, -19)}
ARGS = {'roll': 0, 'drumroll': 2.4}
DUR = {'fanfare': 4.5, 'jokerWin': 3, 'tease': 3, 'drumroll': 2.6, 'tick': 0.5, 'roll': 0.5, 'pu_turbo': 3, 'pu_extra': 3, 'pu_second': 3, 'pu_swap': 3, 'pu_radar': 3, 'pu_finale': 3}

MEASURE = r'''async ([code, names, arg, dur, noLimit]) => {
  const SR = 48000; let off = null;
  // Start half a second in: the limiter needs a moment after the audio starts (the app starts it with the first tap).
  code = code.split('c.currentTime + t + 0.01').join('c.currentTime + t + 0.5'); dur += 0.5;
  window.AudioContext = function () { off = new OfflineAudioContext(1, Math.round(SR * dur), SR); if (noLimit) off.createDynamicsCompressor = () => off.createGain(); return off; };
  const S = new Function('settings', code + '\nreturn Sound;')({ sound: true });
  names.forEach(n => S.play(n, arg));
  if (!off) return null;
  const buf = await off.startRendering();
  let peak = 0; for (const x of buf.getChannelData(0)) peak = Math.max(peak, Math.abs(x));
  const c = new OfflineAudioContext(1, buf.length, SR), s = c.createBufferSource(), h = c.createBiquadFilter(), k = c.createBiquadFilter();
  s.buffer = buf; h.type = 'highpass'; h.frequency.value = 200; h.Q.value = 0.5; k.type = 'highshelf'; k.frequency.value = 1681; k.gain.value = 4;
  s.connect(h); h.connect(k); k.connect(c.destination); s.start();
  const d = (await c.startRendering()).getChannelData(0), w = Math.round(SR * 0.4); let acc = 0, best = 0;
  for (let i = 0; i < d.length; i++) { acc += d[i] * d[i]; if (i >= w) acc -= d[i - w] * d[i - w]; if (i >= w - 1) best = Math.max(best, acc / w); }
  return { peak: 20 * Math.log10(Math.max(peak, 1e-9)), lufs: -0.691 + 10 * Math.log10(Math.max(best, 1e-12)) };
}'''

COUNTDOWN = r'''async ([code, stop]) => {
  const SR = 48000; let off = null;
  code = code.split('c.currentTime + t + 0.01').join('c.currentTime + t + 0.5');
  window.AudioContext = function () { off = new OfflineAudioContext(1, SR * 7, SR); return off; };
  const S = new Function('settings', code + '\nreturn Sound;')({ sound: true });
  S.countdown(5200, 300); if (stop) S.stopCountdown();
  const d = (await off.startRendering()).getChannelData(0), on = []; let quiet = SR;
  for (let i = 0; i < d.length; i++) { if (Math.abs(d[i]) > 0.002) { if (quiet > SR * 0.2) on.push(i / SR); quiet = 0; } else quiet++; }
  return on;
}'''

RECOVER = r'''async (code) => {
  const S = new Function('settings', code + '\nreturn Sound;')({ sound: true }), wait = ms => new Promise(r => setTimeout(r, ms));
  S.play('tick'); const a = S.context(); await wait(300); const out = [a.state];
  Object.defineProperty(a, 'currentTime', { get: () => 1 });
  S.play('tick'); await wait(1700); S.play('tick');
  const b = S.context(); await wait(300); out.push(b !== a, a.state, b.state);
  await b.suspend(); out.push(b.state);
  document.dispatchEvent(new Event('pointerup')); await wait(300); out.push(b.state);
  return out;
}'''

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page()
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        await pg.goto(URL.rsplit('/', 1)[0] + '/manifest.webmanifest')
        check(errors, 'every sound has its own level', len(FX) >= 19 and sorted(FX) == sorted(LEVELS), sorted(set(FX) ^ set(LEVELS)))
        m = lambda names, noLimit=False: pg.evaluate(MEASURE, [SRC, names, ARGS.get(names[0]), max(DUR.get(n, 2.5) for n in names), noLimit])
        for n in FX:
            r, raw = await m([n]), await m([n], True)
            kind = 'big' if n in BIG else 'quiet' if n in QUIET else 'feedback'
            lo, hi = RANGE[kind]
            check(errors, '%s: loud enough for a %s sound, not too loud' % (n, kind), lo <= r['lufs'] <= hi, '%.1f LUFS' % r['lufs'])
            check(errors, '%s: no clipping, limiter hardly needed' % n, r['peak'] < -0.1 and raw['peak'] <= 0.5, 'peak %.1f dBFS, before limiter %.1f' % (r['peak'], raw['peak']))
        for names in (['award', 'lead', 'turn'], ['jokerWin', 'lead'], ['drumroll', 'fanfare'], ['pu_turbo', 'award']):
            r = await m(names)
            check(errors, 'overlapping %s: limiter stops clipping' % ' + '.join(names), r['peak'] < -0.1, 'peak %.1f dBFS' % r['peak'])
        # countdown (Tim, 16.12.2026, at the projector: "Piep------PiepPiep------PiepPIEP")
        on = await pg.evaluate(COUNTDOWN, [SRC, False])
        gaps = [round(b - a, 3) for a, b in zip(on, on[1:])]
        check(errors, 'countdown: five ticks and the end sound, exactly one second apart', len(on) == 6 and all(abs(x - 1) < 0.003 for x in gaps) and abs(on[0] - 1.0) < 0.01, on)
        check(errors, 'countdown: stopping silences what is already scheduled', await pg.evaluate(COUNTDOWN, [SRC, True]) == [])
        # recovery (iPad at the projector, Dec 2026: no sound): a stopped clock gets a fresh context, an interruption ends with the next tap
        pg2 = await b.new_page(); pg2.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        await pg2.goto(URL.rsplit('/', 1)[0] + '/manifest.webmanifest')   # a fresh page: the measuring above replaced AudioContext
        r = await pg2.evaluate(RECOVER, SRC)
        check(errors, 'audio runs', r[0] == 'running', r)
        check(errors, 'clock stopped while "running": a new audio context, the old one closed', r[1] is True and r[2] == 'closed' and r[3] == 'running', r)
        check(errors, 'interrupted: the next tap starts it again', r[4] == 'suspended' and r[5] == 'running', r)
        print('errors', errors)
        await b.close()
asyncio.run(main())
