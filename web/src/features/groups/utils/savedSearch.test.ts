import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryStorage } from "../../../test/memoryStorage";
import { LOCATION_MEMORY_MS } from "./locationStorage";
import { clearSavedSearch, hasStaleSavedSearch, readSavedSearch, saveSearch } from "./savedSearch";

const ALICE = "01a22852-a6f9-742e-8a46-e4ee7ab023bb";
const HOUR = 60 * 60 * 1000;

beforeEach(() => {
  vi.stubGlobal("sessionStorage", memoryStorage());
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-30T10:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("saved search", () => {
  it("is nothing (and not stale) in a fresh tab", () => {
    expect(readSavedSearch("guest")).toBeNull();
    expect(hasStaleSavedSearch("guest")).toBe(false);
  });

  it("is read back for the same person", () => {
    saveSearch("topic=Math&country=Egypt", "guest");
    expect(readSavedSearch("guest")).toBe("topic=Math&country=Egypt");
    expect(hasStaleSavedSearch("guest")).toBe(false);
  });

  // "" means "the user cleared the filters" (audit B29): it must not turn into "nothing saved".
  it('keeps "" (cleared filters) apart from nothing saved', () => {
    saveSearch("", "guest");
    expect(readSavedSearch("guest")).toBe("");
  });

  // A guest who signs in is sent back to "/?country=…": that search was the guest's.
  it("is stale for anyone else", () => {
    saveSearch("country=Egypt&city=Cairo", "guest");
    expect(readSavedSearch(ALICE)).toBeNull();
    expect(hasStaleSavedSearch(ALICE)).toBe(true);
  });

  it("is stale 6 hours after the person's visit began, however often they filtered", () => {
    saveSearch("topic=Math", "guest");
    vi.advanceTimersByTime(5 * HOUR);
    saveSearch("topic=Art", "guest"); // a later filter click doesn't renew the 6 h
    vi.advanceTimersByTime(LOCATION_MEMORY_MS - 5 * HOUR - 1);
    expect(readSavedSearch("guest")).toBe("topic=Art");
    vi.advanceTimersByTime(1);
    expect(readSavedSearch("guest")).toBeNull();
    expect(hasStaleSavedSearch("guest")).toBe(true);
  });

  it("starts a new 6 h period for a new person", () => {
    saveSearch("topic=Math", "guest");
    vi.advanceTimersByTime(5 * HOUR);
    saveSearch("topic=Art", ALICE);
    vi.advanceTimersByTime(5 * HOUR);
    expect(readSavedSearch(ALICE)).toBe("topic=Art");
  });

  it("treats the old plain-string format and broken data as stale", () => {
    sessionStorage.setItem("uc_home_search", "topic=Math");
    expect(readSavedSearch("guest")).toBeNull();
    expect(hasStaleSavedSearch("guest")).toBe(true);
    sessionStorage.setItem("uc_home_search", JSON.stringify({ search: "topic=Math" }));
    expect(hasStaleSavedSearch("guest")).toBe(true);
  });

  it("clearSavedSearch leaves nothing behind", () => {
    saveSearch("topic=Math", "guest");
    clearSavedSearch();
    expect(readSavedSearch("guest")).toBeNull();
    expect(hasStaleSavedSearch(ALICE)).toBe(false);
  });

  it("survives a browser that blocks storage", () => {
    vi.stubGlobal("sessionStorage", memoryStorage({ blocked: true }));
    expect(() => saveSearch("topic=Math", "guest")).not.toThrow();
    expect(() => clearSavedSearch()).not.toThrow();
    expect(readSavedSearch("guest")).toBeNull();
    // Blocked storage is "nothing saved", not "someone else's": no URL filters get dropped.
    expect(hasStaleSavedSearch("guest")).toBe(false);
  });
});
