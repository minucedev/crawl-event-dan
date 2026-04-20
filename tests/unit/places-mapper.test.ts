import { describe, expect, it } from "vitest";
import { mapGooglePlaceToRecord } from "../../src/collectors/placesCollector.js";

describe("mapGooglePlaceToRecord", () => {
  it("maps Google Places payload into normalized schema", () => {
    const raw = {
      place_id: "abc123",
      name: "My Khe Beach",
      formatted_address: "Vo Nguyen Giap, Da Nang",
      geometry: { location: { lat: 16.05, lng: 108.25 } },
      rating: 4.7,
      user_ratings_total: 14520,
      opening_hours: { weekday_text: ["Mon: Open 24 hours"] }
    };
    const item = mapGooglePlaceToRecord("beach", raw);
    expect(item.id).toBe("abc123");
    expect(item.name).toBe("My Khe Beach");
    expect(item.category).toBe("beach");
    expect(item.location.lat).toBe(16.05);
    expect(item.location.address).toContain("Da Nang");
    expect(item.rating).toBe(4.7);
    expect(item.reviews_count).toBe(14520);
    expect(item.sources[0].provider).toBe("google_places");
  });
});
