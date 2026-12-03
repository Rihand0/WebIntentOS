import type { ReportPeriod } from "./options";

export function periodWindow(period: ReportPeriod, now = new Date()) {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();

  if (period === "last_month") {
    return {
      start: new Date(Date.UTC(y, m - 1, 1)),
      end: new Date(Date.UTC(y, m, 1)),
    };
  }

  if (period === "this_month") {
    return {
      start: new Date(Date.UTC(y, m, 1)),
      end: new Date(Date.UTC(y, m + 1, 1)),
    };
  }

  if (period === "last_7_days") {
    return {
      start: new Date(now.getTime() - 7 * 86_400_000),
      end: now,
    };
  }

  return { start: undefined, end: undefined };
}