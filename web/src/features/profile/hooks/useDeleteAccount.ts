import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { useToast } from "../../../components/ui/toast/useToast";
import { useT } from "../../../i18n/i18n";
import { switchUser } from "../../auth/hooks/useUser";
import { deleteAccount } from "../api/accountApi";

/**
 * Deletes the account, then behaves like signing out: nobody is signed in any more, the
 * deleted user's cached data goes (switchUser), and the browser goes home.
 * The "deleted" toast is shown here, not by the caller: the profile page unmounts on the way
 * home, and React Query skips the callbacks of a component that's gone.
 * Errors (wrong password, …) are shown by the caller, inside the dialog.
 */
export function useDeleteAccount() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const { t } = useT();
  return useMutation({
    mutationFn: deleteAccount,
    onSuccess: () => {
      switchUser(queryClient, null);
      toast(t("profile.delete.done"));
      navigate("/");
    },
  });
}
