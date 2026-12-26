"""Runs the browser tests against a local server for the repository root.
   python3 tests/run.py                 all tests (several at a time, the slowest first)
   python3 tests/run.py ai_quiz scoring only these, with pictures in shots/
   python3 tests/run.py --shard 2/4     one of four equally long shares of all tests (GitHub runs each on its own machine)
   python3 tests/run.py --retry         failed tests once more, one at a time (safety net for the GitHub check)
   KQ_JOBS=4 python3 tests/run.py       how many browsers at once (default: 2 per CPU core)
   KQ_SPEED=1 python3 tests/run.py      the app's clock in real time (default: faster, see _common.py)
   KQ_SHOTS=1 python3 tests/run.py      pictures also when all tests run
Build first (python3 tools/build.py). Each test prints its checks ('ok ...' / 'FAIL ...') and ends with
'errors []' when every check held and the page threw nothing. The summary gives each test's time.
D6 (Etappe 4, Dec 2026): the tests wait for states (`__cq.idle()`, see _common.py) instead of fixed times, so a busy machine
makes them slower, not red."""
import os, pathlib, socket, subprocess, sys, tempfile, time, urllib.request
root = pathlib.Path(__file__).resolve().parent.parent
args = sys.argv[1:]
retry = '--retry' in args
if retry: args.remove('--retry')
shard = None
if '--shard' in args:
    i = args.index('--shard'); shard = tuple(int(x) for x in args[i + 1].split('/')); del args[i:i + 2]
    if not 1 <= shard[0] <= shard[1]: sys.exit('--shard 1/4 … 4/4')
# Long tests that consist of independent games or devices run in parts next to each other (KQ_PART=1/2 …; same games, same checks).
PARTS = {'fuzz_games': 2, 'old_devices': 3}
# Seconds per test or part in a full run (measured 26.12.2026): the slowest start first, so the run ends when the slowest is done, and the
# shares for --shard come out equally long. Others count 10. Only order and shares depend on it: nothing breaks when it is old.
COST = {'fuzz_games:1/2': 58, 'fuzz_games:2/2': 33, 'powerups': 33, 'live_ceremony': 30, 'scoring': 29, 'fx_editor': 27, 'pass': 27,
        'print': 27, 'all_answer': 26, 'game_flow': 25, 'lesson_start': 22, 'powerups_show': 22, 'storage': 21, 'finale_radar': 15,
        'offline': 14, 'quizzes_languages': 14, 'game_language': 13, 'light_only': 12, 'ai_quiz': 11, 'formulas': 10, 'sound': 10,
        'explanation': 9, 'joker_scoring': 9, 'menu': 9, 'tall_board': 9, 'tidy': 7, 'empty_fields': 6, 'joker_distribution': 6,
        'undo': 6, 'category_labels': 5, 'fixtures': 5, 'old_devices': 17}
SLOW = 90   # seconds for one share on GitHub; 27 to 66 s in Dec 2026. Above it the run gets a warning.
cost = lambda name: COST.get(name, COST.get(name.split(':')[0], 10))
def parts(name): n = PARTS.get(name, 1); return [name] if n == 1 else ['%s:%d/%d' % (name, k + 1, n) for k in range(n)]
names = [x for n in (args or sorted(p.stem[5:] for p in (root / 'tests').glob('test_*.py'))) for x in parts(n)]
if shard:   # greedy: the longest test to the share with the least work so far
    shares = [[] for _ in range(shard[1])]
    for n in sorted(names, key=lambda n: (-cost(n), n)): min(shares, key=lambda s: sum(map(cost, s))).append(n)
    names = sorted(shares[shard[0] - 1])
jobs = int(os.environ.get('KQ_JOBS') or max(2, min(24, 2 * (os.cpu_count() or 2))))
env = dict(os.environ)
if not args: env.setdefault('KQ_SHOTS', '0')
# A free port of its own, so two runs (or a server left over from something else) never get into each other's way.
with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
env['KQ_URL'] = 'http://localhost:%d/index.html' % port
server = subprocess.Popen([sys.executable, '-m', 'http.server', str(port)], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def wait_for_server():
    for _ in range(100):
        try: urllib.request.urlopen(env['KQ_URL'], timeout=5).close(); return
        except OSError: time.sleep(0.05)
    sys.exit('the local server did not start')

def warn(text):
    """A warning on the GitHub run (the count shows in the command of CLAUDE.md); the run stays green, so chance holds up no release."""
    print(('::warning::' if os.environ.get('GITHUB_ACTIONS') else 'WARNING: ') + text)

def run_all(todo, n):
    """Runs the tests with at most n at a time; returns {name: (returncode, output, seconds)}."""
    todo = sorted(todo, key=lambda x: -cost(x))
    running, done = [], {}
    while todo or running:
        while todo and len(running) < n:
            name = todo.pop(0); out = tempfile.TemporaryFile(mode='w+'); test, _, part = name.partition(':')
            p = subprocess.Popen([sys.executable, str(root / 'tests' / ('test_' + test + '.py'))], cwd=root / 'tests', stdout=out, stderr=subprocess.STDOUT, text=True, env=dict(env, KQ_PART=part))
            running.append((name, p, out, time.time()))
        time.sleep(0.05)
        for r in running[:]:
            name, p, out, t0 = r
            if p.poll() is None and time.time() - t0 < 400: continue
            if p.poll() is None: p.kill(); p.wait()
            out.seek(0); done[name] = (p.returncode, out.read(), time.time() - t0); out.close(); running.remove(r)
    return done

def report(done, order):
    failed = []
    for n in order:
        code, out, secs = done[n]
        lines = [l for l in out.splitlines() if 'agent-proxy' not in l]
        checks = [l for l in lines if l.startswith(('ok ', 'FAIL '))]
        fails = [l for l in checks if l.startswith('FAIL')]
        ok = code == 0 and not fails and any(l.strip() == 'errors []' for l in lines)   # fails: idle() reports brakes without an error list
        if not ok: failed.append(n)
        print(('PASS ' if ok else 'FAIL ') + n + '  (%d checks, %d failed, %.0f s)' % (len(checks), len(fails), secs))
        where = [l + '  ' + lines[i + 1].strip() for i, l in enumerate(lines[:-1]) if 'tests/test_' in l and ', line ' in l]   # where a test stopped
        shown = fails + where + [l for l in lines[-25:] if l not in fails]
        print('\n'.join('   ' + l for l in shown)); print()
    return failed

try:
    t0 = time.time(); wait_for_server()
    failed = report(run_all(names, jobs), names)
    if failed and retry:
        print('retrying alone: ' + ', '.join(failed) + '\n')
        flaky = failed
        failed = [f for n in flaky for f in report(run_all([n], 1), [n])]
        passed = [n for n in flaky if n not in failed]
        if passed: warn('Wackler, erst im zweiten Anlauf grün: ' + ', '.join(passed))
    if shard and time.time() - t0 > SLOW: warn('Teil %d/%d brauchte %.0f s (Grenze %d s): Tests sind langsamer geworden' % (*shard, time.time() - t0, SLOW))
    print(('all passed' if not failed else 'failed: ' + ', '.join(failed)) + '  (%d tests, %.0f s, %d at a time)' % (len(names), time.time() - t0, jobs))
    sys.exit(1 if failed else 0)
finally:
    server.terminate()
