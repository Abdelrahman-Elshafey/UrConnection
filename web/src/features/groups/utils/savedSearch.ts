// Remembers the home page's last search string (e.g. "?topic=Math&country=Egypt") for
// this browser tab, so clicking the logo returns to the same results.
// The URL stays the single source of truth; this is only a bookmark of it (audit O1).
// An empty string is meaningful: "the user cleared the filters", so the location
// preset must not come back (audit B29). `null` means "nothing saved yet".
//
// Like the location answer (locationStorage.ts), the bookmark belongs to one person (`owner`:
// "guest" or a user id) and lives at most LOCATION_MEMORY_MS (6 h) from when that person's
// visit began. It usually holds their detected country and city, so a bookmark from someone
// else (a guest who then signed in, an account that signed out) or from more than 6 h ago is
// "stale": useGroupFilters drops it, and the filters it left in the URL, and asks again.

import { LOCATION_MEMORY_MS } from "./locationStorage";

const KEY = "uc_home_search";

interface SavedSearch {
  search: string;
  owner: string;
  /** When this owner's visit began (not updated on every filter change). */
  since: number;
}

/**
 * What this tab has saved, seen from `owner`:
 *   none  → nothing saved (a fresh tab)
 *   stale → something saved, but not usable by `owner`: someone else's, older than 6 h, or
 *           unreadable (an older format, broken data). It must be dropped, with its URL filters.
 *   valid → `owner`'s own bookmark
 */
type Lookup = { state: "none" } | { state: "stale" } | ({ state: "valid" } & SavedSearch);

function lookup(owner: string): Lookup {
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(KEY);
  } catch {
    return { state: "none" }; // storage blocked (private mode, settings): nothing saved
  }
  if (raw === null) return { state: "none" };
  try {
    // Untrusted, and older versions stored a plain string: those don't parse or don't match.
    const value = JSON.parse(raw) as Partial<SavedSearch>;
    if (typeof value.search !== "string" || typeof value.owner !== "string" || typeof value.since !== "number") return { state: "stale" };
    if (value.owner !== owner || Date.now() - value.since >= LOCATION_MEMORY_MS) return { state: "stale" };
    return { state: "valid", search: value.search, owner: value.owner, since: value.since };
  } catch {
    return { state: "stale" };
  }
}

/** `owner`'s saved search, or null (nothing saved, someone else's, or older than 6 h). */
export function readSavedSearch(owner: string): string | null {
  const found = lookup(owner);
  return found.state === "valid" ? found.search : null;
}

/** Is there a saved search that `owner` must not use (another person's, expired, unreadable)? */
export function hasStaleSavedSearch(owner: string): boolean {
  return lookup(owner).state === "stale";
}

export function saveSearch(search: string, owner: string): void {
  const found = lookup(owner);
  // Same person, still in time: keep when their visit began, so the 6 h aren't renewed by
  // every filter click.
  const since = found.state === "valid" ? found.since : Date.now();
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ search, owner, since } satisfies SavedSearch));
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
