import { describe, expect, it } from "vitest";
import { HighlightEvent, HighlightPlace } from "../../src/types.js";
import {
  computeEventConfidence,
  computePlaceConfidence,
  dedupeEvents,
  dedupePlaces,
  qualityGateEvents,
  qualityGatePlaces,
  rankEvents,
  rankPlaces
} from "../../src/pipeline/processors.js";

function place(partial: Partial<HighlightPlace>): HighlightPlace {
  return {
    id: partial.id ?? "p1",
    name: partial.name ?? "Sample Place",
    category: partial.category ?? "attraction",
    location: partial.location ?? { lat: 16.1, lng: 108.2, address: "Da Nang" },
    rating: partial.rating ?? 4.5,
    reviews_count: partial.reviews_count ?? 1000,
    opening_hours: null,
    highlights: null,
    why_notable: null,
    travel_tips: null,
    best_time_hint: null,
    confidence_score: partial.confidence_score ?? 0,
    hallucination_risk: 0,
    last_verified_at: new Date().toISOString(),
    sources: partial.sources ?? [{ provider: "google_places", fetchedAt: new Date().toISOString() }],
    metadata: { rank_score: 0, raw: {} }
  };
}

function event(partial: Partial<HighlightEvent>): HighlightEvent {
  return {
    id: partial.id ?? "e1",
    title: partial.title ?? "Sample Event",
    start_time: partial.start_time ?? "2026-04-23T12:00:00.000Z",
    end_time: null,
    venue: partial.venue ?? "Venue",
    location: partial.location ?? { lat: null, lng: null, address: "Da Nang" },
    ticket_info: null,
    event_url: partial.event_url ?? "https://example.com",
    description: partial.description ?? "Long enough description to trigger signal scoring in ranker.",
    why_notable: null,
    travel_tips: null,
    best_time_hint: null,
    confidence_score: partial.confidence_score ?? 0,
    hallucination_risk: 0,
    last_verified_at: new Date().toISOString(),
    sources: partial.sources ?? [{ provider: "serpapi_google_events", fetchedAt: new Date().toISOString() }],
    metadata: { rank_score: 0, raw: {} }
  };
}

describe("processors", () => {
  it("dedupes places by normalized name + geohash", () => {
    const input = [
      place({ id: "p1", name: "My Khe Beach" }),
      place({ id: "p2", name: "my khe beach", category: "beach", reviews_count: 3000 })
    ];
    const deduped = dedupePlaces(input);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].reviews_count).toBe(3000);
  });

  it("dedupes events by title + venue + start_time", () => {
    const input = [event({ id: "e1" }), event({ id: "e2", title: "sample event" })];
    const deduped = dedupeEvents(input);
    expect(deduped).toHaveLength(1);
  });

  it("ranks better place higher", () => {
    const low = place({ id: "low", rating: 3.8, reviews_count: 20, category: "family" });
    const high = place({ id: "high", rating: 4.8, reviews_count: 10000, category: "attraction" });
    const ranked = rankPlaces([low, high]);
    expect(ranked[0].id).toBe("high");
  });

  it("ranks near-term event higher", () => {
    const windowStart = new Date("2026-04-20T00:00:00+07:00");
    const near = event({ id: "near", start_time: "2026-04-20T10:00:00+07:00" });
    const far = event({ id: "far", start_time: "2026-04-26T10:00:00+07:00" });
    const ranked = rankEvents([far, near], windowStart, 7);
    expect(ranked[0].id).toBe("near");
  });

  it("computes confidence and quality-gates low quality records", () => {
    const goodPlace = place({});
    const badPlace = place({ id: "bad", name: "", location: { lat: null, lng: null, address: null } });
    goodPlace.confidence_score = computePlaceConfidence(goodPlace);
    badPlace.confidence_score = computePlaceConfidence(badPlace);

    const gatePlace = qualityGatePlaces([goodPlace, badPlace], 0.45);
    expect(gatePlace.accepted).toHaveLength(1);
    expect(gatePlace.dropped).toHaveLength(1);

    const goodEvent = event({});
    const badEvent = event({ id: "bad-event", title: "", start_time: null });
    goodEvent.confidence_score = computeEventConfidence(goodEvent);
    badEvent.confidence_score = computeEventConfidence(badEvent);
    const gateEvent = qualityGateEvents([goodEvent, badEvent], 0.45);
    expect(gateEvent.accepted).toHaveLength(1);
    expect(gateEvent.dropped).toHaveLength(1);
  });
});
