import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';

export const serviceNames = ['MS_AUTH_BASE_URL', 'MS_ACCOUNTS_BASE_URL', 'MS_USERRELATIONS_BASE_URL', 'MS_PLAYERGAMEDATA_BASE_URL', 'MS_GAMEACTIONS_BASE_URL', 'MS_NEWS_BASE_URL', 'MS_ISSUETRACKER_BASE_URL', 'MS_LIVEOPSCONFIG_BASE_URL'];

/** Accept only bare HTTPS origins; local HTTP is an explicit test-only option. */
export function serviceOrigins(values, local = false) {
  return [...new Set(serviceNames.map(name => {
    const value = values[name]; let url;
    try { url = new URL(value); } catch { throw new Error(`Missing or invalid ${name}`); }
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash || value !== url.origin
      || (url.protocol !== 'https:' && !(local && url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)))) throw new Error(`Unsafe ${name}`);
    return url.origin;
  }))].sort();
}

/** Hash executable inline scripts from every generated page; regenerate with every build. */
export async function inlineScriptHashes(directory) {
  const hashes = new Set(); let pages = 0;
  async function walk(path) {
    for (const entry of await readdir(path, { withFileTypes: true })) {
      const filename = join(path, entry.name);
      if (entry.isSymbolicLink()) throw new Error('Unexpected symbolic link in build');
      if (entry.isDirectory()) await walk(filename);
      else if (entry.isFile() && entry.name.endsWith('.html')) {
        pages++;
        const document = new JSDOM(await readFile(filename, 'utf8')).window.document;
        for (const script of document.querySelectorAll('script:not([src])')) {
          const type = (script.getAttribute('type') || '').trim().toLowerCase();
          if (['application/json', 'application/ld+json'].includes(type)) continue;
          const mime = type.split(';', 1)[0].trim();
          const javascriptTypes = new Set(['text/javascript', 'application/javascript', 'application/ecmascript', 'text/ecmascript', 'application/x-javascript', 'text/jscript', 'text/livescript', 'text/x-ecmascript', 'text/x-javascript', 'application/x-ecmascript', 'text/javascript1.0', 'text/javascript1.1', 'text/javascript1.2', 'text/javascript1.3', 'text/javascript1.4', 'text/javascript1.5']);
          if (type && type !== 'module' && !javascriptTypes.has(mime)) throw new Error(`Unrecognised inline script type in ${filename}`);
          hashes.add("'sha256-" + createHash('sha256').update(script.textContent, 'utf8').digest('base64') + "'");
        }
      }
    }
  }
  await walk(directory);
  if (!pages) throw new Error('No generated HTML pages');
  return { hashes: [...hashes].sort(), pages };
}

/** Generate an exact-build candidate; callers must still test and deploy a response header. */
export function contentSecurityPolicy(origins, hashes) {
  if (!Array.isArray(origins) || !Array.isArray(hashes) || hashes.some(hash => !/^'sha256-[A-Za-z0-9+/]{43}='$/.test(hash))) throw new Error('Invalid CSP inputs');
  return ["default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'none'", "form-action 'self'", `script-src 'self' ${hashes.join(' ')}`.trim(), "style-src 'self' 'unsafe-inline'", "font-src 'self'", "img-src 'self' data: blob: https:", `connect-src 'self' https://storage.googleapis.com ${origins.join(' ')}`.trim(), 'frame-src https://www.youtube-nocookie.com'].join('; ');
}
