(() => {
  const shuffle = document.querySelector('[data-quote-shuffle]');
  const quotes = [...new Map((window.QUOTES || []).map(quote => [quote.text, quote])).values()];
  if (!shuffle || !quotes.length) return;

  const text = document.querySelector('[data-quote-text]');
  const credit = document.querySelector('[data-quote-credit]');
  let current = -1;

  function selectQuote() {
    const count = quotes.length - (current >= 0 ? 1 : 0);
    const index = Math.floor(Math.random() * count);
    current = current >= 0 && index >= current ? index + 1 : index;
    const { text: line, by, source } = quotes[current];
    text.textContent = line;
    credit.textContent = by || source || '';
    credit.hidden = !credit.textContent;
  }

  selectQuote();
  if (quotes.length > 1) {
    shuffle.hidden = false;
    shuffle.addEventListener('click', selectQuote);
  }
})();
