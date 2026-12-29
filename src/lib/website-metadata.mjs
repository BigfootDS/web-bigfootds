import { metadataHeaders } from '@bigfootds/bigfoot-fetcher/metadata';
import { readDiscoveryPreferences } from './discovery-preferences.mjs';

/**
 * Supply the website identity and chosen language only to the public Auth
 * routes that accept them. The signup region stays local until discovery.
 */
export function websiteAuthMetadata() {
  return metadataHeaders({
    platformName: 'Website',
    platformType: 'website',
    productName: '@bigfootds/web-bigfootds',
    contentLanguage: readDiscoveryPreferences().locale
  });
}
