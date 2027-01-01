import { speculative } from './showcase.js?v=9';
import { tokenizer } from './fun.js?v=11';

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const themeColor = property => getComputedStyle(document.documentElement).getPropertyValue(property).trim();

export function mountDemo(demo) {
  const demos = {
    'kv-viz': kvSim,
    'backward-pass': backwardPass,
    spec: speculative,
    'toy-temp': temperature,
    'toy-lr': learningRate,
    'toy-attn': attention,
    'toy-tok': tokenizer,
  };
  demos[demo.id](demo);
}

function kvSim(root) {
  const grid = $('#kv-grid', root);
  const POOL = 64, BLOCK = 16, MAX_RUN = 4;
  const cells = Array.from({ length: POOL }, () => {
    const d = document.createElement('div');
    d.className = 'kv-cell';
    grid.appendChild(d);
    return d;
  });
  const out = k => $(`[data-k="${k}"]`, root);
  const S = { run: out('run'), used: out('used'), swap: out('swap') };

  const owner = new Array(POOL).fill(-1);
  let seqs = [], swapped = [], nextId = 1, stepN = 0;
  const slots = [0, 1, 2, 3];
  const freeBlocks = () => owner.flatMap((o, i) => (o === -1 ? [i] : []));
  const need = s => Math.ceil(s.tokens / BLOCK);
  const flash = (i, cls) => { if (motion.matches) return; cells[i].classList.add(cls); setTimeout(() => cells[i].classList.remove(cls), 700); };

  function alloc(s, n) {
    const f = freeBlocks();
    if (f.length < n) return false;
    for (let k = 0; k < n; k++) {
      const i = f.splice((Math.random() * f.length) | 0, 1)[0]; // non-contiguous on purpose
      owner[i] = s.id; s.blocks.push(i);
      cells[i].dataset.s = s.slot;
      flash(i, 'is-new');
    }
    return true;
  }
  function release(s, cls) {
    s.blocks.forEach(i => { owner[i] = -1; delete cells[i].dataset.s; flash(i, cls); });
    s.blocks = [];
  }
  function retire(s) {
    seqs = seqs.filter(x => x !== s);
    slots.push(s.slot); slots.sort();
  }

  function admit() {
    if (!slots.length) return;
    if (swapped.length) {
      const s = swapped[0];
      s.slot = slots[0];
      if (alloc(s, need(s))) { swapped.shift(); slots.shift(); seqs.push(s); }
      return;
    }
    if (seqs.length >= MAX_RUN) return;
    const prompt = 16 + ((Math.random() * 64) | 0);
    const s = { id: nextId++, slot: slots[0], tokens: prompt, target: prompt + 90 + ((Math.random() * 260) | 0), blocks: [], age: stepN };
    if (alloc(s, need(s))) { slots.shift(); seqs.push(s); }
  }

  function tick() {
    stepN++;
    admit();
    for (const s of [...seqs]) {
      if (!seqs.includes(s)) continue;
      s.tokens += 6 + ((Math.random() * 6) | 0);
      if (s.tokens >= s.target) { release(s, 'is-freed'); retire(s); continue; }
      const more = need(s) - s.blocks.length;
      if (more > 0 && !alloc(s, more)) {
        // memory pressure: preempt the youngest sequence to the CPU pool
        const victim = seqs.reduce((a, b) => (b.age > a.age ? b : a));
        release(victim, 'is-swapped');
        retire(victim);
        swapped.push(victim);
        if (victim !== s) alloc(s, more);
      }
    }
    S.run.textContent = seqs.length;
    S.used.textContent = String(owner.filter(o => o !== -1).length).padStart(2, '0');
    S.swap.textContent = swapped.length;
  }

  let timer = 0, visible = false, playing = false;
  for (let i = 0; i < 18; i++) tick();
  const step = $('[data-kv-step]', root), play = $('[data-kv-play]', root);
  step?.addEventListener('click', tick);
  const sync = () => {
    const run = playing && root.open && visible && !document.hidden;
    if (run && !timer) timer = setInterval(tick, 420);
    if (!run && timer) { clearInterval(timer); timer = 0; }
    if (play) play.textContent = playing ? 'Pause simulation' : 'Play simulation';
  };
  play?.addEventListener('click', () => { playing = !playing; sync(); });
  play.hidden = false;
  root.addEventListener('toggle', sync);
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; sync(); }).observe(grid);
  document.addEventListener('visibilitychange', sync);
}

function backwardPass(root) {
  const graph = $('svg', root);
  const animations = $$('animate, animateMotion', graph);
  let visible = false, started = false;
  const sync = () => {
    if (!root.open || !visible || motion.matches || document.hidden) {
      graph.pauseAnimations();
      return;
    }
    graph.unpauseAnimations();
    if (!started) {
      started = true;
      animations.forEach(animation => animation.beginElement());
    }
  };
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(graph);
  root.addEventListener('toggle', sync);
  motion.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  sync();
}

function temperature(root) {
  const cands = [['keys and values', 3.1], ['attention', 2.2], ['past tokens', 1.9], ['activations', 1.2], ['weights', 0.7], ['gradients', 0.3]];
  const bars = $('[data-bars]', root), slider = $('[data-t]', root), tv = $('[data-tv]', root), pick = $('[data-pick]', root);
  bars.innerHTML = cands.map(([w]) => `<div class="bar"><span>${w}</span><div class="bar__track"><div class="bar__fill"></div></div><b>0%</b></div>`).join('');
  const rows = $$('.bar', bars);
  let probs = [];
  const update = () => {
    const T = parseFloat(slider.value);
    tv.textContent = T.toFixed(2);
    const ex = cands.map(([, l]) => Math.exp(l / T));
    const sum = ex.reduce((a, b) => a + b, 0);
    probs = ex.map(e => e / sum);
    const max = Math.max(...probs);
    rows.forEach((r, i) => {
      $('.bar__fill', r).style.width = `${(probs[i] * 100).toFixed(1)}%`;
      $('b', r).textContent = `${Math.round(probs[i] * 100)}%`;
      r.classList.toggle('is-top', probs[i] === max);
    });
  };
  slider.addEventListener('input', update);
  $('[data-sample]', root).addEventListener('click', () => {
    let u = Math.random(), i = 0;
    while (i < probs.length - 1 && (u -= probs[i]) > 0) i++;
    pick.textContent = cands[i][0];
    rows.forEach((r, k) => r.classList.toggle('is-picked', k === i));
  });
  update();
}

function learningRate(root) {
  const canvas = $('[data-canvas]', root), ctx = canvas.getContext('2d');
  const slider = $('[data-lr]', root), lrv = $('[data-lrv]', root), readout = $('[data-readout]', root);
  const A = 1, B = 12;                        // f(x, y) = ½(A x² + B y²)
  const f = (x, y) => 0.5 * (A * x * x + B * y * y);
  const start = [-3.6, 1.1];
  let w = 0, h = 0, path = [], timer = 0;
  const toPx = (x, y) => [w / 2 + x * (w / 9), h / 2 - y * (h / 3.4)];

  function size() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function draw() {
    if (!w || !h) return;
    const accent = themeColor('--accent');
    const text = themeColor('--text');
    ctx.clearRect(0, 0, w, h);
    // contours
    for (let k = 1; k <= 7; k++) {
      const c = 0.35 * k * k;
      const rx = Math.sqrt((2 * c) / A) * (w / 9), ry = Math.sqrt((2 * c) / B) * (h / 3.4);
      ctx.strokeStyle = `color-mix(in srgb, ${text} ${12 - k * 1.2}%, transparent)`;
      ctx.beginPath(); ctx.ellipse(w / 2, h / 2, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 2.5, 0, Math.PI * 2); ctx.fill();
    if (!path.length) return;
    ctx.strokeStyle = accent; ctx.lineWidth = 1.4;
    ctx.beginPath();
    path.forEach(([x, y], i) => { const [px, py] = toPx(x, y); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
    ctx.stroke();
    path.forEach(([x, y], i) => {
      const [px, py] = toPx(x, y);
      ctx.fillStyle = i === path.length - 1 ? text : accent;
      ctx.beginPath(); ctx.arc(px, py, i === path.length - 1 ? 3.5 : 1.8, 0, Math.PI * 2); ctx.fill();
    });
  }
  let tick = null, visible = false;
  function sync() {
    clearInterval(timer);
    if (!tick || !root.open || !visible || document.hidden) return;
    if (motion.matches) {
      while (tick) tick();
    } else {
      timer = setInterval(tick, 90);
    }
  }
  function run() {
    const lr = parseFloat(slider.value);
    path = [start.slice()];
    let step = 0;
    tick = () => {
      const [x, y] = path[path.length - 1];
      const nx = x - lr * A * x, ny = y - lr * B * y;
      path.push([nx, ny]); step++;
      const loss = f(nx, ny);
      const diverged = !isFinite(loss) || Math.abs(ny) > 6;
      readout.textContent = diverged ? `step ${step} · diverged` : `step ${step} · loss ${loss.toFixed(3)}`;
      draw();
      if (diverged || step >= 40 || loss < 1e-3) {
        tick = null;
        clearInterval(timer);
      }
    };
    tick();
    sync();
  }
  slider.addEventListener('input', () => { lrv.textContent = parseFloat(slider.value).toFixed(3).replace(/0$/, ''); });
  $('[data-run]', root).addEventListener('click', run);
  const redraw = () => { if (canvas.clientWidth) { size(); draw(); } };
  new ResizeObserver(redraw).observe(canvas);
  new MutationObserver(redraw).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(canvas);
  root.addEventListener('toggle', sync);
  motion.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  redraw();
}

function attention(root) {
  const words = ['The', 'model', 'knows', 'when', 'it', "doesn't", 'know', 'enough'];
  // hand-set links that a trained head might plausibly learn; everything else decays with distance
  const links = { '4,1': 2.6, '6,2': 2.4, '5,4': 1.4, '7,6': 1.6, '2,1': 1.8, '3,2': 1.2, '7,2': 1.1 };
  const weights = q => {
    const s = words.map((_, k) => (k > q ? -Infinity : (links[`${q},${k}`] || 0) - 0.35 * (q - k) + (k === q ? 0.6 : 0)));
    const ex = s.map(v => (v === -Infinity ? 0 : Math.exp(v)));
    const z = ex.reduce((a, b) => a + b, 0);
    return ex.map(e => e / z);
  };
  const sent = $('[data-sent]', root), hint = $('[data-hint]', root);
  sent.innerHTML = words.map((wd, i) => `<button type="button" data-i="${i}">${wd}</button>`).join('');
  const wordsEls = $$('button', sent);
  const show = q => {
    const w = weights(q);
    const top = w.slice(0, q).map((v, k) => [v, k]).sort((a, b) => b[0] - a[0])[0];
    wordsEls.forEach((sp, k) => {
      sp.classList.toggle('is-q', k === q);
      sp.classList.toggle('is-masked', k > q);
      sp.style.setProperty('--attention-weight', k <= q ? `${Math.round(w[k] * 31)}%` : '0%');
      sp.setAttribute('aria-pressed', String(k === q));
    });
    hint.textContent = top ? `Of earlier tokens, "${words[q]}" attends most to "${words[top[1]]}" (${Math.round(top[0] * 100)}%)` : `"${words[q]}" can only see itself`;
  };
  wordsEls.forEach((sp, i) => {
    sp.addEventListener('pointerenter', () => show(i));
    sp.addEventListener('focus', () => show(i));
    sp.addEventListener('click', () => show(i));
  });
  show(0);
}
