const HO_CHI_MINH_LOCALE = "sv-SE";

export function toIsoNow(): string {
  return new Date().toISOString();
}

export function parseDateInput(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`Invalid date format: ${value}. Expected YYYY-MM-DD.`);
  }
  const maybe = new Date(`${value}T00:00:00+07:00`);
  if (Number.isNaN(maybe.getTime())) {
    throw new Error(`Invalid date format: ${value}. Expected YYYY-MM-DD.`);
  }
  return value;
}

export function getTodayInHoChiMinh(): string {
  return new Intl.DateTimeFormat(HO_CHI_MINH_LOCALE, {
    timeZone: "Asia/Ho_Chi_Minh"
  }).format(new Date());
}

export function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

export function isWithinWindow(
  isoDateTime: string | null,
  windowStart: Date,
  windowEnd: Date
): boolean {
  if (!isoDateTime) {
    return false;
  }
  const d = new Date(isoDateTime);
  if (Number.isNaN(d.getTime())) {
    return false;
  }
  return d.getTime() >= windowStart.getTime() && d.getTime() <= windowEnd.getTime();
}

export function toVietnamTimeIso(dateTimeLike: string | null): string | null {
  if (!dateTimeLike) {
    return null;
  }
  const parsed = new Date(dateTimeLike);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString();
}
