const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const metadata = {};
vm.runInNewContext(read('src/challenges.js') + ';globalThis.hashes = hashingChallenges; globalThis.audio = audioChallenges;', metadata);

test('all random hashing challenges have the expected digests', () => {
  const words = ['password', 'dragon', 'monkey', 'sunshine', 'football', 'computer', 'welcome', 'rainbow', 'butterfly', 'elephant'];
  assert.equal(metadata.hashes.length, words.length);
  words.forEach((word, i) => {
    assert.equal(metadata.hashes[i].md5, crypto.createHash('md5').update(word).digest('hex'));
    assert.equal(metadata.hashes[i].answer, crypto.createHash('sha256').update([...word].reverse().join('')).digest('hex'));
  });
});

test('each audio recording produces its exact shadow and has both sets of decoys', () => {
  const glyph = {
    a:['01110','10001','10001','11111','10001','10001','10001'], b:['11110','10001','10001','11110','10001','10001','11110'],
    c:['01111','10000','10000','10000','10000','10000','01111'], d:['11110','10001','10001','10001','10001','10001','11110'],
    e:['11111','10000','10000','11110','10000','10000','11111'], f:['11111','10000','10000','11110','10000','10000','10000'],
    g:['01110','10001','10000','10111','10001','10001','01110'], i:['11111','00100','00100','00100','00100','00100','11111'],
    k:['10001','10010','10100','11000','10100','10010','10001'], o:['01110','10001','10001','10001','10001','10001','01110'],
    p:['11110','10001','10001','11110','10000','10000','10000'], r:['11110','10001','10001','11110','10100','10010','10001'],
    s:['01111','10000','10000','01110','00001','00001','11110'], t:['11111','00100','00100','00100','00100','00100','00100'],
    u:['10001','10001','10001','10001','10001','10001','01110']
  };
  const puzzleContext = { Math, Uint8ClampedArray };
  vm.runInNewContext(read('src/shadow-puzzle.js') + ';globalThis.Puzzle = ShadowPuzzle;', puzzleContext);
  assert.equal(metadata.audio.length, 10);
  for (const pair of metadata.audio) {
    const wav = fs.readFileSync(path.join(root, 'audio', `${pair.spoken}-${pair.shadow}.wav`));
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    const rate = wav.readUInt32LE(24), samples = new Float32Array((wav.length - 44) / 2);
    for (let i = 0; i < samples.length; i++) samples[i] = wav.readInt16LE(44 + i * 2) / 32768;
    let result;
    const self = { postMessage: value => { result = value; } };
    vm.runInNewContext(read('src/spectrum-worker.js'), { self, Float32Array, Float64Array, Uint8ClampedArray, Math });
    self.onmessage({ data: { samples: samples.buffer, sampleRate: rate } });
    const puzzle = new puzzleContext.Puzzle({}, {}, result);
    const cells = new Set(puzzle.blocks.filter(block => block.frequency >= 500 && block.frequency <= 1900).map(block => `${block.x},${block.y}`));
    for (let x = 0; x < 31; x++) for (let y = 0; y < 7; y++) {
      const character = Math.floor((x - 1) / 6), within = (x - 1) % 6;
      const expected = x > 0 && character < pair.shadow.length && within < 5 && glyph[pair.shadow[character]][y][within] === '1';
      assert.equal(cells.has(`${x - 15},${y - 3}`), expected, `${pair.spoken}-${pair.shadow}: ${x},${y}`);
    }
    const extra = (min, max) => puzzle.blocks.filter(block => block.frequency >= min && block.frequency <= max && !cells.has(`${block.x},${block.y}`)).length;
    assert.ok(extra(0, 400) > 0, `${pair.spoken}: missing low-frequency decoys`);
    assert.ok(extra(2000, 2200) > 0, `${pair.spoken}: missing high-frequency decoys`);
  }
});

test('Python uses a module worker and bundled Pyodide', () => {
  assert.match(read('src/app.js'), /new Worker\('src\/python-worker\.js',\s*\{\s*type:\s*'module'\s*\}\)/);
  assert.match(read('src/python-worker.js'), /import\(indexURL \+ 'pyodide\.mjs'\)/);
  assert.ok(fs.existsSync(path.join(root, 'vendor/pyodide/pyodide.mjs')));
});

test('bundled Pyodide accepts a correct solution and rejects an incorrect one', { timeout: 60000 }, async () => {
  const { loadPyodide } = await import(pathToFileURL(path.join(root, 'vendor/pyodide/pyodide.mjs')).href);
  const py = await loadPyodide({ indexURL: path.join(root, 'vendor/pyodide') });
  py.setStdout({ batched() {} });
  py.setStderr({ batched() {} });
  const match = read('src/python-worker.js').match(/const checks = String\.raw`([\s\S]*?)`;/);
  assert.ok(match, 'Python checker not found');
  py.globals.set('_test_size', 150);
  py.globals.set('_test_seed', 12345);
  py.globals.set('_student_source', 'def get_sus_addresses(logs):\n    counts = {}\n    for line in logs.splitlines():\n        timestamp, address, status = line.split()\n        if status == "fail":\n            counts[address] = counts.get(address, 0) + 1\n    return [address for address, count in counts.items() if count >= 3]\n');
  assert.equal(await py.runPythonAsync(match[1]), true);
  py.globals.set('_student_source', 'def get_sus_addresses(logs):\n    return []\n');
  assert.equal(await py.runPythonAsync(match[1]), false);
});

test('local server serves the workshop and WASM with correct content types', { timeout: 30000 }, async () => {
  const listener = net.createServer();
  await new Promise((resolve, reject) => listener.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const server = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, HOST: '127.0.0.1', PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Server did not start')), 10000);
      server.once('error', error => { clearTimeout(timer); reject(error); });
      server.once('exit', code => { clearTimeout(timer); reject(new Error(`Server exited: ${code}`)); });
      server.stdout.once('data', () => { clearTimeout(timer); resolve(); });
    });
    for (const [file, type] of [['/', 'text/html'], ['/src/app.js', 'text/javascript'], ['/src/python-worker.js', 'text/javascript'], ['/vendor/pyodide/pyodide.mjs', 'text/javascript'], ['/vendor/pyodide/pyodide.asm.wasm', 'application/wasm'], ['/vendor/pyodide/python_stdlib.zip', 'application/zip'], ['/assets/favicon.svg', 'image/svg+xml'], ['/audio/byte-soup.wav', 'audio/wav']]) {
      const response = await fetch(`http://127.0.0.1:${port}${file}`, { method: 'HEAD' });
      assert.equal(response.status, 200, file);
      assert.ok(response.headers.get('content-type').startsWith(type), file);
    }
    const range = await fetch(`http://127.0.0.1:${port}/audio/byte-soup.wav`, { headers: { Range: 'bytes=0-43' } });
    assert.equal(range.status, 206);
    assert.equal((await range.arrayBuffer()).byteLength, 44);
  } finally { server.kill(); }
});
