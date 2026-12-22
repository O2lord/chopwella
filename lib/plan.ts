// Meal plan dates. All dates are calendar days in Africa/Lagos.
export const CUTOFF_HOUR = 20;

// Tomorrow, or the day after once the cutoff has passed.
export function firstPlanDate(now = new Date()) {
  const lagos = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", dateStyle: "short" }).format(now);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", hourCycle: "h23" }).format(now));
  return addDays(lagos, hour >= CUTOFF_HOUR ? 2 : 1);
}

export function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// weekdays use 0 for Sunday.
export function planDates(start: string, weeks: number, weekdays: number[]) {
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i)).filter((d) =>
    weekdays.includes(new Date(`${d}T00:00:00Z`).getUTCDay()),
  );
}
