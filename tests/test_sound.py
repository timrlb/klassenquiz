"""Sound levels: every sound is rendered offline (no speakers needed) and measured like streaming services measure loudness
(momentary LUFS over 400 ms, K-weighted), here through "small speakers" (nothing below 200 Hz, like an iPad or a projector).
Big moments, normal feedback and the quiet ticks each stay in their range, so the game is about as loud as other apps at the
same volume, and nothing clips: single sounds stay below the limiter and overlapping sounds are caught by it.
The countdown is one recording played by the media player: exactly one second between the ticks, in step with the numbers on the
card also when the page hangs; Web Audio plays the same recording when the player does not start.
Also: the audio recovers by itself after an interruption (next tap) and after a stopped clock (new context)."""
import asyncio, pathlib, re
from playwright.async_api import async_playwright
from _common import ROOT, URL, CHROME, check, start_game, open_tile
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

TRACK = r'''async (code) => {
  const S = new Function('settings', code + '\nreturn Sound;')({ sound: true });
  await S.makeTrack(); const { buffer, el, lead } = S.track(), SR = buffer.sampleRate, d = buffer.getChannelData(0), on = []; let quiet = SR;
  for (let i = 0; i < d.length; i++) { if (Math.abs(d[i]) > 0.002) { if (quiet > SR * 0.2) on.push(i / SR); quiet = 0; } else quiet++; }
  if (el.readyState < 1) await new Promise(r => el.onloadedmetadata = r);
  // the sound file handed to the media player is the same recording
  const f = await new OfflineAudioContext(1, 1, SR).decodeAudioData(await (await fetch(el.src)).arrayBuffer()), g = f.getChannelData(0);
  let off = 0; for (let i = 0; i < d.length; i++) off = Math.max(off, Math.abs(d[i] - g[i]));
  return { on, lead, secs: el.duration, frames: d.length - g.length, off };
}'''
# In the app: at each moment the big number changes (5, 4 …), where the recording is and where the countdown is (track().at; the
# picture may come late on a busy machine), and what Web Audio was asked to play.
WATCH = r'''() => { window.__n = []; window.__src = []; const num = document.getElementById('qcount');
  new MutationObserver(() => { const x = num.textContent, s = __cq.Sound.track(); if (x && (!__n.length || __n[__n.length - 1][0] !== +x)) __n.push([+x, s.el.currentTime, s.el.paused, s.how, performance.now(), s.at]); }).observe(num, { childList: true });
  const st = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (w, o) { if (this.buffer && this.buffer.duration > 5) __src.push([w - this.context.currentTime, o, __cq.Sound.track().at]); return st.apply(this, arguments); }; }'''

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

async def question(b, before='', secs=8):
    """The app with an open question whose countdown has secs seconds."""
    pg = await b.new_page(viewport={'width': 1366, 'height': 1024}); pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
    await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")')
    await pg.evaluate('s => { __cq.settings.timer = s; __cq.settings.jokers = false; return __cq.Sound.makeTrack(); }', secs)
    await pg.evaluate(WATCH)
    if before: await pg.evaluate(before)
    await start_game(pg); await open_tile(pg, pg.locator('#board .tile:not(.played)').first, calm=False)
    return pg
number = lambda n: '__n.some(x => x[0] <= %d)' % n   # or already past it: a busy machine can skip a number
over = 'document.getElementById("qtimer").classList.contains("t-over")'
# the recording is where the countdown is; the 5 shows from 3 s on, the 4 from 4 s …, never earlier
in_time = lambda rows: all(abs(x[1] - x[5]) < 0.12 and x[5] > 8 - x[0] - 0.05 for x in rows)

async def in_step(b):
    pg = await question(b)
    await pg.wait_for_function(number(4)); await pg.evaluate('() => { const t = performance.now(); while (performance.now() - t < 1300); }')   # the page hangs for 1.3 s
    await pg.wait_for_function(over); n = await pg.evaluate('__n'); drift = [round((x[4] - n[0][4]) / 1000 - (x[1] - n[0][1]), 3) for x in n]
    check(errors, 'countdown: the recording never stops or jumps, also while the page is stuck', max(map(abs, drift)) < 0.1, drift)
    check(errors, 'countdown: the recording runs in step with the numbers', len(n) >= 3 and in_time(n) and all(x[3] == 'media' and not x[2] for x in n), n)
    check(errors, 'countdown: Web Audio stays out of it', await pg.evaluate('__src.length') == 0)
    await pg.close()

async def fallback(b, label, before):
    pg = await question(b, before)
    await pg.wait_for_function(number(5)); r = await pg.evaluate('({ src: __src, n: __n[0], how: __cq.Sound.track().how, paused: __cq.Sound.track().el.paused })')
    check(errors, label, len(r['src']) == 1 and r['how'] == 'webaudio' and abs(r['src'][0][1] - r['src'][0][0] - r['src'][0][2]) < 0.05 and r['src'][0][2] < 3, r)
    await pg.close()
async def no_player(b): await fallback(b, 'countdown: media player refused, Web Audio plays the recording at the right place', "() => { HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('no', 'NotAllowedError')); }")
async def stuck_player(b): await fallback(b, 'countdown: media player does not start, Web Audio takes over before the first tick', '() => { HTMLMediaElement.prototype.play = () => new Promise(() => {}); }')

async def turned(b):
    pg = await question(b)
    await pg.wait_for_function(number(4)); await pg.keyboard.press('Space'); await pg.wait_for_timeout(300)
    r = await pg.evaluate('({ paused: __cq.Sound.track().el.paused, how: __cq.Sound.track().how || null, flipped: document.getElementById("qcard").classList.contains("flipped") })')
    check(errors, 'countdown: turning the card stops the recording', r == {'paused': True, 'how': None, 'flipped': True}, r)
    await pg.close()

async def background(b):
    pg = await question(b)
    await pg.wait_for_function(number(5))
    paused = await pg.evaluate("""() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); const p = __cq.Sound.track().el.paused; delete document.hidden; return p; }""")
    await pg.wait_for_function(over); n = await pg.evaluate('__n')
    check(errors, 'countdown: silent in the background, goes on at the right place afterwards', paused and in_time([x for x in n if x[0] <= 3]) and all(x[3] == 'media' for x in n), paused, n)
    await pg.close()

async def sound_off(b):
    pg = await question(b, '() => { __cq.settings.sound = false; }')
    await pg.wait_for_function(number(4)); r = await pg.evaluate('({ paused: __cq.Sound.track().el.paused, src: __src.length })')
    check(errors, 'countdown: silent when the sounds are switched off', r == {'paused': True, 'src': 0}, r)
    await pg.close()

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
        # countdown (Tim, 16.12. and 26.12.2026, at the classroom board: beeps in bunches): one recording, exact in itself
        r = await pg.evaluate(TRACK, SRC); on = r['on']; gaps = [round(b - a, 3) for a, b in zip(on, on[1:])]
        check(errors, 'countdown: five ticks and the end sound, exactly one second apart', len(on) == 6 and all(abs(x - 1) < 0.003 for x in gaps) and 0 < on[0] - r['lead'] < 0.02, on)   # the limiter adds 6 ms
        check(errors, 'countdown: the media player gets the whole recording', r['frames'] == 0 and r['off'] < 0.0001 and r['secs'] > on[-1] + 0.7, r)
        await asyncio.gather(*(f(b) for f in (in_step, no_player, stuck_player, turned, background, sound_off)))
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
