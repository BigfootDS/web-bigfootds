/**
 * Request the public profile and Event fields that older website builds reject.
 * Older services can return their original JSON. Caller metadata stays with
 * Bigfoot Fetcher and this header grants no additional access.
 */
export const publicView = 'application/json; bds-view=2';
