import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

interface OutputShape {
  window_start: string;
  window_end: string;
  places: { id: string }[];
  events: { id: string; start_time: string | null }[];
}

function parseNamedArg(flag: string): string | undefined {
  const raw = process.argv.slice(2).find((arg) => arg.startsWith(`${flag}=`));
  return raw ? raw.slice(flag.length + 1) : undefined;
}

async function main(): Promise<void> {
  const date = parseNamedArg("--date") ?? new Date().toISOString().slice(0, 10);
  const file = parseNamedArg("--file") ?? resolve("data", `danang-highlights-${date}.json`);
  const payload = JSON.parse(await readFile(file, "utf8")) as OutputShape;

  const uniquePlaceIds = new Set(payload.places.map((p) => p.id));
  if (uniquePlaceIds.size !== payload.places.length) {
    throw new Error("Smoke check failed: duplicate places found.");
  }

  const uniqueEventIds = new Set(payload.events.map((e) => e.id));
  if (uniqueEventIds.size !== payload.events.length) {
    throw new Error("Smoke check failed: duplicate events found.");
  }

  const windowStart = new Date(payload.window_start).getTime();
  const windowEnd = new Date(payload.window_end).getTime();
  for (const event of payload.events) {
    const ts = event.start_time ? new Date(event.start_time).getTime() : Number.NaN;
    if (!Number.isFinite(ts) || ts < windowStart || ts > windowEnd) {
      throw new Error(`Smoke check failed: event ${event.id} is outside the requested window.`);
    }
  }

  process.stdout.write("Smoke checks passed.\n");
}

void main();
