let chosenChallenges, reusedChallenges = false;
try {
  const saved = JSON.parse(localStorage.getItem('narva-workshop-challenges-v1') || 'null');
  if (saved && Number.isInteger(saved.hash) && saved.hash >= 0 && saved.hash < hashingChallenges.length && Number.isInteger(saved.audio) && saved.audio >= 0 && saved.audio < audioChallenges.length) {
    chosenChallenges = saved;
    reusedChallenges = true;
  }
} catch (_) {}
if (!chosenChallenges) {
  chosenChallenges = { hash: randomInteger(0, hashingChallenges.length - 1), audio: randomInteger(0, audioChallenges.length - 1) };
  try { localStorage.setItem('narva-workshop-challenges-v1', JSON.stringify(chosenChallenges)); } catch (_) {}
}
const selectedHash = hashingChallenges[chosenChallenges.hash], selectedAudio = audioChallenges[chosenChallenges.audio];
const selectedAudioPath = `audio/${selectedAudio.spoken}-${selectedAudio.shadow}.wav`;
document.getElementById('hash-value').textContent = selectedHash.md5;
const taskNames = { hash: 'Hashing', spectrum: 'Audio', python: 'Python' };
let completed = {};
try {
  const saved = localStorage.getItem('narva-workshop-progress-v6');
  if (saved && reusedChallenges) completed = JSON.parse(saved) || {};
  else {
    const previous = JSON.parse(saved || localStorage.getItem('narva-workshop-progress-v5') || '{}') || {};
    completed = { python: previous.python === true };
  }
} catch (_) { completed = {}; }
function saveProgress() { try { localStorage.setItem('narva-workshop-progress-v6', JSON.stringify(completed)); } catch (_) {} }
function closeBadge() {
  const badge = document.getElementById('badge-reward');
  if (badge.open) badge.close();
}
function checkForm(name, expected, normalize = value => value.trim().toLowerCase()) {
  document.getElementById(`${name}-form`).addEventListener('submit', event => {
    event.preventDefault();
    const answer = document.getElementById(`${name}-answer`).value;
    const result = document.getElementById(`${name}-result`);
    const correct = normalize(answer) === expected;
    result.classList.toggle('complete', correct);
    result.textContent = correct ? 'Task complete' : 'Not quite. Try again.';
    completed[name] = correct;
    saveProgress();
    closeBadge();
    document.getElementById('progress-result').textContent = '';
  });
  if (completed[name] === true) {
    const result = document.getElementById(`${name}-result`);
    result.classList.add('complete');
    result.textContent = 'Task complete';
  }
}
checkForm('hash', selectedHash.answer);
checkForm('spectrum', `flag{"${selectedAudio.spoken}${selectedAudio.shadow}"}`, value => value.trim().toLowerCase());
if (completed.python === true) {
  document.getElementById('python-result').classList.add('complete');
  document.getElementById('python-result').textContent = 'Task complete';
}
document.getElementById('verify-progress').addEventListener('click', () => {
  const missing = Object.keys(taskNames).filter(name => completed[name] !== true);
  const result = document.getElementById('progress-result');
  result.classList.toggle('complete', missing.length === 0);
  result.textContent = missing.length ? `Still to complete: ${missing.map(name => taskNames[name]).join(', ')}.` : 'All three tasks complete.';
  if (missing.length === 0) {
    const badge = document.getElementById('badge-reward');
    if (!badge.open) badge.showModal();
  } else closeBadge();
});

const editor = document.getElementById('code');
const highlight = document.getElementById('highlight');
const pythonTokens = /("""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*(?:"|$)|'(?:\\.|[^'\\\n])*(?:'|$)|#[^\n]*|\b(?:False|None|True|and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield|match|case)\b|\b(?:print|len|range|int|str|dict|list|set|tuple|max|min|sum|sorted|enumerate|zip|open|input|float|bool)\b|\b\d+(?:\.\d+)?\b)/g;
function escapeHtml(text) { return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function renderHighlight() {
  const text = editor.value;
  let html = '', last = 0;
  for (const match of text.matchAll(pythonTokens)) {
    const token = match[0];
    const kind = token[0] === '#' ? 'comment' : token[0] === '"' || token[0] === "'" ? 'string' : /^\d/.test(token) ? 'number' : /^(print|len|range|int|str|dict|list|set|tuple|max|min|sum|sorted|enumerate|zip|open|input|float|bool)$/.test(token) ? 'builtin' : 'keyword';
    html += escapeHtml(text.slice(last, match.index)) + `<span class="py-${kind}">${escapeHtml(token)}</span>`;
    last = match.index + token.length;
  }
  highlight.innerHTML = html + escapeHtml(text.slice(last)) + '\n';
  highlight.scrollTop = editor.scrollTop;
  highlight.scrollLeft = editor.scrollLeft;
}
editor.addEventListener('input', renderHighlight);
editor.addEventListener('scroll', () => { highlight.scrollTop = editor.scrollTop; highlight.scrollLeft = editor.scrollLeft; });
editor.addEventListener('keydown', event => {
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  if (event.key === 'Enter') {
    const currentLine = editor.value.slice(0, editor.selectionStart).split('\n').pop();
    const indentation = currentLine.match(/^ */)[0] + (currentLine.trimEnd().endsWith(':') ? '    ' : '');
    event.preventDefault();
    editor.setRangeText('\n' + indentation, editor.selectionStart, editor.selectionEnd, 'end');
    renderHighlight();
    return;
  }
  if (event.key !== 'Tab') return;
  event.preventDefault();
  const start = editor.selectionStart;
  editor.setRangeText('    ', start, editor.selectionEnd, 'end');
  renderHighlight();
});
document.getElementById('indent').addEventListener('click', () => {
  editor.setRangeText('    ', editor.selectionStart, editor.selectionEnd, 'end');
  renderHighlight();
  editor.focus();
});
renderHighlight();

async function decodeRecording(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Could not load the recording.');
  const bytes = await response.arrayBuffer(), view = new DataView(bytes);
  const tag = offset => String.fromCharCode(...new Uint8Array(bytes, offset, 4));
  if (bytes.byteLength < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('Invalid WAV file.');
  let format, dataOffset, dataLength;
  for (let offset = 12; offset + 8 <= bytes.byteLength;) {
    const id = tag(offset), length = view.getUint32(offset + 4, true), start = offset + 8;
    if (start + length > bytes.byteLength) throw new Error('Incomplete WAV file.');
    if (id === 'fmt ' && length >= 16) format = { encoding: view.getUint16(start, true), channels: view.getUint16(start + 2, true), sampleRate: view.getUint32(start + 4, true), bits: view.getUint16(start + 14, true) };
    if (id === 'data') { dataOffset = start; dataLength = length; }
    offset = start + length + (length % 2);
  }
  if (!format || format.encoding !== 1 || format.channels !== 1 || format.bits !== 16 || dataOffset === undefined) throw new Error('Unsupported WAV format.');
  const samples = new Float32Array(Math.floor(dataLength / 2));
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(dataOffset + i * 2, true) / 32768;
  return { samples, sampleRate: format.sampleRate };
}

const low = document.getElementById('freq-low'), high = document.getElementById('freq-high');
const spectrumStatus = document.getElementById('spectrum-status');
const spectrumAudio = document.getElementById('spectrum-audio');
spectrumAudio.src = selectedAudioPath;
const horizontal = document.getElementById('rotate-horizontal'), vertical = document.getElementById('rotate-vertical');
const objectCanvas = document.getElementById('puzzle-object');
const playbackSpeed = document.getElementById('playback-speed');
if (window.Plyr) new Plyr(spectrumAudio, { controls: ['play', 'progress', 'current-time', 'mute', 'volume'], loop: { active: true } });
let puzzle, audioContext, lowCut, highCut;
function updatePlaybackSpeed() {
  const speed = Number(playbackSpeed.value);
  spectrumAudio.defaultPlaybackRate = speed;
  spectrumAudio.playbackRate = speed;
  document.getElementById('speed-value').textContent = speed.toFixed(2);
}
spectrumAudio.preservesPitch = false;
if ('webkitPreservesPitch' in spectrumAudio) spectrumAudio.webkitPreservesPitch = false;
playbackSpeed.addEventListener('input', updatePlaybackSpeed);
spectrumAudio.addEventListener('loadedmetadata', updatePlaybackSpeed);
updatePlaybackSpeed();
function updateAudioFilter() {
  if (!audioContext || !lowCut || !highCut) return;
  const now = audioContext.currentTime;
  lowCut.frequency.setTargetAtTime(Math.max(20, Number(low.value)), now, .025);
  highCut.frequency.setTargetAtTime(Math.max(20, Number(high.value)), now, .025);
}
function startAudioFilter() {
  try {
    if (!audioContext) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error('Audio filtering is not supported in this browser.');
      audioContext = new AudioContextClass();
      const source = audioContext.createMediaElementSource(spectrumAudio);
      lowCut = audioContext.createBiquadFilter(); lowCut.type = 'highpass'; lowCut.Q.value = .707;
      highCut = audioContext.createBiquadFilter(); highCut.type = 'lowpass'; highCut.Q.value = .707;
      source.connect(lowCut); lowCut.connect(highCut); highCut.connect(audioContext.destination);
      updateAudioFilter();
    }
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => { spectrumStatus.textContent = 'Tap play again to enable audio filtering.'; });
  } catch (error) { spectrumStatus.textContent = 'Audio filtering unavailable: ' + error.message; }
}
function drawSpectrum() {
  const minimum = Number(low.value), maximum = Number(high.value);
  document.getElementById('low-value').textContent = minimum;
  document.getElementById('high-value').textContent = maximum;
  if (!puzzle) return;
  if (maximum <= minimum + 100) {
    spectrumStatus.textContent = 'Choose a highest frequency at least 150 Hz above the lowest.';
    return;
  }
  puzzle.draw((Number(horizontal.value) - 37) * Math.PI / 180, (Number(vertical.value) + 18) * Math.PI / 180, minimum, maximum);
  spectrumStatus.textContent = 'Rotate and filter the shadow to reveal the word.';
}
for (const slider of [low, high]) slider.addEventListener('input', () => {
  if (Number(high.value) - Number(low.value) < 150) {
    if (slider === low) high.value = Number(low.value) + 150;
    else low.value = Number(high.value) - 150;
  }
  updateAudioFilter(); drawSpectrum();
});
for (const slider of [horizontal, vertical]) slider.addEventListener('input', drawSpectrum);
function randomInteger(minimum, maximum) {
  const range = maximum - minimum + 1, limit = Math.floor(0x100000000 / range) * range;
  const random = new Uint32Array(1);
  do { window.crypto.getRandomValues(random); } while (random[0] >= limit);
  return minimum + random[0] % range;
}
function shufflePuzzle() {
  try {
    let yaw, pitch;
    do { yaw = randomInteger(-180, 180); pitch = randomInteger(-90, 90); }
    while (Math.abs(yaw - 37) < 35 && Math.abs(pitch + 18) < 35);
    horizontal.value = yaw; vertical.value = pitch;
    // Both sets of distracting frequencies are present in every new puzzle.
    low.value = randomInteger(0, 7) * 50;
    high.value = randomInteger(41, 100) * 50;
    updateAudioFilter(); drawSpectrum();
  } catch (_) {
    spectrumStatus.textContent = 'Secure randomization is unavailable in this browser.';
  }
}
document.getElementById('shuffle-puzzle').addEventListener('click', shufflePuzzle);
shufflePuzzle();
let drag;
objectCanvas.addEventListener('pointerdown', event => {
  if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
  drag = { x: event.clientX, y: event.clientY, horizontal: Number(horizontal.value), vertical: Number(vertical.value) };
  objectCanvas.setPointerCapture(event.pointerId);
});
objectCanvas.addEventListener('pointermove', event => {
  if (!drag) return;
  const bounds = objectCanvas.getBoundingClientRect();
  horizontal.value = Math.max(-180, Math.min(180, drag.horizontal + (event.clientX - drag.x) * 240 / bounds.width));
  vertical.value = Math.max(-90, Math.min(90, drag.vertical + (event.clientY - drag.y) * 120 / bounds.height));
  drawSpectrum();
});
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) objectCanvas.addEventListener(event, () => { drag = null; });
objectCanvas.addEventListener('keydown', event => {
  const amount = event.shiftKey ? 1 : 4;
  if (event.key === 'ArrowLeft') horizontal.value = Number(horizontal.value) - amount;
  else if (event.key === 'ArrowRight') horizontal.value = Number(horizontal.value) + amount;
  else if (event.key === 'ArrowUp') vertical.value = Number(vertical.value) - amount;
  else if (event.key === 'ArrowDown') vertical.value = Number(vertical.value) + amount;
  else return;
  event.preventDefault();
  drawSpectrum();
});
spectrumAudio.addEventListener('play', startAudioFilter);
decodeRecording(selectedAudioPath).then(buffer => {
  const analyzer = new Worker('src/spectrum-worker.js');
  analyzer.onmessage = ({ data }) => {
    analyzer.terminate();
    if (data.error) { spectrumStatus.textContent = 'Could not analyse the recording: ' + data.error; return; }
    puzzle = new ShadowPuzzle(objectCanvas, objectCanvas, data);
    if (!puzzle.blocks.length) { spectrumStatus.textContent = 'No signal found in the recording.'; return; }
    drawSpectrum();
  };
  analyzer.onerror = () => { analyzer.terminate(); spectrumStatus.textContent = 'Could not start audio analysis. Reload the page and try again.'; };
  const signal = buffer.samples;
  analyzer.postMessage({ samples: signal.buffer, sampleRate: buffer.sampleRate }, [signal.buffer]);
}).catch(error => { spectrumStatus.textContent = 'Could not load the recording: ' + error.message; });

const run = document.getElementById('run');
const stop = document.getElementById('stop');
const status = document.getElementById('python-status');
const output = document.getElementById('python-output');
let worker;
function resetWorker() { if (worker) worker.terminate(); worker = undefined; }
function setBusy(busy) {
  run.disabled = busy;
  stop.disabled = !busy;
  editor.readOnly = busy;
  document.getElementById('log-size').disabled = busy;
  document.getElementById('indent').disabled = busy;
}
run.addEventListener('click', () => {
  const sizeInput = document.getElementById('log-size');
  if (!sizeInput.reportValidity()) return;
  output.textContent = '';
  const result = document.getElementById('python-result');
  result.textContent = '';
  result.classList.remove('complete');
  completed.python = false;
  saveProgress();
  closeBadge();
  document.getElementById('progress-result').textContent = '';
  setBusy(true);
  status.textContent = 'Starting Python…';
  try {
    if (!worker) {
      worker = new Worker('src/python-worker.js', { type: 'module' });
      worker.onmessage = ({ data }) => {
        if (data.type === 'status') status.textContent = data.text;
        if (data.type === 'output') output.textContent += data.text + '\n';
        if (data.type === 'done') {
          completed.python = data.passed === true;
          saveProgress();
          result.classList.toggle('complete', completed.python);
          result.textContent = completed.python ? 'Task complete' : 'Checks did not pass yet.';
          status.textContent = completed.python ? 'All checks passed.' : 'Checks finished.';
          setBusy(false);
        }
        if (data.type === 'error') { output.textContent += data.text; status.textContent = 'Run failed.'; setBusy(false); }
        if (data.type === 'loadError') { output.textContent = data.text; status.textContent = 'Could not load Python. Restart the workshop server and reload the page.'; resetWorker(); setBusy(false); }
      };
      worker.onerror = () => { status.textContent = 'Could not load Python. Check your internet connection and serve the site over HTTP.'; resetWorker(); setBusy(false); };
    }
    const seed = new Uint32Array(1);
    window.crypto.getRandomValues(seed);
    worker.postMessage({ code: editor.value, size: sizeInput.valueAsNumber, seed: seed[0] });
  } catch (error) { status.textContent = `Could not start Python: ${error.message}`; resetWorker(); setBusy(false); }
});
stop.addEventListener('click', () => { resetWorker(); setBusy(false); status.textContent = 'Stopped. The Python environment was reset.'; });
