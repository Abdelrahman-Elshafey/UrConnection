/**
 * Everything about the visitor's location that this browser stores (localStorage), in one
 * place:
 *   - the answer to "Show groups near you?" (read/saveLocationConsent)
 *   - the location detected after a yes (readCachedLocation / cacheLocation)
 * The tab's saved search (savedSearch.ts) follows the same two rules below.
 *
 * Rule 1, one person: a guest and each account are different people, even in the same
 * browser, so each one is asked for themselves. The answer records its `owner` ("guest" or the
 * user id) and is read back only for that owner. The cached location belongs to the answer:
 * every new answer, and forgetLocation(), delete it.
 *
 * Rule 2, 6 hours (LOCATION_MEMORY_MS): the answer and the cached location expire, and the
 * question comes back. The visitor may have moved or changed their mind, and a "yes" given
 * once shouldn't keep silently sending their IP address to a third party (ipapi.co).
 *
 * Every function survives a browser that blocks storage (some private modes): then nothing is
 * remembered and the question simply comes back.
 */
export type LocationConsent = "yes" | "no";

/** A detected location, as names from COUNTRY_LIST / the city lists. Empty strings = unknown. */
export interface DetectedLocation {
  country: string;
  city: string;
}

/** How long the answer, the cached location and a saved search are remembered: 6 hours. */
export const LOCATION_MEMORY_MS = 6 * 60 * 60 * 1000;

const CONSENT_KEY = "locationConsent";
const LOCATION_KEY = "ur_connections_user_location";

/** Who the location data belongs to: the signed-in user's id, or "guest". */
export const locationOwner = (userId: string | undefined): string => userId ?? "guest";

const isFresh = (savedAt: unknown): boolean => typeof savedAt === "number" && Date.now() - savedAt < LOCATION_MEMORY_MS;

/** Parsed JSON from localStorage, or null (missing, unparsable, storage blocked). Untrusted. */
function readJson(key: string): Record<string, unknown> | null {
  try {
    const raw = localStorage.getItem(key);
    const value: unknown = raw === null ? null : JSON.parse(raw);
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Not saved: the question comes back on the next visit.
  }
}

// ---- The answer -----------------------------------------------------------------------------

/** The answer `owner` gave, if it is still fresh; null otherwise. Only reads, never deletes. */
export function readLocationConsent(owner: string): LocationConsent | null {
  // Older formats (a plain "yes", no owner, no savedAt) don't pass these checks: "not asked".
  const saved = readJson(CONSENT_KEY);
  if (!saved || saved.owner !== owner || !isFresh(saved.savedAt)) return null;
  return saved.answer === "yes" || saved.answer === "no" ? saved.answer : null;
}

/** Save `owner`'s answer. Any older detected location goes, so a "yes" detects afresh. */
export function saveLocationConsent(consent: LocationConsent, owner: string): void {
  forgetLocation();
  writeJson(CONSENT_KEY, { answer: consent, savedAt: Date.now(), owner });
}

// ---- The detected location ------------------------------------------------------------------

/** The location detected after the current answer, if still fresh; null otherwise. */
export function readCachedLocation(): DetectedLocation | null {
  const saved = readJson(LOCATION_KEY);
  if (!saved || typeof saved.country !== "string" || typeof saved.city !== "string" || !isFresh(saved.savedAt)) return null;
  return { country: saved.country, city: saved.city };
}

export function cacheLocation(location: DetectedLocation): void {
  writeJson(LOCATION_KEY, { country: location.country, city: location.city, savedAt: Date.now() });
}

// ---- Both -----------------------------------------------------------------------------------

/** Delete the answer and the detected location (the person changed, or no valid answer). */
export function forgetLocation(): void {
  try {
    localStorage.removeItem(CONSENT_KEY);
    localStorage.removeItem(LOCATION_KEY);
  } catch {
    // storage blocked: nothing saved either
  }
}
