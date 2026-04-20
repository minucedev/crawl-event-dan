import { HighlightEvent, HighlightPlace } from "../types.js";

interface EnrichmentConfig {
  apiKey: string;
  model: string;
  maxItems: number;
}

interface EnrichmentResult {
  places: HighlightPlace[];
  events: HighlightEvent[];
  warnings: string[];
  requestCount: number;
}

interface GeminiOutput {
  short_description?: string;
  why_notable?: string;
  travel_tips?: string;
  best_time_hint?: string;
  evidence_map?: Record<string, number[]>;
}

function cleanJsonBlock(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("```")) {
    return trimmed.replace(/^```[a-z]*\n?/i, "").replace(/```$/i, "").trim();
  }
  return trimmed;
}

function parseGeminiOutput(text: string): GeminiOutput | null {
  try {
    return JSON.parse(cleanJsonBlock(text)) as GeminiOutput;
  } catch {
    return null;
  }
}

function validateField(
  output: GeminiOutput,
  field: keyof Omit<GeminiOutput, "evidence_map">,
  evidenceCount: number
): string | null {
  const value = output[field];
  if (!value || typeof value !== "string") {
    return null;
  }
  const refs = output.evidence_map?.[field];
  if (!Array.isArray(refs) || refs.length === 0) {
    return null;
  }
  const validRefs = refs.every((idx) => Number.isInteger(idx) && idx >= 0 && idx < evidenceCount);
  return validRefs ? value.trim() : null;
}

async function requestGemini(input: {
  apiKey: string;
  model: string;
  title: string;
  evidence: string[];
  kind: "place" | "event";
}): Promise<GeminiOutput | null> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    input.model
  )}:generateContent?key=${encodeURIComponent(input.apiKey)}`;
  const prompt = [
    `You are enriching a ${input.kind} record without introducing new facts.`,
    "Use only evidence list and keep each field concise.",
    "Return JSON only with keys:",
    "short_description, why_notable, travel_tips, best_time_hint, evidence_map.",
    "evidence_map must contain arrays of evidence indexes used per field.",
    "If unsupported by evidence, omit the field.",
    "",
    `Record title: ${input.title}`,
    "Evidence list:",
    ...input.evidence.map((item, idx) => `[${idx}] ${item}`)
  ].join("\n");

  const body = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json"
    }
  };

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!response.ok) {
    return null;
  }
  const payload = await response.json();
  const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof text !== "string") {
    return null;
  }
  return parseGeminiOutput(text);
}

function placeEvidence(item: HighlightPlace): string[] {
  const evidence = [
    `Name: ${item.name}`,
    `Category: ${item.category}`,
    `Address: ${item.location.address ?? "n/a"}`,
    `Rating: ${item.rating ?? "n/a"}`,
    `Reviews: ${item.reviews_count ?? "n/a"}`
  ];
  for (const src of item.sources) {
    evidence.push(`Source(${src.provider}): ${src.url ?? src.externalId ?? "no-ref"}`);
  }
  return evidence;
}

function eventEvidence(item: HighlightEvent): string[] {
  const evidence = [
    `Title: ${item.title}`,
    `Start: ${item.start_time ?? "n/a"}`,
    `Venue: ${item.venue ?? "n/a"}`,
    `Address: ${item.location.address ?? "n/a"}`,
    `Description: ${item.description ?? "n/a"}`
  ];
  for (const src of item.sources) {
    evidence.push(`Source(${src.provider}): ${src.url ?? src.externalId ?? "no-ref"}`);
  }
  return evidence;
}

function applyGeminiPlace(item: HighlightPlace, output: GeminiOutput | null): HighlightPlace {
  if (!output) {
    return { ...item, hallucination_risk: Math.min(1, item.hallucination_risk + 0.2) };
  }
  const evidence = placeEvidence(item);
  const shortDescription = validateField(output, "short_description", evidence.length);
  const whyNotable = validateField(output, "why_notable", evidence.length);
  const travelTips = validateField(output, "travel_tips", evidence.length);
  const bestTimeHint = validateField(output, "best_time_hint", evidence.length);

  const attemptedCount = ["short_description", "why_notable", "travel_tips", "best_time_hint"].filter(
    (k) => typeof output[k as keyof GeminiOutput] === "string"
  ).length;
  const acceptedCount = [shortDescription, whyNotable, travelTips, bestTimeHint].filter(Boolean).length;
  const rejectionRatio = attemptedCount > 0 ? 1 - acceptedCount / attemptedCount : 0;

  return {
    ...item,
    highlights: shortDescription,
    why_notable: whyNotable,
    travel_tips: travelTips,
    best_time_hint: bestTimeHint,
    hallucination_risk: Math.min(1, item.hallucination_risk + rejectionRatio * 0.5),
    sources: [...item.sources, { provider: "gemini", fetchedAt: new Date().toISOString(), confidenceHint: 0.4 }]
  };
}

function applyGeminiEvent(item: HighlightEvent, output: GeminiOutput | null): HighlightEvent {
  if (!output) {
    return { ...item, hallucination_risk: Math.min(1, item.hallucination_risk + 0.2) };
  }
  const evidence = eventEvidence(item);
  const shortDescription = validateField(output, "short_description", evidence.length);
  const whyNotable = validateField(output, "why_notable", evidence.length);
  const travelTips = validateField(output, "travel_tips", evidence.length);
  const bestTimeHint = validateField(output, "best_time_hint", evidence.length);

  const attemptedCount = ["short_description", "why_notable", "travel_tips", "best_time_hint"].filter(
    (k) => typeof output[k as keyof GeminiOutput] === "string"
  ).length;
  const acceptedCount = [shortDescription, whyNotable, travelTips, bestTimeHint].filter(Boolean).length;
  const rejectionRatio = attemptedCount > 0 ? 1 - acceptedCount / attemptedCount : 0;

  return {
    ...item,
    description: item.description ?? shortDescription,
    why_notable: whyNotable,
    travel_tips: travelTips,
    best_time_hint: bestTimeHint,
    hallucination_risk: Math.min(1, item.hallucination_risk + rejectionRatio * 0.5),
    sources: [...item.sources, { provider: "gemini", fetchedAt: new Date().toISOString(), confidenceHint: 0.4 }]
  };
}

export async function enrichWithGemini(
  places: HighlightPlace[],
  events: HighlightEvent[],
  config: EnrichmentConfig
): Promise<EnrichmentResult> {
  const warnings: string[] = [];
  let requestCount = 0;

  const limitedPlaces = places.slice(0, config.maxItems);
  const limitedEvents = events.slice(0, config.maxItems);

  const enrichedPlaces: HighlightPlace[] = [];
  for (const item of limitedPlaces) {
    try {
      requestCount += 1;
      const output = await requestGemini({
        apiKey: config.apiKey,
        model: config.model,
        title: item.name,
        evidence: placeEvidence(item),
        kind: "place"
      });
      enrichedPlaces.push(applyGeminiPlace(item, output));
    } catch (error) {
      warnings.push(`Gemini enrichment failed for place ${item.id}: ${(error as Error).message}`);
      enrichedPlaces.push(item);
    }
  }

  const enrichedEvents: HighlightEvent[] = [];
  for (const item of limitedEvents) {
    try {
      requestCount += 1;
      const output = await requestGemini({
        apiKey: config.apiKey,
        model: config.model,
        title: item.title,
        evidence: eventEvidence(item),
        kind: "event"
      });
      enrichedEvents.push(applyGeminiEvent(item, output));
    } catch (error) {
      warnings.push(`Gemini enrichment failed for event ${item.id}: ${(error as Error).message}`);
      enrichedEvents.push(item);
    }
  }

  return {
    places: [...enrichedPlaces, ...places.slice(config.maxItems)],
    events: [...enrichedEvents, ...events.slice(config.maxItems)],
    warnings,
    requestCount
  };
}
