#!/usr/bin/env node
import { loadConfig } from "./config.js";
import { getCliUsage, parseCliArgs } from "./cli.js";
import { buildDanangHighlights } from "./pipeline/buildHighlights.js";
import { writeHighlightsOutput } from "./output/writeOutput.js";

async function main(): Promise<void> {
  try {
    const config = loadConfig(process.cwd());
    const options = parseCliArgs(process.argv.slice(2), {
      radiusKm: config.defaultRadiusKm,
      days: config.defaultEventDays,
      limit: config.defaultLimit
    });

    if (options.mode !== "danang-highlights") {
      throw new Error(`Unsupported mode: ${options.mode}`);
    }

    const output = await buildDanangHighlights({ config, options });
    const outputPath = await writeHighlightsOutput("data", options.date, output);

    process.stdout.write(
      [
        `Generated: ${outputPath}`,
        `Places: ${output.places.length}`,
        `Events: ${output.events.length}`,
        `Warnings: ${output.meta.warnings.length}`
      ].join("\n") + "\n"
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n\n${getCliUsage()}\n`);
    process.exitCode = 1;
  }
}

void main();
