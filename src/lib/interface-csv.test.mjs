import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseTranslationCsv, translatedValue } from './interface-csv.mjs';
import { languages } from './discovery-preferences.mjs';
import { JSDOM } from 'jsdom';
import { translateProject } from './project-text.mjs';

test('project translations cover the dropdown and preserve code, links and unrecognised prose', async () => {
  const csv = await readFile(new URL('../translations/projects.csv', import.meta.url), 'utf8');
  const table = parseTranslationCsv(csv);
  const keys = Object.keys(table['en-AU']).sort();
  for (const locale of Object.keys(languages)) {
    assert.deepEqual(Object.keys(table[locale]).sort(), keys, locale);
    const copy = table[locale]['nodejstrickplay.1'];
    if (!locale.startsWith('en')) assert.notEqual(copy, table['en-AU']['nodejstrickplay.1'], locale);
  }
  const page = new JSDOM(`<p>Usage</p><div class="project"><div class="prose">
    <p>When the above code is run and the <code>file</code> file contains <code>1.0</code>, this will be the output:</p>
    <p>Visit <a href="/more/">this page</a> for more detail.</p>
    <pre><code>Usage</code></pre><p>New English passage</p></div></div>`).window.document;
  const link = page.querySelector('a');
  table.fr['unitysemverupdater.9'] = '{second} dans {first} <img> $&';
  assert.deepEqual(translateProject(page, table, 'fr-CA'), ['New English passage']);
  assert.equal(page.querySelector('.prose p').textContent, '1.0 dans file <img> $&');
  assert.equal(page.querySelectorAll('img').length, 0);
  assert.equal(page.querySelector('a'), link);
  assert.equal(link.getAttribute('href'), '/more/');
  assert.equal(link.parentElement.textContent, 'Consultez cette page pour en savoir plus.');
  assert.equal(link.lang, 'fr');
  assert.equal(page.querySelector('pre').textContent, 'Usage');
  assert.equal(page.querySelector('p').textContent, 'Usage');
});

test('account actions and confirmations have unambiguous messages in every selectable language', async () => {
  const csv = await readFile(new URL('../translations/account.csv', import.meta.url), 'utf8');
  const table = parseTranslationCsv(csv);
  const baseline = Object.keys(table['en-AU']).sort();
  assert.equal(new Set(Object.values(table['en-AU'])).size, baseline.length);
  for (const locale of Object.keys(languages)) {
    assert.deepEqual(Object.keys(table[locale]).sort(), baseline, locale);
    for (const key of ['sessions.login-sessions', 'friends.accept', 'friends.incoming-requests', 'collection.count', 'recovery.finish-many', 'shop.paid']) {
      const value = translatedValue(table, locale, key);
      assert.equal(value.locale, locale);
      if (!locale.startsWith('en')) assert.notEqual(value.text, table['en-AU'][key], locale + ' ' + key);
    }
  }
});

test('loads committed spreadsheet text and falls back independently of region', async () => {
  const csv = await readFile(new URL('../translations/interface.csv', import.meta.url), 'utf8');
  const table = parseTranslationCsv(csv);
  assert.deepEqual(translatedValue(table, 'fr-CA', 'nav.news'), { locale: 'fr', text: 'Actualités' });
  assert.deepEqual(translatedValue(table, 'ja-JP', 'nav.news'), { locale: 'ja', text: 'ニュース' });
  assert.deepEqual(translatedValue(table, 'pl-PL', 'nav.news'), { locale: 'en-AU', text: 'News' });
  const baseline = Object.keys(table['en-AU']).sort();
  for (const locale of Object.keys(languages)) {
    assert.deepEqual(Object.keys(table[locale]).sort(), baseline, locale);
    for (const token of ['website', 'discord', 'twitch', 'youtube', 'github', 'bluesky', 'mastodon', 'steam', 'public', 'private']) {
      assert.match(table[locale]['profile.linkhelp'], new RegExp('\\b' + token + '\\b'), locale + ' must preserve ' + token);
    }
    for (const key of ['prefs.help', 'signup.rules', 'verify.send', 'projects.search', 'about.intro',
      'rewards.heading', 'eventdetail.active', 'contact.report', 'news.count']) {
      const value = translatedValue(table, locale, key);
      assert.equal(value.locale, locale);
      if (!locale.startsWith('en')) assert.notEqual(value.text, table['en-AU'][key], locale + ' ' + key);
    }
  }
  assert.notEqual(table['zh-CN']['nav.news'], table['zh-TW']['nav.news']);
});

test('parses quoted unicode and rejects malformed, duplicate or unknown keys and status', () => {
  const csv = 'key,locale,status,text\r\nx,en-AU,approved,"\'Hello, ""friend"""\r\nx,fr,draft,\'Été\r\n';
  const table = parseTranslationCsv(csv);
  assert.equal(table['en-AU'].x, 'Hello, "friend"');
  assert.throws(() => parseTranslationCsv(csv + "x,fr,draft,'Encore\n"));
  assert.throws(() => parseTranslationCsv(csv + "other,fr,draft,'Autre\n"));
  assert.throws(() => parseTranslationCsv(csv.replace("draft,'Été", "unknown,'Été")));
  assert.throws(() => parseTranslationCsv(csv.replace("'Été", '=1')));
  assert.throws(() => parseTranslationCsv("key,locale,status,text\nx,en-AU,approved,'Buy {amount}\nx,fr,draft,'Acheter\n"));
  assert.throws(() => parseTranslationCsv(csv + 'a,en-AU,draft,"unterminated'));
});
