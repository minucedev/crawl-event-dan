import { FileCache } from "../cache/fileCache.js";
import { CollectorResult, HighlightPlace } from "../types.js";
import { stableId } from "../utils/id.js";

const DA_NANG_CENTER = { lat: 16.0544, lng: 108.2022 };
const PLACE_CATEGORIES = [
  "attraction",
  "beach",
  "food",
  "cafe",
  "culture",
  "nightlife",
  "family"
] as const;

interface CollectPlacesInput {
  apiKey: string;
  radiusKm: number;
  limit: number;
  cache: FileCache;
}

function mapsPlaceUrl(placeId: string): string {
  return `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}`;
}

export function mapGooglePlaceToRecord(category: string, raw: any): HighlightPlace {
  const lat = raw?.geometry?.location?.lat;
  const lng = raw?.geometry?.location?.lng;
  const placeId = String(raw?.place_id ?? "");
  const address = typeof raw?.formatted_address === "string" ? raw.formatted_address : null;
  const name = typeof raw?.name === "string" ? raw.name : "Unknown place";

  return {
    id: placeId || stableId("pl", `${name}|${address ?? ""}|${lat ?? ""}|${lng ?? ""}`),
    name,
    category,
    location: {
      lat: typeof lat === "number" ? lat : null,
      lng: typeof lng === "number" ? lng : null,
      address
    },
    rating: typeof raw?.rating === "number" ? raw.rating : null,
    reviews_count: typeof raw?.user_ratings_total === "number" ? raw.user_ratings_total : null,
    opening_hours: Array.isArray(raw?.opening_hours?.weekday_text)
      ? raw.opening_hours.weekday_text
      : null,
    highlights: null,
    why_notable: null,
    travel_tips: null,
    best_time_hint: null,
    confidence_score: 0,
    hallucination_risk: 0,
    last_verified_at: new Date().toISOString(),
    sources: [
      {
        provider: "google_places",
        externalId: placeId || undefined,
        url: placeId ? mapsPlaceUrl(placeId) : undefined,
        fetchedAt: new Date().toISOString(),
        confidenceHint: 0.8
      }
    ],
    metadata: {
      rank_score: 0,
      raw
    }
  };
}

export async function collectPlaces(input: CollectPlacesInput): Promise<CollectorResult<HighlightPlace>> {
  const warnings: string[] = [];
  const records: HighlightPlace[] = [];
  let requestCount = 0;
  let cacheHits = 0;
  const perCategoryLimit = Math.max(5, Math.ceil(input.limit / PLACE_CATEGORIES.length) + 2);

  for (const category of PLACE_CATEGORIES) {
    const params = new URLSearchParams({
      query: `${category} in Da Nang, Vietnam`,
      location: `${DA_NANG_CENTER.lat},${DA_NANG_CENTER.lng}`,
      radius: `${Math.round(input.radiusKm * 1000)}`,
      key: input.apiKey
    });
    const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?${params.toString()}`;
    const cacheKey = `places:${category}:${input.radiusKm}:${perCategoryLimit}`;
    const cached = await input.cache.get<any>(cacheKey);
    let payload: any;

    if (cached) {
      cacheHits += 1;
      payload = cached;
    } else {
      requestCount += 1;
      let response: Response;
      try {
        response = await fetch(url);
      } catch (error) {
        warnings.push(`Google Places request failed for ${category}: ${(error as Error).message}`);
        continue;
      }

      if (!response.ok) {
        warnings.push(`Google Places request failed for ${category}: HTTP ${response.status}`);
        continue;
      }
      payload = await response.json();
      await input.cache.set(cacheKey, payload);
    }

    const apiStatus = payload?.status;
    if (apiStatus && apiStatus !== "OK" && apiStatus !== "ZERO_RESULTS") {
      warnings.push(`Google Places status for ${category}: ${apiStatus}`);
      continue;
    }

    const items = Array.isArray(payload?.results) ? payload.results : [];
    for (const item of items.slice(0, perCategoryLimit)) {
      records.push(mapGooglePlaceToRecord(category, item));
      if (records.length >= input.limit * 2) {
        break;
      }
    }
    if (records.length >= input.limit * 2) {
      break;
    }
  }

  return {
    records,
    warnings,
    requestCount,
    cacheHits
  };
}
