import { useQuery, type QueryClient } from "@tanstack/react-query";
import { COUNTRY_LIST, isCountry } from "@urconnections/shared";
import { cacheLocation, forgetLocation, LOCATION_MEMORY_MS, readCachedLocation, type DetectedLocation } from "../utils/locationStorage";

/** The two fields we read from https://ipapi.co/json/ (the response has many more). */
interface IpApiResponse {
  country_name?: string;
  city?: string;
}

/** Common API-to-local country name mappings. */
const COUNTRY_ALIASES: Record<string, string> = {
  "United States of America": "United States",
  USA: "United States",
  US: "United States",
  UK: "United Kingdom",
  "Great Britain": "United Kingdom",
  "Republic of Korea": "South Korea",
  Korea: "South Korea",
  "Czech Republic": "Czechia",
  "Côte d'Ivoire": "Ivory Coast",
  "Cote d'Ivoire": "Ivory Coast",
  "Bosnia & Herzegovina": "Bosnia and Herzegovina",
  UAE: "United Arab Emirates",
};

/**
 * Maps the API's country name to one of our COUNTRY_LIST names.
 * Handles common discrepancies between API names and our stored names.
 */
function findMatchingCountry(apiCountry: string | undefined): string {
  if (!apiCountry) return "";

  // Direct match
  if (isCountry(apiCountry)) return apiCountry;

  // Known alias. With noUncheckedIndexedAccess the lookup is `string | undefined`,
  // so TypeScript makes us handle the "no alias" case.
  const alias = COUNTRY_ALIASES[apiCountry];
  if (alias) return alias;

  // Case-insensitive match
  const lowerApi = apiCountry.toLowerCase();
  return COUNTRY_LIST.find((c) => c.toLowerCase() === lowerApi) ?? "";
}

/** Finds a matching city within the country's city list. */
async function findMatchingCity(country: string, apiCity: string | undefined): Promise<string> {
  if (!country || !apiCity) return "";
  // The city lists are their own chunk (Stage 12): only download them when there's a city to match.
  // If that download fails, keep the detected country and just leave the city empty.
  const citiesModule = await import("@urconnections/shared/cities").catch(() => null);
  const cities = citiesModule?.getCities(country) ?? [];
  if (cities.length === 0) return "";

  // Direct match
  if (cities.includes(apiCity)) return apiCity;

  // Case-insensitive match
  const lowerApi = apiCity.toLowerCase();
  return cities.find((c) => c.toLowerCase() === lowerApi) ?? "";
}

const EMPTY_LOCATION: DetectedLocation = { country: "", city: "" };

/**
 * 1. Returns the cached location (locationStorage.ts) if there is a fresh one.
 * 2. Otherwise calls the IP-based geolocation API and caches the result.
 * Never throws: on any failure it returns an empty location.
 */
async function fetchLocation(): Promise<DetectedLocation> {
  const cached = readCachedLocation();
  if (cached) return cached;

  try {
    const response = await fetch("https://ipapi.co/json/", {
      signal: AbortSignal.timeout(5000), // 5s timeout
    });
    if (!response.ok) throw new Error("API request failed");

    const data = (await response.json()) as IpApiResponse;
    const country = findMatchingCountry(data.country_name);
    const result: DetectedLocation = { country, city: await findMatchingCity(country, data.city) };
    cacheLocation(result);
    return result;
  } catch {
    // Silently fail: filters just stay empty
    return EMPTY_LOCATION;
  }
}

/** React Query key of the detected location; switchUser and a new answer remove it. */
export const USER_LOCATION_QUERY_KEY = ["userLocation"] as const;

/**
 * Forget everything about the current person's location: the stored answer, the cached
 * location and the one React Query holds in memory. For switchUser (sign-in, sign-out, ...):
 * the next person is asked again. One function, so auth doesn't need to know where the
 * location data lives.
 */
export function forgetLocationData(queryClient: QueryClient): void {
  forgetLocation();
  queryClient.removeQueries({ queryKey: USER_LOCATION_QUERY_KEY });
}

/**
 * Detects the user's country and city on a visit, once they agreed (locationConsent.ts).
 * staleTime: the same 6 h as the stored answer, so a tab left open re-checks too.
 *
 * `enabled`: only ask when the answer will be used. Each lookup sends the visitor's IP address
 * to a third party (ipapi.co, rate-limited), so a visit that already has filters skips it.
 */
export function useUserLocation(enabled: boolean): DetectedLocation & { isDetecting: boolean } {
  const { data, isLoading } = useQuery({
    queryKey: USER_LOCATION_QUERY_KEY,
    queryFn: fetchLocation,
    staleTime: LOCATION_MEMORY_MS,
    enabled,
  });

  return {
    country: data?.country ?? "",
    city: data?.city ?? "",
    // isLoading, not isPending: a disabled query stays "pending" forever, but it isn't detecting.
    isDetecting: isLoading,
  };
}
