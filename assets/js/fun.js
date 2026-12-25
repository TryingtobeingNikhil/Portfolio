/* GPT-2's text split before byte-pair encoding. */
const $ = (selector, root) => root.querySelector(selector);
const esc = text => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function tokenizer(root) {
  const input = $('[data-tok-in]', root), outEl = $('[data-tok-out]', root);
  if (!input || !outEl) return;
  // the exact regex GPT-2 uses to split text before BPE merges
  const PAT = /'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu;
  const render = () => {
    const text = input.value.slice(0, 400);
    const toks = text.match(PAT) || [];
    outEl.innerHTML = toks.map(t => `<span>${esc(t).replace(/ /g, '<i>·</i>')}</span>`).join('');
    $('[data-tok-n]', root).textContent = toks.length;
    $('[data-tok-c]', root).textContent = text.length;
    $('[data-tok-r]', root).textContent = toks.length ? (text.length / toks.length).toFixed(1) : '0';
  };
  input.addEventListener('input', render);
  render();
}
