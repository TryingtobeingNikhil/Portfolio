/* GitHub activity card: the graph and stats share the same 365 calendar days. */
const DAY = 86400000;
const WINDOW = 365;

export function summarizeActivity(contributions) {
  if (!Array.isArray(contributions)) return null;
  const entries = new Map();
  for (const entry of contributions) {
    const { date, count, level } = entry || {};
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isSafeInteger(count) || count < 0) continue;
    const time = Date.parse(date);
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== date) continue;
    entries.set(time, { time, count, level: count === 0 ? 0 : (Number.isInteger(level) && level >= 1 && level <= 4 ? level : 1) });
  }
  if (!entries.size) return null;
  const times = [...entries.keys()];
  const end = Math.max(...times);
  const start = Math.max(Math.min(...times), end - (WINDOW - 1) * DAY);
  const days = [];
  let longest = 0, run = 0, total = 0;
  for (let time = start; time <= end; time += DAY) {
    const d = entries.get(time) || { time, count: null, level: 0 };
    days.push(d);
    total += d.count ?? 0;
    run = d.count > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  // Don't break a live streak before the latest reported day has had a chance to accrue activity.
  let i = days.length - 1, current = 0;
  if (days[i].count === 0) i--;
  for (; i >= 0 && days[i].count > 0; i--) current++;
  return { days, total, current, longest };
}

if (typeof document !== 'undefined') {
  const card = document.getElementById('contrib');
  if (card) mount(card);
}

function mount(card) {
  const $ = s => card.querySelector(s);
  const svg = $('#contrib-svg'), scroll = $('.contrib__scroll'), body = $('[data-contrib-body]');
  const status = $('[data-contrib-status]'), readout = $('[data-contrib-day]');
  const fullDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
  const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
  const count = new Intl.NumberFormat('en-US');
  const ns = 'http://www.w3.org/2000/svg';
  const dayLabel = d => d.count === null ? 'No data' : `${count.format(d.count)} ${d.count === 1 ? 'contribution' : 'contributions'}`;
  const length = value => `${count.format(value)} ${value === 1 ? 'day' : 'days'}`;
  let cells = [], days = [], selected = -1;

  function select(index, focus = false) {
    if (index !== selected) {
      if (cells[selected]) { cells[selected].setAttribute('tabindex', '-1'); cells[selected].removeAttribute('data-selected'); }
      selected = index;
      cells[index].setAttribute('tabindex', '0');
      cells[index].setAttribute('data-selected', '');
      readout.textContent = `${fullDate.format(days[index].time)} · ${dayLabel(days[index])}`;
    }
    if (focus) {
      const cell = cells[index];
      cell.focus({ preventScroll: true });
      // Move only the calendar, even when the selected day is initially offscreen.
      const r = cell.getBoundingClientRect(), frame = scroll.getBoundingClientRect();
      if (r.left < frame.left + 3) scroll.scrollLeft += r.left - frame.left - 3;
      else if (r.right > frame.right - 3) scroll.scrollLeft += r.right - frame.right + 3;
    }
  }

  function draw(summary) {
    days = summary.days;
    $('[data-contrib-current]').textContent = length(summary.current);
    $('[data-contrib-longest]').textContent = length(summary.longest);
    $('[data-contrib-total]').textContent = count.format(summary.total);
    $('[data-contrib-period]').textContent = `${fullDate.format(days[0].time)} – ${fullDate.format(days.at(-1).time)}`;

    const size = 12, gap = 3, pitch = size + gap, left = 31, top = 22;
    const pad = new Date(days[0].time).getUTCDay();
    const weeks = Math.ceil((days.length + pad) / 7);
    const width = left + weeks * pitch + 2, height = top + pitch * 7 + 2;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.style.width = `${width}px`;
    const marks = document.createDocumentFragment();
    const mark = (type, attrs, text) => {
      const el = document.createElementNS(ns, type);
      for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
      if (text) el.textContent = text;
      marks.append(el);
      return el;
    };
    ['Mon', 'Wed', 'Fri'].forEach((name, k) => mark('text', { x: 1, y: top + (1 + k * 2) * pitch + 9, 'aria-hidden': 'true' }, name));
    let lastMonthColumn = -3;
    cells = days.map((day, index) => {
      const d = new Date(day.time), offset = index + pad;
      const col = Math.floor(offset / 7), x = left + col * pitch;
      if ((!index || d.getUTCDate() === 1) && col - lastMonthColumn >= 3) {
        const atEnd = col >= weeks - 2;
        mark('text', { x: atEnd ? left + weeks * pitch - gap : x, y: 12, 'text-anchor': atEnd ? 'end' : 'start', 'aria-hidden': 'true' }, month.format(day.time));
        lastMonthColumn = col;
      }
      return mark('rect', {
        x, y: top + (offset % 7) * pitch, width: size, height: size, rx: 2,
        'data-day': index, 'data-l': day.level, role: 'img', tabindex: '-1',
        'aria-label': `${fullDate.format(day.time)}, ${dayLabel(day)}`,
      });
    });
    svg.replaceChildren(marks);
    selected = -1;
    select(days.length - 1);
    body.hidden = false;
    const showRecent = () => {
      scroll.scrollLeft = scroll.scrollWidth;
      card.querySelector('.contrib__hint').hidden = scroll.scrollWidth <= scroll.clientWidth;
    };
    if (scroll.clientWidth) showRecent();
    else {
      // A cached calendar can render before Full profile is visible.
      const layout = new ResizeObserver(() => {
        if (!scroll.clientWidth) return;
        layout.disconnect();
        showRecent();
      });
      layout.observe(scroll);
    }
  }

  const indexOf = target => target.matches('[data-day]') ? Number(target.dataset.day) : -1;
  svg.addEventListener('pointerover', e => {
    const index = indexOf(e.target);
    if (index >= 0 && e.pointerType === 'mouse' && !svg.contains(document.activeElement)) select(index);
  });
  svg.addEventListener('click', e => { const index = indexOf(e.target); if (index >= 0) select(index, true); });
  svg.addEventListener('focusin', e => { const index = indexOf(e.target); if (index >= 0) select(index); });
  svg.addEventListener('keydown', e => {
    const index = indexOf(e.target);
    if (index < 0) return;
    const offsets = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? days.length - 1 : index + offsets[e.key];
    if (!Number.isFinite(next)) return;
    e.preventDefault();
    select(Math.max(0, Math.min(days.length - 1, next)), true);
  });

  const key = 'portfolio:github-activity:v1';
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) { /* storage unavailable */ }
  const cached = summarizeActivity(saved?.contributions);
  if (cached && Date.now() - saved.fetchedAt < 30 * 60000) { draw(cached); return; }

  // Fetch as the section approaches rather than on the homepage's first paint.
  const observer = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    status.hidden = false;
    status.textContent = 'Loading GitHub activity…';
    try {
      const res = await fetch('https://github-contributions-api.jogruber.de/v4/TryingtobeingNikhil?y=last', { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw Error('GitHub activity unavailable');
      const { contributions } = await res.json();
      const activity = summarizeActivity(contributions);
      if (!activity) throw Error('No calendar days returned');
      draw(activity);
      status.hidden = true;
      try { localStorage.setItem(key, JSON.stringify({ fetchedAt: Date.now(), contributions })); } catch (_) { /* storage unavailable */ }
    } catch (_) {
      if (cached) draw(cached);
      status.textContent = cached ? 'Showing the last saved GitHub activity.' : 'Calendar temporarily unavailable. View GitHub for the latest activity.';
    }
  }, { rootMargin: '350px 0px' });
  observer.observe(card);
}
