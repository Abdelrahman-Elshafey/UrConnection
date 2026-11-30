/**
 * Tests run in Node (no browser), so there is no localStorage / sessionStorage. This is a
 * Map-backed stand-in with the methods our code uses; install it with
 * `vi.stubGlobal("localStorage", memoryStorage())`.
 *
 * `blocked: true` makes every call throw, like a browser that refuses storage (some private
 * modes, strict settings): our helpers must survive that.
 */
export function memoryStorage({ blocked = false } = {}): Storage {
  const items = new Map<string, string>();
  const guard = () => {
    if (blocked) throw new DOMException("storage blocked", "SecurityError");
  };
  return {
    get length() {
      return items.size;
    },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => (guard(), items.get(key) ?? null),
    setItem: (key, value) => {
      guard();
      items.set(key, String(value));
    },
    removeItem: (key) => {
      guard();
      items.delete(key);
    },
    clear: () => {
      guard();
      items.clear();
    },
  };
}
