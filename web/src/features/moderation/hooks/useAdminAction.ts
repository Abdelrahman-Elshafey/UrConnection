import { useMutation, useQueryClient } from "@tanstack/react-query";
import { groupKeys } from "../../groups/api/queryKeys";
import { adminDeleteGroup, hideGroup, restoreGroup } from "../api/moderationApi";
import { adminKeys } from "../api/queryKeys";

export type AdminAction = "hide" | "restore" | "delete";

const ACTIONS: Record<AdminAction, (id: string) => Promise<void>> = {
  hide: hideGroup,
  restore: restoreGroup,
  delete: adminDeleteGroup,
};

/** Hide / restore / delete a group as an admin. Afterwards the review list and every group list refresh. */
export function useAdminAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ action, id }: { action: AdminAction; id: string }) => ACTIONS[action](id),
    onSuccess: (_data, { action, id }) => {
      if (action === "delete") queryClient.removeQueries({ queryKey: groupKeys.detail(id) });
      void queryClient.invalidateQueries({ queryKey: adminKeys.all });
      void queryClient.invalidateQueries({ queryKey: groupKeys.all });
    },
  });
}
