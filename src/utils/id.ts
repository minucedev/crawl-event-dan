import { createHash } from "node:crypto";

export function stableId(prefix: string, value: string): string {
  const digest = createHash("sha1").update(value).digest("hex").slice(0, 12);
  return `${prefix}_${digest}`;
}
