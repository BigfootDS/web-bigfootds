import { translatedValue } from './interface-csv.mjs';

const slots = ['{first}', '{second}', '{third}'];

/**
 * Localise the static Markdown project template once, after rendering. Match
 * whole English sentences so changed copy stays in English until reviewed.
 * Reuse inline links, emphasis and code nodes in the translated order. Never
 * interpret translator text as markup or replace an address or code sample.
 * @param {Document} page A project detail page, never a News or player document.
 * @param {Record<string, Record<string,string>>} table Parsed project catalogue.
 * @param {string} locale Reader's selected language.
 * @returns {string[]} Unmatched passages for the fixture build's coverage check.
 */
export function translateProject(page, table, locale) {
  const bySource = new Map(Object.entries(table['en-AU']).map(([key, source]) => [source, key]));
  const missing = [];
  function lookup(source) {
    const text = source.trim().replace(/\s+/g, ' ');
    if (!/[a-z]/i.test(text) || /^https?:/.test(text)) return;
    const key = bySource.get(text);
    if (!key) { missing.push(text); return; }
    const result = translatedValue(table, locale, key);
    if (result.locale !== 'en-AU') return result;
  }

  for (const node of page.querySelectorAll('.project .prose *, [data-local-project] a')) {
    if (node.closest('pre,code,style,script,svg,textarea,[data-interface-key]')) continue;
    const attr = node.matches('img[alt]') ? 'alt' : node.matches('iframe[title]') ? 'title' : null;
    if (attr) {
      const result = lookup(node.getAttribute(attr));
      if (result) { node.setAttribute(attr, result.text); node.lang = result.locale; }
    }
    const parts = [...node.childNodes];
    if (!parts.some(part => part.nodeType === 3 && part.textContent.trim())) continue;
    const inline = [];
    // Lists can include a nested list after their introductory text.
    const trailing = [];
    let source = '';
    for (const part of parts) {
      if (part.nodeType === 3) source += part.textContent;
      else if (part.nodeType === 1 && part.matches('code,a,em')) {
        source += slots[inline.length];
        inline.push(part);
      } else trailing.push(part);
    }
    const result = lookup(source);
    if (!result || inline.length > slots.length || trailing.some(child =>
      child.nodeType === 1 && !child.matches('ul,ol'))) continue;
    const translated = result.text.split(/(\{first\}|\{second\}|\{third\})/)
      .map(part => inline[slots.indexOf(part)] ?? part);
    node.replaceChildren(...translated, ...trailing);
    node.lang = result.locale;
  }
  return missing;
}
