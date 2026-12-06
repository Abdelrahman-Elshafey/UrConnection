import { useQuery } from "@tanstack/react-query";
import { getReviewQueue } from "../api/moderationApi";
import { adminKeys } from "../api/queryKeys";

/** The admin's review list. Always fresh when the page opens (reports arrive any time). */
export function useReviewQueue() {
  return useQuery({ queryKey: adminKeys.queue(), queryFn: getReviewQueue, staleTime: 0 });
}
