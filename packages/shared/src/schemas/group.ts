import { z } from "../zod";
import { VALIDATION_MESSAGES } from "./messages";
import { TOPICS } from "../topics";
import { PLATFORM_KEYS, PLATFORM_MAP } from "../platforms";
import { isCountry } from "../countryNames";

/**
 * The fields a user fills in to create a group. Kept as a plain object
 * (no refinements) so it can be extended for the stored row below.
 * Limits match the database CHECK constraints (api/src/db/migrations/0001_initial_schema.ts).
 */
const groupFields = z.object({
  topic: z.enum(TOPICS, { error: VALIDATION_MESSAGES.topicRequired }),
  title: z.string().trim().min(1, VALIDATION_MESSAGES.titleRequired).max(20, VALIDATION_MESSAGES.titleMax),
  platform: z.enum(PLATFORM_KEYS, { error: VALIDATION_MESSAGES.platformRequired }),
  // protocol: only http(s) links. z.url() alone would also accept javascript:, data:, ...
  // max(500): the database allows 500 characters; a longer link would fail there with a 500.
  meeting_link: z
    .url({ protocol: /^https?$/, error: VALIDATION_MESSAGES.linkUrl })
    .max(500, VALIDATION_MESSAGES.linkMax),
  // Only countries the filters offer: a group in "Egyptt" could never be found.
  // (Whether the city belongs to the country is checked by the API, which has the city
  // lists at hand; the web loads them only on demand, see cities.ts.)
  country: z.string().min(1, VALIDATION_MESSAGES.countryRequired).refine(isCountry, VALIDATION_MESSAGES.countryFromList),
  city: z.string().min(1, VALIDATION_MESSAGES.cityRequired).max(100, VALIDATION_MESSAGES.cityMax),
  description: z
    .string()
    .trim()
    .min(20, VALIDATION_MESSAGES.descriptionMin)
    .max(200, VALIDATION_MESSAGES.descriptionMax),
});

/** Validates the create/edit group form and the POST /api/groups body. */
export const createGroupSchema = groupFields.refine(
  (data) => PLATFORM_MAP[data.platform].linkPattern.test(data.meeting_link),
  { message: VALIDATION_MESSAGES.linkPlatform, path: ["meeting_link"] },
);

/**
 * PATCH /api/groups/:id: send only the fields that change. The owner may change the title,
 * description, topic, country and city.
 * The meeting link is fixed once the group exists, and so is the platform, because the
 * platform is determined by the link (a WhatsApp link only fits "whatsapp").
 * `.strict()`: sending meeting_link or platform is a 400 error, not silently ignored,
 * so a client finds out immediately that it can't change them.
 */
export const updateGroupSchema = groupFields
  .pick({ title: true, description: true, topic: true, country: true, city: true })
  .partial()
  .strict();

/** A stored group, as returned by GET /api/groups and GET /api/groups/:id. */
export const groupSchema = groupFields.extend({
  // Stored rows are read back as plain text: one group saved before the country check
  // existed must not make the web reject a whole page of results.
  country: z.string(),
  city: z.string(),
  id: z.uuid(),
  user_id: z.uuid(),
  // How many different people opened the link from our site (not the chat's real member
  // count, which we can't know). Counted by POST /api/groups/:id/opens.
  open_count: z.number().int().nonnegative(),
  // Hidden by an admin or by REPORTS_TO_HIDE reports: nobody else sees it until an admin
  // restores it. Only its owner (and admins) ever receive a hidden group.
  hidden: z.boolean(),
  created_at: z.iso.datetime({ offset: true }), // JSON has no Date type: timestamps travel as ISO strings
});

/**
 * Query parameters of GET /api/groups. Everything is optional; omitted = no filter.
 * Query strings are always text, so `limit` is coerced from "20" to 20.
 */
export const groupListQuerySchema = z.object({
  query: z.string().trim().max(100).optional(), // every word (max 8) must appear in the title or description, any order
  topic: z.enum(TOPICS).optional(),
  country: z.string().max(100).optional(),
  city: z.string().max(100).optional(),
  platform: z.enum(PLATFORM_KEYS).optional(),
  cursor: z.uuid().optional(), // id of the last group of the previous page
  limit: z.coerce.number().int().min(1).max(50).default(20), // 20 = five full rows of the home grid's 4 columns
});

/** One page of groups. `nextCursor` is null on the last page. */
export const groupListResponseSchema = z.object({
  items: z.array(groupSchema),
  nextCursor: z.uuid().nullable(),
});

/** GET /api/users/me/groups: every group the signed-in user owns, newest first. */
export const myGroupsResponseSchema = z.object({ items: z.array(groupSchema) });

// z.infer turns a schema into a TypeScript type, so the type can never drift from the validation.
export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
export type Group = z.infer<typeof groupSchema>;
/** Parsed query (limit always set). */
export type GroupListQuery = z.infer<typeof groupListQuerySchema>;
/**
 * Query as a client sends it: every field optional, limit a plain number.
 * (Not z.input<>: with z.coerce, zod types the input as `unknown`, since coercion accepts anything.)
 */
export type GroupListParams = Partial<Omit<GroupListQuery, "limit">> & { limit?: number };
/** Just the filters (no paging): what the home page's filter bar controls and caches by. */
export type GroupFilters = Omit<GroupListParams, "cursor" | "limit">;
export type GroupListResponse = z.infer<typeof groupListResponseSchema>;
export type MyGroupsResponse = z.infer<typeof myGroupsResponseSchema>;
