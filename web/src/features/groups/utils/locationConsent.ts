/**
 * Has the visitor agreed to location detection? Detecting sends their IP address to a third
 * party (ipapi.co), so we ask first and remember the answer in this browser for a while:
 *   "yes" → detect (the detected location is cached next to it, see useUserLocation)
 *   "no"  → don't detect
 *   null  → not asked yet, expired, or given by someone else → ask again
 *
 * The answer belongs to one person: a guest, or one signed-in account. A guest and an account,
 * or two accounts, are different people even in the same browser, so each one is asked for
 * themselves. That's why the answer is stored with its `owner` ("guest" or the user's id) and
 * read back only for that owner. switchUser (sign-in, sign-out, ...) also deletes it outright;
 * the owner check covers what doesn't pass there, like Google sign-in (a full page reload).
 *
 * The answer expires after LOCATION_MEMORY_MS, so the question comes back on the first visit
 * after that. Why not forever? The visitor may have moved or changed their mind, and a "yes"
 * given once shouldn't keep silently sending their IP address to a third party for months.
 */
export type LocationConsent = "yes" | "no";

/** How long the answer (and the detected location) is remembered: 6 hours. */
export const LOCATION_MEMORY_MS = 6 * 60 * 60 * 1000;

const STORAGE_KEY = "locationConsent";
/** Where useUserLocation caches the detected location (same owner and lifetime as the answer). */
export const LOCATION_STORAGE_KEY = "ur_connections_user_location";

/** Who the location data belongs to: the signed-in user's id, or "guest". */
export const locationOwner = (userId: string | undefined): string => userId ?? "guest";

/** The answer `owner` gave, if it is still fresh; null otherwise. Only reads, never deletes. */
export function readLocationConsent(owner: string): LocationConsent | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    // Data from storage is untrusted. Older formats (a plain "yes", no owner, no savedAt)
    // don't pass these checks, so they count as "not asked".
    const saved = JSON.parse(raw) as Partial<{ answer: unknown; savedAt: unknown; owner: unknown }>;
    const fresh = typeof saved.savedAt === "number" && Date.now() - saved.savedAt < LOCATION_MEMORY_MS;
    if (fresh && saved.owner === owner && (saved.answer === "yes" || saved.answer === "no")) return saved.answer;
  } catch {
    // unparsable or storage blocked: treat as not asked
  }
  return null;
}

/** Save `owner`'s answer. Any older detected location goes, so a "yes" detects afresh. */
export function saveLocationConsent(consent: LocationConsent, owner: string): void {
  forgetLocation();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ answer: consent, savedAt: Date.now(), owner }));
  } catch {
    // Not saved: the question comes back on the next visit.
  }
}

/** Delete the answer and the detected location (the user changed, see switchUser). */
export function forgetLocation(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LOCATION_STORAGE_KEY);
  } catch {
    // storage blocked: nothing saved either
  }
}
