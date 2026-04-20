import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { HighlightsOutput } from "../types.js";

export async function writeHighlightsOutput(baseDir: string, date: string, data: HighlightsOutput): Promise<string> {
  await mkdir(baseDir, { recursive: true });
  const path = resolve(baseDir, `danang-highlights-${date}.json`);
  await writeFile(path, JSON.stringify(data, null, 2), "utf8");
  return path;
}
