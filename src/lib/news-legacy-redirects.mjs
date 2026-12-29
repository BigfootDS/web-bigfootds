const legacyArticles = Object.freeze([
  { slug: '2024-12-29-website-overhaul', previousId: '6abc9266f576bac82f5f8fe3', id: '6b13a2ab6dbc48bdf20a9c2f' },
  { slug: '2024-12-31-2024-year-in-review', previousId: '6abc934df576bac82f5f8fe5', id: '6b13a3156dbc48bdf20a9c32' },
  { slug: '2025-12-31-2025-year-in-review', previousId: '6abc93e9f576bac82f5f8fe6', id: '6b13a3886dbc48bdf20a9c36' }
]);

/** Accept only known historical slugs and canonical MongoDB identifiers. */
export function newsCandidates(value) {
  if (typeof value !== 'string') return [];
  const legacy = legacyArticles.find(item => item.slug === value || item.previousId === value);
  return [...(/^[a-f0-9]{24}$/.test(value) ? [value] : []), ...(legacy ? [legacy.id] : [])];
}

/** GitHub Pages returns the custom 404 page for pre-migration deep links. */
export function liveContentLink(url) {
  const match = /^\/(news|events)\/([^/]+)\/?$/.exec(url.pathname);
  if (!match) return null;
  const [, section, id] = match;
  if (section === 'news' && newsCandidates(id).length) return '/news/article/?id=' + id;
  if (section !== 'events' || !/^evt_[a-f0-9]{32}$/.test(id)) return null;
  const query = new URLSearchParams({ id });
  const runs = url.searchParams.getAll('run');
  if (runs.length > 1) return null;
  if (runs.length === 1) query.set('run', runs[0]);
  return '/events/current/?' + query;
}
