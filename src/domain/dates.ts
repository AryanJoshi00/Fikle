/** Calendar dates as "YYYY-MM-DD" text, so time zones and clock changes cannot shift a meal. */
const toUtc = (d: string): Date => {
  const t = new Date(`${d}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== d) throw new Error(`Not a date: ${d}`);
  return t;
};
export const addDays = (d: string, n: number): string => {
  const t = toUtc(d);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
/** The Monday of that date's week. */
export const weekStart = (d: string): string => addDays(d, -((toUtc(d).getUTCDay() + 6) % 7));
export const weekDays = (d: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(weekStart(d), i));
