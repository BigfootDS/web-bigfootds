import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { contentSecurityPolicy, inlineScriptHashes } from './csp-policy.mjs';

const chrome = process.env.CSP_TEST_BROWSER || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '');
test('real response header permits the build script and blocks unauthorised inline and remote scripts', { skip: !chrome || !existsSync(chrome) }, async () => {
 const dir = await mkdtemp(join(tmpdir(), 'csp-browser-'));
 const allowed = 'document.documentElement.dataset.allowed="yes"';
 await writeFile(join(dir, 'index.html'), `<script>${allowed}</script>`);
 const { hashes } = await inlineScriptHashes(dir);
 const policy = contentSecurityPolicy([], hashes);
 let leaked = false;
 const remote = createServer((_req, res) => { leaked = true; res.end('document.documentElement.dataset.remote="yes"'); });
 await new Promise(resolve => remote.listen(0, '127.0.0.1', resolve));
 const server = createServer((req, res) => {
   res.setHeader('Content-Security-Policy', policy);
   if (req.url === '/app.js') { res.setHeader('Content-Type', 'text/javascript'); res.end('document.documentElement.dataset.external="yes"'); return; }
   res.setHeader('Content-Type', 'text/html; charset=utf-8');
   res.end(`<html><script>${allowed}</script><script src="/app.js"></script><script>document.documentElement.dataset.blocked="no"</script><script src="http://127.0.0.1:${remote.address().port}/evil.js"></script><body>fixture</body></html>`);
 });
 await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
 try {
   const args = ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--no-proxy-server', `--user-data-dir=${join(dir, 'profile')}`, '--dump-dom', `http://127.0.0.1:${server.address().port}/`];
   const child = spawn(chrome, args, { stdio: ['ignore', 'pipe', 'pipe'] }); let output = '', errors = '';
   child.stdout.on('data', chunk => { output += chunk; }); child.stderr.on('data', chunk => { errors += chunk; });
   const code = await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', resolve); });
   assert.equal(code, 0, errors); assert.match(output, /data-allowed="yes"/); assert.match(output, /data-external="yes"/); assert.doesNotMatch(output, /data-blocked="no"/); assert.doesNotMatch(output, /data-remote="yes"/); assert.equal(leaked, false);
 } finally { await Promise.all([new Promise(resolve => server.close(resolve)), new Promise(resolve => remote.close(resolve))]); await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
});

test('fixture-built home page hydrates under the generated response header', { skip: !chrome || !existsSync(chrome) || !existsSync('dist/index.html') }, async () => {
 const { readFile } = await import('node:fs/promises'); const { resolve, extname, sep } = await import('node:path');
 const root = resolve('dist'); const { hashes } = await inlineScriptHashes(root);
 const policy = contentSecurityPolicy([], hashes); const profile = await mkdtemp(join(tmpdir(), 'csp-site-'));
 const server = createServer(async (req, res) => {
   try { const path = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
     if (path !== root && !path.startsWith(root + sep)) throw new Error('outside');
     const file = path === root ? join(root, 'index.html') : path; const body = await readFile(file);
     res.setHeader('Content-Security-Policy', policy);
     res.setHeader('Content-Type', ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' })[extname(file)] || 'application/octet-stream'); res.end(body);
   } catch { res.statusCode = 404; res.end(); }
 });
 await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
 try {
   const child = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-extensions', '--no-proxy-server', `--user-data-dir=${profile}`, '--virtual-time-budget=3000', '--dump-dom', `http://127.0.0.1:${server.address().port}/`], { stdio: ['ignore', 'pipe', 'pipe'] });
   let output = '', errors = ''; child.stdout.on('data', chunk => { output += chunk; }); child.stderr.on('data', chunk => { errors += chunk; });
   const code = await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', resolve); });
   assert.equal(code, 0, errors);
   assert.match(output, /<button[^>]*id="menu-toggle"[^>]*aria-expanded="false"/);
   const { JSDOM } = await import('jsdom');
   const document = new JSDOM(output).window.document;
   assert.equal(document.querySelector('#menu-toggle')?.hidden, false);
   assert.equal(document.querySelector('.content-prefs')?.hidden, false);
   assert.match(output, /<option value="AU">/);
 } finally { await new Promise(resolve => server.close(resolve)); await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
});

test('response header permits signed Storage upload origin and blocks an unapproved upload origin', { skip: !chrome || !existsSync(chrome) }, async () => {
 const dir = await mkdtemp(join(tmpdir(), 'csp-upload-'));
 const script = `
   const blocked = [];
   document.addEventListener('securitypolicyviolation', event => { if (event.violatedDirective === 'connect-src') blocked.push(event.blockedURI); });
   Promise.allSettled([
     fetch('https://storage.googleapis.com/fixture-bucket', { method: 'POST', body: new FormData(), credentials: 'omit' }),
     fetch('https://unapproved.invalid/upload', { method: 'POST', body: new FormData(), credentials: 'omit' })
   ]).then(() => setTimeout(() => { document.documentElement.dataset.violations = blocked.join(','); document.documentElement.dataset.done = 'yes'; }, 100));`;
 await writeFile(join(dir, 'index.html'), `<script>${script}</script>`);
 const { hashes } = await inlineScriptHashes(dir); const policy = contentSecurityPolicy([], hashes);
 const server = createServer((_req, res) => { res.setHeader('Content-Security-Policy', policy); res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(`<html><script>${script}</script><body>upload fixture</body></html>`); });
 await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
 try {
   const child = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-extensions', '--no-proxy-server', '--host-resolver-rules=MAP storage.googleapis.com ~NOTFOUND, MAP unapproved.invalid ~NOTFOUND', `--user-data-dir=${join(dir, 'profile')}`, '--virtual-time-budget=4000', '--dump-dom', `http://127.0.0.1:${server.address().port}/`], { stdio: ['ignore', 'pipe', 'pipe'] });
   let output = '', errors = ''; child.stdout.on('data', chunk => { output += chunk; }); child.stderr.on('data', chunk => { errors += chunk; });
   const code = await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', resolve); });
   assert.equal(code, 0, errors); const { JSDOM } = await import('jsdom'); const data = new JSDOM(output).window.document.documentElement.dataset;
   assert.equal(data.done, 'yes'); assert.match(data.violations, /unapproved\.invalid/); assert.doesNotMatch(data.violations, /storage\.googleapis\.com/);
 } finally { await new Promise(resolve => server.close(resolve)); await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
});
