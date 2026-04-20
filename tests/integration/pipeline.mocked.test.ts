import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildDanangHighlights } from "../../src/pipeline/buildHighlights.js";
import { AppConfig, CliOptions } from "../../src/types.js";

const config: AppConfig = {
  geminiApiKey: "gemini-key",
  googlePlacesApiKey: "google-key",
  serpApiKey: "serp-key",
  geminiModel: "gemini-1.5-flash",
  cacheTtlHours: 24,
  defaultRadiusKm: 30,
  defaultEventDays: 7,
  defaultLimit: 50,
  city: "Da Nang, Vietnam",
  timezone: "Asia/Ho_Chi_Minh"
};

const options: CliOptions = {
  mode: "danang-highlights",
  date: "2026-04-20",
  radiusKm: 30,
  days: 7,
  limit: 5
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("buildDanangHighlights integration", () => {
  it("builds happy-path output from mocked APIs", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes("maps.googleapis.com")) {
          return new Response(
            JSON.stringify({
              status: "OK",
              results: [
                {
                  place_id: "place_1",
                  name: "My Khe Beach",
                  formatted_address: "Vo Nguyen Giap, Da Nang",
                  geometry: { location: { lat: 16.07, lng: 108.24 } },
                  rating: 4.7,
                  user_ratings_total: 10000,
                  types: ["tourist_attraction"]
                }
              ]
            }),
            { status: 200 }
          );
        }
        if (url.includes("serpapi.com")) {
          return new Response(
            JSON.stringify({
              events_results: [
                {
                  title: "Da Nang Music Night",
                  date: { start_date: "2026-04-22T19:00:00+07:00" },
                  venue: { name: "Han River Park" },
                  address: ["Hai Chau", "Da Nang"],
                  link: "https://example.com/music-night",
                  snippet: "Live performance in city center"
                }
              ]
            }),
            { status: 200 }
          );
        }
        if (url.includes("generativelanguage.googleapis.com")) {
          return new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          short_description: "Popular highlight",
                          why_notable: "Well-rated and central",
                          travel_tips: "Visit early evening",
                          best_time_hint: "Sunset",
                          evidence_map: {
                            short_description: [0, 2],
                            why_notable: [1, 4],
                            travel_tips: [0],
                            best_time_hint: [0]
                          }
                        })
                      }
                    ]
                  }
                }
              ]
            }),
            { status: 200 }
          );
        }
        return new Response("{}", { status: 404 });
      })
    );

    const cwd = await mkdtemp(join(tmpdir(), "danang-highlights-"));
    try {
      const output = await buildDanangHighlights({ config, options, cwd });
      expect(output.city).toBe("Da Nang, Vietnam");
      expect(output.places.length).toBeGreaterThan(0);
      expect(output.events.length).toBeGreaterThan(0);
      expect(output.meta.warnings).toHaveLength(0);

      const uniquePlaceIds = new Set(output.places.map((p) => p.id));
      expect(uniquePlaceIds.size).toBe(output.places.length);

      const windowStart = new Date(output.window_start).getTime();
      const windowEnd = new Date(output.window_end).getTime();
      for (const ev of output.events) {
        const ts = new Date(ev.start_time ?? "").getTime();
        expect(ts).toBeGreaterThanOrEqual(windowStart);
        expect(ts).toBeLessThanOrEqual(windowEnd);
      }
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  });

  it("returns partial output when SerpAPI fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes("maps.googleapis.com")) {
          return new Response(
            JSON.stringify({
              status: "OK",
              results: [
                {
                  place_id: "place_1",
                  name: "Dragon Bridge",
                  formatted_address: "Tran Hung Dao, Da Nang",
                  geometry: { location: { lat: 16.06, lng: 108.23 } },
                  rating: 4.6,
                  user_ratings_total: 9000
                }
              ]
            }),
            { status: 200 }
          );
        }
        if (url.includes("serpapi.com")) {
          return new Response("{}", { status: 429 });
        }
        if (url.includes("generativelanguage.googleapis.com")) {
          return new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          short_description: "Iconic city landmark",
                          evidence_map: { short_description: [0] }
                        })
                      }
                    ]
                  }
                }
              ]
            }),
            { status: 200 }
          );
        }
        return new Response("{}", { status: 404 });
      })
    );

    const cwd = await mkdtemp(join(tmpdir(), "danang-highlights-"));
    try {
      const output = await buildDanangHighlights({ config, options, cwd });
      expect(output.places.length).toBeGreaterThan(0);
      expect(output.events.length).toBe(0);
      expect(output.meta.warnings.some((w) => w.includes("SerpAPI request failed"))).toBe(true);
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  });

  it("uses upcoming fallback when window has no matching events", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes("maps.googleapis.com")) {
          return new Response(
            JSON.stringify({
              status: "OK",
              results: [
                {
                  place_id: "place_1",
                  name: "My Khe Beach",
                  formatted_address: "Vo Nguyen Giap, Da Nang",
                  geometry: { location: { lat: 16.07, lng: 108.24 } },
                  rating: 4.7,
                  user_ratings_total: 10000
                }
              ]
            }),
            { status: 200 }
          );
        }
        if (url.includes("serpapi.com")) {
          return new Response(
            JSON.stringify({
              events_results: [
                {
                  title: "Pubcrawl Night Tour",
                  date: { start_date: "Jul 11", when: "Sat, Jul 11, 8:30 PM – Sun, Jul 12, 5:00 AM" },
                  venue: { name: "Loco Tây Bar" },
                  address: ["Hai Chau", "Da Nang"],
                  link: "https://example.com/pubcrawl",
                  snippet: "Night city tour"
                }
              ]
            }),
            { status: 200 }
          );
        }
        if (url.includes("generativelanguage.googleapis.com")) {
          return new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          short_description: "Popular night tour",
                          evidence_map: { short_description: [0, 4] }
                        })
                      }
                    ]
                  }
                }
              ]
            }),
            { status: 200 }
          );
        }
        return new Response("{}", { status: 404 });
      })
    );

    const cwd = await mkdtemp(join(tmpdir(), "danang-highlights-"));
    try {
      const output = await buildDanangHighlights({ config, options, cwd });
      expect(output.events.length).toBeGreaterThan(0);
      expect(output.meta.warnings.some((w) => w.includes("upcoming fallback"))).toBe(true);
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  });
});
