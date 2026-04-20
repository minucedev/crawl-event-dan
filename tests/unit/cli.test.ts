import { describe, expect, it } from "vitest";
import { parseCliArgs } from "../../src/cli.js";

describe("parseCliArgs", () => {
  it("parses explicit flags", () => {
    const options = parseCliArgs(
      ["danang-highlights", "--date=2026-04-20", "--radius=25", "--days=5", "--limit=12"],
      { radiusKm: 30, days: 7, limit: 50 }
    );
    expect(options).toEqual({
      mode: "danang-highlights",
      date: "2026-04-20",
      radiusKm: 25,
      days: 5,
      limit: 12
    });
  });

  it("uses defaults when numeric flags are omitted", () => {
    const options = parseCliArgs(["danang-highlights", "--date=2026-04-20"], {
      radiusKm: 30,
      days: 7,
      limit: 50
    });
    expect(options.radiusKm).toBe(30);
    expect(options.days).toBe(7);
    expect(options.limit).toBe(50);
  });

  it("throws for invalid mode", () => {
    expect(() =>
      parseCliArgs(["wrong-mode", "--date=2026-04-20"], {
        radiusKm: 30,
        days: 7,
        limit: 50
      })
    ).toThrow(/Unsupported mode/);
  });
});
