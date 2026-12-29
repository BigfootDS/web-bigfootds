import csv from '../translations/interface.csv?raw';
import { parseTranslationCsv, translatedValue } from './interface-csv.mjs';
import { readDiscoveryPreferences } from './discovery-preferences.mjs';

const table = parseTranslationCsv(csv);
const messageKeys = new Map(Object.entries(table['en-AU']).map(([key, text]) => [text, key]));

/**
 * Resolve interface copy with its actual language. Keep user content outside this API.
 * @returns {{text: string, locale: string}} The fallback locale can differ from the requested one.
 */
export function interfaceText(key, locale = readDiscoveryPreferences().locale) {
  return translatedValue(table, locale, key);
}

/**
 * Update the text of a single label without interpreting any substitution as
 * markup. Keep the source copy if a newly added page lacks a translation key.
 * @param {HTMLElement} node A text-only element, never a container of controls.
 * @param {string} key Stable CSV key.
 * @param {Record<string, string | number | undefined>} [values] Named placeholders.
 */
export function setInterfaceText(node, key, values = {}) {
  const result = interfaceText(key);
  if (result.text === key) return;
  node.textContent = result.text.replace(/\{([a-z]+)\}/g, (match, name) => String(values[name] ?? match));
  node.lang = result.locale;
}

/**
 * Translate explicitly marked static labels within one mounted island.
 * Accessible names use a separate marker so the links and controls inside
 * navigation landmarks survive. Only text and these two attributes may change.
 * @param {Document | Element | null} [root] A missing island must leave the rest of the page alone.
 */
export function translateInterface(root = document) {
  if (!root) return;
  for (const node of root.querySelectorAll('[data-interface-key]')) {
    setInterfaceText(node, node.dataset.interfaceKey, { network: node.dataset.network });
  }
  for (const node of root.querySelectorAll('[data-interface-label], [data-interface-title]')) {
    const label = node.dataset.interfaceLabel;
    const key = label || node.dataset.interfaceTitle;
    const result = interfaceText(key);
    if (result.text === key) continue;
    node.setAttribute(label ? 'aria-label' : 'title', result.text);
    node.lang = result.locale;
  }
}

/** Resolve only known interface literals; unknown text stays explicitly English. */
export function interfaceMessage(message, locale = readDiscoveryPreferences().locale) {
  const key = messageKeys.get(message);
  return key ? translatedValue(table, locale, key) : { text: message, locale: 'en-AU' };
}
