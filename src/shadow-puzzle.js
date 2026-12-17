// Build blocks from the measured spectrogram and project them onto a wall.
class ShadowPuzzle {
  constructor(objectCanvas, shadowCanvas, data) {
    this.objectCanvas = objectCanvas;
    this.shadowCanvas = shadowCanvas;
    this.blocks = [];
    const pixels = new Uint8ClampedArray(data.pixels);
    for (let column = 0; column < 31; column++) {
      for (let row = 0; row < 7; row++) {
        const frequency = 600 + (6 - row) * 200;
        const bin = Math.round(frequency / data.maxFrequency * (data.rows - 1));
        const pixelRow = data.rows - 1 - bin;
        const pixelColumn = Math.floor((column + .5) / 31 * data.width);
        if (pixels[(pixelRow * data.width + pixelColumn) * 4] <= 140) continue;
        // Different depths make a tangled object while preserving its aligned shadow.
        const depth = ((column * 71 + row * 113 + column * row * 31) % 191) / 10 - 9.5;
        this.blocks.push({ x: column - 15, y: row - 3, z: depth, frequency });
      }
      // Other frequency bands add fragments across the shadow. Both limits
      // must isolate the relevant band to remove these extra pieces.
      for (const [index, frequency] of [200, 400, 2000, 2200].entries()) {
        const bin = Math.round(frequency / data.maxFrequency * (data.rows - 1));
        const pixelRow = data.rows - 1 - bin;
        const pixelColumn = Math.floor((column + .5) / 31 * data.width);
        if (pixels[(pixelRow * data.width + pixelColumn) * 4] <= 65) continue;
        const row = (column * 3 + index * 2) % 7;
        const depth = ((column * 83 + index * 109 + column * index * 23) % 191) / 10 - 9.5;
        this.blocks.push({ x: column - 15, y: row - 3, z: depth, frequency });
      }
    }
  }
  rotate(point, yaw, pitch) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch);
    const x = point.x * cy + point.z * sy;
    const z = -point.x * sy + point.z * cy;
    return { x, y: point.y * cx - z * sx, z: point.y * sx + z * cx };
  }
  draw(yaw, pitch, low, high) {
    const canvas = this.objectCanvas, ctx = canvas.getContext('2d');
    ctx.fillStyle = '#e9e9e5';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    this.drawScene(canvas, yaw, pitch, low, high, true, 0, canvas.width);
  }
  drawScene(canvas, yaw, pitch, low, high, shadow, offsetX, width) {
    const ctx = canvas.getContext('2d'), height = canvas.height;
    ctx.save();
    ctx.beginPath(); ctx.rect(offsetX, 0, width, height); ctx.clip();
    ctx.translate(offsetX, 0);
    const scale = Math.min(width / 40, height / 23);
    const faces = [];
    const sides = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]];
    for (const block of this.blocks) {
      if (block.frequency < low || block.frequency > high) continue;
      const vertices = [];
      for (let i = 0; i < 8; i++) {
        let point = this.rotate({ x: block.x + (i & 1 ? .51 : -.51), y: block.y + (i & 2 ? .51 : -.51), z: block.z + (i & 4 ? .8 : -.8) }, yaw, pitch);
        if (!shadow) point = this.rotate(point, -.45, .25);
        vertices.push(point);
      }
      for (let side = 0; side < sides.length; side++) {
        const points = sides[side].map(i => vertices[i]);
        faces.push({ points, depth: points.reduce((sum, p) => sum + p.z, 0) / 4, side });
      }
    }
    faces.sort((a, b) => a.depth - b.depth);
    for (const face of faces) {
      ctx.beginPath();
      face.points.forEach((point, index) => {
        const x = width / 2 + point.x * scale, y = height / 2 + point.y * scale;
        if (index === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = shadow ? '#2d302f' : ['#a7aaa6', '#d2d3cd', '#888c88', '#b8bbb5', '#969a96', '#c4c6bf'][face.side];
      ctx.fill();
      if (!shadow) { ctx.strokeStyle = '#777c78'; ctx.lineWidth = .7; ctx.stroke(); }
    }
    ctx.restore();
  }
}
