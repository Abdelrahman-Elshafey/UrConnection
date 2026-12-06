import { z } from "../zod";
import { VALIDATION_MESSAGES } from "./messages";

/**
 * DELETE /api/users/me: proof that the person at the keyboard is the account's owner
 * ("re-authentication"), not just someone with access to a signed-in browser.
 * `confirmation` is the account's password, or, for an account without one (Google only),
 * its email address. The API decides which one it expects (`has_password` on the user).
 * max(254): the longest email address; a password is at most 200 characters.
 */
export const deleteAccountSchema = z.object({
  confirmation: z.string().min(1, VALIDATION_MESSAGES.confirmationRequired).max(254, VALIDATION_MESSAGES.confirmationMax),
});

export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
