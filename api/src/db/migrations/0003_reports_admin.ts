import { sql, type Kysely } from "kysely";

/**
 * Migration 0003: reporting groups, and admins who review them (Stage 17).
 *
 * - users.is_admin: who may use /api/admin. Set ONLY by hand with SQL on the server
 *   (docs/SERVER_SETUP.md): there is no API that grants it, so nobody can promote themselves.
 * - groups.hidden_at / hidden_by: "soft delete". A hidden group disappears for everyone except
 *   its owner and admins, and can be restored: moderation mistakes must be reversible.
 *   hidden_by is null when the reports hid it automatically.
 * - group_reports: one row per report. resolved_at/resolution are filled when an admin acts.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table users add column is_admin boolean not null default false`.execute(db);

  await sql`
    alter table groups
      add column hidden_at timestamptz,
      add column hidden_by uuid references users (id) on delete set null
  `.execute(db);
  // Partial index: only hidden rows are in it (few), for the admin's review list.
  await sql`create index groups_hidden_idx on groups (hidden_at) where hidden_at is not null`.execute(db);

  await sql`
    create table group_reports (
      id          uuid primary key default uuidv7(),
      group_id    uuid not null references groups (id) on delete cascade,
      reporter_id uuid not null references users (id) on delete cascade,
      reason      text not null check (reason in ('spam', 'scam', 'inappropriate', 'broken_link', 'other')),
      note        text not null default '' check (char_length(note) <= 300),
      created_at  timestamptz not null default now(),
      resolved_at timestamptz,
      resolved_by uuid references users (id) on delete set null,
      resolution  text check (resolution in ('hidden', 'restored')),
      -- resolved_at and resolution come together: both set, or both empty.
      check ((resolved_at is null) = (resolution is null))
    )
  `.execute(db);
  // A PARTIAL unique index: one OPEN report per person per group. Once an admin resolves it,
  // the same person may report the group again (e.g. it turns bad later).
  await sql`
    create unique index group_reports_one_open_idx on group_reports (group_id, reporter_id)
    where resolved_at is null
  `.execute(db);
  // The daily report limit ("this user's reports in the last 24 h") and deleting a user.
  await sql`create index group_reports_reporter_idx on group_reports (reporter_id, created_at)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists group_reports`.execute(db);
  await sql`drop index if exists groups_hidden_idx`.execute(db);
  await sql`alter table groups drop column if exists hidden_by, drop column if exists hidden_at`.execute(db);
  await sql`alter table users drop column if exists is_admin`.execute(db);
}
