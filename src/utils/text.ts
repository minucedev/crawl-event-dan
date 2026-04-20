export function normalizeText(value: string | null | undefined): string {
  if (!value) {
    return "";
  }
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeAddress(value: string | null | undefined): string {
  if (!value) {
    return "";
  }
  return normalizeText(value).replace(/\b(da nang|danang|vietnam|viet nam)\b/g, "").trim();
}

export function simpleGeoHash(lat: number | null, lng: number | null): string {
  if (lat === null || lng === null) {
    return "no-geo";
  }
  return `${lat.toFixed(3)}:${lng.toFixed(3)}`;
}

export function clamp01(value: number): number {
  if (value < 0) {
    return 0;
  }
  if (value > 1) {
    return 1;
  }
  return value;
}
