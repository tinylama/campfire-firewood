/** Procedural wood / ground textures (original assets for Campfire). */

function makeCanvas(size) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  return { canvas: c, ctx: c.getContext("2d") };
}

function hash(x, y, seed = 0) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function valueNoise(x, y, seed = 0) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, seed);
  const b = hash(x0 + 1, y0, seed);
  const c = hash(x0, y0 + 1, seed);
  const d = hash(x0 + 1, y0 + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x, y, seed = 0, octaves = 4) {
  let v = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    v += a * valueNoise(x * f, y * f, seed + i * 19);
    a *= 0.5;
    f *= 2;
  }
  return v;
}

export function createBarkTexture(size = 1024) {
  const { canvas, ctx } = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      // Vertical bark furrows with irregular warp
      const warp = fbm(u * 3, v * 1.2, 1) * 0.08;
      const furrow = fbm((u + warp) * 22, v * 2.5, 2);
      const flake = fbm(u * 40, v * 40, 3);
      const moss = fbm(u * 8, v * 8, 4);
      const shade = 0.42 + furrow * 0.38 + flake * 0.12;
      const mossMix = moss > 0.62 ? (moss - 0.62) * 1.4 : 0;
      const i = (y * size + x) * 4;
      let r = 78 + shade * 70;
      let g = 48 + shade * 38;
      let b = 28 + shade * 18;
      r = r * (1 - mossMix) + 48 * mossMix;
      g = g * (1 - mossMix) + 62 * mossMix;
      b = b * (1 - mossMix) + 28 * mossMix;
      img.data[i] = Math.min(255, r);
      img.data[i + 1] = Math.min(255, g);
      img.data[i + 2] = Math.min(255, b);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function createEndGrainTexture(size = 1024) {
  const { canvas, ctx } = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const cx = size / 2;
  const cy = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - cx) / cx;
      const dy = (y - cy) / cy;
      const r = Math.sqrt(dx * dx + dy * dy);
      const ang = Math.atan2(dy, dx);
      const warp = fbm(dx * 2, dy * 2, 5) * 0.04;
      const rings = Math.sin((r + warp) * 48 + fbm(r * 6, ang, 6) * 1.2);
      const ray = Math.sin(ang * 14 + r * 3) * 0.06;
      const pith = Math.max(0, 1 - r * 8) * 0.15;
      const warm = 0.78 + rings * 0.1 + ray + pith;
      const edge = r > 0.97 ? 0.55 : 1;
      const i = (y * size + x) * 4;
      img.data[i] = Math.min(255, (205 + rings * 22) * warm * edge);
      img.data[i + 1] = Math.min(255, (155 + rings * 14) * warm * edge);
      img.data[i + 2] = Math.min(255, (92 + rings * 8) * warm * edge);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function createInnerGrainTexture(size = 1024) {
  const { canvas, ctx } = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const grain = fbm(u * 2, v * 28, 7);
      const pore = fbm(u * 60, v * 60, 8);
      const warm = 0.82 + grain * 0.22 + pore * 0.06;
      const i = (y * size + x) * 4;
      img.data[i] = Math.min(255, 215 * warm);
      img.data[i + 1] = Math.min(255, 165 * warm);
      img.data[i + 2] = Math.min(255, 98 * warm);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function createGroundTexture(size = 1024) {
  const { canvas, ctx } = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(x / 55, y / 55, 9, 5);
      const dirt = n > 0.52;
      const i = (y * size + x) * 4;
      if (dirt) {
        img.data[i] = 58 + n * 42;
        img.data[i + 1] = 46 + n * 30;
        img.data[i + 2] = 28 + n * 16;
      } else {
        img.data[i] = 32 + n * 34;
        img.data[i + 1] = 54 + n * 48;
        img.data[i + 2] = 22 + n * 18;
      }
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
