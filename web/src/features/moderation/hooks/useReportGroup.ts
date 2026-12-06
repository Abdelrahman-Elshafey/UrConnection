import { useMutation } from "@tanstack/react-query";
import { reportGroup } from "../api/moderationApi";

/**
 * Report a group. Nothing in the cache changes for the reporter: the group stays on their
 * screen even if this report hides it (they'll see it gone on the next fetch). Errors are
 * shown by the caller (ReportGroupButton).
 */
export function useReportGroup() {
  return useMutation({ mutationFn: reportGroup });
}
