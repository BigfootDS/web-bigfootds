import assert from 'node:assert/strict';
import test from 'node:test';
import { detectDiscoveryRegion, localiseRequest, readDiscoveryPreferences, saveDiscoveryPreferences, translationFor } from '../src/lib/discovery-preferences.mjs';

test('only an explicit browser country can suggest a discovery region', () => {
  assert.equal(detectDiscoveryRegion(['zh-Hant-TW', 'en-AU']), 'TW');
  assert.equal(detectDiscoveryRegion(['en', 'bad input', 'es-419', 'fr-ca']), 'CA');
  assert.equal(detectDiscoveryRegion(['de-DE-u-ca-gregory']), 'DE');
  assert.equal(detectDiscoveryRegion(['de', 'zh-Hant', 'en-ZZ', 'en-UK-invalid-', 'es-419', 'en-EU', 'en-XX']), '');
  assert.equal(detectDiscoveryRegion([]), '');
  assert.equal(detectDiscoveryRegion(['cnr', 'prs', 'swc', 'cnr-Latn']), '');
  assert.equal(detectDiscoveryRegion(['en-u-rg-gbzzzz', 'es-419', 'cnr', 'fr-CA']), 'CA');
  assert.equal(detectDiscoveryRegion(['cnr-Latn-AU']), 'AU');
});

test('a content preference changes discovery only and tolerates broken storage', () => {
  let data = 'broken';
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => data, setItem: (_, val) => { data = val; }
  } });
  try {
    assert.deepEqual(readDiscoveryPreferences(), { locale:'en-AU', region:'' });
    assert.ok(saveDiscoveryPreferences('en-AU','AU'));
    assert.equal(localiseRequest(new URL('https://example.org'), true).search, '?locale=en-AU&region=AU');
    assert.equal(translationFor([{locale:'en-AU'}, {locale:'en'}]).locale, 'en-AU');
    assert.ok(saveDiscoveryPreferences('fr-CA','AU'));
    assert.equal(localiseRequest(new URL('https://example.org'), true).search, '?locale=fr-CA&region=AU');
    assert.equal(localiseRequest(new URL('https://example.org')).search, '?locale=fr-CA');
    assert.equal(translationFor([{locale:'fr'}]).locale, 'fr');
    assert.equal(translationFor([{locale:'fr'}, {locale:'fr-CA'}]).locale, 'fr-CA');
    assert.equal(translationFor([{locale:'de'}]), undefined);
    assert.equal(saveDiscoveryPreferences('bad code','NZ'), false);
    assert.equal(saveDiscoveryPreferences('en','NZL'), false);
    assert.ok(saveDiscoveryPreferences('ja',''));
    assert.equal(localiseRequest(new URL('https://example.org'), true).search, '?locale=ja');
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});
