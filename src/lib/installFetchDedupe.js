/**
 * Deduplicates concurrent and rapid-fire GET requests to shared public endpoints
 * (/api/settings, /api/sections, /api/categories, etc.) so page loads don't burst
 * free-tier serverless/Render proxies into HTTP 429 rate limits.
 */
const CACHEABLE_PUBLIC_PATHS = new Set([
  '/api/settings',
  '/api/sections',
  '/api/categories',
  '/api/banners',
  '/api/faqs',
  '/api/permanent-offers',
  '/api/diya-showcase',
  '/api/policies',
]);

const TTL_MS = 15000;
const inFlight = new Map();
const responseCache = new Map();

export function installFetchDedupe() {
  if (typeof window === 'undefined' || !window.fetch || window.__vpFetchDedupeInstalled) {
    return;
  }
  window.__vpFetchDedupeInstalled = true;
  const baseFetch = window.fetch.bind(window);

  window.fetch = async (input, init = {}) => {
    const method = (init?.method || (typeof input !== 'string' && input?.method) || 'GET').toUpperCase();
    const rawUrl = typeof input === 'string' ? input : input?.url || '';

    // Clear public GET cache whenever any mutation happens
    if (method !== 'GET') {
      responseCache.clear();
      return baseFetch(input, init);
    }

    let path = '';
    try {
      const parsed = new URL(rawUrl, window.location.origin);
      if (parsed.origin !== window.location.origin) {
        return baseFetch(input, init);
      }
      path = parsed.pathname;
    } catch {
      return baseFetch(input, init);
    }

    if (!CACHEABLE_PUBLIC_PATHS.has(path)) {
      return baseFetch(input, init);
    }

    const now = Date.now();
    const cached = responseCache.get(path);
    if (cached && now - cached.ts < TTL_MS) {
      return cached.response.clone();
    }

    if (inFlight.has(path)) {
      const sharedRes = await inFlight.get(path);
      return sharedRes.clone();
    }

    const reqPromise = baseFetch(input, init)
      .then((res) => {
        if (res.ok) {
          responseCache.set(path, { response: res.clone(), ts: Date.now() });
        }
        return res;
      })
      .finally(() => {
        inFlight.delete(path);
      });

    inFlight.set(path, reqPromise);
    const result = await reqPromise;
    return result.clone();
  };
}
