import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { AppConfig } from "./types.js";

function loadDotEnvFile(filePath: string): void {
  if (!existsSync(filePath)) {
    return;
  }
  const content = readFileSync(filePath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const idx = trimmed.indexOf("=");
    if (idx === -1) {
      continue;
    }
    const key = trimmed.slice(0, idx).trim();
    const rawValue = trimmed.slice(idx + 1).trim();
    if (!key) {
      continue;
    }
    const value = rawValue.replace(/^['"]|['"]$/g, "");
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

function getRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function getOptionalNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid ${name}: ${raw}`);
  }
  return parsed;
}

export function loadConfig(cwd = process.cwd()): AppConfig {
  loadDotEnvFile(resolve(cwd, ".env"));
  return {
    geminiApiKey: getRequiredEnv("GEMINI_API_KEY"),
    googlePlacesApiKey: getRequiredEnv("GOOGLE_PLACES_API_KEY"),
    serpApiKey: getRequiredEnv("SERPAPI_KEY"),
    geminiModel: process.env.GEMINI_MODEL ?? "gemini-1.5-flash",
    cacheTtlHours: getOptionalNumber("CACHE_TTL_HOURS", 24),
    defaultRadiusKm: getOptionalNumber("DEFAULT_RADIUS_KM", 30),
    defaultEventDays: getOptionalNumber("DEFAULT_EVENT_DAYS", 7),
    defaultLimit: getOptionalNumber("DEFAULT_LIMIT", 50),
    city: "Da Nang, Vietnam",
    timezone: "Asia/Ho_Chi_Minh"
  };
}
