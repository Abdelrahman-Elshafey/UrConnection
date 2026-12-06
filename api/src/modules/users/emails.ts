import type { MailMessage } from "../../lib/mailer";
import { linkEmail } from "../auth/emails";

/**
 * Sent after an account is deleted. If someone else did it (a stolen password or session),
 * this is how the real owner finds out. It names no data: the account is gone already.
 */
export function accountDeletedMessage(to: string, siteUrl: string): MailMessage {
  return linkEmail(
    to,
    "Your UrConnections account was deleted",
    "Your UrConnections account has been deleted, together with your profile, your picture and the groups you created.",
    "Visit UrConnections",
    siteUrl,
    "If you didn't do this, someone knew your password or used your signed-in browser: change that password wherever else you use it. You can create a new account at any time.",
  );
}
