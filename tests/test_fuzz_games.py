"""Whole games with random moves through the real screen, every point recalculated (before the live launch, 17.12.2026).

Each game starts on a fresh device with a random setup: mode (one team on turn / all answer), 2–6 teams, jokers,
Endspurt, power-ups, countdown on or off, and a quiz with open, multiple choice and true/false questions. Then it is played to
the end with random moves the way a teacher would tap them: options tapped right or wrong, "Keine Antwort", passing on,
second chance, swap, turbo, extra turn, joker radar, main button, stealing chips, no points, free points, corrections over a
played field, undo (button and Z key), reloading the page in the middle (also with a question open) and switching the game
language. Power-ups also come in by hand now and then, so every kind is used in short games too.

After every booked answer an independent model in this file recalculates what each team must get (value of the row, or of the
question swapped away; joker ×2, Endspurt ×2, turbo ×2 for every team or only its own team when all answer; free points as
typed), whose turn it is next and what the entry records, and compares it with the saved game, the rule functions and the
numbers on the team cards. Undo must give back the game exactly as it was, a reload must change nothing, a language switch
nothing but the language. The ceremony must show the same totals.

   python3 tests/test_fuzz_games.py                  2 games, 4 times as fast (the check in tests/run.py and on GitHub)
   KQ_FUZZ_GAMES=40 KQ_FUZZ_SEED=7 python3 tests/test_fuzz_games.py     more games, other seed
A failure prints the seed and the last moves, so the game can be played again."""
import asyncio, json, math, os, random, sys, traceback
from playwright.async_api import async_playwright
from _common import URL, CHROME, check, idle, SEED_VERSION

GAMES = int(os.environ.get('KQ_FUZZ_GAMES', '2'))
# Everything runs 4 times as fast by default (animations by the browser, timers and clocks by a small script), so the check
# stays well under the 400 s of tests/run.py; KQ_FUZZ_SPEED=1 plays at the real speed (2 games then take about 400 s).
SPEED = float(os.environ.get('KQ_FUZZ_SPEED', '4'))
FAST = '''(() => { const K = %s; if (K === 1) return; const rn = performance.now.bind(performance), p0 = rn(), rd = Date.now, d0 = rd();
  performance.now = () => p0 + (rn() - p0) * K; Date.now = () => d0 + (rd() - d0) * K;
  const st = window.setTimeout.bind(window); window.setTimeout = (f, ms, ...a) => st(f, (ms || 0) / K, ...a);
  const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(() => f(performance.now())); })()''' % SPEED
async def speed_up(ctx, pg):
    if SPEED == 1: return
    cdp = await ctx.new_cdp_session(pg); await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', {'playbackRate': SPEED})
SEED = int(os.environ.get('KQ_FUZZ_SEED', '1712'))
SAME_ORIGIN = URL.rsplit('/', 1)[0] + '/manifest.webmanifest'
errors = []

def jsround(x): return math.floor(x + 0.5)

def make_quiz(rnd, cats, rows):
    """A quiz with every kind of question: open, multiple choice with 2–4 options (one right), true/false."""
    pts = [100 * (i + 1) for i in range(rows)]
    categories = []
    for c in range(cats):
        items = []
        for r in range(rows):
            iid = 'q%d_%d' % (c, r); kind = rnd.choice(['open', 'open', 'mc', 'mc', 'tf'])
            it = {'id': iid, 'q': 'Frage %d-%d' % (c + 1, r + 1), 'a': 'Lösung %d-%d' % (c + 1, r + 1), 'type': kind, 'img': '', 'aimg': ''}
            if kind == 'mc':
                n = rnd.choice([2, 3, 4, 4]); ok = rnd.randrange(n)
                it['opts'] = [{'t': 'Option %s' % 'ABCD'[i], 'ok': i == ok} for i in range(n)]
            else: it['opts'] = []
            if kind == 'tf': it['tf'] = rnd.random() < 0.5
            items.append(it)
        categories.append({'id': 'c%d' % c, 'name': 'Kategorie %d' % (c + 1), 'items': items})
    return {'id': 'fuzz', 'topic': 'Zufallsspiel', 'lang': 'de', 'points': pts, 'categories': categories, 'updated': 1}

SEED_DB = '''async ([quiz, meta]) => { await new Promise((res, rej) => { const r = indexedDB.open('classroom-quiz', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => { const db = r.result, tx = db.transaction('kv', 'readwrite'), st = tx.objectStore('kv');
    st.clear(); st.put(meta, 'meta'); st.put(quiz, 'quiz:' + quiz.id);
    tx.oncomplete = () => { db.close(); res(); }; tx.onerror = rej; }; r.onerror = rej; }); }'''
GAME = '() => JSON.parse(JSON.stringify(__cq.game))'
SCORES = '__cq.game.teams.map(t => __cq.teamScore(t))'

class Game:
    def __init__(self, gi, rnd):
        self.gi, self.rnd, self.log = gi, rnd, []
        self.mode = 'all' if rnd.random() < 0.3 else 'one'
        self.teams = rnd.choice([2, 2, 3, 3, 4, 5, 6])
        self.jokers = rnd.random() < 0.85
        self.finale = rnd.random() < 0.8
        self.pu = rnd.random() < 0.85
        self.timer = rnd.choice([0, 0, 2])          # 2 s: "Keine Antwort" shows after a short countdown
        cats, rows = rnd.choice([(3, 3), (3, 4), (4, 4), (5, 5), (6, 5)])
        self.quiz = make_quiz(rnd, cats, rows)
        self.row = {it['id']: r for c in self.quiz['categories'] for r, it in enumerate(c['items'])}
        self.item = {it['id']: it for c in self.quiz['categories'] for it in c['items']}
        self.pts = self.quiz['points']; self.n = len(self.row)
        self.tally = None; self.swap = None; self.answers = 0; self.corrections = 0; self.undos = 0; self.reloads = 0; self.langs = 0
        self.used = {}

    def say(self, *a):
        self.log.append(' '.join(str(x) for x in a)); self.log = self.log[-40:]

    def fail(self, label, *info):
        check(errors, 'game %d (seed %d): %s' % (self.gi, SEED, label), False, *info)
        print('   setup', dict(mode=self.mode, teams=self.teams, jokers=self.jokers, finale=self.finale, pu=self.pu, timer=self.timer, size=self.n))
        print('   last moves:\n     ' + '\n     '.join(self.log[-15:]))

    # ------------------------------------------------ the model: what a team must get for this question
    def expect_values(self, g, qid):
        """Points per team id for answering the open question qid now, from the game before the answer (independent model)."""
        played = sum(1 for k in g['played'] if k in self.row)
        fin = self.finale and self.n >= 6 and 0 < self.n - played <= jsround(self.n / 3)
        jk = self.jokers and qid in g['jokers']
        base = self.pts[self.row[self.swap['from']]] if self.swap and self.swap['to'] == qid else self.pts[self.row[qid]]
        t = g['turn']; turbo = self.pu and t in g['turbo'] and not jk
        out = {}
        for tm in g['teams']:
            v = base * (2 if jk else 1) * (2 if fin else 1)
            if turbo and (self.mode == 'one' or tm['id'] == t): v *= 2
            out[tm['id']] = v
        return out, dict(fn=fin, jk=jk, tb=[t] if turbo else [], base=base)

    def expect_correction(self, e, qid, g):
        """A correction keeps everything recorded with the first answer: value from the entry."""
        base = e.get('base') or self.pts[self.row[qid]]
        v = base * (2 if e.get('jk') else 1) * (2 if e.get('fn') else 1)
        tb = e.get('tb') or []
        return {tm['id']: v * (2 if tb and (not e.get('all') or tm['id'] in tb) else 1) for tm in g['teams']}

async def team_texts(pg):
    return await pg.evaluate("[...document.querySelectorAll('#scorebar .team')].map(el => [el.dataset.team, (el.querySelector('.team-score') || {}).textContent])")

async def calm(pg, gm, timeout=40000):
    try: await idle(pg, timeout)
    except Exception as ex: gm.fail('the app did not calm down', str(ex)[:200])

async def compare_scores(pg, gm, where):
    """Totals: model tally = rule function = numbers on the team cards (they count up, so wait a little)."""
    exp = [gm.tally[tm] for tm in gm.tally_order]
    for _ in range(30):
        got = await pg.evaluate(SCORES); shown = await team_texts(pg)
        dom = [s for _, s in shown]
        if got == exp and dom == [str(x) for x in exp]: return True
        await pg.wait_for_timeout(100)
    gm.fail('scores after ' + where, 'model', exp, 'rules', got, 'cards', dom)
    return False

async def deal_with_overlays(pg, gm):
    """The "decided" question (keep playing or ceremony) and the results. Returns 'over' when the game has ended."""
    if await pg.evaluate("document.getElementById('resultsOverlay').classList.contains('visible')"): return 'over'
    # Only an open dialog: the closed one keeps its content in #modalBox until the next dialog (clicking it then does nothing).
    if await pg.evaluate("document.getElementById('modal').classList.contains('open') && !!document.querySelector('#modalBox .decided')"):
        if gm.rnd.random() < 0.5:
            gm.say('decided: ceremony'); await pg.locator('#modalBox .modal-actions .btn.primary').dispatch_event('click')
            try: await pg.wait_for_function("document.getElementById('resultsOverlay').classList.contains('visible')", timeout=10000)
            except Exception:
                await pg.screenshot(path='/tmp/decided_%d_%d.png' % (SEED, gm.gi))
                gm.fail('ceremony after "decided"', await pg.evaluate("[...document.querySelectorAll('.overlay.active, .visible, .open')].map(e => e.id || e.className)"), await pg.evaluate('__cq.game.ended'))
            return 'over'
        gm.say('decided: keep playing'); await pg.locator('#modalBox .modal-actions .btn:not(.primary)').dispatch_event('click'); await calm(pg, gm)
    return None

async def book_and_check(pg, gm, qid, before, expect_alloc, flags, action, correction=False, undo_ok=True):
    """Runs the action that books the answer, waits, compares the entry and the totals. Undo now and then."""
    swap_before = gm.swap   # an undo brings the swapped-in question back, still counting the chosen value
    await action()
    try: await pg.wait_for_function('(id) => !!__cq.game.played[id]', arg=qid, timeout=10000)
    except Exception: gm.fail('answer was not booked', qid, gm.log[-1:]); return None
    after = await pg.evaluate(GAME); e = after['played'][qid]
    full = {tm['id']: expect_alloc.get(tm['id'], 0) for tm in before['teams']}
    if e['alloc'] != full: gm.fail('points of the answer', qid, 'expected', full, 'booked', e['alloc'])
    if not correction:
        t = before['turn']
        want = dict(jk=flags['jk'], fn=flags['fn'], tb=flags['tb'], turn=t, all=gm.mode == 'all')
        got = dict(jk=bool(e.get('jk')), fn=bool(e.get('fn')), tb=e.get('tb') or [], turn=e.get('turn'), all=bool(e.get('all')))
        if want != got: gm.fail('entry of the answer', qid, 'expected', want, 'saved', got)
        if gm.swap and gm.swap['to'] == qid and (e.get('base') != flags['base'] or e.get('sw') != gm.swap['from']): gm.fail('swapped question: base and sw', e)
        ps = before['pass']['teams'] if before.get('pass') and before['pass']['id'] == qid else []
        if (e.get('ps') or []) != ps: gm.fail('passed teams recorded', e.get('ps'), ps)
        ids = [tm['id'] for tm in before['teams']]
        extra = gm.pu and before.get('extra') == t
        nxt = t if extra else ids[(ids.index(t) + 1) % len(ids)]
        if after['turn'] != nxt: gm.fail('next team on turn', 'expected', nxt, 'got', after['turn'], 'extra' if extra else '')
        if flags['tb'] and t in after['turbo']: gm.fail('turbo used up', after['turbo'])
        gm.swap = None; gm.answers += 1
    else:
        gm.corrections += 1
        if after['turn'] != before['turn']: gm.fail('a correction does not change whose turn it is')
    old = before['played'].get(qid, {}).get('alloc', {})
    for tid in gm.tally: gm.tally[tid] += full.get(tid, 0) - old.get(tid, 0)
    gm.say('booked', qid, full, 'correction' if correction else '')
    # Undo (5 s): the button or Z, then the game must be exactly as before; the card opens again and the loop books anew.
    if undo_ok and gm.rnd.random() < 0.12 and await pg.locator('#snack.show').count():
        snap = before
        if gm.rnd.random() < 0.5: await pg.locator('#snackUndo').click()
        else: await pg.keyboard.press('z')
        await pg.wait_for_timeout(250)
        now = await pg.evaluate(GAME)
        if now != snap: gm.fail('undo gives back the game as it was', qid, diff(snap, now))
        for tid in gm.tally: gm.tally[tid] -= full.get(tid, 0) - old.get(tid, 0)
        gm.undos += 1; gm.say('undo', qid)
        if not correction: gm.answers -= 1; gm.swap = swap_before
        return 'undone'
    return e

def diff(a, b, path='$'):
    if type(a) != type(b): return [path]
    if isinstance(a, dict):
        return [p for k in set(a) | set(b) for p in (diff(a.get(k), b.get(k), path + '.' + k) if k in a and k in b else [path + '.' + k])][:6]
    if isinstance(a, list): return [path] if a != b else []
    return [path] if a != b else []

async def card_open(pg): return await pg.evaluate("!!document.querySelector('#quizOverlay.active')")

async def play_card(pg, gm, qid):
    """The question card is open: random moves until the answer is booked (or undone, then the card is open again)."""
    for step in range(40):
        await calm(pg, gm)
        if not await card_open(pg): return
        g = await pg.evaluate(GAME)
        if await pg.locator('.award-done').count():           # after a tapped answer: "Weiter"
            if gm.rnd.random() < 0.5: await pg.locator('.award-done-go').click()
            else: await pg.keyboard.press('Enter')
            await pg.wait_for_function("!document.querySelector('#quizOverlay.active')", timeout=10000); return
        flipped = await pg.locator('#qcard.flipped').count() > 0
        played = qid in g['played']
        if not flipped:
            r = gm.rnd.random()
            opts = pg.locator('#questionOpts.taps .qopt[data-opt]:not([disabled])')
            n_opts = await opts.count()
            can_pass = await pg.locator('#passBtn:not(.hidden)').count() > 0
            pu_btn = await pg.locator('#puAction .qpu-act').count() > 0
            no_ans = await pg.locator('#noAnsBtn:not(.hidden)').count() > 0
            if pu_btn and r < 0.35:
                kind = await pg.evaluate("(() => { const b = document.querySelector('#puAction .qpu-act'); return [...b.classList].find(c => c.startsWith('pk-')).slice(3); })()")
                await pg.locator('#puAction .qpu-act').click()
                await pg.wait_for_selector('#modalBox .btn.primary', timeout=5000)
                if await pg.locator('#modalBox .pu-modal-when.why').count():
                    gm.fail('power-up button on the card can be used', kind, await pg.inner_text('#modalBox'))
                    await pg.locator('#modalBox .btn.primary').click(); continue
                await pg.locator('#modalBox .btn.primary').click(); gm.used[kind] = gm.used.get(kind, 0) + 1
                gm.say('power-up on the card', kind, qid)
                if kind == 'swap':
                    await calm(pg, gm)
                    g2 = await pg.evaluate(GAME); sw = g2.get('swap')
                    if not sw: gm.fail('swap stored', g2.get('swap')); return
                    want = gm.pts[gm.row[qid]]
                    if sw['from'] != qid or sw['base'] != want: gm.fail('swap counts the value of the chosen question', sw, want)
                    if sw['to'] in g2['jokers'] and gm.jokers: gm.fail('swap never draws a joker', sw)
                    gm.swap = {'from': qid, 'to': sw['to']}; qid = sw['to']
                    await pg.wait_for_function("!!document.querySelector('#quizOverlay.active')", timeout=15000)
                continue
            if n_opts and r < 0.85:
                i = gm.rnd.randrange(n_opts); el = opts.nth(i)
                k = int(await el.get_attribute('data-opt'))
                it = gm.item[qid]; ok = [it['tf'] is True, it['tf'] is False] if it['type'] == 'tf' else [o['ok'] for o in it['opts'] if o['t'].strip()]
                vals, flags = gm.expect_values(g, qid)
                holder = (g['pass']['teams'][-1] if g.get('pass') and g['pass']['id'] == qid and g['pass']['teams'] else g['turn'])
                gm.say('tap option', k, 'right' if ok[k] else 'wrong', 'holder', holder)
                key = gm.rnd.random() < 0.3 and it['type'] == 'mc'
                if ok[k]:
                    async def act():
                        if key: await pg.keyboard.press('ABCDEF'[k].lower())
                        else: await el.click()
                    res = await book_and_check(pg, gm, qid, g, {holder: vals[holder]}, flags, act, undo_ok=True)
                    if res == 'undone': continue
                    continue
                # wrong: struck out; if nothing is left to try the card books "no points" by itself
                if key: await pg.keyboard.press('ABCDEF'[k].lower())
                else: await el.click()
                await pg.wait_for_timeout(150)
                st = await pg.evaluate(GAME)
                if qid not in st['played'] and k not in (st['pass'] or {}).get('struck', []): gm.fail('wrong option struck out', k, st['pass'])
                if await pg.evaluate('(id) => !!__cq.game.played[id]', qid):
                    after = await pg.evaluate(GAME)
                    zero = {tm['id']: 0 for tm in g['teams']}
                    if after['played'][qid]['alloc'] != zero: gm.fail('nothing left to try: no points', after['played'][qid])
                    gm.swap = None; gm.answers += 1
                    gm.say('wrong, nothing left: no points', qid)
                continue
            if can_pass and r < 0.9:
                before = await pg.evaluate(GAME)
                tried = [before['turn']] + ((before['pass'] or {}).get('teams', []) if (before.get('pass') or {}).get('id') == qid else [])
                if gm.rnd.random() < 0.5: await pg.locator('#passBtn').click()
                else: await pg.keyboard.press('w')
                await pg.wait_for_function('(id) => __cq.game.pass && __cq.game.pass.id === id && __cq.game.pass.teams.length > 0', arg=qid, timeout=5000)
                after = await pg.evaluate(GAME); to = after['pass']['teams'][-1]
                gm.say('pass to', to)
                if to in tried: gm.fail('passed to a team that already tried', to, tried)
                await calm(pg, gm)
                if gm.rnd.random() < 0.1 and await pg.locator('#snack.show').count():
                    await pg.keyboard.press('z'); await pg.wait_for_timeout(250)
                    now = await pg.evaluate(GAME)
                    if now != before: gm.fail('undo of a pass gives back the game', diff(before, now), 'pass before', before.get('pass'), 'after undo', now.get('pass'))
                    gm.say('undo pass'); gm.undos += 1
                continue
            if no_ans and r < 0.95:
                gm.say('no answer'); await pg.locator('#noAnsBtn').click(); await pg.wait_for_timeout(200)
                if await pg.evaluate('(id) => !!__cq.game.played[id]', qid):
                    after = await pg.evaluate(GAME)
                    if any(after['played'][qid]['alloc'].values()): gm.fail('no answer, nothing left: no points', after['played'][qid])
                    gm.swap = None; gm.answers += 1
                continue
            # show the answer (button or Space)
            if await pg.locator('#revealBtn:not(.hidden)').count() and gm.rnd.random() < 0.6: await pg.locator('#revealBtn').click()
            else: await pg.keyboard.press(' ')
            await pg.wait_for_timeout(120)
            continue
        # ------------------------------------------------ answer side
        vals, flags = (gm.expect_values(g, qid) if not played else (gm.expect_correction(g['played'][qid], qid, g), None))
        if await pg.locator('#customAward:not(.hidden)').count(): await pg.locator('#customAward .btnrow .btn').last.click()
        names = {tm['name']: tm['id'] for tm in g['teams']}
        r = gm.rnd.random()
        if gm.mode == 'all' and not played or (played and g['played'][qid].get('all')):
            picks = [tm['id'] for tm in g['teams'] if gm.rnd.random() < 0.5]
            if r < 0.1:
                alloc = {}
                async def act(): await pg.locator('#awardBar .achip.neutral').first.click()
            elif r < 0.2:
                alloc = {}; vals_c = {}
                for tm in g['teams']: vals_c[tm['id']] = gm.rnd.choice([0, 50, -100, vals[tm['id']]])
                alloc = vals_c
                async def act():
                    await pg.locator('#awardBar .achip.neutral').last.click()
                    for tid, v in alloc.items(): await pg.locator('#customAward input[data-team="%s"]' % tid).fill(str(v))
                    await pg.locator('#customAward .btn.primary').click()
            else:
                if not picks: picks = [gm.rnd.choice(g['teams'])['id']]
                alloc = {tid: vals[tid] for tid in picks}
                prev = {tm['id'] for tm in g['teams'] if played and g['played'][qid]['alloc'].get(tm['id'], 0) > 0}
                async def act():
                    for i, tm in enumerate(g['teams']):
                        if (tm['id'] in picks) != (tm['id'] in prev):
                            if gm.rnd.random() < 0.3: await pg.keyboard.press(str(i + 1))
                            else: await pg.locator('#awardBar .award-btn[data-team="%s"]' % tm['id']).click()
                    if gm.rnd.random() < 0.3: await pg.keyboard.press('Enter')
                    else: await pg.locator('#awardBar .achip.primary').click()
                # the toggles show what each team gets
                shown = await pg.evaluate("[...document.querySelectorAll('#awardBar .award-btn')].map(b => [b.dataset.team, b.querySelector('.award-pts').textContent])")
                for tid, txt in shown:
                    if txt != '+%d' % vals[tid]: gm.fail('toggle shows the points of the team', tid, txt, vals[tid])
        else:
            main = pg.locator('#awardBar .award-main .award-btn')
            holder = g['turn'] if played else (g['pass']['teams'][-1] if g.get('pass') and g['pass']['id'] == qid and g['pass']['teams'] else g['turn'])
            mtxt = await main.first.inner_text()
            name = next((nm for nm in names if nm in mtxt), None)
            if names.get(name) != holder: gm.fail('main button goes to the team that has the question', mtxt, holder)
            if '+%d' % vals[holder] not in mtxt: gm.fail('main button shows the points', mtxt, vals[holder])
            chips = pg.locator('#awardBar .award-rest .achip:not(.neutral)')
            if r < 0.45:
                alloc = {holder: vals[holder]}
                async def act():
                    if gm.rnd.random() < 0.3: await pg.keyboard.press(str([tm['id'] for tm in g['teams']].index(holder) + 1))
                    else: await main.first.click()
            elif r < 0.7 and await chips.count():
                i = gm.rnd.randrange(await chips.count()); txt = await chips.nth(i).inner_text()
                tid = next(names[nm] for nm in sorted(names, key=len, reverse=True) if nm in txt)
                alloc = {tid: vals[tid]}
                async def act(): await chips.nth(i).click()
            elif r < 0.85:
                alloc = {}
                async def act():
                    if gm.rnd.random() < 0.3: await pg.keyboard.press('0')
                    else: await pg.locator('#awardBar .achip.neutral').first.click()
            else:
                alloc = {tm['id']: gm.rnd.choice([0, 0, 50, -100, vals[tm['id']] // 2]) for tm in g['teams']}
                async def act():
                    await pg.locator('#awardBar .achip.neutral').last.click()
                    for tid, v in alloc.items(): await pg.locator('#customAward input[data-team="%s"]' % tid).fill(str(v))
                    await pg.locator('#customAward .btn.primary').click()
        gm.say('answer side', 'correction' if played else '', alloc)
        res = await book_and_check(pg, gm, qid, g, alloc, flags, act, correction=played)
        if res is None: return
        if res == 'undone': continue
        return
    gm.fail('card did not end', qid)

async def board_power_up(pg, gm):
    """The team on turn uses a held turbo, extra turn or joker radar on the board (tapping its badge)."""
    g = await pg.evaluate(GAME); t = g['turn']; kind = g['pu'].get(t)
    if not gm.pu or kind not in ('turbo', 'extra', 'radar') or gm.rnd.random() < 0.3: return
    badge = pg.locator('#scorebar .team[data-team="%s"] .pu-badge' % t)
    if not await badge.count(): gm.fail('held power-up shows a badge', t, kind); return
    await badge.click(); await pg.wait_for_selector('#modalBox .btn.primary', timeout=5000)
    use = pg.locator('#modalBox .btn.primary')
    if await pg.locator('#modalBox .pu-modal-when.why').count():
        why = await pg.inner_text('#modalBox'); await pg.locator('#modalBox .btn.primary').click()
        if kind != 'radar': gm.fail('turbo/extra usable on the board in the own turn', kind, why[:120])
        return
    await use.click(); gm.used[kind] = gm.used.get(kind, 0) + 1; gm.say('power-up on the board', kind, t)
    await calm(pg, gm)
    after = await pg.evaluate(GAME)
    if kind == 'turbo' and t not in after['turbo']: gm.fail('turbo switched on', after['turbo'])
    if kind == 'extra' and after['extra'] != t: gm.fail('extra turn switched on', after['extra'])
    if kind == 'radar':
        found = [x for x in after['radar'] if x['team'] == t]
        if not found or found[-1]['id'] not in after['jokers'] or found[-1]['id'] in after['played']: gm.fail('radar found an open joker', after['radar'])
    # switched on by mistake: take it back now and then (turbo, extra)
    if kind in ('turbo', 'extra') and gm.rnd.random() < 0.15:
        await badge.click(); await pg.wait_for_selector('#modalBox .btn', timeout=5000)
        back = pg.locator('#modalBox .modal-actions .btn:not(.primary)')
        if await back.count():
            await back.click(); await pg.wait_for_timeout(200)
            g2 = await pg.evaluate(GAME)
            if g2['pu'].get(t) != kind or t in g2['turbo'] or g2['extra'] == t: gm.fail('take back gives the power-up back', g2['pu'], g2['turbo'], g2['extra'])
            gm.say('took back', kind)
        else: await pg.locator('#modalBox .btn.primary').click()

async def give_power_up(pg, gm):
    """Now and then a power-up by hand for the team on turn, so every kind is played in short games too."""
    if not gm.pu or gm.rnd.random() > 0.15: return
    g = await pg.evaluate(GAME); t = g['turn']
    if g['pu'].get(t) or t in g['turbo'] or g['extra'] == t: return
    kinds = ['swap', 'second', 'turbo', 'extra', 'radar'] if gm.mode == 'one' else ['second', 'turbo']
    if not gm.jokers or not [j for j in g['jokers'] if j not in g['played'] and not any(x['id'] == j for x in g['radar'])]: kinds = [k for k in kinds if k != 'radar']
    kind = gm.rnd.choice(kinds)
    await pg.evaluate('([t, k]) => { __cq.game.pu[t] = k; __cq.markGame(); __cq.flush(); __cq.render(); }', [t, kind]); gm.say('given by hand', kind, t)

async def reload(pg, gm, where):
    before = await pg.evaluate(GAME); await pg.wait_for_timeout(300)
    await pg.reload(); await pg.wait_for_function('document.body.classList.contains("ready")', timeout=30000); await speed_up(gm.ctx, pg); await calm(pg, gm)
    after = await pg.evaluate(GAME)
    if after != before: gm.fail('reload keeps the game (' + where + ')', diff(before, after))
    gm.reloads += 1; gm.say('reload', where)
    await compare_scores(pg, gm, 'reload')

async def switch_language(pg, gm):
    langs = ['de', 'en', 'fr', 'es']; lang = gm.rnd.choice(langs)
    before = await pg.evaluate(GAME)
    await pg.click('#menuBtn'); await pg.locator('.mitem', has_text='Quiz bearbeiten').click()
    await pg.locator('#drawerBody .langbtn').nth(langs.index(lang)).click(); await pg.wait_for_timeout(200)
    await pg.click('#drawerClose'); await calm(pg, gm)
    after = await pg.evaluate(GAME)
    strip = lambda g: json.dumps({k: v for k, v in g.items() if k != 'teams'}, sort_keys=True) + json.dumps([[t['id'], t['adjust']] for t in g['teams']])
    if strip(before) != strip(after): gm.fail('language switch changes nothing but the language', diff(before, after))
    if await pg.evaluate('__cq.quiz.lang') != lang: gm.fail('language switched', lang)
    want = {'de': 'Team', 'en': 'Team', 'fr': 'Équipe', 'es': 'Equipo'}[lang]
    if not all(t['name'].startswith(want) for t in after['teams']): gm.fail('team names follow the language', [t['name'] for t in after['teams']], lang)
    gm.langs += 1; gm.say('language', lang)
    await compare_scores(pg, gm, 'language switch')

async def correction(pg, gm):
    g = await pg.evaluate(GAME)
    done = [k for k in g['played'] if k in gm.row]
    if not done: return
    qid = gm.rnd.choice(done)
    await pg.locator('.tile[data-id="%s"]' % qid).click()
    await pg.wait_for_function("!!document.querySelector('#quizOverlay.active')", timeout=10000)
    gm.say('correction of', qid)
    await play_card(pg, gm, qid)

LAST = {}
async def play_one(b, gi):
    rnd = random.Random(SEED * 1000 + gi); gm = Game(gi, rnd); LAST['gm'] = gm
    ctx = await b.new_context(viewport={'width': 1366, 'height': 1024}, locale='de-DE')
    await ctx.add_init_script(FAST)
    pg = await ctx.new_page(); gm.ctx = ctx
    pg.on('pageerror', lambda e: (errors.append(('pageerror', str(e))), print('pageerror', e)))
    await pg.goto(SAME_ORIGIN)
    meta = {'order': ['fuzz'], 'activeId': 'fuzz', 'seed': SEED_VERSION, 'sound': False, 'timer': gm.timer, 'jokers': gm.jokers, 'allAnswer': gm.mode == 'all', 'powerUps': gm.pu, 'finale': gm.finale}
    await pg.evaluate(SEED_DB, [gm.quiz, meta])
    await pg.goto(URL); await pg.wait_for_function('document.body.classList.contains("ready")', timeout=30000); await speed_up(ctx, pg)
    if gm.teams != 2: await pg.locator('.tc-btn[data-n="%d"]' % gm.teams).click()
    await pg.locator('.startbtn').click()
    await pg.wait_for_function('__cq.game.started && !document.querySelector("#board .startcard")', timeout=30000); await calm(pg, gm)
    g = await pg.evaluate(GAME)
    gm.tally_order = [tm['id'] for tm in g['teams']]; gm.tally = {tid: 0 for tid in gm.tally_order}
    if len(g['teams']) != gm.teams: gm.fail('team count from the start card', len(g['teams']))
    if gm.jokers and len(g['jokers']) != max(0, min(10, jsround(gm.n / 6))): gm.fail('number of jokers', len(g['jokers']), gm.n)
    print('game %d: %s, %d teams, %d questions, jokers %s, Endspurt %s, power-ups %s, countdown %s' % (gi, gm.mode, gm.teams, gm.n, gm.jokers, gm.finale, gm.pu, gm.timer))
    for turn in range(gm.n * 4):
        await calm(pg, gm)
        if await deal_with_overlays(pg, gm) == 'over': break
        g = await pg.evaluate(GAME)
        if all(k in g['played'] for k in gm.row) and not await card_open(pg):
            await pg.wait_for_function("document.getElementById('resultsOverlay').classList.contains('visible')", timeout=20000); break
        r = rnd.random()
        if r < 0.05: await reload(pg, gm, 'board'); continue
        if r < 0.08: await switch_language(pg, gm); continue
        if r < 0.12: await correction(pg, gm); await compare_scores(pg, gm, 'correction'); continue
        await give_power_up(pg, gm)
        await board_power_up(pg, gm)
        await calm(pg, gm)
        g = await pg.evaluate(GAME)
        open_ids = [k for k in gm.row if k not in g['played']]
        if not open_ids: continue
        # an open swap (after a reload): the team plays the swapped-in question, as on the screen
        qid = gm.swap['to'] if gm.swap and gm.swap['to'] in open_ids else rnd.choice(open_ids)
        await pg.locator('.tile[data-id="%s"]' % qid).click()
        try: await pg.wait_for_function("!!document.querySelector('#quizOverlay.active')", timeout=15000)
        except Exception: gm.fail('question did not open', qid); continue
        gm.say('open', qid, 'turn', g['turn'])
        if rnd.random() < 0.04: await reload(pg, gm, 'question open'); continue
        await play_card(pg, gm, qid)
        await calm(pg, gm)
        # an undo right after the tap brings the card back: finish it
        for _ in range(5):
            if not await card_open(pg): break
            await play_card(pg, gm, qid)
        await compare_scores(pg, gm, 'answer')
    # the end: ceremony with the same totals
    await calm(pg, gm, 60000)
    if not await pg.evaluate("document.getElementById('resultsOverlay').classList.contains('visible')"): gm.fail('ceremony at the end')
    else:
        await pg.wait_for_timeout(1500)
        names = {tm['name']: tm['id'] for tm in (await pg.evaluate(GAME))['teams']}
        pods = await pg.evaluate("[...document.querySelectorAll('#podium .pod')].map(p => [p.querySelector('.pod-name').textContent, p.querySelector('.pod-score').textContent]).concat([...document.querySelectorAll('#resultsRest li')].map(li => [li.querySelector('.rest-name').textContent, li.querySelector('b').textContent]))")
        shown = {names.get(n): int(s) for n, s in pods}
        if shown != gm.tally: gm.fail('ceremony shows the totals', shown, gm.tally)
    await compare_scores(pg, gm, 'the end')
    print('   %d answers, %d corrections, %d undos, %d reloads, %d language switches, power-ups used %s, totals %s' % (gm.answers, gm.corrections, gm.undos, gm.reloads, gm.langs, gm.used, list(gm.tally.values())))
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        for gi in range(GAMES):
            try: await play_one(b, gi)
            except Exception as ex:
                traceback.print_exc()
                if LAST.get('gm'): print('   last moves:\n     ' + '\n     '.join(LAST['gm'].log[-15:]))
                check(errors, 'game %d (seed %d) ran to the end' % (gi, SEED), False, repr(ex)[:300])
        await b.close()
    check(errors, '%d games played, every point recalculated' % GAMES, not errors)
    print('errors', errors)
asyncio.run(main())
