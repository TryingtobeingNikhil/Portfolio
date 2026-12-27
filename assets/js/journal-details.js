/* Animate explanatory ink diagrams only while they can be seen. The
   diagram is readable as a complete static illustration without JS. */
const plates = [...document.querySelectorAll('.folio-plate')];
if (plates.length) {
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const visible = new Set();
  function sync() {
    for (const plate of plates) {
      plate.dataset.inkMotion = !preference.matches && !document.hidden && visible.has(plate)
        ? 'playing' : 'still';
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
    plates.forEach(plate => observer.observe(plate));
  }
  preference.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  sync();
}
