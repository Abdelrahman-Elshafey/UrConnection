import type { Group } from "@urconnections/shared";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "../../../components/ui/Button";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { cx } from "../../../components/ui/cx";
import { glassPanel } from "../../../components/ui/glass";
import { Notice } from "../../../components/ui/Notice";
import { PageHero } from "../../../components/ui/PageHero";
import { PlatformBadge } from "../../../components/ui/PlatformBadge";
import { PageSpinner } from "../../../components/ui/Spinner";
import { useToast } from "../../../components/ui/toast/useToast";
import { useErrorText } from "../../../i18n/errors";
import { useT } from "../../../i18n/i18n";
import { pageTitle } from "../../../lib/pageTitle";
import { useAdminAction, type AdminAction } from "../hooks/useAdminAction";
import { useReviewQueue } from "../hooks/useReviewQueue";

/**
 * /admin (admins only: the route loader sends everyone else home, and the API answers them
 * 404 anyway). Every group that was reported or is hidden, most reported first. A hidden group
 * stays on this page until it's restored or deleted, so nothing hidden is ever forgotten.
 */
export default function AdminPage() {
  const { data, isLoading, error } = useReviewQueue();
  const { mutate: act, isPending, variables } = useAdminAction();
  const [toDelete, setToDelete] = useState<Group | null>(null);
  const toast = useToast();
  const { t, tn, locale } = useT();
  const { errorMessage } = useErrorText();

  const run = (action: AdminAction, group: Group, onDone?: () => void) =>
    act(
      { action, id: group.id },
      {
        onSuccess: () => {
          toast(t(`admin.done.${action}`, { title: group.title }));
          onDone?.();
        },
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );
  const busy = (action: AdminAction, group: Group) => isPending && variables?.action === action && variables.id === group.id;
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  if (isLoading) return <PageSpinner label={t("admin.loading")} />;

  return (
    <div className="min-h-screen px-6 py-10">
      <title>{pageTitle(t("admin.tabTitle"))}</title>
      <div className="mx-auto max-w-5xl">
        <PageHero lead={t("admin.heroLead")} accent={t("admin.heroAccent")} intro={t("admin.intro")} className="mb-10" />

        {error ? (
          <Notice tone="error">{errorMessage(error)}</Notice>
        ) : !data || data.items.length === 0 ? (
          <div className={cx("rounded-[40px] p-10 text-center md:p-16", glassPanel)}>
            <p className="text-2xl font-bold text-gray-500 dark:text-gray-400">{t("admin.empty")}</p>
          </div>
        ) : (
          <ul className="space-y-6">
            {data.items.map(({ group, reports }) => (
              <li key={group.id} className={cx("rounded-4xl p-6 md:p-10", glassPanel)}>
                <div className="mb-4 flex flex-wrap items-center gap-2">
                  <span
                    className={cx(
                      "rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-widest",
                      group.hidden ? "bg-red-500/10 text-red-600 dark:text-red-400" : "bg-black/5 text-gray-500 dark:bg-white/10 dark:text-gray-400",
                    )}
                  >
                    {group.hidden ? t("admin.hidden") : t("admin.visible")}
                  </span>
                  <PlatformBadge platform={group.platform} />
                  <span className="text-sm font-semibold text-gray-500 dark:text-gray-400">
                    {reports.length > 0 ? tn("admin.reports", reports.length) : t("admin.noReports")}
                  </span>
                </div>

                <h2 className="mb-2 text-2xl font-black tracking-tight text-ink dark:text-ink-dark">
                  <Link to={`/groups/${group.id}`} className="hover:text-accent">
                    {group.title}
                  </Link>
                </h2>
                <p className="mb-2 text-sm text-gray-500 dark:text-gray-400">{group.description}</p>
                {/* The link itself, as text: check where it really goes without opening it. */}
                <p className="mb-6 break-all font-mono text-xs text-gray-500 dark:text-gray-400">{group.meeting_link}</p>

                {reports.length > 0 && (
                  <ul className="mb-6 space-y-3 border-t border-black/5 pt-4 dark:border-white/10">
                    {reports.map((report) => (
                      <li key={report.id} className="text-sm">
                        <span className="font-bold text-ink dark:text-ink-dark">{t(`moderation.reasons.${report.reason}`)}</span>
                        <span className="text-gray-500 dark:text-gray-400">
                          {" · "}
                          {t("admin.reportedBy", { name: report.reporter.display_name || report.reporter.email })} · {date(report.created_at)}
                        </span>
                        {report.note && <p className="mt-1 whitespace-pre-wrap wrap-break-word text-gray-500 dark:text-gray-400">“{report.note}”</p>}
                      </li>
                    ))}
                  </ul>
                )}

                {/* Restore is the "this is fine" answer; Hide keeps it away from everyone; Delete is final (asks first). */}
                <div className="flex flex-wrap gap-3">
                  {(group.hidden || reports.length > 0) && (
                    <Button variant="outline" size="sm" loading={busy("restore", group)} onClick={() => run("restore", group)}>
                      {group.hidden ? t("admin.restore") : t("admin.dismiss")}
                    </Button>
                  )}
                  {(!group.hidden || reports.length > 0) && (
                    <Button variant="dark" size="sm" loading={busy("hide", group)} onClick={() => run("hide", group)}>
                      {group.hidden ? t("admin.keepHidden") : t("admin.hide")}
                    </Button>
                  )}
                  <Button variant="danger" size="sm" onClick={() => setToDelete(group)}>
                    {t("admin.delete")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={toDelete !== null}
        title={t("admin.deleteTitle")}
        confirmLabel={t("admin.delete")}
        busy={toDelete !== null && busy("delete", toDelete)}
        onConfirm={() => toDelete && run("delete", toDelete, () => setToDelete(null))}
        onCancel={() => setToDelete(null)}
      >
        <strong className="text-ink dark:text-ink-dark">{toDelete?.title}</strong> {t("admin.deleteBody")}
      </ConfirmDialog>
    </div>
  );
}
