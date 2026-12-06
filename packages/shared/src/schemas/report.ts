import { z } from "../zod";
import { groupSchema } from "./group";
import { VALIDATION_MESSAGES } from "./messages";

/** Why a group is reported. The same list is a CHECK in migration 0003. */
export const REPORT_REASONS = ["spam", "scam", "inappropriate", "broken_link", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Optional details a reporter adds (the database allows 300 characters). */
export const REPORT_NOTE_MAX = 300;

/** POST /api/groups/:id/reports (signed in, verified email). */
export const reportGroupSchema = z.object({
  reason: z.enum(REPORT_REASONS, { error: VALIDATION_MESSAGES.reportReasonRequired }),
  note: z.string().trim().max(REPORT_NOTE_MAX, VALIDATION_MESSAGES.reportNoteMax).default(""),
});
export type ReportGroupInput = z.input<typeof reportGroupSchema>;

/** One open report, as the admin sees it (the group's owner never sees who reported). */
export const groupReportSchema = z.object({
  id: z.uuid(),
  reason: z.enum(REPORT_REASONS),
  note: z.string(),
  created_at: z.iso.datetime({ offset: true }),
  reporter: z.object({ id: z.uuid(), email: z.string(), display_name: z.string() }),
});
export type GroupReport = z.infer<typeof groupReportSchema>;

/**
 * GET /api/admin/reports: every group that needs the admin, i.e. it has open reports OR is
 * hidden. A hidden group stays here until the admin restores or deletes it, so nothing
 * hidden is ever forgotten. Groups with the most open reports first.
 */
export const reviewQueueSchema = z.object({
  items: z.array(z.object({ group: groupSchema, reports: z.array(groupReportSchema) })),
});
export type ReviewQueue = z.infer<typeof reviewQueueSchema>;
