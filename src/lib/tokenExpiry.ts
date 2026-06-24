import type { Account } from "../store/accounts";

/** Warn the user once a token is within this many days of expiring. */
export const EXPIRY_WARN_DAYS = 30;

export type ExpiryLevel = "none" | "ok" | "soon" | "expired";

export interface ExpiryInfo {
  level: ExpiryLevel;
  /** Whole days until expiry (negative if already expired). Undefined if no date. */
  days?: number;
  date?: string;
}

/** Whole days from today (local midnight) until the given ISO date. */
function daysUntil(isoDate: string): number {
  const target = new Date(`${isoDate}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const ms = target.getTime() - today.getTime();
  return Math.round(ms / 86_400_000);
}

export function getExpiryInfo(account: Account): ExpiryInfo {
  if (!account.tokenExpiresAt) return { level: "none" };
  const days = daysUntil(account.tokenExpiresAt);
  const date = account.tokenExpiresAt;
  if (days < 0) return { level: "expired", days, date };
  if (days <= EXPIRY_WARN_DAYS) return { level: "soon", days, date };
  return { level: "ok", days, date };
}

/** Short human label, e.g. "Expires in 12 days" / "Expired 3 days ago". */
export function expiryLabel(info: ExpiryInfo): string {
  if (info.level === "none" || info.days == null) return "No expiry set";
  if (info.days < 0) {
    const n = Math.abs(info.days);
    return `Expired ${n} day${n === 1 ? "" : "s"} ago`;
  }
  if (info.days === 0) return "Expires today";
  return `Expires in ${info.days} day${info.days === 1 ? "" : "s"}`;
}

/** Largest sensible expiry the user can pick: one year out (Atlassian's max). */
export function maxExpiryDate(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

export function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}
