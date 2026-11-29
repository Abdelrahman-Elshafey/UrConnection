import { COUNTRY_LIST, TOPICS } from "@urconnections/shared";
import { useRef, type ComponentProps } from "react";
import { FiSearch } from "react-icons/fi";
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
 * the row looks even whatever "All countries" / "All cities" / "All platforms" says.
 * No arrow (appearance-none): a clean glass pill. In Chrome/Edge 135+ the list that opens is
 * our own glass panel too (.glass-select in index.css); other browsers show their native list.
 */
function FilterSelect({ className, ...props }: ComponentProps<"select"> & { "aria-label": string }) {
  return (
    <select
      {...props}
      className={cx(
        // Eased like the topic pills: the glass turns more solid on hover over 300 ms.
        "glass-select w-40 appearance-none rounded-3xl px-3 py-3 text-center text-sm font-bold text-ink transition duration-300 ease-out hover:bg-white/90 focus:border-accent disabled:opacity-50 disabled:hover:bg-white/60 dark:text-ink-dark dark:hover:bg-white/10 sm:w-52 md:text-base",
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
              // round end is the bar's round end. No border in light mode, only the soft shadow; in dark
              // mode a faint edge, or the dark bar would melt into the dark page.
              // No focus ring: the search button widening to show "Search" (group-focus-within/bar)
              // is the sign that the field is active, with the text cursor.
              className="group/bar flex w-full items-stretch overflow-hidden rounded-full bg-white pl-6 shadow-lg shadow-black/5 dark:border dark:border-white/10 dark:bg-raised-dark"
            >
              <input
                key={filters.query}
                ref={searchRef}
                type="search"
                aria-label={t("groups.filters.searchLabel")}
                placeholder={t("groups.filters.searchPlaceholder")}
                defaultValue={filters.query}
                // [&::-webkit-search-cancel-button]: hides the browser's own ✕ (Chrome, Edge, Safari)
                // that type="search" adds; the field stays a search field for screen readers.
                className="w-full min-w-0 flex-1 bg-transparent py-4 [&::-webkit-search-cancel-button]:appearance-none text-lg font-medium text-ink outline-none placeholder:font-normal placeholder:text-gray-500 focus:placeholder:text-transparent dark:text-ink-dark md:text-xl"
              />
              {/* The hero's main action, so the blue one: a round icon button, the full height of
                  the bar, lit from above (a top-to-bottom gradient and a 1px top highlight). On
                  hover, keyboard focus, or while you type in the field (group-focus-within, which
                  also works on phones), it widens and "Search" slides out next to the icon. The
                  text's max-width and opacity animate (to max-w-28, which still fits the longest
                  translation, "Rechercher"), so the field gives up the room smoothly. */}
              <button
                type="submit"
                aria-label={t("groups.filters.search")}
                className="group/search flex shrink-0 items-center rounded-full bg-linear-to-b from-[#2b8bf2] to-accent px-[18px] font-semibold tracking-tight text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.3)] transition-[scale,box-shadow] duration-300 ease-out hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_0_24px_rgb(0_113_227/0.35)] active:scale-[0.96]"
              >
                <FiSearch
                  aria-hidden
                  className="h-6 w-6 shrink-0 transition-transform duration-300 ease-out group-hover/search:-rotate-12 group-focus-visible/search:-rotate-12"
                />
                <span
                  aria-hidden
                  className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-[max-width,opacity,margin] duration-400 ease-out group-hover/search:ml-2 group-hover/search:max-w-28 group-hover/search:opacity-100 group-focus-visible/search:ml-2 group-focus-visible/search:max-w-28 group-focus-visible/search:opacity-100 group-focus-within/bar:ml-2 group-focus-within/bar:max-w-28 group-focus-within/bar:opacity-100 motion-reduce:transition-none"
                >
                  {t("groups.filters.search")}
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
                  // 300 ms ease-out on color, background and shadow (Tailwind's default is a quick 150 ms):
                  // hovering and choosing a topic fade in and out instead of switching sharply.
                  "shrink-0 rounded-full border border-transparent px-5 py-2 text-sm font-bold transition duration-300 ease-out md:text-base lg:text-lg",
                  selected
                    ? "bg-black text-white shadow-lg dark:bg-white dark:text-ink"
                    : "text-gray-500 hover:bg-black/5 hover:text-ink dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-ink-dark",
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
