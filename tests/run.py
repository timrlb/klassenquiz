"""Runs the browser tests against a local server for the repository root.
   python3 tests/run.py                 all tests (several at a time, the slowest first)
   python3 tests/run.py ai_quiz scoring only these
   python3 tests/run.py --retry         failed tests once more, one at a time (safety net for the GitHub check)
   KQ_JOBS=4 python3 tests/run.py       how many browsers at once (default: 4 per CPU core, at least 4, at most 24)
Build first (python3 tools/build.py). Each test prints its checks ('ok ...' / 'FAIL ...') and ends with
'errors []' when every check held and the page threw nothing. The summary gives each test's time.
D6 (Etappe 4, Dec 2026): the tests mostly wait for the app (animations) and need little CPU, so many run at once. They wait
for states (`__cq.idle()`, see _common.py) instead of fixed times, so a busy machine makes them slower, not red."""
import os, pathlib, subprocess, sys, tempfile, time
root = pathlib.Path(__file__).resolve().parent.parent
args = [a for a in sys.argv[1:] if a != '--retry']
retry = '--retry' in sys.argv
names = args or sorted(p.stem[5:] for p in (root / 'tests').glob('test_*.py'))
# The slowest first, so the run ends when the slowest is done (seconds measured Dec 2026, others count as short).
SLOW = {'powerups': 60, 'powerups_show': 45, 'joker_scoring': 40, 'game_flow': 40, 'quizzes_languages': 35, 'storage': 35, 'print': 30, 'ai_quiz': 30,
        'offline': 30, 'fx_editor': 30, 'lesson_start': 40, 'undo': 25, 'formulas': 25, 'all_answer': 20, 'sound': 20,
        'fuzz_games': 160, 'old_devices': 40}
jobs = int(os.environ.get('KQ_JOBS') or max(4, min(24, 4 * (os.cpu_count() or 2))))
server = subprocess.Popen([sys.executable, '-m', 'http.server', '8765'], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)

def run_all(todo, n):
    """Runs the tests with at most n at a time; returns {name: (returncode, output, seconds)}."""
    todo = sorted(todo, key=lambda x: -SLOW.get(x, 0))
    running, done = [], {}
    while todo or running:
        while todo and len(running) < n:
            name = todo.pop(0); out = tempfile.TemporaryFile(mode='w+')
            p = subprocess.Popen([sys.executable, str(root / 'tests' / ('test_' + name + '.py'))], cwd=root / 'tests', stdout=out, stderr=subprocess.STDOUT, text=True)
            running.append((name, p, out, time.time()))
        time.sleep(0.2)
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
        ok = code == 0 and any(l.strip() == 'errors []' for l in lines)
        if not ok: failed.append(n)
        checks = [l for l in lines if l.startswith(('ok ', 'FAIL '))]
        fails = [l for l in checks if l.startswith('FAIL')]
        print(('PASS ' if ok else 'FAIL ') + n + '  (%d checks, %d failed, %.0f s)' % (len(checks), len(fails), secs))
        shown = fails + [l for l in lines[-25:] if l not in fails]
        print('\n'.join('   ' + l for l in shown)); print()
    return failed

try:
    t0 = time.time()
    failed = report(run_all(names, jobs), names)
    if failed and retry:
        print('retrying alone: ' + ', '.join(failed) + '\n')
        flaky = failed
        failed = [f for n in flaky for f in report(run_all([n], 1), [n])]
        if not failed: print('passed on retry: ' + ', '.join(flaky))
    print(('all passed' if not failed else 'failed: ' + ', '.join(failed)) + '  (%d tests, %.0f s, %d at a time)' % (len(names), time.time() - t0, jobs))
    sys.exit(1 if failed else 0)
finally:
    server.terminate()
