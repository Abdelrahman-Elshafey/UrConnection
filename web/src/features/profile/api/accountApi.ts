import type { DeleteAccountInput } from "@urconnections/shared";
import { apiSendNoContent } from "../../../lib/apiClient";

/**
 * Deletes the signed-in account for good. `confirmation` is the password (or the email
 * address, for an account without a password). The API also removes the session cookie.
 */
export function deleteAccount(input: DeleteAccountInput): Promise<void> {
  return apiSendNoContent("DELETE", "/api/users/me", input);
}
