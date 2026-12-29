import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('..', import.meta.url);

async function readSource(relativePath) {
	return readFile(new URL(relativePath, root), 'utf8');
}

test('gives the staff News editor a wide workspace without widening public pages', async () => {
	const global = await readSource('src/styles/global.css');
	assert.match(await readSource('src/pages/admin/news/editor/index.astro'), /<main class="editor-page">/);
	assert.match(global, /main\.editor-page\s*\{[^}]*width:\s*100%;[^}]*max-width:\s*108rem;/);
	assert.match(global, /main\s*\{[^}]*width:\s*720px;/);
});
