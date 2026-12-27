const documents = new Map();

export function loadPortfolioPage(path) {
  const activePath = location.pathname.replace(/index\.html$/, '').replace(/\/?$/, '/');
  if (path === activePath) return Promise.resolve(document);
  if (!documents.has(path)) {
    documents.set(path, fetch(path)
      .then(response => {
        if (!response.ok) throw new Error('Portfolio page unavailable');
        return response.text();
      })
      .then(html => new DOMParser().parseFromString(html, 'text/html'))
      .catch(() => {
        documents.delete(path);
        return null;
      }));
  }
  return documents.get(path);
}
