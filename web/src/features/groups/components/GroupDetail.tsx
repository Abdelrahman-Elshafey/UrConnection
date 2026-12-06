import { useState } from "react";
import { FiArrowRight } from "react-icons/fi";
import { useNavigate, useParams } from "react-router";
import { BackLink } from "../../../components/ui/BackLink";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { NotFound } from "../../../components/ui/NotFound";
import { Notice } from "../../../components/ui/Notice";
import { PlatformBadge } from "../../../components/ui/PlatformBadge";
import { PageSpinner } from "../../../components/ui/Spinner";
import { useT } from "../../../i18n/i18n";
import { isNotFound } from "../../../lib/apiClient";
import { formatLocation, isOwner } from "../../../lib/format";
import { pageTitle } from "../../../lib/pageTitle";
import { getPlatform } from "../../../lib/platforms";
import { useUser } from "../../auth/hooks/useUser";
import ReportGroupButton from "../../moderation/components/ReportGroupButton";
import { useGroup } from "../hooks/useGroup";
import { useRecordGroupOpen } from "../hooks/useRecordGroupOpen";
import { isOpenCountShown } from "../utils/groupOpens";
import DeleteGroupDialog from "./DeleteGroupDialog";

/** /groups/:groupId: everything about one group, and the link to join it. */
export default function GroupDetail() {
  const { groupId } = useParams();
  const navigate = useNavigate();
  // Hooks must run on every render, so they all come before the early returns below.
  const { data: group, isLoading, error } = useGroup(groupId);
  const { data: user } = useUser();
  const recordOpen = useRecordGroupOpen();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const { t, tn } = useT();

  if (isLoading) return <PageSpinner label={t("groups.detail.loading")} />;
  // Any other error (server down, 500) isn't "not found": the route's error page offers a reload.
  if (error && !isNotFound(error)) throw error;
  if (!group) return <NotFound />;

  const { id, title, topic, description, meeting_link, platform, city, country, open_count } = group;

  return (
    <div className="w-full">
      <title>{pageTitle(title)}</title>

      <section className="relative w-full overflow-hidden border-b border-black/5 bg-white/50 px-6 py-10 dark:border-white/10 dark:bg-white/5">
        <div className="relative z-10 mx-auto max-w-7xl">
          <BackLink to="/" className="mb-8">
            {t("groups.detail.back")}
          </BackLink>
          <div className="mb-6 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-black px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-white dark:bg-white dark:text-ink">
              {t(`topics.${topic}`)}
            </span>
            <PlatformBadge platform={platform} size="md" />
          </div>
          <h1 className="max-w-5xl text-4xl font-black leading-[0.85] tracking-[-0.05em] text-ink dark:text-ink-dark md:text-5xl lg:text-[5rem]">{title}</h1>
        </div>
        {/* Abstract glow */}
        <div className="pointer-events-none absolute -bottom-44 -right-44 h-[600px] w-[600px] rounded-full bg-accent opacity-10 blur-[150px] dark:opacity-5" />
      </section>

      {/* Only the owner and admins ever get a hidden group from the API. */}
      {group.hidden && (
        <div className="px-6 pt-10">
          <Notice tone="error" className="mx-auto max-w-7xl">
            {t("moderation.hiddenNotice")}
          </Notice>
        </div>
      )}

      <section className="w-full px-6 py-10 lg:py-16">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-44">
          <div className="space-y-10">
            <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400">{t("groups.detail.description")}</h2>
            <p className="whitespace-pre-wrap wrap-break-word text-2xl font-medium leading-relaxed tracking-tight text-ink dark:text-ink-dark md:text-3xl">
              {description}
            </p>
          </div>

          <div className="flex flex-col justify-between py-2 lg:border-l lg:border-black/5 lg:pl-20 dark:lg:border-white/10">
            <dl className="space-y-6">
              <div className="flex flex-col gap-1">
                <dt className="text-sm font-semibold text-gray-500 dark:text-gray-400">{t("groups.detail.location")}</dt>
                <dd className="text-xl font-bold text-ink dark:text-ink-dark">{formatLocation({ city, country }) || t("groups.detail.global")}</dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-sm font-semibold text-gray-500 dark:text-gray-400">{t("groups.detail.platform")}</dt>
                <dd className="text-xl font-bold text-ink dark:text-ink-dark">{getPlatform(platform).label}</dd>
              </div>
              {/* People who opened the link here: not the chat's members, which we can't know.
                  Hidden below 3, like on the card. */}
              {isOpenCountShown(open_count) && (
                <div className="flex flex-col gap-1">
                  <dt className="text-sm font-semibold text-gray-500 dark:text-gray-400">{t("groups.detail.opens")}</dt>
                  <dd className="text-xl font-bold text-ink dark:text-ink-dark">{tn("groups.detail.opensPeople", open_count)}</dd>
                </div>
              )}
            </dl>

            <div className="mt-10 lg:mt-16">
              <a
                href={meeting_link}
                target="_blank"
                rel="noreferrer"
                onClick={() => recordOpen(id)}
                className="group inline-flex items-center gap-6 rounded-full bg-accent px-12 py-6 text-lg font-bold text-white shadow-2xl shadow-accent/30 transition hover:brightness-110"
              >
                {t("groups.connect")}
                <FiArrowRight aria-hidden className="h-6 w-6 transition-transform group-hover:translate-x-2" />
              </a>
            </div>

            {!group.hidden && (
              <div className="mt-6">
                <ReportGroupButton group={group} />
              </div>
            )}

            {isOwner(user, group) && (
              <div className="mt-10 flex flex-wrap gap-4 border-t border-black/5 pt-6 dark:border-white/10">
                <ButtonLink to={`/groups/${id}/edit`} variant="outline">
                  {t("groups.detail.edit")}
                </ButtonLink>
                <Button variant="danger" onClick={() => setConfirmingDelete(true)}>
                  {t("groups.detail.delete")}
                </Button>
              </div>
            )}
          </div>
        </div>
      </section>

      <DeleteGroupDialog group={confirmingDelete ? group : null} onClose={() => setConfirmingDelete(false)} onDeleted={() => navigate("/profile")} />
    </div>
  );
}
