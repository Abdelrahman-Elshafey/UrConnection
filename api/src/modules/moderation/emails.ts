import type { MailMessage } from "../../lib/mailer";
import { linkEmail } from "../auth/emails";

/**
 * To an admin: a group was reported for the first time, or enough reports hid it.
 * Sent only on those two events, not for every report, so a busy day can't flood the inbox.
 * The group's title is user content: linkEmail escapes everything it puts into the HTML.
 */
export function reportNotice(to: string, title: string, autoHidden: boolean, adminLink: string): MailMessage {
  return autoHidden
    ? linkEmail(
        to,
        `Hidden after reports: "${title}"`,
        `The group "${title}" was reported by several people and is now hidden. It stays hidden until you restore or delete it.`,
        "Review it",
        adminLink,
        "You get this email because your account is an admin of UrConnections.",
      )
    : linkEmail(
        to,
        `Group reported: "${title}"`,
        `Someone reported the group "${title}". It's still visible; several reports would hide it.`,
        "Review it",
        adminLink,
        "You get this email because your account is an admin of UrConnections.",
      );
}
