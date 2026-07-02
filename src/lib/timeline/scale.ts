// Date math + axis-tick generation for the Gantt time scale. Plain epoch-ms
// arithmetic; no external date library.

export const MS_PER_DAY = 86_400_000;
export type Zoom = "day" | "week" | "month";

/** Pixels per day for each zoom level. */
export const PX_PER_DAY: Record<Zoom, number> = { day: 30, week: 12, month: 4 };

export function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function addDays(ms: number, days: number): number {
  return ms + days * MS_PER_DAY;
}

export function daysBetween(a: number, b: number): number {
  return Math.round((startOfDay(b) - startOfDay(a)) / MS_PER_DAY);
}

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function fmtDay(ms: number): string {
  return String(new Date(ms).getDate());
}

export function fmtMonthDay(ms: number): string {
  const d = new Date(ms);
  return `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}`;
}

export function fmtMonthYear(ms: number): string {
  const d = new Date(ms);
  return `${MONTH_SHORT[d.getMonth()]} '${String(d.getFullYear()).slice(2)}`;
}

export interface AxisTick {
  ms: number;
  label: string;
}

export interface MonthBand {
  startMs: number;
  endMs: number;
  label: string;
}

/** Gridline ticks for the body, spacing chosen by zoom. */
export function axisTicks(domainStart: number, domainEnd: number, zoom: Zoom): AxisTick[] {
  const ticks: AxisTick[] = [];
  if (zoom === "month") {
    const d = new Date(domainStart);
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    while (d.getTime() <= domainEnd) {
      ticks.push({ ms: d.getTime(), label: fmtMonthYear(d.getTime()) });
      d.setMonth(d.getMonth() + 1);
    }
    return ticks;
  }
  const step = zoom === "week" ? 7 : 1;
  // For week zoom, align the first tick to a Monday.
  let cursor = startOfDay(domainStart);
  if (zoom === "week") {
    const dow = new Date(cursor).getDay(); // 0=Sun
    const toMonday = (dow + 6) % 7;
    cursor = addDays(cursor, -toMonday);
  }
  for (let ms = cursor; ms <= domainEnd; ms = addDays(ms, step)) {
    ticks.push({ ms, label: zoom === "week" ? fmtMonthDay(ms) : fmtDay(ms) });
  }
  return ticks;
}

/** Month spans for the header band above the ticks. */
export function monthBands(domainStart: number, domainEnd: number): MonthBand[] {
  const bands: MonthBand[] = [];
  const d = new Date(domainStart);
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  while (d.getTime() <= domainEnd) {
    const start = d.getTime();
    const next = new Date(start);
    next.setMonth(next.getMonth() + 1);
    bands.push({
      startMs: Math.max(start, domainStart),
      endMs: Math.min(next.getTime(), domainEnd),
      label: `${MONTH_SHORT[new Date(start).getMonth()]} ${new Date(start).getFullYear()}`,
    });
    d.setMonth(d.getMonth() + 1);
  }
  return bands;
}
