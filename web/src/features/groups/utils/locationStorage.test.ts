import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryStorage } from "../../../test/memoryStorage";
import {
  cacheLocation,
  forgetLocation,
  LOCATION_MEMORY_MS,
  locationOwner,
  readCachedLocation,
  readLocationConsent,
  saveLocationConsent,
} from "./locationStorage";

const CAIRO = { country: "Egypt", city: "Cairo" };

const ALICE = "01a22852-a6f9-742e-8a46-e4ee7ab023bb";

beforeEach(() => {
  vi.stubGlobal("localStorage", memoryStorage());
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-30T10:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("locationOwner", () => {
  it("is the user id when signed in, guest otherwise", () => {
    expect(locationOwner(ALICE)).toBe(ALICE);
    expect(locationOwner(undefined)).toBe("guest");
  });
});

describe("location answer", () => {
  it("is null before anyone answered", () => {
    expect(readLocationConsent("guest")).toBeNull();
  });

  it("is read back for the person who gave it", () => {
    saveLocationConsent("yes", "guest");
    expect(readLocationConsent("guest")).toBe("yes");
    saveLocationConsent("no", ALICE);
    expect(readLocationConsent(ALICE)).toBe("no");
  });

  // A guest and an account are different people, even in the same browser.
  it("is ignored for anyone else", () => {
    saveLocationConsent("yes", "guest");
    expect(readLocationConsent(ALICE)).toBeNull();
  });

  it("lasts 6 hours", () => {
    saveLocationConsent("yes", "guest");
    vi.advanceTimersByTime(LOCATION_MEMORY_MS - 1);
    expect(readLocationConsent("guest")).toBe("yes");
    vi.advanceTimersByTime(1);
    expect(readLocationConsent("guest")).toBeNull();
  });

  it("treats older formats and broken data as not answered", () => {
    localStorage.setItem("locationConsent", "yes"); // before the 6 h limit: a plain string
    expect(readLocationConsent("guest")).toBeNull();
    localStorage.setItem("locationConsent", JSON.stringify({ answer: "yes", savedAt: Date.now() })); // no owner
    expect(readLocationConsent("guest")).toBeNull();
    localStorage.setItem("locationConsent", JSON.stringify({ answer: "maybe", savedAt: Date.now(), owner: "guest" }));
    expect(readLocationConsent("guest")).toBeNull();
    localStorage.setItem("locationConsent", "{not json");
    expect(readLocationConsent("guest")).toBeNull();
  });

  it("only reads: a wrong owner's answer stays until it is deleted on purpose", () => {
    saveLocationConsent("yes", "guest");
    readLocationConsent(ALICE);
    expect(localStorage.getItem("locationConsent")).not.toBeNull();
  });
});

describe("detected location", () => {
  it("is read back while fresh, for 6 hours", () => {
    expect(readCachedLocation()).toBeNull();
    cacheLocation(CAIRO);
    expect(readCachedLocation()).toEqual(CAIRO);
    vi.advanceTimersByTime(LOCATION_MEMORY_MS);
    expect(readCachedLocation()).toBeNull();
  });

  it("keeps an empty city (country found, city not in our list)", () => {
    cacheLocation({ country: "Egypt", city: "" });
    expect(readCachedLocation()).toEqual({ country: "Egypt", city: "" });
  });

  it("treats older formats and broken data as nothing cached", () => {
    localStorage.setItem("ur_connections_user_location", JSON.stringify({ country: "Egypt", city: "Cairo" })); // no savedAt
    expect(readCachedLocation()).toBeNull();
    localStorage.setItem("ur_connections_user_location", JSON.stringify({ country: 1, city: "Cairo", savedAt: Date.now() }));
    expect(readCachedLocation()).toBeNull();
    localStorage.setItem("ur_connections_user_location", "[1,2]");
    expect(readCachedLocation()).toBeNull();
  });

  it("a new answer deletes the location detected before it", () => {
    cacheLocation(CAIRO);
    saveLocationConsent("yes", ALICE);
    expect(readCachedLocation()).toBeNull();
  });

  it("forgetLocation deletes the answer and the detected location", () => {
    saveLocationConsent("yes", "guest");
    cacheLocation(CAIRO);
    forgetLocation();
    expect(readLocationConsent("guest")).toBeNull();
    expect(readCachedLocation()).toBeNull();
  });
});

describe("when the browser blocks storage", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage({ blocked: true }));
  });

  it("nothing throws, and the question simply comes back", () => {
    expect(() => saveLocationConsent("yes", "guest")).not.toThrow();
    expect(() => cacheLocation(CAIRO)).not.toThrow();
    expect(() => forgetLocation()).not.toThrow();
    expect(readLocationConsent("guest")).toBeNull();
    expect(readCachedLocation()).toBeNull();
  });
});
