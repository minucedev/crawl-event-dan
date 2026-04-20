import { resolve } from "node:path";
import { FileCache } from "../cache/fileCache.js";
import { collectEvents } from "../collectors/eventsCollector.js";
import { collectPlaces } from "../collectors/placesCollector.js";
import { enrichWithGemini } from "../enrichers/geminiEnricher.js";
import { AppConfig, CliOptions, HighlightsOutput } from "../types.js";
import { addDays, toIsoNow } from "../utils/date.js";
import {
  computeEventConfidence,
  computePlaceConfidence,
  dedupeEvents,
  dedupePlaces,
  qualityGateEvents,
  qualityGatePlaces,
  rankEvents,
  rankPlaces
} from "./processors.js";

interface BuildInput {
  config: AppConfig;
  options: CliOptions;
  cwd?: string;
}

export async function buildDanangHighlights(input: BuildInput): Promise<HighlightsOutput> {
  const cwd = input.cwd ?? process.cwd();
  const cache = new FileCache(resolve(cwd, ".cache"), input.config.cacheTtlHours);
  const warnings: string[] = [];
  const droppedRecords: HighlightsOutput["meta"]["dropped_records"] = [];
  const windowStart = new Date(`${input.options.date}T00:00:00+07:00`);
  const windowEnd = addDays(windowStart, input.options.days);

  const apiUsage = {
    google_places_requests: 0,
    serpapi_requests: 0,
    gemini_requests: 0,
    cache_hits: 0
  };

  const placesRaw = await collectPlaces({
    apiKey: input.config.googlePlacesApiKey,
    radiusKm: input.options.radiusKm,
    limit: input.options.limit,
    cache
  });
  warnings.push(...placesRaw.warnings);
  apiUsage.google_places_requests += placesRaw.requestCount;
  apiUsage.cache_hits += placesRaw.cacheHits;

  const eventsRaw = await collectEvents({
    apiKey: input.config.serpApiKey,
    date: input.options.date,
    days: input.options.days,
    limit: input.options.limit,
    cache
  });
  warnings.push(...eventsRaw.warnings);
  apiUsage.serpapi_requests += eventsRaw.requestCount;
  apiUsage.cache_hits += eventsRaw.cacheHits;

  const rankedPlaces = rankPlaces(dedupePlaces(placesRaw.records)).map((item) => ({
    ...item,
    confidence_score: computePlaceConfidence(item),
    last_verified_at: toIsoNow()
  }));
  const rankedEvents = rankEvents(dedupeEvents(eventsRaw.records), windowStart, input.options.days).map(
    (item) => ({
      ...item,
      confidence_score: computeEventConfidence(item),
      last_verified_at: toIsoNow()
    })
  );

  const gatedPlaces = qualityGatePlaces(rankedPlaces, 0.45);
  const gatedEvents = qualityGateEvents(rankedEvents, 0.45);
  droppedRecords.push(...gatedPlaces.dropped, ...gatedEvents.dropped);

  const topPlaces = gatedPlaces.accepted.slice(0, input.options.limit);
  const topEvents = gatedEvents.accepted.slice(0, input.options.limit);

  const enriched = await enrichWithGemini(topPlaces, topEvents, {
    apiKey: input.config.geminiApiKey,
    model: input.config.geminiModel,
    maxItems: input.options.limit
  });
  warnings.push(...enriched.warnings);
  apiUsage.gemini_requests += enriched.requestCount;

  return {
    generated_at: toIsoNow(),
    city: input.config.city,
    radius_km: input.options.radiusKm,
    window_start: windowStart.toISOString(),
    window_end: windowEnd.toISOString(),
    version: "1.0.0",
    places: enriched.places,
    events: enriched.events,
    meta: {
      api_usage: apiUsage,
      dropped_records: droppedRecords,
      warnings
    }
  };
}
