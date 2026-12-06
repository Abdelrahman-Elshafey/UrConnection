import { REPORT_NOTE_MAX, REPORT_REASONS, reportGroupSchema, type Group } from "@urconnections/shared";
import { useState } from "react";
import { FiFlag } from "react-icons/fi";
import { Link, useLocation } from "react-router";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { SelectField, TextAreaField } from "../../../components/ui/Field";
import { useToast } from "../../../components/ui/toast/useToast";
import { useErrorText } from "../../../i18n/errors";
import { useT } from "../../../i18n/i18n";
import { withNext } from "../../../lib/nextPath";
import { useUser } from "../../auth/hooks/useUser";
import { useReportGroup } from "../hooks/useReportGroup";

const quiet = "inline-flex items-center gap-2 text-sm font-semibold text-gray-500 transition-colors hover:text-red-500 dark:text-gray-400 dark:hover:text-red-400";

/**
 * "Report" under a group, for everyone but its owner. Deliberately quiet (grey text, not a
 * button): the page's one blue action stays "Connect now". Guests get a sign-in link instead,
 * because only verified accounts may report (three private windows could hide any group).
 */
export default function ReportGroupButton({ group }: { group: Group }) {
  const { data: user } = useUser();
  const { pathname } = useLocation();
  const { t } = useT();
  const { fieldError, errorMessage } = useErrorText();
  const toast = useToast();
  const { mutate: report, isPending } = useReportGroup();

  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<{ reason?: string; note?: string }>({});

  if (user?.id === group.user_id) return null;
  if (!user) {
    return (
      <Link to={withNext("/login", pathname)} className={quiet}>
        <FiFlag aria-hidden className="h-4 w-4" />
        {t("moderation.reportSignIn")}
      </Link>
    );
  }

  const close = () => {
    setOpen(false);
    setReason("");
    setNote("");
    setErrors({});
  };

  const send = () => {
    // The same schema the API checks with, so the messages are the shared, translated ones.
    const parsed = reportGroupSchema.safeParse({ reason, note });
    if (!parsed.success) {
      const issue = (field: string) => parsed.error.issues.find((i) => i.path[0] === field)?.message;
      setErrors({ reason: issue("reason"), note: issue("note") });
      return;
    }
    report(
      { id: group.id, ...parsed.data },
      {
        onSuccess: () => {
          toast(t("moderation.thanks"));
          close();
        },
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={quiet}>
        <FiFlag aria-hidden className="h-4 w-4" />
        {t("moderation.report")}
      </button>

      <ConfirmDialog open={open} title={t("moderation.dialogTitle")} confirmLabel={t("moderation.send")} busy={isPending} onConfirm={send} onCancel={close}>
        <div className="space-y-6 text-left">
          <p>{t("moderation.dialogIntro", { title: group.title })}</p>
          <SelectField label={t("moderation.reason")} value={reason} onChange={(e) => setReason(e.target.value)} error={fieldError(errors.reason)}>
            <option value="" disabled>
              {t("moderation.chooseReason")}
            </option>
            {REPORT_REASONS.map((key) => (
              <option key={key} value={key}>
                {t(`moderation.reasons.${key}`)}
              </option>
            ))}
          </SelectField>
          <TextAreaField
            label={t("fields.optional", { label: t("moderation.note") })}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={REPORT_NOTE_MAX}
            placeholder={t("moderation.notePlaceholder")}
            error={fieldError(errors.note)}
            // "!": the field's own min-h-60 is too tall for a dialog (cx joins classes, it doesn't replace them).
            className="min-h-28!"
          />
        </div>
      </ConfirmDialog>
    </>
  );
}
