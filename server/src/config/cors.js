/**
 * Strictly parses an HTTP/HTTPS Origin header using Node.js URL.
 * Rejects empty strings, "null", credentials, non-root paths, query strings,
 * fragments, and non-HTTP(S) schemes.
 */
export const parseStrictHttpOrigin = (headerValue) => {
  if (typeof headerValue !== 'string') return null;
  const trimmed = headerValue.trim();
  if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed.endsWith('/')) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') {
      return null;
    }
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
};

/**
 * Extracts and validates the exact HTTP/HTTPS origin from a Referer header.
 */
export const parseStrictRefererOrigin = (headerValue) => {
  if (typeof headerValue !== 'string') return null;
  const trimmed = headerValue.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
};

/**
 * Resolves normalized allowed frontend origins from environment configuration.
 * Local development origins are excluded automatically in production unless
 * explicitly listed in CLIENT_URL or ALLOWED_ORIGINS.
 */
export const getAllowedOrigins = () => {
  const candidates = [];

  if (process.env.NODE_ENV !== 'production') {
    candidates.push('http://localhost:5173', 'http://127.0.0.1:5173');
  }

  const envSources = [process.env.CLIENT_URL, process.env.ALLOWED_ORIGINS];
  for (const source of envSources) {
    if (!source) continue;
    source.split(',').forEach((entry) => {
      const trimmed = entry.trim();
      if (trimmed) candidates.push(trimmed);
    });
  }

  const normalized = new Set();
  for (const candidate of candidates) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        normalized.add(parsed.origin.toLowerCase());
      }
    } catch (_) {
      // Ignore malformed origin strings
    }
  }

  return Array.from(normalized);
};

/**
 * Explicit handshake Origin / Referer validator shared by CORS and Socket.IO.
 *
 * Missing-Origin Policy:
 * - If an Origin header is present (including empty string or "null"), it MUST
 *   parse cleanly as an exact HTTP/HTTPS origin and match getAllowedOrigins().
 * - Else if a Referer header is present, its exact origin MUST match getAllowedOrigins().
 * - Else (both Origin and Referer absent), the connection is allowed solely for
 *   non-browser / server-to-server clients; browsers always attach Origin on
 *   WebSocket upgrades (RFC 6455) and cross-origin polling requests, and
 *   cookie-only authentication is still strictly enforced afterwards.
 */
export const validateRequestOriginPolicy = (headers = {}) => {
  const allowedOrigins = getAllowedOrigins();

  if (headers.origin !== undefined) {
    const parsedOrigin = parseStrictHttpOrigin(headers.origin);
    if (!parsedOrigin || !allowedOrigins.includes(parsedOrigin)) {
      return {
        allowed: false,
        code: 'SOCKET_ORIGIN_INVALID',
        message: 'Forbidden: Handshake origin does not match allowed frontend origins.',
      };
    }
    return { allowed: true, origin: parsedOrigin };
  }

  if (headers.referer !== undefined) {
    const parsedRefererOrigin = parseStrictRefererOrigin(headers.referer);
    if (!parsedRefererOrigin || !allowedOrigins.includes(parsedRefererOrigin)) {
      return {
        allowed: false,
        code: 'SOCKET_REFERER_INVALID',
        message: 'Forbidden: Handshake referer does not match allowed frontend origins.',
      };
    }
    return { allowed: true, origin: parsedRefererOrigin };
  }

  return { allowed: true, origin: null };
};

export const corsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser/server-to-server requests that omit the Origin header
    if (origin === undefined) {
      return callback(null, true);
    }

    const allowedOrigins = getAllowedOrigins();
    const parsedOrigin = parseStrictHttpOrigin(origin);
    if (parsedOrigin && allowedOrigins.includes(parsedOrigin)) {
      return callback(null, true);
    }

    const err = new Error('Origin not allowed by CORS policy');
    err.statusCode = 403;
    err.code = 'CSRF_ORIGIN_INVALID';
    return callback(err);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'Accept',
    'X-Workspace-Id',
    'x-workspace-id',
    'X-CSRF-Token',
    'x-csrf-token',
  ],
  exposedHeaders: ['Set-Cookie', 'X-CSRF-Token'],
};
