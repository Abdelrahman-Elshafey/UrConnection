// Remembers the home page's last search string (e.g. "?topic=Math&country=Egypt") for
// this browser tab, so clicking the logo returns to the same results.
// The URL stays the single source of truth; this is only a bookmark of it (audit O1).
// An empty string is meaningful: "the user cleared the filters", so the location
// preset must not come back (audit B29). `null` means "nothing saved yet".
//
// Like the location answer (locationConsent.ts), the bookmark belongs to one person (`owner`:
// "guest" or a user id) and lives at most LOCATION_MEMORY_MS (6 h) from when that person's
// visit began. It usually holds their detected country and city, so a bookmark from someone
// else (a guest who then signed in, an account that signed out) or from more than 6 h ago is
// "stale": useGroupFilters drops it, and the filters it left in the URL, and asks again.

import { LOCATION_MEMORY_MS } from "./locationConsent";

const KEY = "uc_home_search";

interface SavedSearch {
  search: string;
  owner: string;
  /** When this owner's visit began (not updated on every filter change). */
  since: number;
}

/** The raw record, if it is well-formed. */
function readRecord(): SavedSearch | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw === null) return null;
    // Untrusted, and older versions stored a plain string: those fail here and count as stale.
    const value = JSON.parse(raw) as Partial<SavedSearch>;
    if (typeof value.search === "string" && typeof value.owner === "string" && typeof value.since === "number") {
      return value as SavedSearch;
    }
    return { search: "", owner: "", since: 0 }; // unreadable: treated as someone else's
  } catch {
    return { search: "", owner: "", since: 0 };
  }
}

const isValidFor = (record: SavedSearch, owner: string) => record.owner === owner && Date.now() - record.since < LOCATION_MEMORY_MS;

/** `owner`'s saved search, or null (nothing saved, someone else's, or older than 6 h). */
export function readSavedSearch(owner: string): string | null {
  const record = readRecord();
  return record && isValidFor(record, owner) ? record.search : null;
}

/** Is there a saved search that is NOT `owner`'s (another person's, or expired)? */
export function hasStaleSavedSearch(owner: string): boolean {
  const record = readRecord();
  return record !== null && !isValidFor(record, owner);
}

export function saveSearch(search: string, owner: string): void {
  const record = readRecord();
  // Same person, still in time: keep when their visit began, so the 6 h aren't renewed by
  // every filter click.
  const since = record && isValidFor(record, owner) ? record.since : Date.now();
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ search, owner, since }));
  } catch {
    // ignore: losing this bookmark is harmless
  }
}

export function clearSavedSearch(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
