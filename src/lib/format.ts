import i18n from "@/lib/i18n";
import type { PropertyStatus, ContractStatus, PaymentStatusT, LeadStatus } from "@/lib/api";

/**
 * Locale used for formatting. Follows the app language (not the OS locale) so
 * every user sees the same output, and forces Latin digits / Gregorian dates so
 * it never depends on whether the machine is set to an Arabic locale.
 */
function appLocale(): string {
  return i18n.language === "ar" ? "ar-SA" : "en-US";
}

const LATIN_DIGITS = { numberingSystem: "latn" } as const;
const GREGORIAN_LATIN = { calendar: "gregory", numberingSystem: "latn" } as const;

export function propertyStatusTone(s: PropertyStatus) {
  return s === "Approved"
    ? "success"
    : s === "Pending"
      ? "warning"
      : s === "Rejected"
        ? "destructive"
        : "info";
}
export function contractStatusTone(s: ContractStatus) {
  return s === "Active"
    ? "success"
    : s === "Pending"
      ? "warning"
      : s === "Expired"
        ? "neutral"
        : "destructive";
}
export function paymentStatusTone(s: PaymentStatusT) {
  return s === "Paid" ? "success" : s === "Pending" ? "warning" : "destructive";
}
export function leadStatusTone(s: LeadStatus) {
  return s === "ClosedWon"
    ? "success"
    : s === "ClosedLost"
      ? "destructive"
      : s === "Qualified"
        ? "info"
        : "warning";
}

const PLAIN_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]00:00(?::00(?:\.\d+)?)?)?$/;

function parseDateValue(d: string): Date {
  const plain = PLAIN_DATE_PATTERN.exec(d);
  if (plain) {
    return new Date(Date.UTC(Number(plain[1]), Number(plain[2]) - 1, Number(plain[3]), 12));
  }
  return new Date(d);
}

export function formatDate(d?: string | null) {
  if (!d) return "—";
  try {
    return parseDateValue(d).toLocaleDateString(appLocale(), {
      ...GREGORIAN_LATIN,
      timeZone: WORK_DATE_TIME_ZONE,
    });
  } catch {
    return d;
  }
}
export function formatDateTime(d?: string | null) {
  if (!d) return "—";
  try {
    return parseDateValue(d).toLocaleString(appLocale(), {
      ...GREGORIAN_LATIN,
      timeZone: WORK_DATE_TIME_ZONE,
    });
  } catch {
    return d;
  }
}
export function formatDateTime12h(d?: string | null) {
  if (!d) return "—";
  try {
    return parseDateValue(d).toLocaleString(appLocale(), {
      ...GREGORIAN_LATIN,
      timeZone: WORK_DATE_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return d;
  }
}
export function formatNumber(n: number | undefined | null) {
  if (n === undefined || n === null || !Number.isFinite(Number(n))) return "—";
  return new Intl.NumberFormat(appLocale(), LATIN_DIGITS).format(Number(n));
}
export function formatMoney(n: number | undefined | null) {
  if (n === undefined || n === null) return "—";
  return new Intl.NumberFormat(appLocale(), {
    ...LATIN_DIGITS,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(n));
}
export function formatCurrency(n: number | undefined | null, currency = "SAR") {
  if (n === undefined || n === null || !Number.isFinite(Number(n))) return "—";
  return new Intl.NumberFormat(appLocale(), {
    ...LATIN_DIGITS,
    style: "currency",
    currency,
  }).format(Number(n));
}

export function todayLocal(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const WORK_DATE_TIME_ZONE = "Asia/Riyadh";

export function toWorkDateKey(value: string | Date, timeZone = WORK_DATE_TIME_ZONE): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    calendar: "gregory",
    numberingSystem: "latn",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function todayWorkDate(timeZone = WORK_DATE_TIME_ZONE): string {
  return toWorkDateKey(new Date(), timeZone);
}

export function addWorkDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function todayLocalDdMmYyyy(): string {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}${month}${year}`;
}
