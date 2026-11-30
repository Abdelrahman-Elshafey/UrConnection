/**
 * Has the visitor agreed to location detection? Detecting sends their IP address to a third
 * party (ipapi.co), so we ask first and remember the answer in this browser for a while:
 *   "yes" → detect (the detected location is cached for the same time, see useUserLocation)
 *   "no"  → don't detect
 *   null  → not asked yet, or the answer expired → ask again
 *
 * The answer expires after LOCATION_MEMORY_MS, so the question comes back on the first visit
 * after that. Why not forever? The visitor may have moved or changed their mind, and a "yes"
 * given once shouldn't keep silently sending their IP address to a third party for months.
 */
export type LocationConsent = "yes" | "no";

/** How long the answer (and the detected location) is remembered: 6 hours. */
export const LOCATION_MEMORY_MS = 6 * 60 * 60 * 1000;

const STORAGE_KEY = "locationConsent";

export function readLocationConsent(): LocationConsent | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    // Data from storage is untrusted. Old plain "yes"/"no" values (no savedAt) fail to parse
    // or have no timestamp, so they count as expired too.
    const { answer, savedAt } = JSON.parse(raw) as Partial<{ answer: unknown; savedAt: unknown }>;
    const fresh = typeof savedAt === "number" && Date.now() - savedAt < LOCATION_MEMORY_MS;
    if (fresh && (answer === "yes" || answer === "no")) return answer;
  } catch {
    // unparsable or storage blocked: treat as not asked
  }
  forgetLocationConsent();
  return null;
}

export function saveLocationConsent(consent: LocationConsent): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ answer: consent, savedAt: Date.now() }));
  } catch {
    // Not saved: the question comes back on the next visit.
  }
}

function forgetLocationConsent(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage blocked: nothing saved either
  }
}
