import { localiseRequest } from './discovery-preferences.mjs';
import { indexProjects } from './event-project-options.mjs';
import { createPublicLiveOpsRequestInit, readPublicApiOrigin } from './liveops-discovery.mjs';

const validKey = key => typeof key === 'string' && /^[a-z][a-z0-9._-]{0,79}$/.test(key);

/**
 * Accept only the anonymous projection. Reject the entire response on collisions,
 * malformed items or staff fields. The website must never guess which alias wins.
 */
export function readPublicProjects(value) {
  if (!value || Object.keys(value).length !== 1 || !Array.isArray(value.items) || value.items.length > 500) {
    throw new Error('Invalid project directory');
  }
  const projects = value.items.map(item => {
    if (!item || Object.keys(item).sort().join() !== 'aliases,displayName,id,slug' || !validKey(item.id)
      || typeof item.displayName !== 'string' || !item.displayName.trim() || item.displayName.length > 100
      || /[\u0000-\u001f\u007f]/.test(item.displayName) || (item.slug !== '' && !validKey(item.slug))
      || !Array.isArray(item.aliases) || item.aliases.length > 16 || !item.aliases.every(validKey)) {
      throw new Error('Invalid public project');
    }
    const keys = new Set(item.aliases);
    if (item.slug) keys.add(item.slug);
    keys.delete(item.id);
    return { id: item.id, title: item.displayName, aliases: [...keys] };
  });
  return indexProjects(projects.sort((a, b) => a.title.localeCompare(b.title)));
}

/**
 * Bound the optional label lookup independently of Event availability.
 * Fall back only to the website's already-public names. A valid empty response
 * is authoritative, including when staff have hidden all directory entries.
 */
export async function loadPublicDirectory(apiBaseUrl, defaults, signal, fetchImpl = fetch) {
  try {
    const url = localiseRequest(new URL('/api/v1/projects', readPublicApiOrigin(apiBaseUrl)));
    const bounded = AbortSignal.any([signal, AbortSignal.timeout(3000)]);
    const response = await fetchImpl(url, createPublicLiveOpsRequestInit(bounded, url));
    if (!response.ok) throw new Error('Directory unavailable');
    return readPublicProjects(await response.json());
  } catch {
    return indexProjects(defaults);
  }
}
