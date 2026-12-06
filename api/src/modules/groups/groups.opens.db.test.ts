import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { GuestVisitor } from "../../lib/visitorHash";
import { createTestDb } from "../../test/testDb";
import { createGroupsRepository } from "./groups.repository";

/**
 * "Opened via UrConnections" against real Postgres: the once-per-person rules live in SQL
 * (primary keys + the CTE in recordUserOpen / recordGuestOpen), so they're tested here.
 */
const { db, reset, truncate } = createTestDb();
const groups = createGroupsRepository(db);

let ownerId: string;
let visitorId: string;
let groupId: string;

const newUser = async (email: string) =>
  (await db.insertInto("users").values({ email }).returning("id").executeTakeFirstOrThrow()).id;
const openCount = async () => (await groups.getById(groupId))!.open_count;
const guest = (day = "2026-12-06", network = randomBytes(32)): GuestVisitor => ({ day, visitorHash: randomBytes(32), networkHash: network });

beforeAll(reset);
beforeEach(async () => {
  await truncate();
  ownerId = await newUser("owner@example.com");
  visitorId = await newUser("visitor@example.com");
  groupId = (
    await db
      .insertInto("groups")
      .values({
        user_id: ownerId,
        title: "Calc club",
        description: "A friendly group to study calculus together.",
        topic: "Math",
        platform: "discord",
        meeting_link: "https://discord.gg/calc",
        country: "Egypt",
        city: "Cairo",
      })
      .returning("id")
      .executeTakeFirstOrThrow()
  ).id;
});
afterAll(() => db.destroy());

describe("recordUserOpen", () => {
  it("counts a signed-in visitor once, however often they click", async () => {
    expect(await groups.recordUserOpen(groupId, visitorId)).toBe(true);
    expect(await groups.recordUserOpen(groupId, visitorId)).toBe(false);
    expect(await openCount()).toBe(1);
  });

  it("never counts the owner's own clicks", async () => {
    expect(await groups.recordUserOpen(groupId, ownerId)).toBe(false);
    expect(await openCount()).toBe(0);
  });

  it("counts nothing (and doesn't fail) for a group that doesn't exist", async () => {
    expect(await groups.recordUserOpen("01a1216e-ee83-7d76-bab2-000000000000", visitorId)).toBe(false);
  });

  it("keeps the count when the visitor deletes their account (their row goes)", async () => {
    await groups.recordUserOpen(groupId, visitorId);
    await db.deleteFrom("users").where("id", "=", visitorId).execute();
    expect(await openCount()).toBe(1);
    expect(await db.selectFrom("group_opens_by_user").select("user_id").execute()).toEqual([]);
  });
});

describe("recordGuestOpen", () => {
  it("counts the same visitor once per day", async () => {
    const visitor = guest();
    expect(await groups.recordGuestOpen(groupId, visitor, 3)).toBe(true);
    expect(await groups.recordGuestOpen(groupId, visitor, 3)).toBe(false);
    expect(await openCount()).toBe(1);
  });

  it("counts at most `perNetwork` different visitors from one network per day", async () => {
    const network = randomBytes(32);
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await groups.recordGuestOpen(groupId, guest("2026-12-06", network), 3));
    expect(results).toEqual([true, true, true, false, false]);
    expect(await groups.recordGuestOpen(groupId, guest("2026-12-06"), 3)).toBe(true); // another network still counts
    expect(await openCount()).toBe(4);
  });

  it("deleteGuestOpensBefore removes earlier days' rows but keeps the count", async () => {
    await groups.recordGuestOpen(groupId, guest("2026-12-05"), 3);
    await groups.recordGuestOpen(groupId, guest("2026-12-06"), 3);
    await groups.deleteGuestOpensBefore("2026-12-06");
    const left = await db.selectFrom("group_opens_by_guest").select("group_id").execute();
    expect(left).toHaveLength(1);
    expect(await openCount()).toBe(2);
  });
});

it("guests and signed-in visitors add up in one number, shown with the group", async () => {
  await groups.recordUserOpen(groupId, visitorId);
  await groups.recordGuestOpen(groupId, guest(), 3);
  expect(await openCount()).toBe(2);
  const { items } = await groups.list({ limit: 20 });
  expect(items[0]!.open_count).toBe(2);
});
