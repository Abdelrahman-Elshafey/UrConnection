import { isPlatformKey, isTopic, type GroupFilters } from "@urconnections/shared";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useUser } from "../../auth/hooks/useUser";
import { forgetLocation, locationOwner, readLocationConsent, saveLocationConsent, type LocationConsent } from "../utils/locationConsent";
import { clearSavedSearch, hasStaleSavedSearch, readSavedSearch, saveSearch } from "../utils/savedSearch";
import { USER_LOCATION_QUERY_KEY, useUserLocation } from "./useUserLocation";

/** What the filter bar shows. Empty string = "no filter"; topic "All" = no topic filter. */
export interface HomeFilters {
  query: string;
  topic: string;
  country: string;
  city: string;
  platform: string;
}

export type FilterKey = keyof HomeFilters;

/** `params` with the detected country (and city, if one was found) set. */
function withLocation(params: URLSearchParams, country: string, city: string): URLSearchParams {
  const next = new URLSearchParams(params);
  next.set("country", country);
  if (city) next.set("city", city);
  else next.delete("city");
  return next;
}

/**
 * Home page filters with the URL as the single source of truth (audit O1).
 *   /?topic=Math&country=Egypt  →  filters = { topic: "Math", country: "Egypt", ... }
 * Changing a filter changes the URL, so filtered pages can be bookmarked and shared,
 * and the browser's back button works.
 *
 * Everything below belongs to one person, the "owner" (a guest or one account, see
 * locationConsent.ts), for at most 6 h. First, once the session is known: if the tab's saved
 * search is someone else's or too old, it is dropped together with the filters it left in the
 * URL (they are usually the previous person's detected location: a guest who signed in and was
 * sent back to "/?country=…", or the same tab 6 h later). Then that visit counts as a first one.
 *
 * On a visit to "/" without filters, exactly one of these happens:
 *   1. a saved search exists for this tab → restore it (e.g. after clicking the logo)
 *   2. the user cleared the filters before (saved "") → stay on "all groups"
 *   3. first visit → pre-select the user's country/city once their location is known,
 *      but only with the visitor's consent: detecting sends their IP address to ipapi.co.
 *      Not asked yet → the page waits for the answer to the question (LocationPrompt).
 * The question itself (`askLocation`) shows whenever this person hasn't answered yet, also
 * after they start filtering; a "yes" given then adds the location to their filters.
 */
export function useGroupFilters() {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.toString();
  const queryClient = useQueryClient();
  // The answer belongs to whoever uses the site right now: a guest or one account
  // (locationConsent.ts). Until the session is known, we don't know whose answer to read.
  const { data: user, isPending: sessionPending } = useUser();
  const owner = sessionPending ? undefined : locationOwner(user?.id);
  // Case 3 below is the only one that uses the location, so only then is it looked up.
  const needsLocation = owner !== undefined && search === "" && readSavedSearch(owner) === null;
  // Read on every render (a tiny localStorage read), so a sign-out or sign-in on this page
  // is picked up at once. `answered` only triggers the re-render after an answer.
  const [, setAnswered] = useState(0);
  /** undefined = don't know yet (session loading), null = not asked (or expired). */
  const consent: LocationConsent | null | undefined = owner === undefined ? undefined : readLocationConsent(owner);
  /** A "yes" given on this page: add the location to the filters once it is detected. */
  const [applyAnswer, setApplyAnswer] = useState(false);
  const { country: detectedCountry, city: detectedCity, isDetecting } = useUserLocation((needsLocation || applyAnswer) && consent === "yes");
  /**
   * The question stays until this person answers it, whatever they do meanwhile (search,
   * filters): hiding it on the first click would leave them no way to answer later.
   */
  const askLocation = consent === null;
  const initialized = useRef(false);
  /** True from asking the router to drop a stale URL until the URL really is empty. */
  const droppingUrl = useRef(false);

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
    if (owner !== undefined) saveSearch(next.toString(), owner);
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

  /** The visitor's answer to "show groups near you?", remembered for this person for 6 h. */
  const answerLocation = (yes: boolean) => {
    if (owner === undefined) return;
    // A new answer starts from scratch: no location detected for someone else (or earlier).
    queryClient.removeQueries({ queryKey: USER_LOCATION_QUERY_KEY });
    saveLocationConsent(yes ? "yes" : "no", owner);
    setAnswered((n) => n + 1);
    if (yes) setApplyAnswer(true);
  };

  // After a "yes" on this page: once the location is known, add it to the current filters
  // (search, topic, ... stay). A country the visitor already picked wins over the detected one.
  useEffect(() => {
    if (!applyAnswer || consent !== "yes" || isDetecting) return;
    setApplyAnswer(false);
    if (!detectedCountry || searchParams.get("country")) return;
    writeUrl(withLocation(searchParams, detectedCountry, detectedCity));
    // searchParams/writeUrl change on every render; applyAnswer makes this run once per answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyAnswer, consent, isDetecting, detectedCountry, detectedCity]);

  // No valid answer for this person: whatever is stored is someone else's or expired. Delete it,
  // with the location detected for it, instead of leaving it in the browser until they answer
  // (e.g. a guest's location after a Google sign-in, which never runs switchUser).
  useEffect(() => {
    if (consent === null) forgetLocation();
  }, [consent]);

  // Someone else uses the page now (signed in or out without leaving it): decide again for them.
  // Declared before the effect below, so on a change it runs first.
  useEffect(() => {
    initialized.current = false;
  }, [owner]);

  // Runs once per visit, as soon as there is enough information to decide (see the list above).
  useEffect(() => {
    if (owner === undefined || initialized.current) return; // session still loading, or decided
    // setSearchParams is a navigation: until it lands, this effect can rerun (e.g. the session
    // updates) and would see the stale filters as "arrived with filters" and keep them.
    if (droppingUrl.current) {
      if (search !== "") return;
      droppingUrl.current = false;
    }

    if (hasStaleSavedSearch(owner)) {
      // The previous person's (or a 6 h old) bookmark: drop it and the filters it left in the
      // URL. Changing the URL reruns this effect, which then treats it as a first visit.
      clearSavedSearch();
      if (search !== "") {
        droppingUrl.current = true;
        setSearchParams(new URLSearchParams(), { replace: true, preventScrollReset: true });
        return;
      }
    }

    if (search !== "") {
      // Arrived with filters (shared link, back button): they win; remember them.
      initialized.current = true;
      saveSearch(search, owner);
      return;
    }

    const saved = readSavedSearch(owner);
    if (saved !== null) {
      initialized.current = true;
      if (saved !== "") setSearchParams(new URLSearchParams(saved), { replace: true, preventScrollReset: true });
      return;
    }

    if (consent === undefined || consent === null) return; // session loading, or the question is open: wait (this reruns)
    if (isDetecting) return; // wait for the location, then this effect runs again
    initialized.current = true;
    if (detectedCountry) writeUrl(withLocation(new URLSearchParams(), detectedCountry, detectedCity));
    // setSearchParams/writeUrl change on every render; the ref makes this run its logic once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, search, consent, isDetecting, detectedCountry, detectedCity]);

  const hasActiveFilters = Object.keys(apiParams).length > 0;

  return { filters, apiParams, setFilter, clearFilters, hasActiveFilters, isDetecting, askLocation, answerLocation };
}
