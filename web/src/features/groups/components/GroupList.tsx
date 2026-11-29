import { isTopic, type Group } from "@urconnections/shared";
import { useRef, useState } from "react";
import { FiMapPin } from "react-icons/fi";
import { Button } from "../../../components/ui/Button";
import { PageSpinner } from "../../../components/ui/Spinner";
import { useErrorText } from "../../../i18n/errors";
import { useT } from "../../../i18n/i18n";
import { scrollBehavior } from "../../../lib/motion";
import { pageTitle } from "../../../lib/pageTitle";
import { useGroupFilters } from "../hooks/useGroupFilters";
import { useGroups } from "../hooks/useGroups";
import DeleteGroupDialog from "./DeleteGroupDialog";
import FilterBar from "./FilterBar";
import GroupCard from "./GroupCard";

/** The home page: search, filters, and the matching groups ("Load more" for the next page). */
export default function GroupList() {
  // Filters live in the URL (useGroupFilters); the API does the filtering (useGroups).
  const { filters, apiParams, setFilter, clearFilters, hasActiveFilters, isDetecting, askLocation, answerLocation } = useGroupFilters();
  const { groups, data, isLoading, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useGroups(apiParams);
  const [toDelete, setToDelete] = useState<Group | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const { t, tn } = useT();
  const { errorMessage } = useErrorText();

  if (isLoading) return <PageSpinner label={t("groups.list.pageSpinner")} />;

  // Nothing to show at all (the first page failed): an error box in place of the cards. The
  // search and filters stay, so the user can retry or change them. When groups are already
  // loaded (a failed "Load more"), they stay on screen and the error shows by the button.
  const listFailed = error !== null && !data;

  return (
    <div className="min-h-screen w-full">
      <title>{pageTitle()}</title>
      <FilterBar
        filters={filters}
        onChange={setFilter}
        onSearch={(query) => {
          setFilter("query", query);
          resultsRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
        }}
      />

      <div ref={resultsRef} className="mx-auto max-w-350 scroll-mt-24 px-6 py-10">
        <div className="mb-16 flex flex-col justify-between gap-8 px-2 md:flex-row md:items-end">
          <div className="ml-4">
            <h2 className="mb-4 text-4xl font-black tracking-tighter text-black dark:text-white md:text-5xl">
              {isTopic(filters.topic) ? t("groups.list.exploreTopic", { topic: t(`topics.${filters.topic}`) }) : t("groups.list.exploreFeatured")}
            </h2>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500">
              {/* Only loaded pages are known; "+" means more can be loaded. */}
              {hasNextPage
                ? // More can be loaded: always plural, shown as "20+".
                  tn("groups.list.available", Infinity, { count: `${groups.length}+` })
                : tn("groups.list.available", groups.length)}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {isDetecting && (
              <span role="status" className="flex items-center gap-3 rounded-full border border-gray-100 bg-gray-50 px-4 py-2 text-[11px] font-bold text-black dark:border-line-dark dark:bg-raised-dark dark:text-white">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-75" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
                </span>
                {t("groups.list.detecting")}
              </span>
            )}
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="rounded-full bg-accent/5 px-4 py-2 text-[11px] font-bold uppercase tracking-widest text-accent transition-colors hover:text-accent-strong"
              >
                {t("groups.list.clearAll")}
              </button>
            )}
          </div>
        </div>

        {/* Location detection sends the visitor's IP address to ipapi.co: ask first (useGroupFilters). */}
        {askLocation && (
          <section
            className="animate-fade-in mx-2 mb-12 flex flex-col items-start gap-6 rounded-4xl border border-black/5 bg-white/60 p-6 shadow-lg shadow-black/5 dark:border-white/10 dark:bg-white/5 md:flex-row md:items-center md:justify-between md:p-8"
          >
            <p className="flex items-start gap-4 text-sm font-medium leading-relaxed text-gray-600 dark:text-gray-300 md:text-base">
              <FiMapPin aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
              {t("groups.list.locationQuestion")}
            </p>
            <div className="flex shrink-0 flex-wrap gap-3">
              <Button size="sm" onClick={() => answerLocation(true)}>
                {t("groups.list.locationAccept")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => answerLocation(false)}>
                {t("groups.list.locationDecline")}
              </Button>
            </div>
          </section>
        )}

        {listFailed ? (
          <div className="mx-auto w-full max-w-2xl rounded-[40px] bg-surface p-12 text-center dark:bg-raised-dark">
            <p className="mb-8 font-medium text-gray-500 dark:text-gray-400">{errorMessage(error)}</p>
            <Button onClick={() => refetch()} size="sm">
              {t("groups.list.retry")}
            </Button>
          </div>
        ) : (
          // justify-items-center, not place-items-center: cards keep the default align "stretch",
          // so every card in a row is as tall as the tallest one.
          <div className="grid grid-cols-1 justify-items-center gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {groups.map((group) => (
              <GroupCard key={group.id} group={group} onDelete={setToDelete} />
            ))}

            {groups.length === 0 && (
              <div className="col-span-full py-30 text-center">
                <h3 className="mb-6 text-4xl font-black tracking-tighter text-black dark:text-white md:text-6xl">{t("groups.list.emptyTitle")}</h3>
                <p className="mx-auto mb-10 max-w-sm px-6 text-lg font-medium leading-relaxed text-gray-500 dark:text-gray-400">
                  {t("groups.list.emptyBody")}
                </p>
                <Button variant="dark" onClick={clearFilters} className="uppercase tracking-widest">
                  {t("groups.list.resetFilters")}
                </Button>
              </div>
            )}
          </div>
        )}

        {hasNextPage && (
          <div className="mt-16 flex flex-col items-center gap-4">
            {error && !listFailed && (
              <p role="alert" className="text-sm font-medium text-red-500">
                {errorMessage(error)}
              </p>
            )}
            <Button variant="dark" onClick={() => fetchNextPage()} loading={isFetchingNextPage} className="uppercase tracking-widest">
              {t(isFetchingNextPage ? "groups.list.loadingMore" : "groups.list.loadMore")}
            </Button>
          </div>
        )}
      </div>

      <DeleteGroupDialog group={toDelete} onClose={() => setToDelete(null)} />
    </div>
  );
}
