import { DroppedRecord, HighlightEvent, HighlightPlace } from "../types.js";
import { clamp01, normalizeAddress, normalizeText, simpleGeoHash } from "../utils/text.js";

const PLACE_CATEGORY_PRIORITY: Record<string, number> = {
  attraction: 1,
  beach: 0.95,
  culture: 0.9,
  food: 0.85,
  cafe: 0.8,
  nightlife: 0.78,
  family: 0.75
};

function placeDedupeKey(item: HighlightPlace): string {
  return `${normalizeText(item.name)}|${simpleGeoHash(item.location.lat, item.location.lng)}`;
}

function eventDedupeKey(item: HighlightEvent): string {
  return `${normalizeText(item.title)}|${normalizeText(item.venue ?? "")}|${item.start_time ?? "no-time"}`;
}

function mergePlace(primary: HighlightPlace, incoming: HighlightPlace): HighlightPlace {
  return {
    ...primary,
    rating: primary.rating ?? incoming.rating,
    reviews_count: Math.max(primary.reviews_count ?? 0, incoming.reviews_count ?? 0) || null,
    sources: [...primary.sources, ...incoming.sources],
    metadata: {
      rank_score: Math.max(primary.metadata.rank_score, incoming.metadata.rank_score),
      raw: [primary.metadata.raw, incoming.metadata.raw]
    }
  };
}

function mergeEvent(primary: HighlightEvent, incoming: HighlightEvent): HighlightEvent {
  return {
    ...primary,
    event_url: primary.event_url ?? incoming.event_url,
    ticket_info: primary.ticket_info ?? incoming.ticket_info,
    description: primary.description ?? incoming.description,
    sources: [...primary.sources, ...incoming.sources],
    metadata: {
      rank_score: Math.max(primary.metadata.rank_score, incoming.metadata.rank_score),
      raw: [primary.metadata.raw, incoming.metadata.raw]
    }
  };
}

export function dedupePlaces(items: HighlightPlace[]): HighlightPlace[] {
  const map = new Map<string, HighlightPlace>();
  for (const item of items) {
    const key = placeDedupeKey(item);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, item);
      continue;
    }
    map.set(key, mergePlace(existing, item));
  }
  return [...map.values()];
}

export function dedupeEvents(items: HighlightEvent[]): HighlightEvent[] {
  const map = new Map<string, HighlightEvent>();
  for (const item of items) {
    const key = eventDedupeKey(item);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, item);
      continue;
    }
    map.set(key, mergeEvent(existing, item));
  }
  return [...map.values()];
}

export function rankPlaces(items: HighlightPlace[]): HighlightPlace[] {
  return items
    .map((item) => {
      const ratingScore = (item.rating ?? 0) / 5;
      const reviewsScore = clamp01(Math.log10((item.reviews_count ?? 0) + 1) / 4);
      const categoryScore = PLACE_CATEGORY_PRIORITY[item.category] ?? 0.7;
      const freshness = 1;
      const score = clamp01(
        ratingScore * 0.35 + reviewsScore * 0.3 + categoryScore * 0.25 + freshness * 0.1
      );
      return {
        ...item,
        metadata: {
          ...item.metadata,
          rank_score: score
        }
      };
    })
    .sort((a, b) => b.metadata.rank_score - a.metadata.rank_score);
}

export function rankEvents(items: HighlightEvent[], windowStart: Date, windowDays: number): HighlightEvent[] {
  return items
    .map((item) => {
      const startTs = item.start_time ? new Date(item.start_time).getTime() : Number.NaN;
      const daysAway = Number.isFinite(startTs)
        ? Math.max(0, (startTs - windowStart.getTime()) / (24 * 60 * 60 * 1000))
        : windowDays;
      const timeProximity = clamp01(1 - daysAway / Math.max(windowDays, 1));
      const sourceQuality = clamp01(
        item.sources.reduce((sum, src) => sum + (src.confidenceHint ?? 0.6), 0) /
          Math.max(item.sources.length, 1)
      );
      const venueProminence = item.venue ? 0.9 : 0.4;
      const descriptionSignals = item.description && item.description.length > 40 ? 0.8 : 0.45;
      const score = clamp01(
        timeProximity * 0.35 + sourceQuality * 0.3 + venueProminence * 0.2 + descriptionSignals * 0.15
      );
      return {
        ...item,
        metadata: {
          ...item.metadata,
          rank_score: score
        }
      };
    })
    .sort((a, b) => b.metadata.rank_score - a.metadata.rank_score);
}

function uniqueSourcesCount(sources: { provider: string; url?: string; externalId?: string }[]): number {
  const keys = new Set<string>();
  for (const src of sources) {
    keys.add(`${src.provider}|${src.externalId ?? ""}|${src.url ?? ""}`);
  }
  return keys.size;
}

export function computePlaceConfidence(item: HighlightPlace): number {
  const sourceScore = clamp01(uniqueSourcesCount(item.sources) / 2);
  const fieldScore =
    (item.name ? 1 : 0) * 0.25 +
    (item.location.address ? 1 : 0) * 0.25 +
    (item.location.lat !== null && item.location.lng !== null ? 1 : 0) * 0.2 +
    (item.rating !== null ? 1 : 0) * 0.15 +
    (item.reviews_count !== null ? 1 : 0) * 0.15;
  const dedupeScore = uniqueSourcesCount(item.sources) > 1 ? 1 : 0.6;
  const freshness = 1;
  return clamp01(sourceScore * 0.35 + fieldScore * 0.35 + dedupeScore * 0.15 + freshness * 0.15);
}

export function computeEventConfidence(item: HighlightEvent): number {
  const sourceScore = clamp01(uniqueSourcesCount(item.sources) / 2);
  const fieldScore =
    (item.title ? 1 : 0) * 0.3 +
    (item.start_time ? 1 : 0) * 0.3 +
    (item.venue ? 1 : 0) * 0.15 +
    (normalizeAddress(item.location.address).length > 0 ? 1 : 0) * 0.15 +
    (item.event_url ? 1 : 0) * 0.1;
  const dedupeScore = uniqueSourcesCount(item.sources) > 1 ? 1 : 0.55;
  const freshness = 1;
  return clamp01(sourceScore * 0.35 + fieldScore * 0.35 + dedupeScore * 0.15 + freshness * 0.15);
}

export function qualityGatePlaces(items: HighlightPlace[], minScore = 0.45): {
  accepted: HighlightPlace[];
  dropped: DroppedRecord[];
} {
  const accepted: HighlightPlace[] = [];
  const dropped: DroppedRecord[] = [];
  for (const item of items) {
    if (!item.name || (item.location.address === null && item.location.lat === null)) {
      dropped.push({ kind: "place", reason: "missing_required_fields", idOrName: item.id });
      continue;
    }
    if (item.confidence_score < minScore) {
      dropped.push({ kind: "place", reason: "confidence_below_threshold", idOrName: item.id });
      continue;
    }
    accepted.push(item);
  }
  return { accepted, dropped };
}

export function qualityGateEvents(items: HighlightEvent[], minScore = 0.45): {
  accepted: HighlightEvent[];
  dropped: DroppedRecord[];
} {
  const accepted: HighlightEvent[] = [];
  const dropped: DroppedRecord[] = [];
  for (const item of items) {
    if (!item.title || !item.start_time) {
      dropped.push({ kind: "event", reason: "missing_required_fields", idOrName: item.id });
      continue;
    }
    if (item.confidence_score < minScore) {
      dropped.push({ kind: "event", reason: "confidence_below_threshold", idOrName: item.id });
      continue;
    }
    accepted.push(item);
  }
  return { accepted, dropped };
}
