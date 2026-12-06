import { describe, expect, it } from "vitest";
import { createVisitorHasher, looksLikeBot } from "./visitorHash";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";
const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";

/** A hasher with a clock we control, recording the days it was told to clean up. */
function hasherAt(iso: string) {
  let now = new Date(iso);
  const newDays: string[] = [];
  const hash = createVisitorHasher(async (day) => void newDays.push(day), () => now);
  return { hash, newDays, setNow: (next: string) => (now = new Date(next)) };
}

describe("createVisitorHasher", () => {
  it("gives the same browser on the same network the same hashes within a day", async () => {
    const { hash } = hasherAt("2026-12-06T08:00:00Z");
    const a = await hash("203.0.113.7", CHROME);
    const b = await hash("203.0.113.7", CHROME);
    expect(a).toEqual(b);
    expect(a.day).toBe("2026-12-06");
    expect(a.visitorHash).toHaveLength(32);
  });

  it("tells browsers apart on one network, but they share the network hash", async () => {
    const { hash } = hasherAt("2026-12-06T08:00:00Z");
    const chrome = await hash("203.0.113.7", CHROME);
    const firefox = await hash("203.0.113.7", FIREFOX);
    expect(chrome.visitorHash).not.toEqual(firefox.visitorHash);
    expect(chrome.networkHash).toEqual(firefox.networkHash);
  });

  it("treats a whole IPv6 /56 as one network", async () => {
    const { hash } = hasherAt("2026-12-06T08:00:00Z");
    const a = await hash("2001:db8:1234:5601::1", CHROME);
    const b = await hash("2001:db8:1234:56ff::9", CHROME);
    expect(a).toEqual(b);
  });

  it("stores nothing readable: the hash isn't a plain sha256 of the IP", async () => {
    const { createHash } = await import("node:crypto");
    const { hash } = hasherAt("2026-12-06T08:00:00Z");
    const { networkHash } = await hash("203.0.113.7", CHROME);
    expect(networkHash).not.toEqual(createHash("sha256").update("203.0.113.7").digest());
  });

  it("starts a new salt and cleans up when the UTC day changes", async () => {
    const { hash, newDays, setNow } = hasherAt("2026-12-06T23:59:00Z");
    const today = await hash("203.0.113.7", CHROME);
    setNow("2026-12-07T00:01:00Z");
    const tomorrow = await hash("203.0.113.7", CHROME);
    expect(tomorrow.day).toBe("2026-12-07");
    expect(tomorrow.visitorHash).not.toEqual(today.visitorHash); // same person, unlinkable across days
    expect(newDays).toEqual(["2026-12-06", "2026-12-07"]);
  });
});

describe("looksLikeBot", () => {
  it("lets browsers through and stops crawlers, link previews, scripts and empty agents", () => {
    expect(looksLikeBot(CHROME)).toBe(false);
    expect(looksLikeBot(FIREFOX)).toBe(false);
    for (const ua of [undefined, "", "Googlebot/2.1", "WhatsApp/2.23 link preview", "curl/8.5.0", "python-requests/2.32", "HeadlessChrome/131"]) {
      expect(looksLikeBot(ua)).toBe(true);
    }
  });
});
