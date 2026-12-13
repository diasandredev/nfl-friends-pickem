/**
 * CSRF protection for cookie-authenticated mutating API requests.
 */
export function isAllowedOrigin(request: Request, siteUrl?: string): boolean {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;

  const requestOrigin = new URL(request.url).origin;
  const allowedOrigins = new Set<string>([requestOrigin]);
  if (siteUrl) {
    try {
      allowedOrigins.add(new URL(siteUrl).origin);
    } catch {
      // ignore invalid URL
    }
  }

  const origin = request.headers.get('Origin');
  if (origin) {
    return allowedOrigins.has(origin);
  }

  const referer = request.headers.get('Referer');
  if (referer) {
    try {
      return allowedOrigins.has(new URL(referer).origin);
    } catch {
      return false;
    }
  }

  const secFetchSite = request.headers.get('Sec-Fetch-Site');
  if (
    secFetchSite &&
    secFetchSite !== 'same-origin' &&
    secFetchSite !== 'same-site' &&
    secFetchSite !== 'none'
  ) {
    return false;
  }

  return true;
}
