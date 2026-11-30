import { isPlatformKey, isTopic, type GroupFilters } from "@urconnections/shared";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { readLocationConsent, saveLocationConsent, type LocationConsent } from "../utils/locationConsent";
import { readSavedSearch, saveSearch } from "../utils/savedSearch";
import { forgetSavedLocation, useUserLocation } from "./useUserLocation";

/** What the filter bar shows. Empty string = "no filter"; topic "All" = no topic filter. */
export interface HomeFilters {
  query: string;
  topic: string;
  country: string;
  city: string;
  platform: string;
}

export type FilterKey = keyof HomeFilters;

/**
 * Home page filters with the URL as the single source of truth (audit O1).
 *   /?topic=Math&country=Egypt  →  filters = { topic: "Math", country: "Egypt", ... }
 * Changing a filter changes the URL, so filtered pages can be bookmarked and shared,
 * and the browser's back button works.
 *
 * On a visit to "/" without filters, exactly one of these happens:
 *   1. a saved search exists for this tab → restore it (e.g. after clicking the logo)
 *   2. the user cleared the filters before (saved "") → stay on "all groups"
 *   3. first visit → pre-select the user's country/city once their location is known,
 *      but only with the visitor's consent: detecting sends their IP address to ipapi.co.
 *      Not asked yet → `askLocation` is true and the page shows the question (GroupList).
 */
export function useGroupFilters() {
  const [searchParams, setSearchParams] = useSearchParams();
  // Case 3 below is the only one that uses the location, so only then is it looked up.
  const needsLocation = searchParams.toString() === "" && readSavedSearch() === null;
  // No answer, or it expired (6 h, see locationConsent.ts): the old detected location goes too,
  // so a new "yes" detects afresh.
  const [consent, setConsent] = useState<LocationConsent | null>(() => {
    const answer = readLocationConsent();
    if (answer === null) forgetSavedLocation();
    return answer;
  });
  const { country: detectedCountry, city: detectedCity, isDetecting } = useUserLocation(needsLocation && consent === "yes");
  /** The question is shown only when its answer would be used right now. */
  const askLocation = needsLocation && consent === null;
  const initialized = useRef(false);

  const filters: HomeFilters = {
    query: searchParams.get("query") ?? "",
    topic: searchParams.get("topic") ?? "All",
    country: searchParams.get("country") ?? "",
    city: searchParams.get("city") ?? "",
    platform: searchParams.get("platform") ?? "",
  };

  // What the API gets. Unknown values from a hand-edited URL (topic=Cooking) are dropped
  // here, so they show as "no filter" instead of producing a 400 from the API.
  const apiParams: GroupFilters = {
    ...(filters.query && { query: filters.query }),
    ...(isTopic(filters.topic) && { topic: filters.topic }),
    ...(filters.country && { country: filters.country }),
    ...(filters.country && filters.city && { city: filters.city }),
    ...(isPlatformKey(filters.platform) && { platform: filters.platform }),
  };

  /**
   * Replace the URL's filter params.
   *   replace: true          → filter tweaks don't flood the back button.
   *   preventScrollReset     → a new URL is a new navigation, and <ScrollRestoration> scrolls
   *                            every new navigation to the top. Filtering stays on the same page,
   *                            so keep the user where they are.
   */
  const writeUrl = (next: URLSearchParams) => {
    saveSearch(next.toString());
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };

  const setFilter = (key: FilterKey, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value && !(key === "topic" && value === "All")) next.set(key, value);
    else next.delete(key);
    if (key === "country") next.delete("city"); // a city only makes sense inside its country
    writeUrl(next);
  };

  const clearFilters = () => writeUrl(new URLSearchParams());

  /** The visitor's answer to "show groups near you?". Remembered for 6 h; "no" also drops a cached location. */
  const answerLocation = (yes: boolean) => {
    const answer: LocationConsent = yes ? "yes" : "no";
    if (!yes) forgetSavedLocation();
    saveLocationConsent(answer);
    setConsent(answer);
  };

  // Runs once per visit, as soon as there is enough information to decide (see the list above).
  useEffect(() => {
    if (initialized.current) return;

    if (searchParams.toString() !== "") {
      // Arrived with filters (shared link, back button): they win; remember them.
      initialized.current = true;
      saveSearch(searchParams.toString());
      return;
    }

    const saved = readSavedSearch();
    if (saved !== null) {
      initialized.current = true;
      if (saved !== "") setSearchParams(new URLSearchParams(saved), { replace: true, preventScrollReset: true });
      return;
    }

    if (consent === null) return; // the question is open: wait for the answer (it reruns this)
    if (isDetecting) return; // wait for the location, then this effect runs again
    initialized.current = true;
    if (detectedCountry) {
      const next = new URLSearchParams({ country: detectedCountry });
      if (detectedCity) next.set("city", detectedCity);
      writeUrl(next);
    }
    // searchParams/writeUrl change on every render; the ref makes this run its logic once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consent, isDetecting, detectedCountry, detectedCity]);

  const hasActiveFilters = Object.keys(apiParams).length > 0;

  return { filters, apiParams, setFilter, clearFilters, hasActiveFilters, isDetecting, askLocation, answerLocation };
}
