import { sql, type Kysely } from "kysely";

/**
 * Migration 0002: "N people opened this via UrConnections" (Stage 17).
 *
 * We can't know who is really in a WhatsApp/Discord/... group: that happens on the other
 * platform. What we can count is how many different people opened a group's link from our
 * site. Two tables decide "different", and a counter on the group stores the result:
 *
 * - group_opens_by_user: signed-in visitors, counted once per group, ever.
 * - group_opens_by_guest: visitors without an account, counted once per group per day.
 *   They're recognised only by an anonymous hash of IP + browser whose secret salt lives in
 *   the API's memory and changes every day (api/src/lib/visitorHash.ts). Rows from earlier
 *   days are deleted, so nothing here can be linked back to a person or an IP address.
 * - groups.open_count: the total, raised in the same statement that inserts a new row, so
 *   showing it costs nothing (no COUNT over these tables on every page).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table groups add column open_count integer not null default 0 check (open_count >= 0)`.execute(db);

  // Primary key (group_id, user_id) = "once per user per group": a second insert conflicts.
  // on delete cascade: deleting a group or an account deletes its rows too (not the count).
  await sql`
    create table group_opens_by_user (
      group_id   uuid not null references groups (id) on delete cascade,
      user_id    uuid not null references users (id) on delete cascade,
      created_at timestamptz not null default now(),
      primary key (group_id, user_id)
    )
  `.execute(db);
  // The primary key starts with group_id; deleting a user looks rows up by user_id.
  await sql`create index group_opens_by_user_user_id_idx on group_opens_by_user (user_id)`.execute(db);

  // visitor_hash = hash(IP + browser), network_hash = hash(IP): 32 bytes each (HMAC-SHA256).
  await sql`
    create table group_opens_by_guest (
      group_id     uuid not null references groups (id) on delete cascade,
      day          date not null,
      visitor_hash bytea not null check (octet_length(visitor_hash) = 32),
      network_hash bytea not null check (octet_length(network_hash) = 32),
      primary key (group_id, day, visitor_hash)
    )
  `.execute(db);
  // "How many guests from this network opened this group today?" (the per-network cap).
  await sql`create index group_opens_by_guest_network_idx on group_opens_by_guest (group_id, day, network_hash)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists group_opens_by_guest`.execute(db);
  await sql`drop table if exists group_opens_by_user`.execute(db);
  await sql`alter table groups drop column if exists open_count`.execute(db);
}
