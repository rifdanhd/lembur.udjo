import { JAKARTA_TIME_ZONE } from "./constants";

const JAKARTA_OFFSET_MINUTES = 7 * 60;

export function formatJakarta(
  value: Date | string | null | undefined,
  options: Intl.DateTimeFormatOptions = {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  },
): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", { ...options, timeZone: JAKARTA_TIME_ZONE }).format(date);
}

export function jakartaDateKey(value: Date | string = new Date()): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const shifted = new Date(date.getTime() + JAKARTA_OFFSET_MINUTES * 60_000);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Convert an HTML datetime-local value (interpreted as Asia/Jakarta wall time)
 * into a real Date. Returns null for empty or invalid input.
 */
export function fromJakartaInput(value: string | null | undefined): Date | null {
  const raw = (value || "").trim();
  if (!raw) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(raw)) return null;
  const withSeconds = raw.length === 16 ? `${raw}:00` : raw;
  const date = new Date(`${withSeconds}+07:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Convert a Date/ISO string to a datetime-local value in Jakarta wall time. */
export function toJakartaInput(value: Date | string | null | undefined): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const shifted = new Date(date.getTime() + JAKARTA_OFFSET_MINUTES * 60_000);
  return shifted.toISOString().slice(0, 16);
}

export function parseIsoOrJakarta(value: string | null | undefined): Date | null {
  if (!value) return null;
  const local = fromJakartaInput(value);
  if (local) return local;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function startOfJakartaMonth(year: number, monthIndex: number): Date {
  const month = String(monthIndex + 1).padStart(2, "0");
  return new Date(`${year}-${month}-01T00:00:00+07:00`);
}

export function endOfJakartaMonth(year: number, monthIndex: number): Date {
  const date = new Date(Date.UTC(year, monthIndex + 1, 0));
  const day = date.getUTCDate();
  const month = String(monthIndex + 1).padStart(2, "0");
  return new Date(`${year}-${month}-${String(day).padStart(2, "0")}T23:59:59.999+07:00`);
}

export function isFutureJakarta(value: Date, now = new Date()): boolean {
  return value.getTime() > now.getTime();
}
