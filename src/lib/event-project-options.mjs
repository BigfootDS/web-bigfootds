/**
 * Map known page slugs to their registered IDs for static builds and service
 * outages. Never derive unrelated IDs by stripping prefixes. The unprefixed
 * page remains the destination for both current and historical links.
 */
export function pageProjectId(slug) {
  return slug === 'godmaker' || slug === 'thebestestbeehive' ? 'game-' + slug : slug;
}

/** One option per project, with historical keys retained only for lookup. */
export function eventProjectOptions(pages) {
  const projects = new Map();
  for (const { id: slug, data } of pages) {
    const id = pageProjectId(slug);
    if (!projects.has(id) || id !== slug) {
      projects.set(id, { id, title: data.title, aliases: id === slug ? [] : [slug] });
    }
  }
  return [...projects.values()].sort((a, b) => a.title.localeCompare(b.title));
}

/**
 * Preserve the original ID on stored records. Resolve names and filter values
 * against this index so links using the old page slug still work.
 * @param {Array<{id:string,title:string,aliases?:string[]}>} entries
 */
export function indexProjects(entries) {
  const byKey = new Map();
  for (const entry of entries) {
    for (const key of [entry.id, ...(entry.aliases ?? [])]) {
      if (byKey.has(key)) throw new Error('Conflicting project keys');
      byKey.set(key, entry);
    }
  }
  return {
    entries,
    canonical: key => byKey.get(key)?.id ?? key,
    label: key => byKey.get(key)?.title ?? key
  };
}

/**
 * Published articles survive a project being delisted from Events. Retain
 * their existing public page labels and aliases unless a live entry owns
 * that key. This fallback is only for the public News pages.
 */
export function newsProjectIndex(directory, pages) {
  const keys = new Set(directory.entries.flatMap(item => [item.id, ...item.aliases]));
  const remaining = pages.filter(item => ![item.id, ...item.aliases].some(key => keys.has(key)));
  return indexProjects([...directory.entries, ...remaining]);
}
