import type { ColumnType, Generated, Insertable } from "kysely";
import type { PlatformKey, ReportReason, Topic } from "@urconnections/shared";

/**
 * TypeScript description of the database, hand-written to match the migrations.
 * Kysely uses it to type-check every query: a misspelled column or a wrong value
 * type is a compile error. The db tests insert and read every table, so drift
 * between this file and the SQL shows up as a failing test.
 *
 * Helper types:
 *   Generated<T>         the database fills it in (default / trigger); optional on insert
 *   ColumnType<S, I, U>  different types for Select / Insert / Update
 *   Timestamp            read as Date; written as Date or ISO string; DB default if omitted
 *                        (the `undefined` in its insert type already makes it optional, so
 *                        never wrap it in Generated<>: Kysely doesn't unwrap nested ColumnTypes)
 */
type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>;
type TimestampNullable = ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;

export interface UsersTable {
  id: Generated<string>;
  email: string;
  password_hash: string | null;
  email_verified_at: TimestampNullable;
  display_name: Generated<string>;
  phone: Generated<string>;
  country: Generated<string>;
  city: Generated<string>;
  avatar_key: string | null;
  is_admin: Generated<boolean>; // migration 0003; set only by hand with SQL
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface OauthAccountsTable {
  provider: "google";
  provider_user_id: string;
  user_id: string;
  created_at: Timestamp;
}

export interface SessionsTable {
  id_hash: string;
  user_id: string;
  expires_at: ColumnType<Date, Date | string, Date | string>;
  created_at: Timestamp;
  last_seen_at: Timestamp;
  user_agent: Generated<string>;
  ip: string | null;
}

export interface EmailTokensTable {
  token_hash: string;
  user_id: string;
  purpose: "verify" | "reset";
  expires_at: ColumnType<Date, Date | string, Date | string>;
  used_at: TimestampNullable;
  created_at: Timestamp;
}

export interface GroupsTable {
  id: Generated<string>;
  user_id: string;
  title: string;
  description: string;
  topic: Topic; // the CHECK constraint guarantees one of TOPICS
  platform: PlatformKey; // the CHECK constraint guarantees one of PLATFORM_KEYS
  meeting_link: string;
  country: string;
  city: string;
  open_count: Generated<number>; // "N opened via UrConnections" (migration 0002), raised only by recordOpen
  hidden_at: TimestampNullable; // migration 0003: null = visible
  hidden_by: string | null; // the admin who hid it; null = hidden by reports (or visible)
  created_at: Timestamp;
}

/** Reports about groups, reviewed by admins (migration 0003). */
export interface GroupReportsTable {
  id: Generated<string>;
  group_id: string;
  reporter_id: string;
  reason: ReportReason; // the CHECK constraint guarantees one of REPORT_REASONS
  note: Generated<string>;
  created_at: Timestamp;
  resolved_at: TimestampNullable;
  resolved_by: string | null;
  resolution: "hidden" | "restored" | null;
}

/** Signed-in visitors who opened a group's link: one row per user and group (migration 0002). */
export interface GroupOpensByUserTable {
  group_id: string;
  user_id: string;
  created_at: Timestamp;
}

/** Guests who opened a group's link: anonymous daily hashes, only today's rows are kept (migration 0002). */
export interface GroupOpensByGuestTable {
  group_id: string;
  // Written and compared as "YYYY-MM-DD" (UTC). Never selected: pg would read a `date` back as
  // a Date at LOCAL midnight (not this string), which can shift the day. If you ever need to
  // read it, select day::text.
  day: string;
  visitor_hash: Buffer;
  network_hash: Buffer;
}

/** Table name → table type. `new Kysely<Database>()` reads this. */
export interface Database {
  users: UsersTable;
  oauth_accounts: OauthAccountsTable;
  sessions: SessionsTable;
  email_tokens: EmailTokensTable;
  groups: GroupsTable;
  group_opens_by_user: GroupOpensByUserTable;
  group_opens_by_guest: GroupOpensByGuestTable;
  group_reports: GroupReportsTable;
}

// Insert shapes, e.g. NewGroupRow = what you pass to insertInto("groups") (seed and db tests).
// Repositories build their read shapes from the exact columns they select (Pick<Selectable<…>>).
export type NewUser = Insertable<UsersTable>;
export type NewGroupRow = Insertable<GroupsTable>;
