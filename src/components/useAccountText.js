import { useContentLocale } from './InterfaceText.jsx';
import csv from '../translations/account.csv?raw';
import { parseTranslationCsv } from '../lib/interface-csv.mjs';
import { interfaceMessage } from '../lib/interface-text.mjs';

const table = parseTranslationCsv(csv);
const keys = new Map(Object.entries(table['en-AU']).map(([key, source]) => [source, key]));

/**
 * Translate application labels at render time. Keep choice values and commands
 * in their original form. Pass player names, identifiers and amounts only as
 * values so they cannot select a message or introduce new placeholders.
 * Use lang on the enclosing panel and leave player-authored passages unlabelled.
 * @returns {{lang: string, t: (source: string, values?: Record<string, string | number>) => string}}
 */
export function useAccountText() {
  let lang = useContentLocale();
  // Account catalogues have identical key sets. Resolve a custom regional
  // preference to a supported parent before labelling the whole panel.
  while (!table[lang] && lang.includes('-')) lang = lang.slice(0, lang.lastIndexOf('-'));
  if (!table[lang]) lang = 'en-AU';
  function t(source, values) {
    if (!source) return source;
    const key = keys.get(source);
    const text = key ? table[lang][key] ?? source : interfaceMessage(source, lang).text;
    if (!values) return text;
    return text.replace(/\{([a-z]+)\}/g, (match, name) => Object.hasOwn(values, name) ? String(values[name]) : match);
  }
  return { lang, t };
}
