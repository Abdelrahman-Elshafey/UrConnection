import { COUNTRY_LIST, TOPICS } from "@urconnections/shared";
import { useRef, type ComponentProps } from "react";
import { FiArrowRight } from "react-icons/fi";
import { cx } from "../../../components/ui/cx";
import { glass } from "../../../components/ui/glass";
import { PageHero } from "../../../components/ui/PageHero";
import { useT } from "../../../i18n/i18n";
import { cityOptions, useCities } from "../../../lib/cities";
import { PLATFORMS } from "../../../lib/platforms";
import type { FilterKey, HomeFilters } from "../hooks/useGroupFilters";

// "All" is a filter-only option, not a real topic.
const TOPIC_PILLS = ["All", ...TOPICS] as const;

interface FilterBarProps {
  /** The current values (from the URL, see useGroupFilters). */
  filters: HomeFilters;
  /** One callback for every filter. */
  onChange: (key: FilterKey, value: string) => void;
  /** The search text was submitted (the page also scrolls to the results). */
  onSearch: (query: string) => void;
}

/**
 * A compact select for the filter bar. Each one needs an aria-label: there's no visible label
 * (audit A2). All three have the same width (two per row on a phone, then in one row), so
 * the row looks even whatever "Global" / "All Cities" / "All Platforms" says.
 */
function FilterSelect({ className, ...props }: ComponentProps<"select"> & { "aria-label": string }) {
  return (
    <select
      {...props}
      className={cx(
        "w-40 rounded-3xl px-3 py-3 text-center text-sm font-bold text-ink transition focus:border-accent disabled:opacity-50 dark:text-ink-dark sm:w-52 md:text-base",
        glass,
        className,
      )}
    />
  );
}

/** The home page's search box and filters. */
export default function FilterBar({ filters, onChange, onSearch }: FilterBarProps) {
  // Uncontrolled: the input keeps its own draft text; `key` below resets it whenever the
  // committed query in the URL changes (e.g. "Clear all").
  const searchRef = useRef<HTMLInputElement>(null);
  // Downloaded once a country is chosen (lib/cities.ts); until then only the current city.
  const cities = cityOptions(useCities(filters.country), filters.city);
  const { t } = useT();

  return (
    <>
      {/* No background of its own: the page glow shows through. Compact (py-10/16, mb-10, the
          smaller PageHero), so the first row of groups shows on a laptop's first screen. */}
      <section className="relative w-full overflow-hidden py-10 md:py-16">
        <div className="relative z-10 mx-auto flex max-w-6xl flex-col items-center px-4">
          <PageHero
            lead={t("groups.filters.heroLead")}
            accent={t("groups.filters.heroAccent")}
            align="center"
            intro={t("groups.filters.heroIntro")}
            className="mb-10"
          />

          {/* A <search> landmark + a real form: Enter submits, and screen readers can jump here. */}
          <search className="w-full max-w-2xl">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSearch(searchRef.current?.value ?? "");
              }}
              // items-stretch + overflow-hidden: the button is exactly as tall as the bar and its
              // round end is the bar's round end.
              className="flex w-full items-stretch overflow-hidden rounded-full border border-black/5 bg-white pl-6 shadow-lg shadow-black/5 transition focus-within:ring-4 focus-within:ring-accent/25 dark:border-white/10 dark:bg-raised-dark"
            >
              <input
                key={filters.query}
                ref={searchRef}
                type="search"
                aria-label={t("groups.filters.searchLabel")}
                placeholder={t("groups.filters.searchPlaceholder")}
                defaultValue={filters.query}
                className="w-full min-w-0 flex-1 bg-transparent py-4 text-lg font-medium text-ink outline-none placeholder:font-normal placeholder:text-gray-500 focus:placeholder:text-transparent dark:text-ink-dark md:text-xl"
              />
              {/* The hero's main action, so the blue one, full height of the bar. Lit from above
                  like Apple's buttons: a gentle top-to-bottom gradient and a 1px highlight on the
                  top edge. Hover: a streak of light sweeps across once (the sheen), and the arrow
                  chip turns white and steps forward, inviting the click. */}
              <button
                type="submit"
                aria-label={t("groups.filters.search")}
                className="group/search relative flex shrink-0 items-center gap-3 overflow-hidden rounded-full bg-linear-to-b from-[#2b8bf2] to-accent py-2 pl-2 pr-2 sm:pl-6 font-semibold tracking-tight text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.3)] transition-[scale] duration-200 ease-out active:scale-[0.97]"
              >
                {/* The sheen: a soft, slanted band of light parked left of the button. On hover it
                    slides across in 0.7 s; on leave it jumps back unseen (transition-none outside
                    hover), so it only ever sweeps one way. */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -translate-x-full -skew-x-12 bg-linear-to-r from-transparent via-white/50 to-transparent transition-none group-hover/search:translate-x-[250%] group-hover/search:transition-transform group-hover/search:duration-700 group-hover/search:ease-out motion-reduce:hidden"
                />
                <span className="relative hidden sm:inline">{t("groups.filters.search")}</span>
                <span
                  aria-hidden
                  className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/20 transition duration-300 ease-out group-hover/search:translate-x-0.5 group-hover/search:bg-white group-hover/search:text-accent"
                >
                  <FiArrowRight className="h-5 w-5" />
                </span>
              </button>
            </form>
          </search>
        </div>
      </section>

      {/* Filter bar under the hero. Not sticky: it scrolls away with the page, so the cards
          get the whole screen; the navbar alone stays on top. */}
      <div className="border-b border-black/5 px-6 py-4 dark:border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-3">
          <FilterSelect aria-label={t("fields.country")} value={filters.country} onChange={(e) => onChange("country", e.target.value)}>
            <option value="">{t("groups.filters.global")}</option>
            {COUNTRY_LIST.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect aria-label={t("fields.city")} value={filters.city} disabled={!filters.country} onChange={(e) => onChange("city", e.target.value)}>
            <option value="">{t("groups.filters.allCities")}</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect aria-label={t("groups.filters.platform")} value={filters.platform} onChange={(e) => onChange("platform", e.target.value)}>
            <option value="">{t("groups.filters.allPlatforms")}</option>
            {PLATFORMS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </FilterSelect>
        </div>

        {/* Phones: one row you swipe sideways (it used to wrap into three rows); from md up the
            topics fit and wrap centered. -mx-6 px-6: the row scrolls edge to edge. */}
        <div
          role="group"
          aria-label={t("groups.filters.topic")}
          className="hide-scrollbar -mx-6 mt-4 flex items-center gap-2 overflow-x-auto px-6 md:mx-0 md:flex-wrap md:justify-center md:px-0"
        >
          {TOPIC_PILLS.map((topic) => {
            const selected = filters.topic === topic;
            return (
              <button
                key={topic}
                onClick={() => onChange("topic", topic)}
                // Toggle buttons announce whether they're on (audit A4).
                aria-pressed={selected}
                className={cx(
                  "shrink-0 rounded-full border border-transparent px-5 py-2 text-sm font-bold transition md:text-base lg:text-lg",
                  selected ? "bg-black text-white shadow-lg dark:bg-white dark:text-ink" : "text-gray-500 hover:text-ink dark:text-gray-400 dark:hover:text-ink-dark",
                )}
              >
                {t(`topics.${topic}`)}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
