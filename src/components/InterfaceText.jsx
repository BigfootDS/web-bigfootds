import { useSyncExternalStore } from 'react';
import { interfaceText, interfaceMessage } from '../lib/interface-text.mjs';
import { readDiscoveryPreferences } from '../lib/discovery-preferences.mjs';

// The footer navigates or reloads on Apply. There is no in-page locale subscription.
const subscribe = () => () => {};
const browserLocale = () => readDiscoveryPreferences().locale;
const serverLocale = () => 'en-AU';

/** Keep pre-rendered text stable during hydration and use the chosen language
 * immediately for controls first mounted after navigation or an API response. */
export function useContentLocale() {
  return useSyncExternalStore(subscribe, browserLocale, serverLocale);
}

/** Annotate each translated fragment, retaining English as the server-rendered fallback. */
export function InterfaceText({ id, children = '', values = {} }) {
  // Resolve the current key during render. Keeping the previous translation in
  // state could leave a busy label on a control that was already enabled again.
  const value = interfaceText(id, useContentLocale());
  if (value.text === id && children) return <span lang="en-AU">{children}</span>;
  const text = value.text.replace(/\{([a-z]+)\}/g, (match, key) => Object.hasOwn(values, key) ? String(values[key]) : match);
  return <span lang={value.locale}>{text}</span>;
}

/** Render known application status copy without altering unknown content. */
export function InterfaceMessage({ text }) {
  const value = interfaceMessage(text, useContentLocale());
  return <span lang={value.locale}>{value.text}</span>;
}
