/* Keep ambient motion offscreen dormant. Printed content is always visible. */
const preference = matchMedia('(prefers-reduced-motion: reduce)');
const plates = [...document.querySelectorAll('.folio-plate')];
const ambient = [...document.querySelectorAll('.now__spotify,.journal-flourish')];
const elements = [...plates,...ambient];
const visible = new Set();
function sync() {
  for (const element of elements) {
    const playing = !preference.matches && !document.hidden && visible.has(element);
    element.dataset[element.classList.contains('folio-plate') ? 'inkMotion' : 'ambientMotion'] = playing ? 'playing' : 'still';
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
const nav = document.querySelector('.site-nav');
if (nav) for (const event of ['pointerover','focusin','pointerdown']) nav.addEventListener(event,warm,{passive:true});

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
