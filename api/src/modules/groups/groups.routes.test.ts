import type { GroupListQuery, User } from "@urconnections/shared";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { fakeDeps, sampleGroup } from "../../test/fakes";

/**
 * HTTP-layer tests with a fake repository: validation, status codes, response shape.
 * The real SQL (filters, pagination) is tested in groups.db.test.ts.
 */

/** Builds an app whose repository records the query it received. */
function appRecordingQuery() {
  const calls: GroupListQuery[] = [];
  const base = fakeDeps();
  const app = createApp({
    ...base,
    groups: {
      ...base.groups,
      list: async (query) => {
        calls.push(query);
        return { items: [], nextCursor: null };
      },
    },
  });
  return { app, calls };
}

describe("GET /api/groups", () => {
  it("returns a page of groups", async () => {
    const res = await request(createApp(fakeDeps())).get("/api/groups");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [sampleGroup()], nextCursor: null });
  });

  it("passes parsed, typed filters to the repository (limit defaults to 20)", async () => {
    const { app, calls } = appRecordingQuery();
    await request(app).get("/api/groups").query({ topic: "Math", country: "Egypt", query: "  calc  " });
    expect(calls[0]).toEqual({ topic: "Math", country: "Egypt", query: "calc", limit: 20 });
  });

  it("coerces limit from text to a number", async () => {
    const { app, calls } = appRecordingQuery();
    await request(app).get("/api/groups?limit=5");
    expect(calls[0]?.limit).toBe(5);
  });

  it.each([
    ["unknown topic", "topic=Cooking", "topic"],
    ["unknown platform", "platform=myspace", "platform"],
    ["limit too big", "limit=51", "limit"],
    ["limit not a number", "limit=abc", "limit"],
    ["cursor not a uuid", "cursor=123", "cursor"],
    ["repeated parameter", "topic=Math&topic=Art", "topic"],
  ])("rejects %s with 400 and says which field", async (_name, qs, field) => {
    const { app, calls } = appRecordingQuery();
    const res = await request(app).get(`/api/groups?${qs}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_request");
    expect(res.body.error.details.map((d: { path: string }) => d.path)).toContain(field);
    expect(calls).toHaveLength(0); // the repository is never reached with bad input
  });
});

describe("GET /api/groups/:id", () => {
  it("returns the group", async () => {
    const res = await request(createApp(fakeDeps())).get(`/api/groups/${sampleGroup().id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(sampleGroup());
  });

  it("returns 404 for an unknown id", async () => {
    const res = await request(createApp(fakeDeps())).get("/api/groups/01a1216e-ee83-7d76-bab2-000000000000");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("not_found");
  });

  it("returns 404 (not 500) for something that isn't a uuid", async () => {
    const res = await request(createApp(fakeDeps())).get("/api/groups/not-a-uuid");
    expect(res.status).toBe(404);
  });
});

describe("POST /api/groups daily limit", () => {
  const ORIGIN = "http://localhost:5173";
  const user: User = {
    id: "01a1216e-ee83-7d76-bab2-04817f136801",
    email: "ana@example.com",
    display_name: "Ana",
    phone: "",
    country: "",
    city: "",
    avatar_url: null,
    email_verified: true,
    is_admin: false,
    has_password: true,
    created_at: "2026-01-01T00:00:00.000Z",
  };
  const input = {
    title: "Calc club",
    description: "A friendly group to study calculus together.",
    topic: "Math",
    platform: "discord",
    meeting_link: "https://discord.gg/calc",
    country: "Egypt",
    city: "Cairo",
  };

  /** A signed-in, verified user who already created `alreadyToday` groups in the last 24 h. */
  function appWithCount(alreadyToday: number) {
    const created: string[] = [];
    const base = fakeDeps();
    const app = createApp({
      ...base,
      sessions: { ...base.sessions, findValid: async () => ({ user, expiresAt: new Date(Date.now() + 20 * 24 * 3600 * 1000) }) },
      groups: {
        ...base.groups,
        countCreatedInLastDay: async () => alreadyToday,
        create: async (userId, values) => {
          created.push(userId);
          return sampleGroup({ ...values, user_id: userId });
        },
      },
    });
    const post = () => request(app).post("/api/groups").set("Origin", ORIGIN).set("Cookie", "sid=token").send(input);
    return { post, created };
  }

  it("allows the 10th group of the day", async () => {
    const { post, created } = appWithCount(9);
    expect((await post()).status).toBe(201);
    expect(created).toEqual([user.id]);
  });

  it("refuses the 11th with 429 group_limit and creates nothing", async () => {
    const { post, created } = appWithCount(10);
    const res = await post();
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("group_limit");
    expect(created).toEqual([]);
  });
});

describe("POST /api/groups/:id/opens", () => {
  const ORIGIN = "http://localhost:5173";
  const BROWSER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";
  const id = sampleGroup().id;

  /** An app whose repository records who it was asked to count. `signedIn`: a session for this user id. */
  function appRecordingOpens(signedIn?: string) {
    const users: string[] = [];
    const guests: { visitorHash: Buffer; networkHash: Buffer; perNetwork: number }[] = [];
    const base = fakeDeps();
    const app = createApp({
      ...base,
      ...(signedIn && {
        sessions: {
          ...base.sessions,
          findValid: async () => ({
            user: { ...sampleUser, id: signedIn },
            expiresAt: new Date(Date.now() + 20 * 24 * 3600 * 1000),
          }),
        },
      }),
      groups: {
        ...base.groups,
        recordUserOpen: async (_groupId, userId) => (users.push(userId), true),
        recordGuestOpen: async (_groupId, { visitorHash, networkHash }, perNetwork) => (guests.push({ visitorHash, networkHash, perNetwork }), true),
      },
    });
    const open = (ua = BROWSER, ip = "203.0.113.7") => {
      const req = request(app).post(`/api/groups/${id}/opens`).set("Origin", ORIGIN).set("X-Forwarded-For", `${ip}, 172.20.0.2`);
      if (signedIn) req.set("Cookie", "sid=token");
      return ua ? req.set("User-Agent", ua) : req.unset("User-Agent");
    };
    return { open, users, guests };
  }
  const sampleUser: User = {
    id: "01a1216e-ee83-7d76-bab2-04817f136801",
    email: "ana@example.com",
    display_name: "Ana",
    phone: "",
    country: "",
    city: "",
    avatar_url: null,
    email_verified: true,
    is_admin: false,
    has_password: true,
    created_at: "2026-01-01T00:00:00.000Z",
  };

  it("counts a guest by anonymous hashes (never the IP itself), capped per network", async () => {
    const { open, guests } = appRecordingOpens();
    expect((await open()).status).toBe(204);
    expect(guests).toHaveLength(1);
    expect(guests[0]!.visitorHash).toHaveLength(32);
    expect(guests[0]!.perNetwork).toBe(3);
    expect(JSON.stringify(guests)).not.toContain("203.0.113.7");
  });

  it("gives the same visitor the same hash, another network another one", async () => {
    const { open, guests } = appRecordingOpens();
    await open();
    await open();
    await open(BROWSER, "198.51.100.4");
    expect(guests[0]!.visitorHash).toEqual(guests[1]!.visitorHash);
    expect(guests[2]!.networkHash).not.toEqual(guests[0]!.networkHash);
  });

  it("counts a signed-in visitor by their user id", async () => {
    const { open, users, guests } = appRecordingOpens(sampleUser.id);
    expect((await open()).status).toBe(204);
    expect(users).toEqual([sampleUser.id]);
    expect(guests).toEqual([]);
  });

  it("answers 204 but counts nothing for bots and requests without a User-Agent", async () => {
    const { open, users, guests } = appRecordingOpens();
    expect((await open("Googlebot/2.1")).status).toBe(204);
    expect((await open("")).status).toBe(204);
    expect([...users, ...guests]).toEqual([]);
  });

  it("needs our Origin, like every non-GET request (another site can't add opens)", async () => {
    const { guests } = appRecordingOpens();
    const res = await request(createApp(fakeDeps())).post(`/api/groups/${id}/opens`).set("User-Agent", BROWSER);
    expect(res.status).toBe(403);
    expect(guests).toEqual([]);
  });

  it("returns 404 for something that isn't a uuid", async () => {
    const res = await request(createApp(fakeDeps())).post("/api/groups/abc/opens").set("Origin", ORIGIN).set("User-Agent", BROWSER);
    expect(res.status).toBe(404);
  });
});
