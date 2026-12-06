/**
 * "Opened via UrConnections", the browser's part.
 *
 * The API counts a guest once per DAY (it can't recognise them longer without tracking them).
 * Someone who uses our card as a bookmark to their chat would count again every day, so this
 * browser remembers which groups it already counted and doesn't send those again: then a
 * regular guest counts once, like an account. Only guests: for a signed-in visitor the API
 * already counts once, ever.
 *
 * PRIVACY: just a list of group ids, kept in this browser and never sent anywhere, so nothing
 * here identifies or follows anyone. Clearing it (or a private window) only means the API's
 * daily rule applies again. A browser that blocks storage simply sends every click.
 */
const KEY = "ur_opened_groups";
/** Enough for anyone; keeps the stored list small. The oldest ids drop out first. */
const MAX_REMEMBERED = 200;

/**
 * The count is shown from this many opens on. Below it, "1 opened" looks discouraging and
 * could tell everyone that one particular friend clicked.
 */
export const OPEN_COUNT_SHOWN_FROM = 3;

export const isOpenCountShown = (openCount: number): boolean => openCount >= OPEN_COUNT_SHOWN_FROM;

function readIds(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** True the first time for a group in this browser (send the open); false afterwards. */
export function claimGuestOpen(groupId: string): boolean {
  const ids = readIds();
  if (ids.includes(groupId)) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify([...ids, groupId].slice(-MAX_REMEMBERED)));
  } catch {
    // Not saved: the next click is sent too, and the API's daily rule decides.
  }
  return true;
}
