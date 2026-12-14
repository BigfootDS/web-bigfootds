import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const projectsPath = resolve(process.cwd(), 'src/content/projects');

async function readProjectFrontmatter(name) {
  const content = await readFile(resolve(projectsPath, name), 'utf8');
  const frontmatter = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert.notEqual(frontmatter, null, `${name} should have frontmatter`);
  return frontmatter[1];
}

test('includes the current BigfootDS semantic-versioning project suite', async () => {
  const entries = [
    ['unitysemverupdater.md', 'Unity Semver Updater'],
    ['godotsemverupdater.md', 'Godot Semver Updater'],
    ['unrealsemverupdater.md', 'Unreal Semver Updater'],
    ['nodejssemverupdater.md', 'NodeJS Semver Updater'],
    ['gameautomatedsemver.md', 'Game Automated Semver']
  ];

  for (const [name, title] of entries) {
    const frontmatter = await readProjectFrontmatter(name);
    assert.match(frontmatter, new RegExp(`title: '${title}'`));
    assert.match(frontmatter, /^heroImage: 'https:\/\//m);
  }
});

test('sets the approved Home feature order and serves Godmaker from its current route with local artwork', async () => {
	const [planetProtector, godmaker, beehive] = await Promise.all([
		readProjectFrontmatter('planetprotectorvr.md'),
		readProjectFrontmatter('godmaker.mdx'),
		readProjectFrontmatter('thebestestbeehive.mdx')
	]);

	assert.match(planetProtector, /^featuredOrder: 1$/m);
	assert.match(godmaker, /^title: 'Godmaker: Patrons & Prophets'$/m);
	assert.match(godmaker, /^heroImage: '\/projects\/godmaker\/SteamHeaderCapsule\.png'$/m);
	assert.match(godmaker, /^featuredOrder: 2$/m);
	assert.match(beehive, /^featuredOrder: 3$/m);
	const heroImage = await readFile(resolve(process.cwd(), 'public/projects/godmaker/SteamHeaderCapsule.png'));
	assert.ok(heroImage.byteLength > 0, 'Godmaker local card artwork should be published with the static site');
	await assert.rejects(readFile(resolve(projectsPath, 'patronsimulator.mdx')));
});

test('only the three games have an explicit Home order and Godmaker remains in development', async () => {
  const { readdir } = await import('node:fs/promises');
  const featured = [];
  for (const file of await readdir(projectsPath)) {
    const metadata = await readProjectFrontmatter(file);
    if (file === 'godmaker.mdx') assert.doesNotMatch(metadata, /^pubDate:/m);
    if (metadata.includes('featuredOrder:')) {
      assert.match(metadata, /^section: 'Games'$/m);
      featured.push(file);
    }
  }
  assert.deepEqual(featured.sort(), ['godmaker.mdx', 'planetprotectorvr.md', 'thebestestbeehive.mdx']);
});

test('adds the other approved current BigfootDS project cards', async () => {
  const entries = [
    ['bigfootdsstreamdockicons.md', 'BigfootDS Stream Dock Icons'],
    ['nodejstrickplay.md', 'NodeJS Trickplay']
  ];

  for (const [name, title] of entries) {
    const frontmatter = await readProjectFrontmatter(name);
    assert.match(frontmatter, new RegExp(`title: '${title}'`));
    assert.match(frontmatter, /^heroImage: 'https:\/\//m);
  }
});
