/**
 * What may leave the browser (docs/deployment/OBSERVABILITY.md): no personal data. Everything that is sent passes
 * through here first: query values, tokens and email addresses are removed from every string, and a route keeps its
 * shape but not the identifiers in it.
 */

const REDACTED = '[redacted]';

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const BEARER = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT = /\beyJ[\w-]*\.[\w-]+\.[\w-]*/g;
const CREDENTIAL_PAIR =
  /\b(token|access_token|refresh_token|id_token|password|secret|api[_-]?key|authorization)(["']?\s*[:=]\s*["']?)[^\s"'&,;}]+/gi;
// A query string: `?a=1&b=2`. Keeps the keys, drops the values.
const QUERY = /\?[\w%.~[\]-]+=[^\s"'#)>]*/g;

function scrubQuery(query: string): string {
  return query
    .slice(1)
    .split('&')
    .map((pair) => {
      const key = pair.split('=')[0];
      return `${key}=${REDACTED}`;
    })
    .join('&')
    .replace(/^/, '?');
}

/** A string without email addresses, tokens or query values. */
export function scrubText(text: string): string {
  return text
    .replace(BEARER, `Bearer ${REDACTED}`)
    .replace(JWT, REDACTED)
    .replace(CREDENTIAL_PAIR, `$1$2${REDACTED}`)
    .replace(QUERY, scrubQuery)
    .replace(EMAIL, REDACTED);
}

const IDENTIFIER_SEGMENT =
  /^(?:\d+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{16,})$/i;

/** A page path as a route: identifiers (numbers, UUIDs, long hex) become `:id`; no query, no fragment. */
export function routeOf(path: string): string {
  const pathname = path.split(/[?#]/)[0] || '/';
  return (
    pathname
      .split('/')
      .map((segment) => (IDENTIFIER_SEGMENT.test(segment) ? ':id' : segment))
      .join('/') || '/'
  );
}

/** A copy of any JSON-like value with every string scrubbed. */
export function scrubDeep<T>(value: T): T {
  if (typeof value === 'string') return scrubText(value) as T;
  if (Array.isArray(value)) return value.map(scrubDeep) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [key, scrubDeep(inner)]),
    ) as T;
  }
  return value;
}
