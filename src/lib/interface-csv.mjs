/** Parse a UTF-8 translation CSV, preserving quoted commas, quotes and line breaks. */
export function parseTranslationCsv(input) {
  const rows = [];
  let row = [], field = '', quoted = false, closed = false;
  const text = input.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') { quoted = false; closed = true; }
      else field += c;
    } else if (c === '"') {
      if (field || closed) throw new Error('Invalid CSV quote');
      quoted = true;
    } else if (c === ',' || c === '\n' || c === '\r') {
      row.push(field); field = ''; closed = false;
      if (c !== ',') { rows.push(row); row = []; if (c === '\r' && text[i + 1] === '\n') i++; }
    } else {
      if (closed) throw new Error('Invalid CSV after quote');
      field += c;
    }
  }
  if (quoted) throw new Error('Unclosed CSV quote');
  if (field || row.length || closed) { row.push(field); rows.push(row); }
  if (rows.shift()?.join(',') !== 'key,locale,status,text') throw new Error('Expected key,locale,status,text header');
  const result = Object.create(null);
  for (const values of rows) {
    const [key, locale, status, value] = values;
    if (values.length !== 4 || !['approved', 'draft'].includes(status) || !/^[a-z][a-z0-9_.-]*$/.test(key) || !/^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-[A-Z]{2}|-[0-9]{3})?$/.test(locale) || !value?.startsWith("'") || !value.slice(1).trim()) throw new Error('Invalid translation row');
    result[locale] ??= Object.create(null);
    if (Object.hasOwn(result[locale], key)) throw new Error('Duplicate translation');
    result[locale][key] = value.slice(1);
  }
  if (!result['en-AU']) throw new Error('Missing English baseline');
  const placeholders = value => (value.match(/\{[a-z]+\}/g) ?? []).toSorted();
  for (const [locale, entries] of Object.entries(result)) if (locale !== 'en-AU') for (const [key, value] of Object.entries(entries)) {
    if (!Object.hasOwn(result['en-AU'], key)) throw new Error('Unknown translation key');
    if (JSON.stringify(placeholders(value)) !== JSON.stringify(placeholders(result['en-AU'][key]))) throw new Error('Translation placeholders differ');
  }
  return result;
}

/** Resolve a key with an English fallback; missing keys remain visible to developers. */
export function translation(table, locale, key) {
  return translatedValue(table, locale, key).text;
}

/** Return the language actually used so fallback copy has the correct language annotation. */
export function translatedValue(table, locale, key) {
  let candidate = locale;
  while (candidate) {
    if (table[candidate]?.[key] !== undefined) return { text: table[candidate][key], locale: candidate };
    const index = candidate.lastIndexOf('-'); candidate = index < 0 ? '' : candidate.slice(0, index);
  }
  if (table['en-AU']?.[key] !== undefined) return { text: table['en-AU'][key], locale: 'en-AU' };
  return { text: key, locale: 'en-AU' };
}
