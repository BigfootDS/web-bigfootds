import {
  createEventDetailUrl,
  createPublicLiveOpsRequestInit,
  readPublicLiveOpsEvent
} from './liveops-discovery.mjs';

/**
 * Confirms whether a generated player Event page is still currently public.
 *
 * A `404` is authoritative for an expired, unpublished, or removed Event and
 * lets the page hide stale copy. A restored revision may reuse the public ID
 * with different dates or content. Compare the fields displayed on the static
 * page before declaring them current. Transport, configuration and malformed-data
 * failures are deliberately only `unconfirmed`: a static site must not claim
 * that an Event ended merely because its availability check could not run.
 *
 * @param {{ apiBaseUrl: string | undefined, eventId: string, expectedEvent?: import('./liveops-discovery.mjs').PublicLiveOpsItem, fetchImpl?: typeof fetch, signal?: AbortSignal }} options - Anonymous public Event request settings.
 * @returns {Promise<'available' | 'unavailable' | 'changed' | 'unconfirmed'>} Current safe availability state.
 */
export async function resolvePublicEventAvailability(options) {
  const result = await fetchCurrentEvent(options);
  const snapshot = options.expectedEvent;
  if (result.status !== 'available' || !snapshot) return result.status;
  const fields = ['id', 'projectId', 'title', 'summary', 'startsAt', 'endsAt'];
  return fields.some(key => result.event[key] !== snapshot[key])
    || result.event.reward?.productId !== snapshot.reward?.productId
    || result.event.reward?.quantity !== snapshot.reward?.quantity
    || result.event.reward?.scope !== snapshot.reward?.scope
    || JSON.stringify(result.event.tags) !== JSON.stringify(snapshot.tags) ? 'changed' : 'available';
}

/**
 * Read fresh public copy on each visit. The static route can outlive its
 * content, or the service can replace a run without changing the identifier.
 * Only trust a period returned by the service for the exact requested run.
 * @param {Parameters<typeof resolvePublicEventAvailability>[0] & {run?: string}} options
 * @returns {Promise<{status: 'available', period?: import('./liveops-discovery.mjs').EventPeriod, event: import('./liveops-discovery.mjs').PublicLiveOpsItem} | {status: 'unavailable' | 'unconfirmed'}>}
 */
export async function fetchCurrentEvent(options) {
  try {
    const url = createEventDetailUrl(options.apiBaseUrl, options.eventId, options.run);
    const response = await (options.fetchImpl ?? fetch)(url, createPublicLiveOpsRequestInit(options.signal, url));

    if (response.status === 404) return { status: 'unavailable' };
    if (!response.ok) return { status: 'unconfirmed' };

    const body = await response.json();
    if (options.run !== undefined) {
      const { period, ...envelope } = body;
      const event = readPublicLiveOpsEvent(envelope);
      if (!['upcoming', 'current', 'past'].includes(period) || event.id !== options.eventId
        || event.startsAt !== options.run || (period === 'past' && !event.endsAt)) return { status: 'unconfirmed' };
      return { status: 'available', event, period };
    }
    const event = readPublicLiveOpsEvent(body);
    return event.id === options.eventId ? { status: 'available', event } : { status: 'unconfirmed' };
  } catch {
    return { status: 'unconfirmed' };
  }
}
