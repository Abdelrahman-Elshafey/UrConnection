import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { readLocationConsent, saveLocationConsent, type LocationConsent } from "../utils/locationStorage";
import { forgetLocationData, USER_LOCATION_QUERY_KEY, useUserLocation } from "./useUserLocation";

/**
 * The location question for one person ("Show groups near you?", LocationPrompt): their
 * answer, how to answer it, and the detected location once they said yes.
 * What to *do* with the location (put it in the URL) stays in useGroupFilters, which owns
 * the URL; this hook only knows about the answer and the detection.
 *
 * `owner`: who uses the site right now ("guest" or a user id, locationOwner in
 *   locationStorage.ts), or undefined
 *   while the session is still loading (then nothing is known yet).
 * `wantsLocation`: useGroupFilters would use a detected location right now (a first visit
 *   without filters). Detection runs only then, or after a "yes" given on this page: each
 *   lookup sends the visitor's IP address to ipapi.co.
 */
export function useLocationAnswer(owner: string | undefined, wantsLocation: boolean) {
  const queryClient = useQueryClient();
  // The answer is read from localStorage on every render (a tiny read), so a sign-in or
  // sign-out on this page is picked up at once. This counter only forces the re-render
  // after an answer is saved.
  const [, setAnswerCount] = useState(0);
  /** undefined = don't know yet (session loading), null = not answered (or expired). */
  const consent: LocationConsent | null | undefined = owner === undefined ? undefined : readLocationConsent(owner);
  /** A "yes" given on this page whose location hasn't been put into the filters yet. */
  const [pendingYes, setPendingYes] = useState(false);
  const { country, city, isDetecting } = useUserLocation((wantsLocation || pendingYes) && consent === "yes");

  // No valid answer for this person: whatever is stored is someone else's or expired. Delete it,
  // with the location detected for it, instead of leaving it in the browser until they answer
  // (e.g. a guest's location after a Google sign-in, which never runs switchUser).
  useEffect(() => {
    if (consent === null) forgetLocationData(queryClient);
  }, [consent, queryClient]);

  /** The visitor's answer, remembered for this person for 6 h. */
  const answerLocation = (yes: boolean) => {
    if (owner === undefined) return;
    // A new answer starts from scratch: no location detected for someone else (or earlier).
    queryClient.removeQueries({ queryKey: USER_LOCATION_QUERY_KEY });
    saveLocationConsent(yes ? "yes" : "no", owner);
    setAnswerCount((n) => n + 1);
    if (yes) setPendingYes(true);
  };

  return {
    consent,
    /** Show the question: this person hasn't answered. It stays while they search or filter. */
    askLocation: consent === null,
    answerLocation,
    detectedCountry: country,
    detectedCity: city,
    isDetecting,
    pendingYes,
    /** Call once the pending "yes" has been handled (location applied, or nothing found). */
    clearPendingYes: () => setPendingYes(false),
  };
}
