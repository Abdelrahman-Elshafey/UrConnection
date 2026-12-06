import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import type { MailMessage } from "../../lib/mailer";
import { fakeDeps, fakeMailer } from "../../test/fakes";
import { createTestDb } from "../../test/testDb";
import { createSessionsRepository } from "../auth/sessions.repository";
import { createGroupsRepository } from "../groups/groups.repository";
import { createUsersRepository } from "../users/users.repository";
import { createModerationRepository } from "./moderation.repository";
import { REPORTS_PER_DAY } from "./reports.routes";

/**
 * Reports, automatic hiding and the admin actions against real Postgres, through the HTTP API:
 * authorization (who may report, who may act) and the SQL rules are tested together.
 */
const { db, reset, truncate } = createTestDb();
const ORIGIN = "http://localhost:5173";
type Agent = ReturnType<typeof request.agent>;

let app: ReturnType<typeof createApp>;
let sent: MailMessage[];
let owner: Agent;
let ownerId: string;
let admin: Agent;
let groupId: string;

const makeApp = () => {
  const mail = fakeMailer();
  sent = mail.sent;
  return createApp(
    fakeDeps({
      groups: createGroupsRepository(db),
      users: createUsersRepository(db),
      sessions: createSessionsRepository(db),
      moderation: createModerationRepository(db),
      mailer: mail.mailer,
    }),
  );
};

/** A signed-in browser for a new account (verified unless told otherwise). */
async function signUp(email: string, { verified = true, isAdmin = false } = {}): Promise<[Agent, string]> {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/register").set("Origin", ORIGIN).send({ email, password: "Str0ng!pass" });
  const id: string = res.body.user.id;
  await db
    .updateTable("users")
    .set({ email_verified_at: verified ? new Date() : null, is_admin: isAdmin })
    .where("id", "=", id)
    .execute();
  return [agent, id];
}

const newGroup = async (userId: string, title = "Calc club") =>
  (
    await db
      .insertInto("groups")
      .values({
        user_id: userId,
        title,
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

const report = (agent: Agent | ReturnType<typeof request>, id = groupId, body: object = { reason: "scam", note: "Asks for money" }) =>
  agent.post(`/api/groups/${id}/reports`).set("Origin", ORIGIN).send(body);
const reporters = async (n: number, from = 0) =>
  Promise.all(Array.from({ length: n }, (_, i) => signUp(`reporter${from + i}@example.com`).then(([agent]) => agent)));
const oneReporter = async (n = 0) => (await signUp(`reporter${n}@example.com`))[0];
const publicGroup = (id = groupId) => request(app).get(`/api/groups/${id}`);
const queue = (agent: Agent) => agent.get("/api/admin/reports");
const act = (agent: Agent, action: "hide" | "restore", id = groupId) => agent.post(`/api/admin/groups/${id}/${action}`).set("Origin", ORIGIN);

beforeAll(reset);
beforeEach(async () => {
  await truncate();
  app = makeApp();
  [owner, ownerId] = await signUp("owner@example.com");
  [admin] = await signUp("admin@example.com", { isAdmin: true });
  groupId = await newGroup(ownerId);
});
afterAll(() => db.destroy());

describe("POST /api/groups/:id/reports", () => {
  it("needs a signed-in account with a verified email", async () => {
    expect((await report(request(app))).status).toBe(401);
    const [unverified] = await signUp("new@example.com", { verified: false });
    expect((await report(unverified)).status).toBe(403);
  });

  it("accepts a report, validates the reason, and refuses your own group", async () => {
    const someone = await oneReporter();
    expect((await report(someone, groupId, { reason: "boring" })).status).toBe(400);
    expect((await report(someone)).status).toBe(204);
    const own = await report(owner);
    expect(own.status).toBe(400);
    expect(own.body.error.code).toBe("own_group");
  });

  it("counts one person once, however often they report", async () => {
    const someone = await oneReporter();
    await report(someone);
    expect((await report(someone)).status).toBe(204);
    const { items } = (await queue(admin)).body;
    expect(items[0].reports).toHaveLength(1);
  });

  it(`refuses the ${REPORTS_PER_DAY + 1}th report of a day with 429 report_limit`, async () => {
    const someone = await oneReporter();
    for (let i = 0; i < REPORTS_PER_DAY; i++) expect((await report(someone, await newGroup(ownerId, `Group ${i}`))).status).toBe(204);
    const res = await report(someone);
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("report_limit");
  });

  it("emails the admins on the first report and on the automatic hide, not in between", async () => {
    const people = await reporters(3);
    sent.length = 0; // forget the sign-up emails
    await report(people[0]!);
    await report(people[1]!);
    await report(people[2]!);
    expect(sent.map((m) => [m.to, m.subject])).toEqual([
      ["admin@example.com", 'Group reported: "Calc club"'],
      ["admin@example.com", 'Hidden after reports: "Calc club"'],
    ]);
  });
});

describe("automatic hiding after 3 reports", () => {
  it("hides the group from everyone but its owner and admins", async () => {
    for (const agent of await reporters(3)) expect((await report(agent)).status).toBe(204);

    expect((await publicGroup()).status).toBe(404); // a stranger: as if it didn't exist
    expect((await request(app).get("/api/groups")).body.items).toEqual([]);
    expect((await owner.get(`/api/groups/${groupId}`)).body.hidden).toBe(true);
    expect((await owner.get("/api/users/me/groups")).body.items[0].hidden).toBe(true);
    expect((await admin.get(`/api/groups/${groupId}`)).status).toBe(200);

    const late = await oneReporter(10);
    expect((await report(late)).status).toBe(404); // nothing to report any more
  });

  it("counts exactly when the reports arrive at the same moment (the row lock)", async () => {
    const people = await reporters(3);
    const results = await Promise.all(people.map((agent) => report(agent)));
    expect(results.map((r) => r.status)).toEqual([204, 204, 204]);
    expect((await publicGroup()).status).toBe(404);
  });

  it("stays hidden when the owner edits it: only an admin can bring it back", async () => {
    for (const agent of await reporters(3)) await report(agent);
    expect((await owner.patch(`/api/groups/${groupId}`).set("Origin", ORIGIN).send({ title: "New name" })).status).toBe(200);
    expect((await publicGroup()).status).toBe(404);
  });
});

describe("/api/admin", () => {
  it("is a 404 for guests and for signed-in users who aren't admins", async () => {
    expect((await request(app).get("/api/admin/reports")).status).toBe(404);
    expect((await queue(owner)).status).toBe(404);
    expect((await act(owner, "restore")).status).toBe(404);
    expect((await owner.delete(`/api/admin/groups/${groupId}`).set("Origin", ORIGIN)).status).toBe(404);
  });

  it("lists reported groups with every open report and who sent it", async () => {
    const someone = await oneReporter();
    await report(someone, groupId, { reason: "spam", note: "  Ads everywhere  " });
    const res = await queue(admin);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].group.id).toBe(groupId);
    expect(res.body.items[0].reports[0]).toMatchObject({ reason: "spam", note: "Ads everywhere", reporter: { email: "reporter0@example.com" } });
  });

  it("restore: visible again, reports resolved, and people may report it again later", async () => {
    const people = await reporters(3);
    for (const agent of people) await report(agent);
    expect((await act(admin, "restore")).status).toBe(204);
    expect((await publicGroup()).status).toBe(200);
    expect((await queue(admin)).body.items).toEqual([]);
    expect((await report(people[0]!)).status).toBe(204); // a new, open report
    expect((await queue(admin)).body.items[0].reports).toHaveLength(1);
  });

  it("hide: a hidden group stays in the review list until it's restored or deleted", async () => {
    expect((await act(admin, "hide")).status).toBe(204);
    expect((await publicGroup()).status).toBe(404);
    const items = (await queue(admin)).body.items;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ group: { hidden: true }, reports: [] });
  });

  it("delete: the group is gone for everyone, its owner too", async () => {
    expect((await admin.delete(`/api/admin/groups/${groupId}`).set("Origin", ORIGIN)).status).toBe(204);
    expect((await owner.get(`/api/groups/${groupId}`)).status).toBe(404);
    expect((await admin.delete(`/api/admin/groups/${groupId}`).set("Origin", ORIGIN)).status).toBe(404);
  });

  it("loses its power at once when is_admin is turned off", async () => {
    await db.updateTable("users").set({ is_admin: false }).where("email", "=", "admin@example.com").execute();
    expect((await queue(admin)).status).toBe(404);
  });
});
