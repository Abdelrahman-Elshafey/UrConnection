import type { ReviewQueue } from "@urconnections/shared";
import { Router, type Request } from "express";
import { HttpError } from "../../lib/errors";
import { requireAdmin, signedInUser } from "../auth/session.middleware";
import { groupId } from "../groups/groups.routes";
import type { ModerationDeps } from "./reports.routes";

/**
 * Admins only (requireAdmin on the whole router: everyone else gets 404):
 *   GET    /api/admin/reports                → { items }: groups with open reports or hidden
 *   POST   /api/admin/groups/:id/hide        → 204  hide (or keep hidden), reports resolved
 *   POST   /api/admin/groups/:id/restore     → 204  visible again, reports resolved as unfounded
 *   DELETE /api/admin/groups/:id             → 204  delete, whoever owns it
 * Every action writes an audit line to the log: who did what to which group, and when.
 */
export function adminRouter({ moderation }: ModerationDeps): Router {
  const router = Router();
  router.use(requireAdmin);

  /** AUDIT: one log line per admin action (the logs are kept by Docker; ARCHITECTURE §6). */
  const audit = (req: Request, action: string, id: string) =>
    req.log.info({ audit: true, adminId: signedInUser(req).id, action, groupId: id }, "admin action");

  const notFound = () => new HttpError(404, "not_found", "Group not found");

  router.get("/reports", async (_req, res) => {
    const queue: ReviewQueue = await moderation.reviewQueue();
    res.json(queue);
  });

  router.post("/groups/:id/hide", async (req, res) => {
    const id = groupId(req);
    if (!(await moderation.hide(id, signedInUser(req).id))) throw notFound();
    audit(req, "hide", id);
    res.status(204).end();
  });

  router.post("/groups/:id/restore", async (req, res) => {
    const id = groupId(req);
    if (!(await moderation.restore(id, signedInUser(req).id))) throw notFound();
    audit(req, "restore", id);
    res.status(204).end();
  });

  router.delete("/groups/:id", async (req, res) => {
    const id = groupId(req);
    if (!(await moderation.deleteGroup(id))) throw notFound();
    audit(req, "delete", id);
    res.status(204).end();
  });

  return router;
}
