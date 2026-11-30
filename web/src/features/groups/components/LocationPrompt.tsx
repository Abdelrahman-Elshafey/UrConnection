import { FiMapPin } from "react-icons/fi";
import { Button } from "../../../components/ui/Button";
import { glassPanel } from "../../../components/ui/glass";
import { useT } from "../../../i18n/i18n";

/**
 * "Show groups near you?": a square frosted card floating at the top right, just under the
 * navbar, instead of a band inside the page. It doesn't push the content down, and it only
 * appears when the answer is needed (useGroupFilters' askLocation).
 * Square (aspect-square) and centred: pin and question at the top middle, the two answers
 * stacked at the bottom, big enough to notice without covering the page.
 *
 * Motion: .animate-float-in (index.css) waits a moment, so the page settles first, then
 * fades the card in while it drifts down a few pixels. Slow and soft: it shouldn't jump out.
 */
export default function LocationPrompt({ onAnswer }: { onAnswer: (yes: boolean) => void }) {
  const { t } = useT();
  return (
    <section
      aria-labelledby="location-prompt-title"
      className={`animate-float-in fixed right-4 top-[calc(var(--nav-height)+0.75rem)] z-40 flex aspect-square w-64 flex-col items-center justify-between rounded-4xl p-6 text-center backdrop-blur-xl sm:right-6 ${glassPanel}`}
    >
      <div className="flex flex-col items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent/10 dark:bg-accent/20">
          <FiMapPin aria-hidden className="h-6 w-6 text-accent" />
        </span>
        <p id="location-prompt-title" className="text-lg font-semibold leading-snug tracking-tight text-ink dark:text-ink-dark">
          {t("groups.list.locationTitle")}
        </p>
      </div>
      <div className="flex w-full flex-col gap-2">
        <Button size="xs" block onClick={() => onAnswer(true)}>
          {t("groups.list.locationAccept")}
        </Button>
        <Button size="xs" variant="outline" block onClick={() => onAnswer(false)}>
          {t("groups.list.locationDecline")}
        </Button>
      </div>
    </section>
  );
}
