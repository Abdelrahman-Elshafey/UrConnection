import type { ReportGroupInput, ReviewQueue } from "@urconnections/shared";
import { sql, type Kysely } from "kysely";
import type { Database } from "../../db/types";
import { GROUP_COLUMNS, toGroup } from "../groups/groups.repository";

/** What happened to a report. The route turns each into a status code. */
export type ReportResult =
  | { status: "not_found" } // no such group, or already hidden (invisible to the reporter)
  | { status: "own_group" }
  | { status: "already_reported" } // this person has an open report on it already
  | { status: "reported"; title: string; openReports: number; autoHidden: boolean };

export interface ModerationRepository {
  /** Reports `userId` made in the last 24 hours (the daily limit). */
  countReportsInLastDay(userId: string): Promise<number>;
  /** Files a report; hides the group when it reaches `hideAt` open reports. */
  report(groupId: string, reporterId: string, input: Required<ReportGroupInput>, hideAt: number): Promise<ReportResult>;
  /** Every group with open reports or hidden, with its open reports. */
  reviewQueue(): Promise<ReviewQueue>;
  /** Admin: hide (or keep hidden) and resolve the open reports. False = no such group. */
  hide(groupId: string, adminId: string): Promise<boolean>;
  /** Admin: make visible again and resolve the open reports as unfounded. */
  restore(groupId: string, adminId: string): Promise<boolean>;
  /** Admin: delete the group, whoever owns it (its reports and opens go with it). */
  deleteGroup(groupId: string): Promise<boolean>;
  /** Where report notifications go. */
  adminEmails(): Promise<string[]>;
}

export function createModerationRepository(db: Kysely<Database>): ModerationRepository {
  /** Marks a group's open reports as resolved by `adminId`, inside the caller's transaction. */
  const resolveOpenReports = (trx: Kysely<Database>, groupId: string, adminId: string, resolution: "hidden" | "restored") =>
    trx
      .updateTable("group_reports")
      .set({ resolved_at: sql<Date>`now()`, resolved_by: adminId, resolution })
      .where("group_id", "=", groupId)
      .where("resolved_at", "is", null)
      .execute();

  return {
    async countReportsInLastDay(userId) {
      const row = await db
        .selectFrom("group_reports")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .where("reporter_id", "=", userId)
        .where("created_at", ">", sql<Date>`now() - interval '24 hours'`)
        .executeTakeFirstOrThrow();
      return Number(row.count);
    },

    report(groupId, reporterId, { reason, note }, hideAt) {
      // A TRANSACTION: every step below sees the same data and is saved together, or not at all.
      return db.transaction().execute(async (trx) => {
        // FOR UPDATE locks this group's row until the transaction ends. Two reports arriving at
        // the same moment then run one after the other, so the count below is always exact: the
        // 3rd report hides the group even if the 2nd and 3rd were sent in the same millisecond.
        const group = await trx
          .selectFrom("groups")
          .select(["user_id", "title", "hidden_at"])
          .where("id", "=", groupId)
          .forUpdate()
          .executeTakeFirst();
        if (!group || group.hidden_at) return { status: "not_found" } as const;
        if (group.user_id === reporterId) return { status: "own_group" } as const;

        // The partial unique index allows one OPEN report per person per group; a second one
        // inserts nothing instead of failing.
        const inserted = await trx
          .insertInto("group_reports")
          .values({ group_id: groupId, reporter_id: reporterId, reason, note })
          .onConflict((oc) => oc.columns(["group_id", "reporter_id"]).where("resolved_at", "is", null).doNothing())
          .returning("id")
          .executeTakeFirst();
        if (!inserted) return { status: "already_reported" } as const;

        const { count } = await trx
          .selectFrom("group_reports")
          .select((eb) => eb.fn.countAll<string>().as("count"))
          .where("group_id", "=", groupId)
          .where("resolved_at", "is", null)
          .executeTakeFirstOrThrow();
        const openReports = Number(count);

        // Hidden by the reports themselves (hidden_by stays null) until an admin decides.
        const autoHidden = openReports >= hideAt;
        if (autoHidden) {
          await trx.updateTable("groups").set({ hidden_at: sql<Date>`now()`, hidden_by: null }).where("id", "=", groupId).execute();
        }
        return { status: "reported", title: group.title, openReports, autoHidden } as const;
      });
    },

    async reviewQueue() {
      const groups = await db
        .selectFrom("groups")
        .select(GROUP_COLUMNS)
        .where((eb) =>
          eb.or([
            eb("hidden_at", "is not", null),
            eb.exists(
              eb
                .selectFrom("group_reports")
                .select("group_reports.id")
                .whereRef("group_reports.group_id", "=", "groups.id")
                .where("group_reports.resolved_at", "is", null),
            ),
          ]),
        )
        .execute();
      if (groups.length === 0) return { items: [] };

      const reports = await db
        .selectFrom("group_reports")
        .innerJoin("users", "users.id", "group_reports.reporter_id")
        .select([
          "group_reports.id",
          "group_reports.group_id",
          "group_reports.reason",
          "group_reports.note",
          "group_reports.created_at",
          "users.id as reporter_id",
          "users.email as reporter_email",
          "users.display_name as reporter_name",
        ])
        .where(
          "group_reports.group_id",
          "in",
          groups.map((g) => g.id),
        )
        .where("group_reports.resolved_at", "is", null)
        .orderBy("group_reports.created_at")
        .execute();

      const items = groups.map((row) => ({
        group: toGroup(row),
        reports: reports
          .filter((r) => r.group_id === row.id)
          .map((r) => ({
            id: r.id,
            reason: r.reason,
            note: r.note,
            created_at: r.created_at.toISOString(),
            reporter: { id: r.reporter_id, email: r.reporter_email, display_name: r.reporter_name },
          })),
      }));
      // Most open reports first; ties: the older group first (a stable order).
      items.sort((a, b) => b.reports.length - a.reports.length || a.group.created_at.localeCompare(b.group.created_at));
      return { items };
    },

    hide(groupId, adminId) {
      return db.transaction().execute(async (trx) => {
        // coalesce: a group the reports already hid keeps its original hidden_at.
        const row = await trx
          .updateTable("groups")
          .set({ hidden_at: sql<Date>`coalesce(hidden_at, now())`, hidden_by: adminId })
          .where("id", "=", groupId)
          .returning("id")
          .executeTakeFirst();
        if (!row) return false;
        await resolveOpenReports(trx, groupId, adminId, "hidden");
        return true;
      });
    },

    restore(groupId, adminId) {
      return db.transaction().execute(async (trx) => {
        const row = await trx
          .updateTable("groups")
          .set({ hidden_at: null, hidden_by: null })
          .where("id", "=", groupId)
          .returning("id")
          .executeTakeFirst();
        if (!row) return false;
        await resolveOpenReports(trx, groupId, adminId, "restored");
        return true;
      });
    },

    async deleteGroup(groupId) {
      const result = await db.deleteFrom("groups").where("id", "=", groupId).executeTakeFirst();
      return result.numDeletedRows > 0n;
    },

    async adminEmails() {
      const rows = await db.selectFrom("users").select("email").where("is_admin", "=", true).execute();
      return rows.map((r) => r.email);
    },
  };
}
