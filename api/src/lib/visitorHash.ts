import { createHmac, randomBytes } from "node:crypto";
import { ipKeyGenerator } from "express-rate-limit";

export interface GuestVisitor {
  /** The UTC day these hashes belong to, "YYYY-MM-DD". */
  day: string;
  /** This browser on this network: hash(IP + User-Agent). */
  visitorHash: Buffer;
  /** This network: hash(IP). Several people behind one router share it. */
  networkHash: Buffer;
}

/**
 * Recognises a visitor without an account again within the same day, without storing who
 * they are. PRIVACY (why it is built this way):
 *
 * - HMAC-SHA256 with a secret salt, not a plain hash: there are only ~4 billion IPv4
 *   addresses, so a plain sha256(ip) could be reversed by hashing them all. Without the
 *   salt, the stored hashes can't be linked to an address.
 * - The salt is random, lives ONLY in this process's memory and is replaced every UTC day.
 *   It's never written to the database, logs or backups, so not even we can reverse
 *   yesterday's hashes; the same person gets a different hash tomorrow (no tracking over
 *   days). Old rows are deleted anyway (`onNewDay`).
 * - No cookie: nothing is stored in the visitor's browser, so no consent banner is needed.
 *
 * Cost of that choice: an API restart (a deploy) picks a new salt, so a guest who opens the
 * same group again later that day can count once more. Rare and small (CODE_AUDIT notes).
 *
 * IPv6: like the rate limits (`ipKeyGenerator`), a whole /56 block counts as one network, so
 * switching addresses inside your own block doesn't create new visitors.
 */
export function createVisitorHasher(onNewDay: (today: string) => Promise<void>, now = () => new Date()) {
  let day = "";
  let salt = Buffer.alloc(0);

  const hmac = (text: string) => createHmac("sha256", salt).update(text).digest();

  return async function hashVisitor(ip: string, userAgent: string): Promise<GuestVisitor> {
    const today = now().toISOString().slice(0, 10); // UTC
    if (today !== day) {
      day = today;
      salt = randomBytes(32);
      await onNewDay(today); // e.g. delete the rows of earlier days
    }
    const network = ipKeyGenerator(ip);
    return { day, visitorHash: hmac(`${network}\n${userAgent}`), networkHash: hmac(network) };
  };
}

/** Crawlers, link previews and scripts: their "opens" aren't people. Not a security check (a UA is easy to fake). */
const BOT_USER_AGENT = /bot|crawl|spider|slurp|preview|fetch|curl|wget|python|httpclient|headless|lighthouse/i;

export const looksLikeBot = (userAgent: string | undefined): boolean => !userAgent || BOT_USER_AGENT.test(userAgent);
