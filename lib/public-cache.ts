/**
 * For public data that is the same for everyone: the CDN answers for a minute (and keeps answering while it
 * fetches a fresh copy), so visitors don't each run a function and a database query. Requests with a login
 * token are never answered from the CDN, so admins always see what they just saved.
 */
export const PUBLIC_CACHE = { 'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=600', Vary: 'Authorization' };
