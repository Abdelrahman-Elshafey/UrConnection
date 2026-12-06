import type { User } from "@urconnections/shared";
import type { Request, RequestHandler } from "express";
import { HttpError } from "../../lib/errors";
import { clearSessionCookie, SESSION_COOKIE, SESSION_RENEW_BELOW_MS, SESSION_TTL_MS, setSessionCookie } from "./cookies";
import type { SessionsRepository } from "./sessions.repository";
import { hashToken } from "./tokens";

/**
 * Runs on every request: if a session cookie is present and valid, puts the user on
 * `req.user`. No cookie or an invalid one isn't an error here (public pages work for
 * everyone); routes that need a user add `requireAuth`.
 */
export function loadSession({ sessions }: { sessions: SessionsRepository }): RequestHandler {
  return async (req, res, next) => {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    // Real tokens are 43 characters; refuse oddities before touching the database.
    if (typeof token !== "string" || token.length === 0 || token.length > 100) return next();

    const idHash = hashToken(token);
    const found = await sessions.findValid(idHash);
    if (!found) {
      clearSessionCookie(res); // expired or logged out elsewhere: tidy up the browser too
      return next();
    }

    req.user = found.user;
    req.sessionIdHash = idHash;

    // Sliding expiry: an active user stays signed in, an inactive one is logged out after
    // 30 days. Renew only when less than half is left, not on every single request.
    if (found.expiresAt.getTime() - Date.now() < SESSION_RENEW_BELOW_MS) {
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
      await sessions.extend(idHash, expiresAt);
      setSessionCookie(res, token, expiresAt);
    }
    next();
  };
}

/** 401: nobody is signed in (or the account was deleted while the request ran). */
export const unauthenticated = () => new HttpError(401, "unauthenticated", "Please sign in");

/** Put before any route that needs a signed-in user: 401 otherwise. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.user) return next(unauthenticated());
  next();
};

/**
 * The signed-in user inside a route. `req.user` is typed as optional (most routes are
 * public), so instead of asserting `req.user!` and hoping requireAuth ran, this checks
 * and lets TypeScript know the result is a User.
 */
export function signedInUser(req: Request): User {
  if (!req.user) throw unauthenticated();
  return req.user;
}

/**
 * SECURITY: put on every admin route (it includes requireAuth). Authentication says WHO you
 * are; this is authorization: WHAT you may do. `is_admin` comes from the database with the
 * session on every request, so removing someone's admin works at once, and nothing the
 * browser sends can make anyone an admin.
 * Anyone else gets 404, not 403: the admin area doesn't even admit that it exists.
 */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (!req.user?.is_admin) return next(new HttpError(404, "not_found", "Not found"));
  next();
};

/** Put after requireAuth on actions that need a confirmed email address: 403 otherwise. */
export const requireVerified: RequestHandler = (req, _res, next) => {
  if (!req.user?.email_verified) {
    return next(new HttpError(403, "email_not_verified", "Please confirm your email address first."));
  }
  next();
};
