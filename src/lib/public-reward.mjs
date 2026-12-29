/**
 * Use one closed reward shape for the static snapshot and live readers.
 * Only the scope, product and quantity are public. The claim service loads its own
 * authoritative copy and the browser never supplies either field to a grant.
 */
export function readPublicReward(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).some(key => !['scope', 'productId', 'quantity'].includes(key))
      || (value.scope !== undefined && value.scope !== 'profile') || typeof value.productId !== 'string'
      || !/^[a-z][a-z0-9._-]{0,79}$/.test(value.productId)
      || !Number.isSafeInteger(value.quantity) || value.quantity <= 0 || (value.scope === 'profile' && value.quantity !== 1)) {
    throw new Error('Invalid public Event reward');
  }
  return { ...(value.scope === 'profile' ? { scope: 'profile' } : {}), productId: value.productId, quantity: value.quantity };
}
