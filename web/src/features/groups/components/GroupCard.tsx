import type { Group } from "@urconnections/shared";
import { FiEdit2, FiMapPin, FiTrash2, FiUsers } from "react-icons/fi";
import type { MouseEvent } from "react";
import { Link, useNavigate } from "react-router";
import { PlatformBadge } from "../../../components/ui/PlatformBadge";
import { useT } from "../../../i18n/i18n";
import { formatLocation, isOwner } from "../../../lib/format";
import { getPlatform } from "../../../lib/platforms";
import { revealOnScroll } from "../../../lib/motion";
import { useUser } from "../../auth/hooks/useUser";
import { useRecordGroupOpen } from "../hooks/useRecordGroupOpen";
import { isOpenCountShown } from "../utils/groupOpens";

interface GroupCardProps {
  group: Group;
  /** Called when the owner clicks delete. The page owns the confirmation dialog and the request. */
  onDelete?: (group: Group) => void;
}

/** One group in a grid. The owner also sees Delete (top right) and Edit (bottom right) (the API refuses everyone else anyway). */
export default function GroupCard({ group, onDelete }: GroupCardProps) {
  const { id, title, description, topic, platform, meeting_link, city, country, open_count } = group;
  const { data: user } = useUser();
  const { t, tn } = useT();
  const recordOpen = useRecordGroupOpen();
  const showOpens = isOpenCountShown(open_count);
  const location = formatLocation({ city, country });
  const owner = isOwner(user, group);
  const navigate = useNavigate();
  const PlatformIcon = getPlatform(platform).icon;

  /**
   * The whole card is clickable: a click on its empty space opens the group's page. For the
   * keyboard and screen readers the way in is the title, a real link. Its own links and
   * buttons keep their action, and a click that ends a text selection is left alone.
   */
  const openDetails = (event: MouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("a, button")) return;
    if (window.getSelection()?.toString()) return;
    navigate(`/groups/${id}`);
  };

  return (
    // Hover, light mode: the glass fills with a very light grey (surface, #f5f5f7), just enough
    // to set the card apart, easing in over 300 ms with a 4 px lift and a deeper shadow. A lift,
    // not a scale: scaling blurs the text while it animates and pushes into the next card.
    <article
      ref={revealOnScroll}
      onClick={openDetails}
      className="group relative flex w-full max-w-md cursor-pointer flex-col overflow-hidden rounded-4xl border border-black/5 bg-white/60 px-6 pb-3 pt-6 shadow-lg shadow-black/5 transition duration-300 ease-out hover:-translate-y-1 hover:border-black/10 hover:bg-surface/90 hover:shadow-xl dark:border-white/10 dark:bg-white/5 dark:shadow-black/40 dark:hover:border-white/15 dark:hover:bg-white/8 sm:w-70"
    >
      {/* Phones: the card takes the column's width (max-w-md); from sm up a fixed 280 px, so
          every card in the grid is the same size. */}
      {/* One line, always: badges that don't fit truncate instead of wrapping, so every card's
          header has the same height (owner or not, short or long platform name). */}
      <div className="mb-8 flex items-center gap-2">
        <div className="flex min-w-0 flex-1 gap-2">
          <span className="shrink-0 rounded-full border border-black/5 bg-white/80 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-ink dark:border-white/10 dark:bg-white/10 dark:text-ink-dark">
            {t(`topics.${topic}`)}
          </span>
          <PlatformBadge platform={platform} className="min-w-0" />
          {/* Only on the owner's own cards: nobody else receives a hidden group. */}
          {group.hidden && (
            <span className="shrink-0 rounded-full bg-red-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-red-600 dark:text-red-400">
              {t("moderation.hiddenBadge")}
            </span>
          )}
        </div>

        {owner && onDelete && (
          <button
            onClick={() => onDelete(group)}
            aria-label={t("groups.card.delete", { title })}
            className="-my-3.5 -mr-3.5 shrink-0 p-3.5 text-gray-500 dark:text-gray-400 transition-colors hover:text-red-500 dark:hover:text-red-400"
          >
            <FiTrash2 aria-hidden className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="mb-6 flex-1">
        <h3 className="mb-3 text-base font-black leading-tight tracking-tighter text-ink dark:text-ink-dark md:text-lg">
          <Link to={`/groups/${id}`} className="transition-colors hover:text-accent">
            {title}
          </Link>
        </h3>
        <p className="line-clamp-2 text-xs font-medium leading-relaxed text-gray-500 dark:text-gray-400 md:text-sm">{description}</p>
      </div>

      {/* The card's one action, so it is the one blue thing on it (the details open from the
          title or anywhere on the card). The platform icon says where the link goes. */}
      <a
        href={meeting_link}
        target="_blank"
        rel="noreferrer"
        onClick={() => recordOpen(id)}
        className="mb-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-accent/20 transition hover:brightness-110 active:scale-95"
      >
        <PlatformIcon aria-hidden className="shrink-0 text-base" />
        {t("groups.connect")}
        {/* Twenty "Connect now" links sound the same in a screen reader's list of links. */}
        <span className="sr-only">: {title}</span>
      </a>

      {(location || owner || showOpens) && (
        <div className="flex items-center gap-2 border-t border-black/10 pb-0.5 pt-4 dark:border-white/10">
          {location && (
            <p className="flex min-w-0 items-center gap-2 text-xs font-medium text-gray-500 dark:text-gray-400">
              <FiMapPin aria-hidden className="h-3 w-3 shrink-0 text-red-500/50" />
              <span className="truncate">{location}</span>
            </p>
          )}

          {/* Social proof, kept honest: people who opened the link here, not the chat's members. */}
          {showOpens && (
            <p title={tn("groups.card.openedFull", open_count)} className="ml-auto flex shrink-0 items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">
              <FiUsers aria-hidden className="h-3 w-3 shrink-0" />
              <span aria-hidden>{tn("groups.card.opened", open_count)}</span>
              <span className="sr-only">{tn("groups.card.openedFull", open_count)}</span>
            </p>
          )}

          {owner && (
            <Link to={`/groups/${id}/edit`} aria-label={t("groups.card.edit", { title })} className={`-my-3.5 -mr-3.5 ${showOpens ? "" : "ml-auto "}shrink-0 p-3.5 text-gray-500 dark:text-gray-400 transition-colors hover:text-accent`}>
              <FiEdit2 aria-hidden className="h-4 w-4" />
            </Link>
          )}
        </div>
      )}
    </article>
  );
}
