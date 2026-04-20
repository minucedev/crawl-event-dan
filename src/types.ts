export type HighlightMode = "danang-highlights";

export interface CliOptions {
  mode: HighlightMode;
  date: string;
  radiusKm: number;
  days: number;
  limit: number;
}

export interface AppConfig {
  geminiApiKey: string;
  googlePlacesApiKey: string;
  serpApiKey: string;
  geminiModel: string;
  cacheTtlHours: number;
  defaultRadiusKm: number;
  defaultEventDays: number;
  defaultLimit: number;
  city: string;
  timezone: string;
}

export interface SourceEvidence {
  provider: "google_places" | "serpapi_google_events" | "gemini";
  url?: string;
  externalId?: string;
  fetchedAt: string;
  confidenceHint?: number;
}

export interface Location {
  lat: number | null;
  lng: number | null;
  address: string | null;
}

export interface HighlightPlace {
  id: string;
  name: string;
  category: string;
  location: Location;
  rating: number | null;
  reviews_count: number | null;
  opening_hours: string[] | null;
  highlights: string | null;
  why_notable: string | null;
  travel_tips: string | null;
  best_time_hint: string | null;
  confidence_score: number;
  hallucination_risk: number;
  last_verified_at: string;
  sources: SourceEvidence[];
  metadata: {
    rank_score: number;
    raw: unknown;
  };
}

export interface HighlightEvent {
  id: string;
  title: string;
  start_time: string | null;
  end_time: string | null;
  venue: string | null;
  location: Location;
  ticket_info: string | null;
  event_url: string | null;
  description: string | null;
  why_notable: string | null;
  travel_tips: string | null;
  best_time_hint: string | null;
  confidence_score: number;
  hallucination_risk: number;
  last_verified_at: string;
  sources: SourceEvidence[];
  metadata: {
    rank_score: number;
    raw: unknown;
  };
}

export interface ApiUsage {
  google_places_requests: number;
  serpapi_requests: number;
  gemini_requests: number;
  cache_hits: number;
}

export interface DroppedRecord {
  kind: "place" | "event";
  reason: string;
  idOrName: string;
}

export interface HighlightsOutput {
  generated_at: string;
  city: string;
  radius_km: number;
  window_start: string;
  window_end: string;
  version: string;
  places: HighlightPlace[];
  events: HighlightEvent[];
  meta: {
    api_usage: ApiUsage;
    dropped_records: DroppedRecord[];
    warnings: string[];
  };
}

export interface CollectorResult<T> {
  records: T[];
  warnings: string[];
  requestCount: number;
  cacheHits: number;
}
