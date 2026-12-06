import { reportGroupSchema } from "@urconnections/shared";
import { Router, type Request } from "express";
import { config } from "../../config";
import { HttpError } from "../../lib/errors";
import type { Mailer } from "../../lib/mailer";
import { parseOrThrow } from "../../lib/validate";
import { requireAuth, requireVerified, signedInUser } from "../auth/session.middleware";
import { groupId } from "../groups/groups.routes";
import { reportNotice } from "./emails";
import type { ModerationRepository } from "./moderation.repository";

export interface ModerationDeps {
  moderation: ModerationRepository;
  mailer: Mailer;
}

/**
 * This many open reports from different verified accounts hide a group at once, until an
 * admin restores or deletes it. A scam link stops spreading within minutes, not when the admin
 * next looks. Verified accounts only: otherwise three private windows could hide any group.
 */
export const REPORTS_TO_HIDE = 3;

/** SECURITY (abuse): at most this many reports per user in 24 hours (counted in the DB). */
export const REPORTS_PER_DAY = 10;

/** Emails every admin; a mail failure is logged, never shown to the reporter. */
async function notifyAdmins(req: Request, deps: ModerationDeps, title: string, autoHidden: boolean): Promise<void> {
  try {
    const emails = await deps.moderation.adminEmails();
    for (const email of emails) await deps.mailer.send(reportNotice(email, title, autoHidden, `${config.APP_ORIGIN}/admin`));
  } catch (err) {
    req.log.error({ err }, "report notification failed");
  }
}

/**
 *   POST /api/groups/:id/reports  { reason, note? } → 204
 *     signed in + verified email; 400 own_group; 404 hidden/unknown group; 429 report_limit.
 *     Reporting the same group twice is fine (204 again, counted once).
 */
export function reportsRouter(deps: ModerationDeps): Router {
  const router = Router();

  router.post("/:id/reports", requireAuth, requireVerified, async (req, res) => {
    const id = groupId(req);
    const input = parseOrThrow(reportGroupSchema, req.body);
    const reporter = signedInUser(req);
    if ((await deps.moderation.countReportsInLastDay(reporter.id)) >= REPORTS_PER_DAY) {
      throw new HttpError(429, "report_limit", `You can report up to ${REPORTS_PER_DAY} groups a day.`);
    }

    const result = await deps.moderation.report(id, reporter.id, input, REPORTS_TO_HIDE);
    if (result.status === "not_found") throw new HttpError(404, "not_found", "Group not found");
    if (result.status === "own_group") throw new HttpError(400, "own_group", "You can't report your own group.");
    if (result.status === "reported") {
      req.log.info({ groupId: id, openReports: result.openReports, autoHidden: result.autoHidden }, "group reported");
      // The first report and the automatic hide: the two moments an admin should know about.
      if (result.openReports === 1 || result.autoHidden) await notifyAdmins(req, deps, result.title, result.autoHidden);
    }
    res.status(204).end();
  });

  return router;
}
