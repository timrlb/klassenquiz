"""Runs the browser tests against a local server for the repository root.
   python3 tests/run.py                 all tests (in parallel)
   python3 tests/run.py ai_quiz scoring only these
Build first (python3 tools/build.py). Each test prints its checks and ends with 'errors []' when the page threw nothing."""
import pathlib, subprocess, sys, time
root = pathlib.Path(__file__).resolve().parent.parent
names = sys.argv[1:] or sorted(p.stem[5:] for p in (root / 'tests').glob('test_*.py'))
server = subprocess.Popen([sys.executable, '-m', 'http.server', '8765'], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try:
    procs = {n: subprocess.Popen([sys.executable, str(root / 'tests' / ('test_' + n + '.py'))], cwd=root / 'tests', stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for n in names}
    failed = []
    for n, p in procs.items():
        out, _ = p.communicate(timeout=400)
        lines = [l for l in out.splitlines() if 'agent-proxy' not in l]
        ok = p.returncode == 0 and any(l.strip() == 'errors []' for l in lines)
        if not ok: failed.append(n)
        print(('PASS ' if ok else 'FAIL ') + n); print('\n'.join('   ' + l for l in lines[-25:])); print()
    print('all passed' if not failed else 'failed: ' + ', '.join(failed))
    sys.exit(1 if failed else 0)
finally:
    server.terminate()
