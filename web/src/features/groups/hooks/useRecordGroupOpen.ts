import { useMutation } from "@tanstack/react-query";
import { recordGroupOpen } from "../api/groupsApi";

/**
 * Call when "Connect now" is clicked: `onClick={() => recordOpen(group.id)}`.
 * Fire and forget: the link opens at once (it's a normal link), the count is a side note,
 * so a failed request shows nothing. No cache update either: whether this click counted is
 * the API's decision, so the number shown changes on the next fetch, not optimistically.
 */
export function useRecordGroupOpen(): (groupId: string) => void {
  const { mutate } = useMutation({ mutationFn: recordGroupOpen });
  return (groupId) => mutate(groupId);
}
