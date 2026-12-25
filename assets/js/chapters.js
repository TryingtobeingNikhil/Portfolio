/* Secondary project filters and on-demand Lab initialization. */
(() => {
  const chips = document.querySelector('[data-wf-chips]');
  if (chips) {
    const rows = [...document.querySelectorAll('[data-wx-list] .wx')];
    const buttons = [...chips.querySelectorAll('[data-wf]')];
    const filter = category => {
      rows.forEach(row => { row.hidden = category !== 'all' && row.dataset.cat !== category; });
      buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.wf === category)));
    };
    chips.addEventListener('click', event => {
      const button = event.target.closest('[data-wf]');
      if (button) filter(button.dataset.wf);
    });
    chips.hidden = false;
    window.WORK = { filter };
  }

  document.querySelectorAll('[data-lab-demo]').forEach(demo => {
    const controls = demo.querySelectorAll('button, input');
    controls.forEach(control => { control.disabled = true; });
    const status = demo.querySelector('[data-lab-status]');
    let pending = false;
    async function load() {
      if (!demo.open || pending) return;
      pending = true;
      try {
        const { mountDemo } = await import('./lab.js?v=1');
        mountDemo(demo);
        controls.forEach(control => { control.disabled = false; });
        status.hidden = true;
        demo.removeEventListener('toggle', load);
      } catch {
        status.textContent = 'The demo could not load. Reload the page to try again.';
        status.hidden = false;
      } finally {
        pending = false;
      }
    }
    demo.addEventListener('toggle', load);
    load();
  });
})();
