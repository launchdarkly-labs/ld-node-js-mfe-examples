/**
 * Translate the LD multi-context the host initializes with into the
 * `x-user-*` headers the Node server's simulated auth middleware reads.
 *
 * Every call to the server (bootstrap, profile, audit, secure-action) must
 * send the same headers so the server builds the same evaluation context as
 * the browser SDK — otherwise client and server flag results can diverge.
 */
export function contextHeaders(userContext) {
  if (!userContext) return {};
  const loc = userContext.location || {};
  const lang = userContext.language || {};
  const accountType = userContext.account?.type || userContext.account?.custom?.type;

  return {
    'x-user-id': userContext.user?.key || userContext.key || '',
    'x-account-id': userContext.account?.key || userContext.custom?.accountId || '',
    'x-user-role': userContext.user?.role || userContext.user?.custom?.role || userContext.custom?.role || '',
    ...(accountType && { 'x-account-type': accountType }),
    // Forward language + location so the server's evaluation context
    // matches what the React SDK uses client-side.
    ...(lang.code && { 'x-user-language': lang.code }),
    ...(loc.country && { 'x-user-country': loc.country }),
    ...(loc.region && { 'x-user-region': loc.region }),
    ...(loc.state && { 'x-user-state': loc.state }),
    ...(loc.city && { 'x-user-city': loc.city }),
    ...(loc.timezone && { 'x-user-timezone': loc.timezone }),
  };
}
