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
  const horizon = x => .69 - .23 * Math.sin(3.7 * x + .45);

  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const x = column / width;
      const y = row / height;
      const cloud = noise(x * 5 + 2, y * 4) * .6 + noise(x * 13, y * 9 + 6) * .28 + noise(x * 31, y * 21) * .12;
      const drift = y - horizon(x) + (cloud - .5) * .19;
      const bloom = Math.exp(-((drift * 4.1) ** 2)) * cloud;
      const filament = Math.exp(-(((drift - .08) * 10) ** 2)) * Math.max(0, cloud - .23);
      const ripples = noise(x * 28 + 3, y * 7) * .72 + noise(x * 57, y * 10 + 5) * .28;
      const veil = Math.exp(-(((drift + .13 + (ripples - .5) * .16) * 17) ** 2)) * ripples;
      const violet = x * x * Math.exp(-(((y - .33) * 2.8) ** 2)) * cloud;
      const grain = random() * 5;
      const offset = (row * width + column) * 4;
      sky.data[offset] = 3 + 16 * bloom + 21 * filament + 8 * veil + 30 * violet + grain;
      sky.data[offset + 1] = 7 + 77 * bloom + 72 * filament + 32 * veil + 7 * violet + grain;
      sky.data[offset + 2] = 22 + 129 * bloom + 96 * filament + 43 * veil + 52 * violet + grain;
      sky.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(sky, 0, 0);

  for (let index = 0; index < 290; index++) {
    const x = random();
    const y = index < 195 ? random() : horizon(x) + (random() - .5) * .28;
    const bright = index < 15;
    const starColor = index % 7 === 0 ? '255, 230, 194' : '180, 222, 255';
    if (index < 6) {
      const halo = ctx.createRadialGradient(x * width, y * height, 0, x * width, y * height, 4);
      halo.addColorStop(0, `rgba(${starColor}, .52)`);
      halo.addColorStop(1, `rgba(${starColor}, 0)`);
      ctx.fillStyle = halo;
      ctx.fillRect(x * width - 4, y * height - 4, 8, 8);
    }
    ctx.fillStyle = `rgba(${starColor}, ${(bright ? .59 : .12) + random() * .31})`;
    ctx.beginPath();
    ctx.arc(x * width, y * height, bright ? .92 : .32 + random() * .32, 0, Math.PI * 2);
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
