import { deleteAccountSchema, type User } from "@urconnections/shared";
import { useState, type ChangeEvent } from "react";
import { Link } from "react-router";
import { Button } from "../../../components/ui/Button";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { PasswordField, TextField } from "../../../components/ui/Field";
import { useToast } from "../../../components/ui/toast/useToast";
import { useErrorText } from "../../../i18n/errors";
import { useT } from "../../../i18n/i18n";
import { ApiError } from "../../../lib/apiClient";
import { useDeleteAccount } from "../hooks/useDeleteAccount";

/**
 * "Delete account" on the profile page. The button only opens a dialog; the account goes
 * only after the password is entered again (or, for a Google-only account, the email
 * address), so a borrowed or stolen signed-in browser can't delete it with one click.
 */
export default function DeleteAccount({ user, groupCount }: { user: User; groupCount: number }) {
  const { t, tn } = useT();
  const { errorMessage } = useErrorText();
  const toast = useToast();
  const { mutate: remove, isPending } = useDeleteAccount();
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string>();

  const close = () => {
    setOpen(false);
    setConfirmation("");
    setError(undefined);
  };

  const submit = () => {
    if (isPending) return;
    const parsed = deleteAccountSchema.safeParse({ confirmation });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    remove(parsed.data, {
      onError: (err) => {
        // A wrong password belongs under the field; anything else (offline, too many tries) in a toast.
        if (err instanceof ApiError && (err.code === "wrong_password" || err.code === "wrong_email")) setError(errorMessage(err));
        else toast(errorMessage(err), "error");
      },
    });
  };

  const field = {
    value: confirmation,
    onChange: (e: ChangeEvent<HTMLInputElement>) => setConfirmation(e.target.value),
    error,
    autoFocus: true,
  };

  return (
    <>
      <div className="space-y-6">
        <p className="text-gray-500 dark:text-gray-400">
          {t("profile.delete.body")} {groupCount > 0 && tn("profile.delete.groups", groupCount)}{" "}
          <Link to="/privacy" className="font-semibold text-accent hover:underline">
            {t("profile.delete.privacy")}
          </Link>
        </p>
        <Button variant="danger" onClick={() => setOpen(true)}>
          {t("profile.delete.button")}
        </Button>
      </div>

      <ConfirmDialog
        open={open}
        title={t("profile.delete.dialogTitle")}
        confirmLabel={t("profile.delete.confirm")}
        busy={isPending}
        onConfirm={submit}
        onCancel={close}
      >
        {/* A form, so Enter in the field confirms too. */}
        <form
          className="space-y-6 text-left"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <p>{user.has_password ? t("profile.delete.dialogIntroPassword") : t("profile.delete.dialogIntroEmail", { email: user.email })}</p>
          {user.has_password ? (
            <PasswordField label={t("fields.password")} autoComplete="current-password" {...field} />
          ) : (
            <TextField label={t("fields.email")} type="email" autoComplete="off" {...field} />
          )}
        </form>
      </ConfirmDialog>
    </>
  );
}
