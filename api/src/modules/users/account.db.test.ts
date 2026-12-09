import sharp from "sharp";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import type { MailMessage } from "../../lib/mailer";
import { fakeDeps, fakeMailer, fakeStorage } from "../../test/fakes";
import { createTestDb } from "../../test/testDb";
import { createSessionsRepository } from "../auth/sessions.repository";
import { hashToken, newSessionToken } from "../auth/tokens";
import { createGroupsRepository } from "../groups/groups.repository";
import { createUsersRepository } from "./users.repository";

/**
 * DELETE /api/users/me against real Postgres: the re-authentication, and that the database's
 * `on delete cascade` really removes everything of the account and nothing of anyone else.
 */
const { db, reset, truncate } = createTestDb();
const ORIGIN = "http://localhost:5173";
const PASSWORD = "Str0ng!pass";
type Agent = ReturnType<typeof request.agent>;

let app: ReturnType<typeof createApp>;
let sent: MailMessage[];
let objects: ReturnType<typeof fakeStorage>["objects"];

function makeApp() {
  const mail = fakeMailer();
  const files = fakeStorage();
  sent = mail.sent;
  objects = files.objects;
  const sessions = createSessionsRepository(db);
  return createApp(
    fakeDeps({ users: createUsersRepository(db), sessions, groups: createGroupsRepository(db), storage: files.storage, mailer: mail.mailer }),
  );
}

/** A new account with a password, signed in on its own browser. */
async function signUp(email: string): Promise<[Agent, string]> {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/register").set("Origin", ORIGIN).send({ email, password: PASSWORD });
  return [agent, res.body.user.id];
}

/** Another browser signed in to an existing account (a second device). */
async function signIn(email: string, password = PASSWORD): Promise<Agent> {
  const agent = request.agent(app);
  await agent.post("/api/auth/login").set("Origin", ORIGIN).send({ email, password });
  return agent;
}

/** A Google-only account (no password), signed in with a session made directly in the database. */
async function googleOnly(email: string): Promise<[Agent, string]> {
  const { id } = await db.insertInto("users").values({ email, password_hash: null }).returning("id").executeTakeFirstOrThrow();
  const token = newSessionToken();
  await createSessionsRepository(db).create({ idHash: hashToken(token), userId: id, expiresAt: new Date(Date.now() + 3_600_000), userAgent: "", ip: null });
  const agent = request.agent(app);
  agent.set("Cookie", `sid=${token}`); // the dev/test cookie name (production: __Host-sid)
  return [agent, id];
}

const newGroup = async (userId: string, title: string) =>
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

const deleteAccount = (agent: Agent | ReturnType<typeof request>, confirmation?: string) =>
  agent.delete("/api/users/me").set("Origin", ORIGIN).send(confirmation === undefined ? {} : { confirmation });

/** How many rows of `table` have `column` = `value` (names are fixed in this file, the value is a parameter). */
const count = async (table: string, column: string, value: string) =>
  Number((await sql<{ n: string }>`select count(*) as n from ${sql.table(table)} where ${sql.ref(column)} = ${value}`.execute(db)).rows[0]!.n);

beforeAll(reset);
beforeEach(async () => {
  await truncate();
  app = makeApp();
});
afterAll(() => db.destroy());

describe("DELETE /api/users/me: who may", () => {
  it("needs a signed-in user and the site's Origin", async () => {
    expect((await deleteAccount(request(app), PASSWORD)).status).toBe(401);
    const [agent] = await signUp("ana@example.com");
    expect((await agent.delete("/api/users/me").send({ confirmation: PASSWORD })).status).toBe(403); // no Origin
    expect(await count("users", "email", "ana@example.com")).toBe(1);
  });

  it("refuses a missing or wrong password and keeps the account", async () => {
    const [agent, id] = await signUp("ana@example.com");
    expect((await deleteAccount(agent)).status).toBe(400);
    const wrong = await deleteAccount(agent, "Wr0ng!pass");
    expect(wrong.status).toBe(403);
    expect(wrong.body.error.code).toBe("wrong_password");
    expect(await count("users", "id", id)).toBe(1);
    expect((await agent.get("/api/auth/me")).body.user.id).toBe(id); // still signed in
  });

  it("allows 5 wrong attempts an hour, then 429 (a stolen session can't guess the password)", async () => {
    const [agent] = await signUp("ana@example.com");
    for (let i = 0; i < 5; i++) expect((await deleteAccount(agent, `Wr0ng!pass${i}`)).status).toBe(403);
    expect((await deleteAccount(agent, PASSWORD)).status).toBe(429);
  });

  it("a Google-only account confirms with its email address (any case), and says has_password: false", async () => {
    const [agent, id] = await googleOnly("gina@example.com");
    expect((await agent.get("/api/auth/me")).body.user.has_password).toBe(false);
    const wrong = await deleteAccount(agent, "someone@example.com");
    expect(wrong.status).toBe(403);
    expect(wrong.body.error.code).toBe("wrong_email");
    expect((await deleteAccount(agent, "  Gina@Example.com ")).status).toBe(204);
    expect(await count("users", "id", id)).toBe(0);
  });
});

describe("DELETE /api/users/me: what goes", () => {
  it("removes the account and everything that belongs to it, signs out every device, sends a goodbye email", async () => {
    const [ana, anaId] = await signUp("ana@example.com");
    const [, bobId] = await signUp("bob@example.com");
    const phone = await signIn("ana@example.com"); // ana's second device
    expect((await ana.get("/api/auth/me")).body.user.has_password).toBe(true);

    // ana: a picture, a group (opened and reported by bob), an open of bob's group, a report on it.
    const png = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#0071e3" } }).png().toBuffer();
    expect((await ana.put("/api/users/me/avatar").set("Origin", ORIGIN).attach("avatar", png, "me.png")).status).toBe(200);
    const anasGroup = await newGroup(anaId, "Ana's club");
    const bobsGroup = await newGroup(bobId, "Bob's club");
    await db.insertInto("group_opens_by_user").values([{ group_id: anasGroup, user_id: bobId }, { group_id: bobsGroup, user_id: anaId }]).execute();
    await db.updateTable("groups").set({ open_count: 1 }).where("id", "=", bobsGroup).execute();
    await db.insertInto("group_reports").values([
      { group_id: anasGroup, reporter_id: bobId, reason: "spam", note: "" },
      { group_id: bobsGroup, reporter_id: anaId, reason: "spam", note: "" },
    ]).execute();
    expect(objects.size).toBe(1);
    sent.length = 0; // forget the sign-up emails

    const res = await deleteAccount(ana, PASSWORD);
    expect(res.status).toBe(204);
    expect(res.headers["set-cookie"]?.[0]).toMatch(/^sid=;/); // the cookie is cleared

    // Everything of ana's is gone…
    expect(await count("users", "id", anaId)).toBe(0);
    expect(await count("groups", "user_id", anaId)).toBe(0);
    expect(await count("sessions", "user_id", anaId)).toBe(0);
    expect(await count("email_tokens", "user_id", anaId)).toBe(0);
    expect(await count("group_opens_by_user", "user_id", anaId)).toBe(0);
    expect(await count("group_reports", "reporter_id", anaId)).toBe(0);
    expect(await count("group_reports", "group_id", anasGroup)).toBe(0); // bob's report went with her group
    expect(objects.size).toBe(0); // the picture
    expect((await phone.get("/api/auth/me")).body.user).toBeNull(); // the other device is signed out
    expect((await ana.get("/api/auth/me")).body.user).toBeNull();

    // …and nothing of bob's: his account and group stay, and the open she counted stays a number.
    expect(await count("users", "id", bobId)).toBe(1);
    const bobs = await db.selectFrom("groups").select("open_count").where("id", "=", bobsGroup).executeTakeFirstOrThrow();
    expect(bobs.open_count).toBe(1);

    expect(sent.map((m) => [m.to, m.subject])).toEqual([["ana@example.com", "Your UrConnections account was deleted"]]);
  });

  it("an admin's account can go: the groups they hid stay hidden", async () => {
    const [admin, adminId] = await signUp("admin@example.com");
    const [, ownerId] = await signUp("owner@example.com");
    const groupId = await newGroup(ownerId, "Hidden club");
    await db.updateTable("users").set({ is_admin: true }).where("id", "=", adminId).execute();
    await db.updateTable("groups").set({ hidden_at: new Date(), hidden_by: adminId }).where("id", "=", groupId).execute();

    expect((await deleteAccount(admin, PASSWORD)).status).toBe(204);
    const group = await db.selectFrom("groups").select(["hidden_at", "hidden_by"]).where("id", "=", groupId).executeTakeFirstOrThrow();
    expect(group.hidden_at).not.toBeNull();
    expect(group.hidden_by).toBeNull();
  });
});
