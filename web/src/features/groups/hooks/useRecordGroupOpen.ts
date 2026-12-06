import { useMutation } from "@tanstack/react-query";
import { useUser } from "../../auth/hooks/useUser";
import { recordGroupOpen } from "../api/groupsApi";
import { claimGuestOpen } from "../utils/groupOpens";

/**
 * Call when "Connect now" is clicked: `onClick={() => recordOpen(group.id)}`.
 * Fire and forget: the link opens at once (it's a normal link), the count is a side note,
 * so a failed request shows nothing. No cache update either: whether this click counted is
 * the API's decision, so the number shown changes on the next fetch, not optimistically.
 * A guest's browser sends each group only once (claimGuestOpen); a signed-in visitor always
 * sends, and the API counts them once.
 */
export function useRecordGroupOpen(): (groupId: string) => void {
  const { data: user } = useUser();
  const { mutate } = useMutation({ mutationFn: recordGroupOpen });
  return (groupId) => {
    if (user || claimGuestOpen(groupId)) mutate(groupId);
  };
}
