/**
 * Has the visitor agreed to location detection? Detecting sends their IP address to a third
 * party (ipapi.co), so we ask first and remember the answer in this browser:
 *   "yes" → detect (and cache the result for a week, see useUserLocation)
 *   "no"  → never detect, never ask again
 *   null  → not asked yet
 */
export type LocationConsent = "yes" | "no";

const STORAGE_KEY = "locationConsent";

export function readLocationConsent(): LocationConsent | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "yes" || value === "no" ? value : null;
  } catch {
    return null; // storage blocked (private mode): ask again, nothing breaks
  }
}

export function saveLocationConsent(consent: LocationConsent): void {
  try {
    localStorage.setItem(STORAGE_KEY, consent);
  } catch {
    // Not saved: the question comes back on the next visit.
  }
}
