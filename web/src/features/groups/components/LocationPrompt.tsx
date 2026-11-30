import { FiMapPin } from "react-icons/fi";
import { Button } from "../../../components/ui/Button";
import { glassPanel } from "../../../components/ui/glass";
import { useT } from "../../../i18n/i18n";

/**
 * "Show groups near you?": a small frosted card floating at the top right, just under the
 * navbar, instead of a band inside the page. It doesn't push the content down, and it only
 * appears when the answer is needed (useGroupFilters' askLocation).
 *
 * Motion: .animate-float-in (index.css) waits a moment, so the page settles first, then
 * fades the card in while it drifts down a few pixels. Slow and soft: it shouldn't jump out.
 *
 * The small line under the question says where the location comes from: detection sends the
 * visitor's IP address to ipapi.co, and people should know that before they agree.
 */
export default function LocationPrompt({ onAnswer }: { onAnswer: (yes: boolean) => void }) {
  const { t } = useT();
  return (
    <section
      aria-labelledby="location-prompt-title"
      className={`animate-float-in fixed right-4 top-[calc(var(--nav-height)+0.75rem)] z-40 w-80 max-w-[calc(100vw-2rem)] rounded-3xl p-4 backdrop-blur-xl sm:right-6 ${glassPanel}`}
    >
      <p id="location-prompt-title" className="flex items-center gap-2 text-sm font-semibold text-ink dark:text-ink-dark">
        <FiMapPin aria-hidden className="h-4 w-4 shrink-0 text-accent" />
        {t("groups.list.locationTitle")}
      </p>
      <p className="mt-1 pl-6 text-xs text-gray-500 dark:text-gray-400">{t("groups.list.locationHint")}</p>
      <div className="mt-3 flex gap-2">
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
