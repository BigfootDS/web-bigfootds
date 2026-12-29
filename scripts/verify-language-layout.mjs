import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { chromium } from 'playwright-core';
import { languages } from '../src/lib/discovery-preferences.mjs';

// Use the fixture build without starting a server. Never let a service URL,
// embedded video or image in a project article reach a real provider.
const origin = 'https://website.invalid';
const dist = resolve('dist');
const projects = (await readdir('src/content/projects')).filter(name => /\.mdx?$/.test(name))
  .map(name => '/projects/' + name.replace(/\.mdx?$/, '') + '/');
assert.ok(projects.length);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });

/** Only serve files in dist to the isolated browser, without following redirects. */
async function serveFixture(route) {
  const url = new URL(route.request().url());
  if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
  const file = resolve(dist, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
  if (!file.startsWith(dist + sep)) return route.abort();
  try {
    await route.fulfill({ path: file });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await route.fulfill({ status: 404, body: '' });
  }
}

/** Compare authored destinations and commands even when translated sentences reorder links. */
async function inspectArticle(page, path, locale) {
  await page.goto(origin + path);
  await page.locator('footer [data-interface-key="nav.contact"][lang="' + locale + '"]').waitFor();
  const notice = page.locator('.site-header .translation-notice');
  await page.locator('.site-header .translation-notice[lang]').waitFor({ state: 'attached' });
  const translated = locale.split('-')[0] !== 'en';
  assert.equal(await notice.isVisible(), translated, path + ' in ' + locale);
  if (translated) {
    assert.equal(await notice.getAttribute('lang'), locale);
    assert.ok((await notice.innerText()).trim().length > 0);
    // The overview heading uses the interface catalogue before article copy is loaded.
    await page.locator('.project .prose p[lang="' + locale + '"]:not([data-interface-key])').first().waitFor();
  }
  for (const width of [390, 1350]) {
    await page.setViewportSize({ width, height: 884 });
    const overflow = await page.evaluate(async () => {
      await document.fonts.ready;
      return document.documentElement.scrollWidth - innerWidth;
    });
    assert.ok(overflow <= 1, path + ' in ' + locale + ' overflows a ' + width + 'px screen by ' + overflow + 'px');
  }
  return page.locator('.project .prose').evaluate(article => ({
    links: [...article.querySelectorAll('a')].map(link => link.getAttribute('href')).sort(),
    code: [...article.querySelectorAll('code')].map(node => node.textContent).sort()
  }));
}

try {
  const page = await browser.newPage({ serviceWorkers: 'block', offline: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(10000);
  await page.route('**/*', serveFixture);
  await page.goto(origin + '/');
  const baseline = new Map();
  const locales = ['en-AU', ...Object.keys(languages).filter(code => code !== 'en-AU')];
  for (const locale of locales) {
    await page.evaluate(value => localStorage.setItem('bigfootds.discovery.v1', JSON.stringify({ locale: value, region: '' })), locale);
    for (const path of projects) {
      const article = await inspectArticle(page, path, locale);
      if (locale === 'en-AU') baseline.set(path, article);
      else assert.deepEqual(article, baseline.get(path), path + ' in ' + locale);
    }
  }
  for (const [locale, visible, language] of [['fr-CA', true, 'fr'], ['sv', true, 'en-AU'], ['en-NZ', false, 'en']]) {
    await page.evaluate(value => localStorage.setItem('bigfootds.discovery.v1', JSON.stringify({ locale: value, region: '' })), locale);
    await page.goto(origin + '/');
    const notice = page.locator('.translation-notice[lang="' + language + '"]');
    await notice.waitFor({ state: 'attached' });
    assert.equal(await notice.isVisible(), visible, locale);
  }
  assert.deepEqual(errors, []);
  console.log('Project layouts passed for', projects.length, 'articles in', locales.length, 'languages at both widths.');
} finally {
  await browser.close();
}
