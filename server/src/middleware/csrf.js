import crypto from 'crypto';
import { getAllowedOrigins, parseStrictHttpOrigin, parseStrictRefererOrigin } from '../config/cors.js';

/**
 * Validates Origin and Referer headers against trusted frontend origins using native URL parsing.
 */
export const validateOriginAndReferer = (req, res, next) => {
  // Safe HTTP methods do not change state
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const allowedOrigins = getAllowedOrigins();

  if (req.headers.origin !== undefined) {
    const parsedOrigin = parseStrictHttpOrigin(req.headers.origin);
    if (!parsedOrigin || !allowedOrigins.includes(parsedOrigin)) {
      return res.status(403).json({
        success: false,
        code: 'CSRF_ORIGIN_INVALID',
        message: 'Forbidden: Request origin does not match allowed frontend origins.',
      });
    }
  } else if (req.headers.referer !== undefined) {
    const parsedRefererOrigin = parseStrictRefererOrigin(req.headers.referer);
    if (!parsedRefererOrigin || !allowedOrigins.includes(parsedRefererOrigin)) {
      return res.status(403).json({
        success: false,
        code: 'CSRF_REFERER_INVALID',
        message: 'Forbidden: Request referer does not match allowed frontend origins.',
      });
    }
  }

  next();
};

const AUTH_ENTRY_PATH_PATTERNS = [
  /^(\/api\/v1)?\/auth\/login$/,
  /^(\/api\/v1)?\/auth\/register$/,
  /^(\/api\/v1)?\/auth\/forgot-password$/,
  /^(\/api\/v1)?\/auth\/reset-password\/[^/]+$/,
];

function isUnauthenticatedAuthEntry(req) {
  const cleanUrl = (req.originalUrl || req.path || '').split('?')[0].replace(/\/+$/, '').toLowerCase();
  return AUTH_ENTRY_PATH_PATTERNS.some((pattern) => pattern.test(cleanUrl));
}

function safeTokenEquals(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Double-submit cookie CSRF protection middleware for cookie-authenticated state changes.
 */
export const csrfProtection = (req, res, next) => {
  // Ensure every response provides or reflects the csrfToken cookie & exposed header
  let activeCsrfToken = req.cookies?.csrfToken;
  if (!activeCsrfToken) {
    activeCsrfToken = crypto.randomBytes(24).toString('hex');
    res.cookie('csrfToken', activeCsrfToken, {
      httpOnly: false, // Readable by same-site client JS; cross-origin uses exposed X-CSRF-Token header
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }
  res.setHeader('X-CSRF-Token', activeCsrfToken);

  // Safe HTTP methods do not change state
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  // Only unauthenticated auth entry endpoints (login, register, password reset) bypass existing-session CSRF
  if (isUnauthenticatedAuthEntry(req)) {
    return next();
  }

  // If request carries cookie authentication credentials, strictly enforce double-submit CSRF verification
  if (req.cookies?.accessToken || req.cookies?.refreshToken) {
    const headerToken = req.headers['x-csrf-token'] || req.headers['csrf-token'];
    const cookieToken = req.cookies?.csrfToken;

    if (!cookieToken || !headerToken || !safeTokenEquals(String(headerToken), String(cookieToken))) {
      return res.status(403).json({
        success: false,
        code: 'CSRF_TOKEN_INVALID',
        message: 'Forbidden: Invalid or missing CSRF token.',
      });
    }
  }

  next();
};
