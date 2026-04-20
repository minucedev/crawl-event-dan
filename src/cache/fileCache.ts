import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

interface CacheEnvelope<T> {
  createdAt: string;
  payload: T;
}

export class FileCache {
  private readonly baseDir: string;
  private readonly ttlMs: number;

  constructor(baseDir: string, ttlHours: number) {
    this.baseDir = baseDir;
    this.ttlMs = ttlHours * 60 * 60 * 1000;
  }

  private toPath(key: string): string {
    const hash = createHash("sha256").update(key).digest("hex");
    return resolve(this.baseDir, `${hash}.json`);
  }

  async get<T>(key: string): Promise<T | null> {
    const path = this.toPath(key);
    try {
      const raw = await readFile(path, "utf8");
      const envelope = JSON.parse(raw) as CacheEnvelope<T>;
      const created = new Date(envelope.createdAt).getTime();
      if (!Number.isFinite(created)) {
        return null;
      }
      if (Date.now() - created > this.ttlMs) {
        return null;
      }
      return envelope.payload;
    } catch {
      return null;
    }
  }

  async set<T>(key: string, payload: T): Promise<void> {
    await mkdir(this.baseDir, { recursive: true });
    const path = this.toPath(key);
    const envelope: CacheEnvelope<T> = {
      createdAt: new Date().toISOString(),
      payload
    };
    await writeFile(path, JSON.stringify(envelope), "utf8");
  }
}
