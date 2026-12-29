/* One fleeting margin discovery per document, selected from local time.
   Nothing is tracked, saved, or requested from another service. */
export function marginDetail(hour, chapter, random = Math.random) {
  const localHour = ((hour % 24) + 24) % 24;
  const night = localHour >= 19.5 || localHour < 5.5;
  const pick = random();
  const leafy = chapter === 'work' || chapter === 'projects' || chapter === 'lab';
  const kind = night && pick < .4 ? 'constellation' : leafy
    ? (pick < .82 ? 'leaf' : 'petal')
    : (pick < .78 ? 'petal' : 'leaf');
  return { kind, delay: 7000 + random()*6000, duration: kind === 'constellation' ? 6600 : 8400 };
}

export function mountMarginDiscovery() {
  const host = document.querySelector('.archive-intro,.home-guide');
  if (!host || !('IntersectionObserver' in window)) return;
  const eligible = matchMedia('(min-width: 1100px) and (prefers-reduced-motion: no-preference) and (forced-colors: none)');
  const chapter = document.body.className.match(/archive--(work|projects|writing|lab)/)?.[1] || 'home';
  // Observe the exact margin slot, not the (possibly very tall) section.
  const slot = document.createElement('span');
  slot.className = 'margin-discovery';
  slot.setAttribute('aria-hidden','true');
  host.append(slot);
  let inView = false, timer = 0, end = 0, shown = false;
  function stop() {
    clearTimeout(timer); timer = 0;
    clearTimeout(end); end = 0;
    slot.replaceChildren();
    delete slot.dataset.marginKind;
  }
  function canShow() {
    const bounds = slot.getBoundingClientRect();
    return eligible.matches && inView && !document.hidden &&
      bounds.width > 0 && bounds.right <= innerWidth &&
      bounds.top >= 0 && bounds.bottom <= innerHeight;
  }
  function sync() {
    if (!canShow()) { stop(); return; }
    if (shown || timer) return;
    const date = new Date();
    const detail = marginDetail(date.getHours()+date.getMinutes()/60,chapter);
    timer = setTimeout(() => {
      timer = 0;
      if (!canShow() || shown) return;
      shown = true;
      slot.dataset.marginKind = detail.kind;
      slot.append(document.createElement('i'));
      slot.style.setProperty('--margin-duration',detail.duration+'ms');
      end = setTimeout(stop, detail.duration+100);
    },detail.delay);
  }
  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.intersectionRatio >= .99;
    sync();
  }, { threshold: [0,.99,1] });
  observer.observe(slot);
  eligible.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('resize',sync,{passive:true});
}
