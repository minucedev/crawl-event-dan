import { spawn } from "node:child_process";

const retryDelayMinutes = Number(process.env.RETRY_DELAY_MINUTES ?? "30");
const retryDelayMs = Math.max(1, retryDelayMinutes) * 60 * 1000;
const today = new Date().toISOString().slice(0, 10);
const date = process.env.REPORT_DATE ?? today;
const radius = process.env.REPORT_RADIUS_KM ?? "30";
const days = process.env.REPORT_EVENT_DAYS ?? "7";
const limit = process.env.REPORT_LIMIT ?? "50";

function runOnce() {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        "dist/index.js",
        "danang-highlights",
        `--date=${date}`,
        `--radius=${radius}`,
        `--days=${days}`,
        `--limit=${limit}`
      ],
      { stdio: "inherit" }
    );
    child.on("exit", (code) => {
      if (code === 0) {
        resolve(undefined);
        return;
      }
      reject(new Error(`Job exited with code ${code ?? -1}`));
    });
    child.on("error", reject);
  });
}

async function main() {
  try {
    await runOnce();
    process.stdout.write("Daily run succeeded on first attempt.\n");
  } catch (firstError) {
    process.stderr.write(`First attempt failed: ${firstError.message}\n`);
    process.stderr.write(`Retrying once in ${retryDelayMinutes} minutes...\n`);
    await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    try {
      await runOnce();
      process.stdout.write("Daily run succeeded on retry.\n");
    } catch (secondError) {
      process.stderr.write(`Retry failed: ${secondError.message}\n`);
      process.exitCode = 1;
    }
  }
}

void main();
