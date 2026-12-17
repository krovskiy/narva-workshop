self.onmessage = ({ data }) => {
  try {
    const samples = new Float32Array(data.samples), rate = data.sampleRate;
    const size = 2048, width = 300, rows = Math.floor(5000 * size / rate) + 1;
    const pixels = new Uint8ClampedArray(width * rows * 4);
    const real = new Float64Array(size), imaginary = new Float64Array(size);
    const window = Float64Array.from({ length: size }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / (size - 1)));
    for (let x = 0; x < width; x++) {
      const start = Math.round((x + .5) * samples.length / width - size / 2);
      for (let i = 0; i < size; i++) { const index = start + i; real[i] = index >= 0 && index < samples.length ? samples[index] * window[i] : 0; imaginary[i] = 0; }
      for (let i = 1, j = 0; i < size; i++) {
        let bit = size >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) { [real[i], real[j]] = [real[j], real[i]]; }
      }
      for (let length = 2; length <= size; length *= 2) {
        const angle = -2 * Math.PI / length, stepR = Math.cos(angle), stepI = Math.sin(angle);
        for (let start = 0; start < size; start += length) {
          let wr = 1, wi = 0;
          for (let j = 0; j < length / 2; j++) {
            const even = start + j, odd = even + length / 2;
            const tr = wr * real[odd] - wi * imaginary[odd], ti = wr * imaginary[odd] + wi * real[odd];
            real[odd] = real[even] - tr; imaginary[odd] = imaginary[even] - ti;
            real[even] += tr; imaginary[even] += ti;
            const next = wr * stepR - wi * stepI; wi = wr * stepI + wi * stepR; wr = next;
          }
        }
      }
      for (let bin = 0; bin < rows; bin++) {
        const intensity = Math.min(1, Math.hypot(real[bin], imaginary[bin]) / size * 100);
        const index = ((rows - 1 - bin) * width + x) * 4;
        pixels[index] = 8 + intensity * 235; pixels[index + 1] = 21 + intensity * 210; pixels[index + 2] = 38 + intensity * 30; pixels[index + 3] = 255;
      }
    }
    self.postMessage({ width, rows, maxFrequency: (rows - 1) * rate / size, pixels: pixels.buffer }, [pixels.buffer]);
  } catch (error) { self.postMessage({ error: error.message }); }
};
