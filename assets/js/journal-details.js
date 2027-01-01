/* Keep ambient motion offscreen dormant. Printed content is always visible. */
const preference = matchMedia('(prefers-reduced-motion: reduce)');
const elements = [...document.querySelectorAll('.now__spotify,.journal-flourish')];
const visible = new Set();
function sync() {
  for (const element of elements) {
    const playing = !preference.matches && !document.hidden && visible.has(element);
    element.dataset.ambientMotion = playing ? 'playing' : 'still';
  }
}
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    sync();
  }, { threshold: .12 });
  elements.forEach(element => observer.observe(element));
} else {
  elements.forEach(element => visible.add(element));
}
preference.addEventListener('change',sync);
document.addEventListener('visibilitychange',sync);
sync();

// The printed diagrams stay complete. One press marks one path, so the
// reader can compare the stages at their own pace, including without motion.
function tracePlate(plate, label, steps) {
  const control = document.createElement('div');
  control.className = 'plate-trace';
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  const note = document.createElement('span');
  note.setAttribute('role', 'status');
  let index = 0;
  button.addEventListener('click', () => {
    plate.querySelectorAll('[data-traced]').forEach(mark => mark.removeAttribute('data-traced'));
    const step = steps[index];
    step?.marks.forEach(mark => mark.setAttribute('data-traced', ''));
    note.textContent = step?.text || '';
    index = (index + 1) % (steps.length + 1);
    button.textContent = index === steps.length ? 'Clear trace' : index ? 'Next step →' : label;
  });
  control.append(button, note);
  plate.querySelector('figcaption').append(control);
}
for (const plate of document.querySelectorAll('.folio-plate--cache')) {
  const sequence = plate.querySelectorAll('.cache-sequence span');
  const slots = plate.querySelectorAll('.cache-slots span');
  tracePlate(plate, 'Trace blocks →', [...plate.querySelectorAll('.cache-mapping span')].map((mapping, block) => {
    const slot = Number(mapping.dataset.slot);
    return { marks: [sequence[block], mapping, slots[slot]], text: 'Block ' + block + ' → slot ' + slot };
  }));
}
for (const plate of document.querySelectorAll('.folio-plate--grad')) {
  const terms = plate.querySelectorAll('.grad-back span');
  tracePlate(plate, 'Trace gradients ←', [
    { marks: [plate.querySelector('.grad-loss'), terms[4]], text: 'Start at ∂L/∂L = 1' },
    { marks: [plate.querySelector('.grad-op'), terms[2]], text: 'At z, take ∂L/∂z' },
    { marks: [plate.querySelector('.grad-inputs span:last-child'), terms[0]], text: '∂L/∂w = x · ∂L/∂z' },
  ]);
}

// Warm the likely next chapter on intent, never block clicks or replace
// normal document navigation. Do not prefetch on constrained connections.
const warmed = new Set();
function warm(event) {
  const link = event.target.closest('a[href]');
  if (!link || link.matches('[aria-current="page"]')) return;
  const connection = navigator.connection;
  if (connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType || '')) return;
  const url = new URL(link.href,location.href);
  if (url.origin !== location.origin || url.pathname === location.pathname ||
      !/^\/(?:work\/|projects\/|writing\/|lab\/)?$/.test(url.pathname) ||
      warmed.has(url.pathname)) return;
  warmed.add(url.pathname);
  const hint = document.createElement('link');
  hint.rel = 'prefetch';hint.href = url.pathname;
  document.head.append(hint);
}
for (const nav of document.querySelectorAll('.site-nav,.next-chapter')) {
  for (const event of ['pointerover','focusin','pointerdown']) nav.addEventListener(event,warm,{passive:true});
}

// The small clippings use a whole botanical sheet. Request it only when
// the end of the chapter is close enough to read.
const clipping = document.querySelector('.next-chapter__print img');
if (clipping) {
  if ('IntersectionObserver' in window) {
    const approach = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      approach.disconnect();
      clipping.src = clipping.dataset.src;
    }, { rootMargin: '480px 0px' });
    approach.observe(clipping);
  } else {
    clipping.src = clipping.dataset.src;
  }
}

// Decorate the footer once, only when it is actually reached.
const signatures = [...document.querySelectorAll('.footer-signature,.archive-footer > a:first-child')];
if ('IntersectionObserver' in window && signatures.length) {
  const inks = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.dataset.signatureInked = '';
      inks.unobserve(entry.target);
    }
  }, { threshold: .35 });
  signatures.forEach(item => inks.observe(item));
}

// A rare, contained margin detail. Use real viewport visibility and local time.
import { mountMarginDiscovery } from './margin-details.js?v=1';
mountMarginDiscovery();
