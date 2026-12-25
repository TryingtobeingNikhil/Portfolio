const cover = document.querySelector('[data-night-cover]');
const canvas = cover?.querySelector('canvas');
const ctx = canvas?.getContext('2d');

function paintSky() {
  const { width, height } = canvas;
  const sky = ctx.createImageData(width, height);
  let seed = 89;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const field = Float32Array.from({ length: 64 * 64 }, random);
  const lerp = (start, end, amount) => start + (end - start) * amount;
  const ease = value => value * value * (3 - 2 * value);
  function noise(x, y) {
    const column = Math.floor(x);
    const row = Math.floor(y);
    const dx = ease(x - column);
    const dy = ease(y - row);
    const sample = (i, j) => field[(i & 63) + (j & 63) * 64];
    return lerp(lerp(sample(column, row), sample(column + 1, row), dx),
      lerp(sample(column, row + 1), sample(column + 1, row + 1), dx), dy);
  }

  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const x = column / width;
      const y = row / height;
      const cloud = noise(x * 5 + 2, y * 4) * .6 + noise(x * 13, y * 9 + 6) * .28 + noise(x * 31, y * 21) * .12;
      const bank = .69 - .23 * Math.sin(3.7 * x + .45);
      const drift = y - bank + (cloud - .5) * .19;
      const bloom = Math.exp(-((drift * 4.1) ** 2)) * cloud;
      const filament = Math.exp(-(((drift - .08) * 10) ** 2)) * Math.max(0, cloud - .23);
      const grain = random() * 7;
      const offset = (row * width + column) * 4;
      sky.data[offset] = 3 + 16 * bloom + 21 * filament + grain;
      sky.data[offset + 1] = 7 + 77 * bloom + 72 * filament + grain;
      sky.data[offset + 2] = 22 + 129 * bloom + 96 * filament + grain;
      sky.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(sky, 0, 0);

  for (let index = 0; index < 150; index++) {
    const x = random() * width;
    const y = random() * height;
    const bright = index < 18;
    ctx.fillStyle = `rgba(180, 222, 255, ${(bright ? .53 : .09) + random() * .29})`;
    ctx.beginPath();
    ctx.arc(x, y, bright ? .85 : .36 + random() * .22, 0, Math.PI * 2);
    ctx.fill();
  }
}

if (ctx) {
  paintSky();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = true;
  function syncMotion() {
    cover.dataset.moving = String(visible && !document.hidden && !motion.matches);
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncMotion();
    }).observe(cover);
  }
  motion.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  syncMotion();
}
