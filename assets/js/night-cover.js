/* A living woodcut: independent starlight and meteors above the fixed
   mountain engraving. Time runs only while the print is on screen. */
const cover = document.querySelector('[data-night-cover]');
const canvas = cover?.querySelector('canvas');
const ctx = canvas?.getContext('2d');

if (ctx) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const w = canvas.width, h = canvas.height;
  let visible = true, frame = 0, last = 0, time = 0;
  let seed = 89;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const stars = Array.from({ length: 52 }, (_, index) => ({
    x: 12 + random() * (w - 24),
    y: 9 + random() * h * .54,
    phase: random() * Math.PI * 2,
    speed: .58 + random() * 1.35,
    size: .45 + random() * .83,
    cross: index % 7 === 0,
  }));
  const pointer = { x: -1000, y: -1000, amount: 0, target: 0 };

  function drawMeteor(t) {
    // Three varied trajectories; never a repeating row of synchronized streaks.
    const period = 23.4;
    const cycle = Math.floor(t / period);
    const local = t % period;
    const trails = [
      { start: 2.4, duration: 1.35, x: .77, y: .08, dx: -.21, dy: .25 },
      { start: 9.5, duration: 1.55, x: .42, y: .05, dx: -.19, dy: .26 },
      { start: 17.7, duration: 1.2, x: .96, y: .13, dx: -.17, dy: .22 },
    ];
    for (const trail of trails) {
      const age = (local - trail.start) / trail.duration;
      if (age < 0 || age > 1) continue;
      const x = w * (trail.x + trail.dx * age - .025 * (cycle % 3));
      const y = h * (trail.y + trail.dy * age);
      const fade = Math.sin(Math.PI * age) ** .65;
      const length = 0.31 * Math.min(1, age * 5);
      const tailX = x - w * trail.dx * length;
      const tailY = y - h * trail.dy * length;
      const gradient = ctx.createLinearGradient(tailX, tailY, x, y);
      gradient.addColorStop(0, 'rgba(235,224,202,0)');
      gradient.addColorStop(.72, `rgba(235,224,202,${fade * .5})`);
      gradient.addColorStop(1, `rgba(255,243,221,${fade * .95})`);
      ctx.lineWidth = 1.05;
      ctx.strokeStyle = gradient;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,244,225,${fade * .95})`;
      ctx.beginPath(); ctx.arc(x, y, .95, 0, Math.PI * 2); ctx.fill();
    }
  }

  function paint(t = 0, animate = false) {
    ctx.clearRect(0, 0, w, h);
    for (const star of stars) {
      const wave = ((Math.sin(t * star.speed + star.phase) + 1) * .5) ** 1.7;
      const near = animate ? Math.max(0, 1 - Math.hypot(star.x - pointer.x, star.y - pointer.y) / 82) * pointer.amount : 0;
      const opacity = Math.min(.95, .13 + .69 * wave + near * .39);
      ctx.fillStyle = `rgba(236,229,212,${opacity})`;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.size * (.75 + wave * .27), 0, Math.PI * 2);
      ctx.fill();
      if (star.cross) {
        const r = star.size * (1.8 + wave * 1.4);
        ctx.lineWidth = .55;
        ctx.strokeStyle = `rgba(244,233,211,${opacity * .78})`;
        ctx.beginPath();
        ctx.moveTo(star.x - r, star.y); ctx.lineTo(star.x + r, star.y);
        ctx.moveTo(star.x, star.y - r); ctx.lineTo(star.x, star.y + r);
        ctx.stroke();
      }
    }
    if (animate) drawMeteor(t);
  }

  function tick(now) {
    if (!last) last = now;
    const elapsed = now - last;
    if (elapsed >= 29) {
      const dt = Math.min(elapsed / 1000, .1);
      time += dt;
      pointer.amount += (pointer.target - pointer.amount) * (1 - Math.exp(-5 * dt));
      paint(time, true);
      last = now;
    }
    frame = requestAnimationFrame(tick);
  }
  function syncMotion() {
    const moving = visible && !document.hidden && !motion.matches;
    cover.dataset.moving = String(moving);
    cancelAnimationFrame(frame);
    frame = last = 0;
    if (moving) frame = requestAnimationFrame(tick);
    else if (motion.matches) paint();
  }
  cover.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    const bounds = canvas.getBoundingClientRect();
    // Match object-fit: cover, including the cropped mobile composition.
    const scale = Math.max(bounds.width / w, bounds.height / h);
    pointer.x = (event.clientX - bounds.left - (bounds.width - w * scale) / 2) / scale;
    pointer.y = (event.clientY - bounds.top - (bounds.height - h * scale) / 2) / scale;
    pointer.target = 1;
  });
  cover.addEventListener('pointerleave', () => { pointer.target = 0; });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncMotion();
    }).observe(cover);
  }
  motion.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  paint();
  syncMotion();
}
