import { FileCache } from "../cache/fileCache.js";
import { CollectorResult, HighlightEvent } from "../types.js";
import { stableId } from "../utils/id.js";

interface CollectEventsInput {
  apiKey: string;
  date: string;
  days: number;
  limit: number;
  cache: FileCache;
}

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12
};

function toIsoFromVietnamLocal(year: number, month: number, day: number, hour = 0, minute = 0): string | null {
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  const hh = String(hour).padStart(2, "0");
  const min = String(minute).padStart(2, "0");
  const text = `${year}-${mm}-${dd}T${hh}:${min}:00+07:00`;
  const maybe = new Date(text);
  if (Number.isNaN(maybe.getTime())) {
    return null;
  }
  return maybe.toISOString();
}

function parseTime12h(value: string | null | undefined): { hour: number; minute: number } | null {
  if (!value) {
    return null;
  }
  const m = value.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (!m) {
    return null;
  }
  let hour = Number(m[1]);
  const minute = Number(m[2] ?? "0");
  const ampm = (m[3] ?? "").toUpperCase();
  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) {
    return null;
  }
  if (ampm === "AM") {
    if (hour === 12) {
      hour = 0;
    }
  } else if (hour !== 12) {
    hour += 12;
  }
  return { hour, minute };
}

function maybeParseIso(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }
  const hasExplicitYear = /\b\d{4}\b/.test(value);
  if (!hasExplicitYear) {
    return null;
  }
  const maybe = new Date(value);
  if (Number.isNaN(maybe.getTime())) {
    return null;
  }
  return maybe.toISOString();
}

interface ParsedMonthDay {
  month: number;
  day: number;
  year: number | null;
}

function parseMonthDayToken(value: string | null | undefined): ParsedMonthDay | null {
  if (!value) {
    return null;
  }
  const m = value
    .trim()
    .match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:,\s*(\d{4}))?\b/);
  if (!m) {
    return null;
  }
  const monthToken = m[1];
  if (!monthToken) {
    return null;
  }
  const month = MONTHS[monthToken.toLowerCase()];
  const day = Number(m[2]);
  const year = m[3] ? Number(m[3]) : null;
  if (!month || day < 1 || day > 31) {
    return null;
  }
  if (year !== null && (!Number.isInteger(year) || year < 1970 || year > 2100)) {
    return null;
  }
  return { month, day, year };
}

function inferYear(month: number, day: number, baseDate: Date): number {
  const baseYear = baseDate.getFullYear();
  const baseMonth = baseDate.getMonth() + 1;
  const baseDay = baseDate.getDate();
  const candidateThisYear = new Date(baseYear, month - 1, day, baseDate.getHours(), baseDate.getMinutes(), 0, 0);
  const diffDays = (candidateThisYear.getTime() - baseDate.getTime()) / (24 * 60 * 60 * 1000);
  if (month < baseMonth && diffDays < -180) {
    return baseYear + 1;
  }
  if (month === baseMonth && day < baseDay && diffDays < -180) {
    return baseYear + 1;
  }
  return baseYear;
}

function parseWhenRange(
  when: string | null | undefined,
  baseDate: Date
): { startTime: string | null; endTime: string | null } | null {
  if (!when || typeof when !== "string") {
    return null;
  }
  const segments = when
    .split(/\s+[–-]\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length === 0) {
    return null;
  }

  const firstSegment = segments[0];
  if (!firstSegment) {
    return null;
  }
  const first = firstSegment.replace(/^[A-Za-z]{3},\s*/, "");
  const firstDate = parseMonthDayToken(first);
  if (!firstDate) {
    return null;
  }
  const firstTimeMatch = first.match(/(\d{1,2}(?::\d{2})?\s*(?:AM|PM))/i);
  const firstTime = parseTime12h(firstTimeMatch?.[1] ?? null);
  const startYear = firstDate.year ?? inferYear(firstDate.month, firstDate.day, baseDate);
  const startIso = toIsoFromVietnamLocal(
    startYear,
    firstDate.month,
    firstDate.day,
    firstTime?.hour ?? 0,
    firstTime?.minute ?? 0
  );

  if (segments.length === 1) {
    return { startTime: startIso, endTime: null };
  }

  const secondSegment = segments[1];
  if (!secondSegment) {
    return { startTime: startIso, endTime: null };
  }
  const secondRaw = secondSegment.replace(/^[A-Za-z]{3},\s*/, "");
  const secondDate = parseMonthDayToken(secondRaw);
  const secondTimeMatch = secondRaw.match(/(\d{1,2}(?::\d{2})?\s*(?:AM|PM))/i);
  const secondTime = parseTime12h(secondTimeMatch?.[1] ?? null);
  if (!secondTime) {
    return { startTime: startIso, endTime: null };
  }

  let endYear = startYear;
  let endMonth = firstDate.month;
  let endDay = firstDate.day;
  if (secondDate) {
    endMonth = secondDate.month;
    endDay = secondDate.day;
    endYear = secondDate.year ?? inferYear(secondDate.month, secondDate.day, baseDate);
  }
  const endIso = toIsoFromVietnamLocal(
    endYear,
    endMonth,
    endDay,
    secondTime.hour,
    secondTime.minute
  );
  return { startTime: startIso, endTime: endIso };
}

export function parseSerpEventDate(
  raw: any,
  baseDate: Date = new Date()
): { startTime: string | null; endTime: string | null } {
  const dateObj = raw?.date;
  const directStart =
    maybeParseIso(dateObj?.start_date) ??
    maybeParseIso(dateObj?.start) ??
    maybeParseIso(raw?.start_date) ??
    maybeParseIso(raw?.date);
  const directEnd = maybeParseIso(dateObj?.end_date) ?? maybeParseIso(dateObj?.end) ?? maybeParseIso(raw?.end_date);
  if (directStart) {
    return { startTime: directStart, endTime: directEnd };
  }

  const fromWhen = parseWhenRange(
    typeof dateObj?.when === "string" ? dateObj.when : typeof raw?.when === "string" ? raw.when : null,
    baseDate
  );
  if (fromWhen?.startTime) {
    return fromWhen;
  }

  const monthDayStart = parseMonthDayToken(
    typeof dateObj?.start_date === "string"
      ? dateObj.start_date
      : typeof raw?.start_date === "string"
        ? raw.start_date
        : null
  );
  if (monthDayStart) {
    const inferredYear = monthDayStart.year ?? inferYear(monthDayStart.month, monthDayStart.day, baseDate);
    return {
      startTime: toIsoFromVietnamLocal(inferredYear, monthDayStart.month, monthDayStart.day, 0, 0),
      endTime: null
    };
  }

  return { startTime: null, endTime: null };
}

function isInWindow(
  startTimeIso: string | null,
  windowStart: Date,
  windowEnd: Date
): boolean {
  if (!startTimeIso) {
    return false;
  }
  const ts = new Date(startTimeIso).getTime();
  if (!Number.isFinite(ts)) {
    return false;
  }
  return ts >= windowStart.getTime() && ts <= windowEnd.getTime();
}

export function mapSerpEventToRecord(raw: any, baseDate: Date = new Date()): HighlightEvent {
  const title = typeof raw?.title === "string" ? raw.title : "Unknown event";
  const venue =
    (typeof raw?.venue?.name === "string" && raw.venue.name) ||
    (typeof raw?.venue === "string" && raw.venue) ||
    null;
  const address = Array.isArray(raw?.address)
    ? raw.address.join(", ")
    : typeof raw?.address === "string"
      ? raw.address
      : null;
  const dates = parseSerpEventDate(raw, baseDate);
  const link = typeof raw?.link === "string" ? raw.link : null;
  const snippet = typeof raw?.description === "string" ? raw.description : raw?.snippet ?? null;
  const ticketInfo =
    typeof raw?.ticket_info === "string"
      ? raw.ticket_info
      : Array.isArray(raw?.ticket_info)
        ? raw.ticket_info.map((item: any) => item?.source ?? item?.link ?? "").join(", ")
        : null;

  return {
    id: stableId("ev", `${title}|${venue ?? ""}|${dates.startTime ?? ""}`),
    title,
    start_time: dates.startTime,
    end_time: dates.endTime,
    venue,
    location: {
      lat: null,
      lng: null,
      address
    },
    ticket_info: ticketInfo,
    event_url: link,
    description: typeof snippet === "string" ? snippet : null,
    why_notable: null,
    travel_tips: null,
    best_time_hint: null,
    confidence_score: 0,
    hallucination_risk: 0,
    last_verified_at: new Date().toISOString(),
    sources: [
      {
        provider: "serpapi_google_events",
        url: link ?? undefined,
        fetchedAt: new Date().toISOString(),
        confidenceHint: 0.75
      }
    ],
    metadata: {
      rank_score: 0,
      raw
    }
  };
}

export async function collectEvents(input: CollectEventsInput): Promise<CollectorResult<HighlightEvent>> {
  const warnings: string[] = [];
  let requestCount = 0;
  let cacheHits = 0;

  const baseDate = new Date(`${input.date}T00:00:00+07:00`);
  const windowEnd = new Date(baseDate);
  windowEnd.setDate(windowEnd.getDate() + input.days);

  const params = new URLSearchParams({
    engine: "google_events",
    q: `events in Da Nang, Vietnam`,
    location: "Da Nang, Vietnam",
    hl: "en",
    api_key: input.apiKey
  });
  const url = `https://serpapi.com/search.json?${params.toString()}`;
  const cacheKey = `events:${input.date}:${input.days}`;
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
      return {
        records: [],
        warnings: [`SerpAPI request failed: ${(error as Error).message}`],
        requestCount,
        cacheHits
      };
    }
    if (!response.ok) {
      return {
        records: [],
        warnings: [`SerpAPI request failed: HTTP ${response.status}`],
        requestCount,
        cacheHits
      };
    }
    payload = await response.json();
    await input.cache.set(cacheKey, payload);
  }

  if (payload?.error) {
    warnings.push(`SerpAPI error: ${payload.error}`);
  }

  const items: unknown[] = Array.isArray(payload?.events_results) ? payload.events_results : [];
  const mapped: HighlightEvent[] = items.map((raw) => mapSerpEventToRecord(raw, baseDate));
  const windowRecords = mapped
    .filter((event) => isInWindow(event.start_time, baseDate, windowEnd))
    .slice(0, input.limit * 2);

  let records = windowRecords;
  if (records.length === 0 && items.length > 0) {
    const upcomingFallback = mapped
      .filter((event) => {
        if (!event.start_time) {
          return false;
        }
        const ts = new Date(event.start_time).getTime();
        return Number.isFinite(ts) && ts >= baseDate.getTime();
      })
      .sort((a, b) => new Date(a.start_time ?? 0).getTime() - new Date(b.start_time ?? 0).getTime())
      .slice(0, input.limit);

    if (upcomingFallback.length > 0) {
      records = upcomingFallback;
      warnings.push(
        `No events matched window ${input.date} to ${windowEnd.toISOString().slice(0, 10)}; using upcoming fallback.`
      );
    } else {
      warnings.push("Events were returned by SerpAPI but none matched the requested time window.");
    }
  }

  return {
    records,
    warnings,
    requestCount,
    cacheHits
  };
}
