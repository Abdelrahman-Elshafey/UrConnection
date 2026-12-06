import {
  createGroupSchema,
  groupListQuerySchema,
  updateGroupSchema,
  type Group,
  type GroupListResponse,
} from "@urconnections/shared";
import { Router, type Request } from "express";
import { z } from "zod";
import { HttpError } from "../../lib/errors";
import { checkCity } from "../../lib/places";
import { HOUR, limitRequests } from "../../lib/rateLimit";
import { parseOrThrow } from "../../lib/validate";
import { createVisitorHasher, looksLikeBot } from "../../lib/visitorHash";
import { requireAuth, requireVerified, signedInUser } from "../auth/session.middleware";
import type { GroupsRepository } from "./groups.repository";

export interface GroupsDeps {
  groups: GroupsRepository;
}

// SECURITY: "not found" for every group you may not touch, existing or not. A 403
// ("exists, but not yours") would confirm to a stranger that a hidden id is real.
const notFound = () => new HttpError(404, "not_found", "Group not found");

/**
 * SECURITY (abuse): at most this many new groups per user in any 24 hours, so one account
 * can't flood the site with spam groups. Counted in the database, not in memory: it
 * survives restarts and deploys, and only groups really created count (a form error
 * doesn't use one up). The web's apiErrors.group_limit texts say "10": keep them in step.
 */
export const GROUPS_PER_DAY = 10;

/**
 * "Opened via UrConnections": at most this many guests (no account) from one network (IP)
 * count for one group per day. People behind one router (a home, a campus) share an IP and
 * are told apart only by their browser, which is easy to fake; this caps how far one
 * person can push a group's number by faking it.
 */
export const GUEST_OPENS_PER_NETWORK = 3;

/** The :id URL parameter as a UUID, or a 404 (instead of a 500 from Postgres's uuid cast). */
export function groupId(req: Request): string {
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) throw notFound();
  return id.data;
}

/**
 * Public (no login):
 *   GET    /api/groups       → { items, nextCursor }  filters: query, topic, country, city, platform; paging: cursor, limit
 *   GET    /api/groups/:id   → one group, or 404
 * Owner only (session required; anyone else gets 404):
 *   POST   /api/groups       → 201 the new group (owned by the signed-in user; needs a verified email)
 *   PATCH  /api/groups/:id   → the updated group (title, description, topic, country, city;
 *                               the meeting link and platform can't be changed)
 *   DELETE /api/groups/:id   → 204
 * Anyone (counted once, see recordUserOpen / recordGuestOpen):
 *   POST   /api/groups/:id/opens → 204, sent by the web when "Connect now" is clicked
 */
export function groupsRouter({ groups }: GroupsDeps): Router {
  const router = Router();
  // Per app instance, like the rate limits: one daily salt for this process.
  const hashVisitor = createVisitorHasher((today) => groups.deleteGuestOpensBefore(today));
  // Plenty for a person browsing groups; stops a script from hammering the database.
  const opensPerIp = limitRequests({ limit: 100, windowMs: HOUR });

  router.get("/", async (req, res) => {
    // The same schema the web client uses to build the request.
    const query = parseOrThrow(groupListQuerySchema, req.query);
    const page: GroupListResponse = await groups.list(query);
    res.json(page);
  });

  router.get("/:id", async (req, res) => {
    const group = await groups.getById(groupId(req));
    if (!group) throw notFound();
    // A hidden group (reported or hidden by an admin) exists only for its owner and admins;
    // for everyone else it's the same 404 as a group that doesn't exist.
    const viewer = req.user;
    if (group.hidden && !(viewer && (viewer.id === group.user_id || viewer.is_admin))) throw notFound();
    res.json(group);
  });

  router.post("/", requireAuth, requireVerified, async (req, res) => {
    const input = parseOrThrow(createGroupSchema, req.body);
    checkCity(input);
    if ((await groups.countCreatedInLastDay(signedInUser(req).id)) >= GROUPS_PER_DAY) {
      throw new HttpError(429, "group_limit", `You can create up to ${GROUPS_PER_DAY} groups a day. Please try again tomorrow.`);
    }
    // SECURITY: the owner is whoever is signed in. A `user_id` in the body is ignored
    // (zod drops unknown keys), so nobody can create groups in someone else's name.
    const group: Group = await groups.create(signedInUser(req).id, input);
    res.status(201).json(group);
  });

  router.patch("/:id", requireAuth, async (req, res) => {
    const id = groupId(req);
    const ownerId = signedInUser(req).id;
    const patch = parseOrThrow(updateGroupSchema, req.body);

    // Load the caller's own group (someone else's → not found), apply the changes, then
    // validate the *whole* result with the same rules as creating a group.
    const current = await groups.getOwned(id, ownerId);
    if (!current) throw notFound();
    const merged = parseOrThrow(createGroupSchema, { ...current, ...patch });
    checkCity(merged);

    // Ownership is checked again inside the UPDATE itself (WHERE id AND user_id).
    const { title, description, topic, country, city } = merged;
    const updated = await groups.updateOwned(id, ownerId, { title, description, topic, country, city });
    if (!updated) throw notFound(); // deleted in between
    res.json(updated);
  });

  router.post("/:id/opens", opensPerIp, async (req, res) => {
    const id = groupId(req);
    const userAgent = req.get("user-agent");
    if (!looksLikeBot(userAgent)) {
      if (req.user) {
        await groups.recordUserOpen(id, req.user.id);
      } else {
        const visitor = await hashVisitor(req.ip ?? "", userAgent ?? "");
        await groups.recordGuestOpen(id, visitor, GUEST_OPENS_PER_NETWORK);
      }
    }
    // Always 204, counted or not (or no such group): the answer never says whether a click
    // counted, so it can't be used to probe the rules. The web ignores it anyway.
    res.status(204).end();
  });

  router.delete("/:id", requireAuth, async (req, res) => {
    const deleted = await groups.deleteOwned(groupId(req), signedInUser(req).id);
    if (!deleted) throw notFound();
    res.status(204).end();
  });

  return router;
}
