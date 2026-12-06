import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryStorage } from "../../../test/memoryStorage";
import { claimGuestOpen, isOpenCountShown } from "./groupOpens";

const GROUP = "01a22852-a701-7d6e-8808-e22ff4c9d965";
const OTHER = "01a22852-a701-7d6e-8808-e22ff4c9d966";

afterEach(() => vi.unstubAllGlobals());

describe("claimGuestOpen", () => {
  beforeEach(() => vi.stubGlobal("localStorage", memoryStorage()));

  it("lets a group's first open through, then never again in this browser", () => {
    expect(claimGuestOpen(GROUP)).toBe(true);
    expect(claimGuestOpen(GROUP)).toBe(false);
    expect(claimGuestOpen(OTHER)).toBe(true);
  });

  it("remembers at most 200 groups, forgetting the oldest", () => {
    for (let i = 0; i < 201; i++) claimGuestOpen(`group-${i}`);
    expect(claimGuestOpen("group-0")).toBe(true); // dropped out, so it's sent again
    expect(claimGuestOpen("group-200")).toBe(false);
  });

  it("ignores a damaged stored value", () => {
    localStorage.setItem("ur_opened_groups", "{not json");
    expect(claimGuestOpen(GROUP)).toBe(true);
    expect(claimGuestOpen(GROUP)).toBe(false);
  });

  it("sends every click when the browser blocks storage", () => {
    vi.stubGlobal("localStorage", memoryStorage({ blocked: true }));
    expect(claimGuestOpen(GROUP)).toBe(true);
    expect(claimGuestOpen(GROUP)).toBe(true);
  });
});

describe("isOpenCountShown", () => {
  it("shows the count from 3 on", () => {
    expect([0, 1, 2, 3, 40].map(isOpenCountShown)).toEqual([false, false, false, true, true]);
  });
});
