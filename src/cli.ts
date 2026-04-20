import { CliOptions, HighlightMode } from "./types.js";
import { getTodayInHoChiMinh, parseDateInput } from "./utils/date.js";

const SUPPORTED_MODES: HighlightMode[] = ["danang-highlights"];

function parseNumericFlag(flag: string, rawValue: string | undefined): number {
  if (!rawValue) {
    throw new Error(`Missing value for ${flag}`);
  }
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid number for ${flag}: ${rawValue}`);
  }
  return parsed;
}

function parseNamedArg(argv: string[], flag: string): string | undefined {
  const found = argv.find((item) => item.startsWith(`${flag}=`));
  if (!found) {
    return undefined;
  }
  return found.slice(flag.length + 1);
}

export function parseCliArgs(argv: string[], defaults: {
  radiusKm: number;
  days: number;
  limit: number;
}): CliOptions {
  const mode = argv[0] as HighlightMode | undefined;
  if (!mode || !SUPPORTED_MODES.includes(mode)) {
    throw new Error(
      `Unsupported mode "${mode ?? ""}". Supported: ${SUPPORTED_MODES.join(", ")}`
    );
  }

  const dateRaw = parseNamedArg(argv, "--date") ?? getTodayInHoChiMinh();
  const date = parseDateInput(dateRaw);
  const radiusKm = parseNamedArg(argv, "--radius")
    ? parseNumericFlag("--radius", parseNamedArg(argv, "--radius"))
    : defaults.radiusKm;
  const days = parseNamedArg(argv, "--days")
    ? parseNumericFlag("--days", parseNamedArg(argv, "--days"))
    : defaults.days;
  const limit = parseNamedArg(argv, "--limit")
    ? parseNumericFlag("--limit", parseNamedArg(argv, "--limit"))
    : defaults.limit;

  return {
    mode,
    date,
    radiusKm,
    days,
    limit
  };
}

export function getCliUsage(): string {
  return [
    "Usage:",
    "  node dist/index.js danang-highlights --date=YYYY-MM-DD --radius=30 --days=7 --limit=50",
    "",
    "Flags:",
    "  --date    Base date in YYYY-MM-DD (default: today in Asia/Ho_Chi_Minh)",
    "  --radius  Search radius in kilometers (default from env)",
    "  --days    Event window in days (default from env)",
    "  --limit   Max records per collection (default from env)"
  ].join("\n");
}
