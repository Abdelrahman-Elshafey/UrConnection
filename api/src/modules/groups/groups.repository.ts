import type { CreateGroupInput, Group, GroupListQuery, GroupListResponse, UpdateGroupInput } from "@urconnections/shared";
import { sql, type Kysely, type Selectable } from "kysely";
import type { Database, GroupsTable } from "../../db/types";
import type { GuestVisitor } from "../../lib/visitorHash";

/**
 * Everything the API can ask about groups. Routes depend on this interface, not on
 * Kysely, so unit tests can pass a fake and only the db tests need Postgres.
 */
export interface GroupsRepository {
  /** Visible groups only: a hidden group (migration 0003) never appears in the list. */
  list(query: GroupListQuery): Promise<GroupListResponse>;
  /** Hidden ones too (`hidden: true`): the route decides who may see it (owner, admins). */
  getById(id: string): Promise<Group | undefined>;
  /** All groups owned by `userId`, newest first. */
  listByOwner(userId: string): Promise<Group[]>;
  create(userId: string, input: CreateGroupInput): Promise<Group>;
  /** How many groups `userId` created in the last 24 hours (the daily creation limit). */
  countCreatedInLastDay(userId: string): Promise<number>;
  /**
   * Ownership is part of every write query (`WHERE id = $1 AND user_id = $2`):
   * for someone else's group these find nothing and return undefined / false.
   */
  getOwned(id: string, userId: string): Promise<Group | undefined>;
  /** Only the editable fields: this method can't change meeting_link or platform at all. */
  updateOwned(id: string, userId: string, values: Required<UpdateGroupInput>): Promise<Group | undefined>;
  deleteOwned(id: string, userId: string): Promise<boolean>;
  /**
   * "Opened via UrConnections" (migration 0002). Each returns true if this open counted,
   * i.e. raised the group's open_count. A missing group simply doesn't count.
   *
   * A signed-in visitor counts once per group, ever, and never for their own group.
   */
  recordUserOpen(groupId: string, userId: string): Promise<boolean>;
  /** A guest counts once per visitor hash per day, and at most `perNetwork` guests per network per day. */
  recordGuestOpen(groupId: string, visitor: GuestVisitor, perNetwork: number): Promise<boolean>;
  /** Deletes the guest rows of every day before `day` ("YYYY-MM-DD"). */
  deleteGuestOpensBefore(day: string): Promise<void>;
}

// Explicit column list (never `select *`): adding a private column later
// (e.g. moderation notes) can't leak into API responses by accident.
export const GROUP_COLUMNS = [
  "id",
  "user_id",
  "title",
  "description",
  "topic",
  "platform",
  "meeting_link",
  "country",
  "city",
  "open_count",
  "hidden_at",
  "created_at",
] as const;

const COLUMNS = GROUP_COLUMNS;

type GroupRow = Pick<Selectable<GroupsTable>, (typeof GROUP_COLUMNS)[number]>;

/**
 * Database row → API shape. JSON has no Date type, so timestamps become ISO strings.
 * Clients only learn *whether* a group is hidden, not when or by whom.
 */
export const toGroup = ({ hidden_at, created_at, ...row }: GroupRow): Group => ({
  ...row,
  hidden: hidden_at !== null,
  created_at: created_at.toISOString(),
});

/** In LIKE patterns, % and _ are wildcards: escape them so a search for "50%" means "50%". */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, "\\$&");

/** More words than this in one search are ignored: each word adds a condition to the query. */
export const MAX_SEARCH_WORDS = 8;

/**
 * The search box's text as separate words: "Math  cairo math" → ["math", "cairo"].
 * Lower-cased only to drop repeats (ILIKE ignores case anyway).
 */
export function searchWords(query: string): string[] {
  return [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))].slice(0, MAX_SEARCH_WORDS);
}

export function createGroupsRepository(db: Kysely<Database>): GroupsRepository {
  return {
    async list({ query, topic, country, city, platform, cursor, limit }) {
      // Newest first. uuidv7 ids sort by creation time, so ordering by id is ordering by date.
      let q = db
        .selectFrom("groups")
        .select(COLUMNS)
        .where("hidden_at", "is", null) // hidden groups are out of every public list
        .orderBy("id", "desc")
        // One extra row tells us whether another page exists, without a separate count query.
        .limit(limit + 1);

      // Each filter is optional. Kysely turns values into SQL parameters ($1, $2, ...),
      // never into SQL text, so user input can't inject SQL.
      if (topic) q = q.where("topic", "=", topic);
      if (platform) q = q.where("platform", "=", platform);
      if (country) q = q.where("country", "=", country);
      if (city) q = q.where("city", "=", city);
      // Every word must appear somewhere (title or description), in any order, also inside a
      // longer word: "math cairo" finds "Cairo math club", "calc" finds "Calculus".
      // (One pattern for the whole text would need the exact phrase "math cairo".)
      for (const word of searchWords(query ?? "")) {
        const pattern = `%${escapeLike(word)}%`;
        q = q.where((eb) => eb.or([eb("title", "ilike", pattern), eb("description", "ilike", pattern)]));
      }
      // Cursor pagination: "the groups that come after the last one you've seen".
      // Unlike OFFSET, it stays fast on deep pages and never skips or repeats a row
      // when new groups are added between two requests.
      if (cursor) q = q.where("id", "<", cursor);

      const rows = await q.execute();
      const hasMore = rows.length > limit;
      const page = hasMore ? rows.slice(0, limit) : rows;

      return {
        items: page.map(toGroup),
        nextCursor: hasMore ? page[page.length - 1]!.id : null,
      };
    },

    async getById(id) {
      const row = await db.selectFrom("groups").select(COLUMNS).where("id", "=", id).executeTakeFirst();
      return row ? toGroup(row) : undefined;
    },

    async listByOwner(userId) {
      const rows = await db.selectFrom("groups").select(COLUMNS).where("user_id", "=", userId).orderBy("id", "desc").execute();
      return rows.map(toGroup);
    },

    async countCreatedInLastDay(userId) {
      // The database clock decides "24 hours ago", like the session checks. Uses groups_user_id_idx.
      const row = await db
        .selectFrom("groups")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .where("user_id", "=", userId)
        .where("created_at", ">", sql<Date>`now() - interval '24 hours'`)
        .executeTakeFirstOrThrow();
      return Number(row.count); // Postgres count() is a bigint, which pg returns as a string
    },

    async create(userId, input) {
      // SECURITY: list the columns explicitly; user_id comes from the session (the
      // caller), never from the request body.
      const row = await db
        .insertInto("groups")
        .values({
          user_id: userId,
          title: input.title,
          description: input.description,
          topic: input.topic,
          platform: input.platform,
          meeting_link: input.meeting_link,
          country: input.country,
          city: input.city,
        })
        .returning(COLUMNS)
        .executeTakeFirstOrThrow();
      return toGroup(row);
    },

    async getOwned(id, userId) {
      const row = await db
        .selectFrom("groups")
        .select(COLUMNS)
        .where("id", "=", id)
        .where("user_id", "=", userId)
        .executeTakeFirst();
      return row ? toGroup(row) : undefined;
    },

    async updateOwned(id, userId, values) {
      const row = await db
        .updateTable("groups")
        // SECURITY / rule: meeting_link and platform are deliberately absent. They're fixed
        // after creation, enforced here as well as in updateGroupSchema.
        .set({
          title: values.title,
          description: values.description,
          topic: values.topic,
          country: values.country,
          city: values.city,
        })
        .where("id", "=", id)
        .where("user_id", "=", userId) // SECURITY: only the owner's row can match
        .returning(COLUMNS)
        .executeTakeFirst();
      return row ? toGroup(row) : undefined;
    },

    async deleteOwned(id, userId) {
      const result = await db
        .deleteFrom("groups")
        .where("id", "=", id)
        .where("user_id", "=", userId) // SECURITY: only the owner's row can match
        .executeTakeFirst();
      return result.numDeletedRows > 0n; // bigint: Postgres row counts can be huge
    },

    // Both record* methods are ONE statement: a CTE ("with opened as (...)") inserts the
    // "this visitor opened it" row, and the UPDATE raises the counter only if that insert
    // really added a row. One statement = atomic: two clicks at the same moment can't both
    // count, and the counter can never disagree with the rows. "on conflict do nothing" turns
    // "already counted" into "inserted nothing" instead of an error.
    // Written as plain SQL (still parameterised: every ${value} is sent as $1, $2, ...) because
    // INSERT ... SELECT inside a CTE reads more clearly here than Kysely's builder.
    async recordUserOpen(groupId, userId) {
      const { rows } = await sql<{ id: string }>`
        with opened as (
          insert into group_opens_by_user (group_id, user_id)
          select id, ${userId}::uuid from groups
          where id = ${groupId} and user_id <> ${userId}  -- the owner's own clicks don't count
            and hidden_at is null                         -- nor clicks on a hidden group
          on conflict do nothing
          returning group_id
        )
        update groups set open_count = open_count + 1
        where id in (select group_id from opened)
        returning id
      `.execute(db);
      return rows.length > 0;
    },

    async recordGuestOpen(groupId, { day, visitorHash, networkHash }, perNetwork) {
      // The cap is checked in the same statement. Two clicks from one network at the very same
      // moment could both pass it (one extra count, at most); not worth a lock.
      const { rows } = await sql<{ id: string }>`
        with opened as (
          insert into group_opens_by_guest (group_id, day, visitor_hash, network_hash)
          select id, ${day}::date, ${visitorHash}, ${networkHash} from groups
          where id = ${groupId} and hidden_at is null
            and (select count(*) from group_opens_by_guest
                 where group_id = ${groupId} and day = ${day}::date and network_hash = ${networkHash}) < ${perNetwork}
          on conflict do nothing
          returning group_id
        )
        update groups set open_count = open_count + 1
        where id in (select group_id from opened)
        returning id
      `.execute(db);
      return rows.length > 0;
    },

    async deleteGuestOpensBefore(day) {
      await db.deleteFrom("group_opens_by_guest").where("day", "<", day).execute();
    },
  };
}
