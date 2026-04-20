import { describe, expect, it } from "vitest";
import { mapSerpEventToRecord, parseSerpEventDate } from "../../src/collectors/eventsCollector.js";

describe("events mapper", () => {
  it("parses nested date shape", () => {
    const date = parseSerpEventDate({
      date: { start_date: "2026-04-22T19:00:00+07:00", end_date: "2026-04-22T22:00:00+07:00" }
    });
    expect(date.startTime).toBeTruthy();
    expect(date.endTime).toBeTruthy();
  });

  it("maps SerpAPI event payload", () => {
    const raw = {
      title: "Fireworks Festival",
      date: { start_date: "2026-04-22T19:00:00+07:00" },
      venue: { name: "Han River" },
      address: ["Tran Hung Dao", "Da Nang"],
      ticket_info: "Free",
      link: "https://example.com/event",
      snippet: "Major city event"
    };
    const item = mapSerpEventToRecord(raw);
    expect(item.title).toBe("Fireworks Festival");
    expect(item.venue).toBe("Han River");
    expect(item.location.address).toContain("Da Nang");
    expect(item.ticket_info).toBe("Free");
    expect(item.event_url).toBe("https://example.com/event");
    expect(item.sources[0].provider).toBe("serpapi_google_events");
  });

  it("parses month/day without year using base date year", () => {
    const date = parseSerpEventDate(
      {
        date: { start_date: "Jul 11", when: "Sat, Jul 11, 8:30 PM – Sun, Jul 12, 5:00 AM" }
      },
      new Date("2026-07-10T00:00:00+07:00")
    );
    expect(date.startTime?.startsWith("2026-07-11")).toBe(true);
    expect(date.endTime?.startsWith("2026-07-11") || date.endTime?.startsWith("2026-07-12")).toBe(
      true
    );
  });

  it("handles year rollover for month/day without year", () => {
    const date = parseSerpEventDate(
      {
        date: { start_date: "Jan 2", when: "Fri, Jan 2" }
      },
      new Date("2026-12-30T00:00:00+07:00")
    );
    expect(date.startTime?.startsWith("2027-01-01") || date.startTime?.startsWith("2027-01-02")).toBe(
      true
    );
  });
});
