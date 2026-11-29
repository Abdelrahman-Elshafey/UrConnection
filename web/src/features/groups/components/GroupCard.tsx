import type { Group } from "@urconnections/shared";
import { FiEdit2, FiMapPin, FiTrash2 } from "react-icons/fi";
import type { MouseEvent } from "react";
import { Link, useNavigate } from "react-router";
import { PlatformBadge } from "../../../components/ui/PlatformBadge";
import { useT } from "../../../i18n/i18n";
import { formatLocation, isOwner } from "../../../lib/format";
import { revealOnScroll } from "../../../lib/motion";
import { useUser } from "../../auth/hooks/useUser";

interface GroupCardProps {
  group: Group;
  /** Called when the owner clicks delete. The page owns the confirmation dialog and the request. */
  onDelete?: (group: Group) => void;
}

const cardLink =
  "mx-auto rounded-full px-6 py-2 text-center text-sm font-bold text-black transition duration-200 hover:bg-black hover:text-white hover:shadow-lg dark:text-gray-400 dark:hover:bg-white dark:hover:text-black md:text-base";

/** One group in a grid. The owner also sees Delete (top right) and Edit (bottom right) (the API refuses everyone else anyway). */
export default function GroupCard({ group, onDelete }: GroupCardProps) {
  const { id, title, description, topic, platform, meeting_link, city, country } = group;
  const { data: user } = useUser();
  const { t } = useT();
  const location = formatLocation({ city, country });
  const owner = isOwner(user, group);
  const navigate = useNavigate();

  /**
   * The whole card is clickable: a click on its empty space opens the group's page, like
   * "View Details" (which stays the keyboard and screen-reader way in). Its own links and
   * buttons keep their action, and a click that ends a text selection is left alone.
   */
  const openDetails = (event: MouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("a, button")) return;
    if (window.getSelection()?.toString()) return;
    navigate(`/groups/${id}`);
  };

  return (
    // Hover, light mode: the glass fills with a very light grey (surface, #f5f5f7), just enough
    // to set the card apart, easing in over 300 ms together with the lift and the shadow.
    <article
      ref={revealOnScroll}
      onClick={openDetails}
      className="group relative flex min-w-70 max-w-70 cursor-pointer flex-col overflow-hidden rounded-4xl border border-black/5 bg-white/60 px-6 pb-3 pt-6 shadow-lg shadow-black/5 transition duration-300 ease-out hover:scale-105 hover:border-black/10 hover:bg-surface/90 hover:shadow-xl dark:border-white/10 dark:bg-white/5 dark:shadow-black/40 dark:hover:border-white/15 dark:hover:bg-white/8"
    >
      {/* One line, always: badges that don't fit truncate instead of wrapping, so every card's
          header has the same height (owner or not, short or long platform name). */}
      <div className="mb-8 flex items-center gap-2">
        <div className="flex min-w-0 flex-1 gap-2">
          <span className="shrink-0 rounded-full border border-black/5 bg-white/80 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-black dark:border-white/10 dark:bg-white/10 dark:text-white">
            {t(`topics.${topic}`)}
          </span>
          <PlatformBadge platform={platform} className="min-w-0" />
        </div>

        {owner && onDelete && (
          <button
            onClick={() => onDelete(group)}
            aria-label={t("groups.card.delete", { title })}
            className="-mr-1 shrink-0 p-1 text-gray-400 transition-colors hover:text-red-500 dark:hover:text-red-400"
          >
            <FiTrash2 aria-hidden className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="mb-2 flex-1 border-b border-black/10 pb-10 dark:border-white/10">
        <h3 className="mb-3 text-base font-black leading-tight tracking-tighter text-black dark:text-white md:text-lg">{title}</h3>
        <p className="line-clamp-2 text-xs font-medium leading-relaxed text-gray-500 dark:text-gray-400 md:text-sm">{description}</p>
      </div>

      <div className="grid grid-cols-1">
        <a href={meeting_link} target="_blank" rel="noreferrer" className={cardLink}>
          {t("groups.connect")}
        </a>
        <Link to={`/groups/${id}`} className={`mb-3 w-[70%] ${cardLink}`}>
          {t("groups.card.viewDetails")}
        </Link>
      </div>

      {(location || owner) && (
        <div className="flex items-center gap-2 border-t border-black/10 pb-0.5 pt-4 dark:border-white/10">
          {location && (
            <p className="flex min-w-0 items-center gap-2 text-xs font-bold uppercase text-gray-400 dark:text-gray-500">
              <FiMapPin aria-hidden className="h-3 w-3 shrink-0 text-red-500/50" />
              <span className="truncate">{location}</span>
            </p>
          )}

          {owner && (
            <Link to={`/groups/${id}/edit`} aria-label={t("groups.card.edit", { title })} className="-mr-1 ml-auto shrink-0 p-1 text-gray-400 transition-colors hover:text-accent">
              <FiEdit2 aria-hidden className="h-4 w-4" />
            </Link>
          )}
        </div>
      )}
    </article>
  );
}
