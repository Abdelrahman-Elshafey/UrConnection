import { FiMapPin } from "react-icons/fi";
import { Button } from "../../../components/ui/Button";
import { glassPanel } from "../../../components/ui/glass";
import { useT } from "../../../i18n/i18n";

/**
 * "Show groups near you?": a small frosted card floating at the top right, just under the
 * navbar, instead of a band inside the page. On phones it is a slim bar at the bottom of the
 * screen instead, where it doesn't cover the page header. It doesn't push the content down,
 * and it stays until the visitor answers (useGroupFilters' askLocation).
 *
 * Motion: .animate-float-in (index.css) waits a moment, so the page settles first, then
 * fades the card in while it drifts down a few pixels. Slow and soft: it shouldn't jump out.
 */
export default function LocationPrompt({ onAnswer }: { onAnswer: (yes: boolean) => void }) {
  const { t } = useT();
  return (
    <section
      aria-labelledby="location-prompt-title"
      className={`animate-float-in fixed inset-x-4 bottom-4 z-40 rounded-3xl p-3 backdrop-blur-xl sm:inset-x-auto sm:bottom-auto sm:right-6 sm:top-[calc(var(--nav-height)+0.75rem)] sm:w-80 sm:p-4 ${glassPanel}`}
    >
      <p id="location-prompt-title" className="flex items-center justify-center gap-2 text-sm font-semibold text-ink dark:text-ink-dark">
        <FiMapPin aria-hidden className="h-4 w-4 shrink-0 text-accent" />
        {t("groups.list.locationTitle")}
      </p>
      <div className="mt-2 flex gap-2 sm:mt-3">
        <Button size="xs" className="flex-1 whitespace-nowrap" onClick={() => onAnswer(true)}>
          {t("groups.list.locationAccept")}
        </Button>
        <Button size="xs" variant="outline" className="flex-1 whitespace-nowrap" onClick={() => onAnswer(false)}>
          {t("groups.list.locationDecline")}
        </Button>
      </div>
    </section>
  );
}
