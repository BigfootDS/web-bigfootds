/** Public content preferences. These never attest residence or account eligibility. */
export const languages = {
  'en-AU': 'English (Australia)', en: 'English', 'en-GB': 'English (UK)', fr: 'Français', de: 'Deutsch', es: 'Español',
  it: 'Italiano', pt: 'Português', nl: 'Nederlands', ru: 'Русский', ja: '日本語', ko: '한국어',
  'zh-Hans': '简体中文', 'zh-Hant': '繁體中文', 'zh-CN': '中文 (中国)', 'zh-TW': '中文 (台灣)'
};
export const localePattern = /^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-[A-Z]{2}|-[0-9]{3})?$/;
const key = 'bigfootds.discovery.v1';

/** Read only bounded, non-personal content filters. Private browsing may disable storage. */
export function readDiscoveryPreferences() {
  try {
    const { locale, region } = JSON.parse(localStorage.getItem(key) || '{}');
    if (typeof locale === 'string' && localePattern.test(locale) &&
        typeof region === 'string' && /^(?:[A-Z]{2})?$/.test(region)) return { locale, region };
  } catch { /* Retain usable public defaults. */ }
  return { locale: 'en-AU', region: '' };
}

/** Save explicit choices without inferring region from the selected language. */
export function saveDiscoveryPreferences(locale, region) {
  if (typeof locale !== 'string' || !localePattern.test(locale)
    || typeof region !== 'string' || !/^(?:[A-Z]{2})?$/.test(region)) return false;
  try {
    // A language-only choice leaves signup free to suggest a market. Once a
    // visitor clears an existing region, keep that global-only choice.
    const cleared = !region && (readDiscoveryPreferences().region || regionWasCleared());
    localStorage.setItem(key, JSON.stringify({ locale, region, ...(cleared && { regionCleared: true }) }));
    return true;
  } catch { return false; }
}

function regionWasCleared() {
  try { return JSON.parse(localStorage.getItem(key) || '{}')?.regionCleared === true; }
  catch { return false; }
}

/**
 * Take only explicit country subtags from the browser's preferred languages.
 * Never maximise a bare language to a likely country or use the site's locale.
 * @param {readonly string[]} tags Browser preferences, most preferred first.
 * @returns {string} A selectable two-letter region, or an empty string.
 */
export function detectDiscoveryRegion(tags) {
  for (const tag of tags) {
    try {
      // ICU can add a country when canonicalising an alias such as "cnr".
      // Require it in the original tag, before variants and extensions.
      if (typeof tag !== 'string' || !/^[a-z]{2,8}(?:-[a-z]{4})?-[a-z]{2}(?:-|$)/i.test(tag)) continue;
      const { region } = new Intl.Locale(tag);
      if (region && /^[A-Z]{2}$/.test(region) && !['ZZ', 'EU', 'EZ', 'UN', 'XA', 'XB'].includes(region)
        && new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' }).of(region)) return region;
    } catch { /* Ignore malformed tags and browsers without region support. */ }
  }
  return '';
}

/**
 * Initialise discovery on this browser after an accepted signup. Re-read
 * storage after the request so a choice made while waiting wins. Failure to
 * detect or store a hint must never change the registration result.
 * @returns {string} The newly saved region only, for the confirmation view.
 */
export function initialiseSignupRegion() {
  try {
    const { locale, region } = readDiscoveryPreferences();
    if (region || regionWasCleared()) return '';
    const detected = detectDiscoveryRegion([navigator.language, ...(navigator.languages ?? [])]);
    if (!detected || !saveDiscoveryPreferences(locale, detected)) return '';
    window.dispatchEvent(new Event('bigfootds:discovery-region'));
    return detected;
  } catch { return ''; }
}

/** Only listing requests take a region. An exact Event link is shared across regions. */
export function localiseRequest(url, listing = false) {
  const { locale, region } = readDiscoveryPreferences();
  url.searchParams.set('locale', locale);
  if (listing && region) url.searchParams.set('region', region);
  return url;
}

/** Prefer an exact translation then its parent language. Never guess another market. */
export function translationFor(variants, locale = readDiscoveryPreferences().locale) {
  let code = locale;
  while (code) {
    const match = variants.find(variant => variant.locale === code);
    if (match) return match;
    const split = code.lastIndexOf('-');
    code = split > 0 ? code.slice(0, split) : '';
  }
}
