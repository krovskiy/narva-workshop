let runtime;
const checks = String.raw`
import random
import traceback

def run_checks():
    namespace = {'__name__': 'solution'}
    try:
        exec(compile(_student_source, 'solution.py', 'exec'), namespace)
        solution = namespace.get('get_sus_addresses')
        if not callable(solution):
            print('Define get_sus_addresses(logs) before running the checks.')
            return False

        def verify(name, logs, expected):
            try:
                result = solution(logs)
            except Exception:
                print(f'{name}: ERROR')
                traceback.print_exc()
                return False
            if not isinstance(result, list) or not all(isinstance(item, str) for item in result):
                print(f'{name}: return a list of IP address strings.')
                return False
            if len(result) != len(set(result)) or set(result) != set(expected):
                print(f'{name}: not quite. Expected {sorted(expected)}, got {result}.')
                return False
            print(f'{name}: passed')
            return True

        cases = [
            ('Empty log', '', []),
            ('Successes and two failures', '100 192.0.2.9 fail\n101 192.0.2.9 success\n102 192.0.2.9 fail', []),
            ('Three failures', '100 192.0.2.1 fail\n101 192.0.2.1 fail\n102 192.0.2.1 fail', ['192.0.2.1']),
            ('Multiple addresses and IPv6', '10 2001:db8::1 fail\n11 192.0.2.1 success\n12 2001:db8::1 fail\n13 192.0.2.1 fail\n14 192.0.2.1 fail\n15 2001:db8::1 fail\n16 192.0.2.1 fail\n17 192.0.2.1 fail', ['192.0.2.1', '2001:db8::1']),
        ]
        passed = True
        for name, logs, expected in cases:
            passed = verify(name, logs, expected) and passed

        rng = random.Random(_test_seed)
        addresses = ['192.0.2.1', '192.0.2.42', '198.51.100.7', '203.0.113.8', '2001:db8::1', '2001:db8::2']
        counts = {address: 0 for address in addresses}
        lines = []
        for index in range(_test_size):
            address = rng.choice(addresses)
            status = rng.choice(['fail', 'success'])
            lines.append(f'{1700000000 + index} {address} {status}')
            if status == 'fail':
                counts[address] += 1
        logs = '\n'.join(lines)
        expected = [address for address, count in counts.items() if count >= 3]
        print(f'\nGenerated log: {len(lines)} lines')
        for line in lines[:8]:
            print(line)
        if len(lines) > 8:
            print('...')
        passed = verify('Generated log', logs, expected) and passed
        print('\n' + ('All checks passed!' if passed else 'Some checks failed. Update your function and try again.'))
        return passed
    except Exception:
        traceback.print_exc()
        return False

run_checks()
`;
self.onmessage = async ({ data }) => {
  try {
    if (!runtime) {
      self.postMessage({ type: 'status', text: 'Loading Python from the workshop server…' });
      const indexURL = new URL('../vendor/pyodide/', self.location.href).href;
      const { loadPyodide } = await import(indexURL + 'pyodide.mjs');
      runtime = await loadPyodide({ indexURL });
    }
    runtime.setStdout({ batched: text => self.postMessage({ type: 'output', text }) });
    runtime.setStderr({ batched: text => self.postMessage({ type: 'output', text }) });
    runtime.globals.set('_student_source', data.code);
    runtime.globals.set('_test_size', data.size);
    runtime.globals.set('_test_seed', data.seed);
    self.postMessage({ type: 'status', text: 'Running checks…' });
    const passed = await runtime.runPythonAsync(checks);
    self.postMessage({ type: 'done', passed: passed === true });
  } catch (error) { self.postMessage({ type: runtime ? 'error' : 'loadError', text: String(error) }); }
};
