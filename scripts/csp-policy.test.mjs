import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serviceNames, serviceOrigins, inlineScriptHashes, contentSecurityPolicy } from './csp-policy.mjs';
const values = Object.fromEntries(serviceNames.map((name, i) => [name, `https://service${i}.example`]));
test('validates all browser origins and rejects credentials, paths, insecure and missing values', () => {
 assert.equal(serviceOrigins(values).length, 8);
 for (const bad of ['http://service.example', 'https://user:pass@service.example', 'https://service.example/path', 'https://service.example?x=1', '']) assert.throws(() => serviceOrigins({ ...values, MS_AUTH_BASE_URL: bad }));
 assert.deepEqual(serviceOrigins(Object.fromEntries(serviceNames.map(name => [name, 'http://127.0.0.1:3000'])), true), ['http://127.0.0.1:3000']);
});
test('hashes exact executable inline code and excludes inert JSON and external scripts', async () => {
 const dir = await mkdtemp(join(tmpdir(), 'csp-test-'));
 try { await writeFile(join(dir, 'index.html'), '<script>window.ok=1</script><script type="application/json">{}</script><script src="/app.js"></script>');
 const { hashes, pages } = await inlineScriptHashes(dir); assert.equal(pages, 1); assert.equal(hashes.length, 1);
 const policy = contentSecurityPolicy(serviceOrigins(values), hashes); assert.match(policy, /script-src 'self' 'sha256-/); assert.doesNotMatch(policy, /script-src[^;]*unsafe-inline/); assert.match(policy, /connect-src[^;]*https:\/\/storage\.googleapis\.com/);
 } finally { await rm(dir, { recursive: true, force: true }); }
});

test('includes JavaScript MIME parameters and fails closed for unknown inline types', async () => {
 const dir = await mkdtemp(join(tmpdir(), 'csp-mime-'));
 try {
  await writeFile(join(dir, 'index.html'), '<script type="text/javascript; charset=utf-8">window.ok=1</script><script type="application/x-javascript">window.two=2</script>');
  assert.equal((await inlineScriptHashes(dir)).hashes.length, 2);
  await writeFile(join(dir, 'index.html'), '<script type="unexpected/type">window.unknown=1</script>');
  await assert.rejects(inlineScriptHashes(dir), /Unrecognised inline script type/);
 } finally { await rm(dir, { recursive: true, force: true }); }
});
