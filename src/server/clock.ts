import type { Clock } from "../domain/home.ts";

export const HOME_TIME_ZONE = "Asia/Kolkata";
export function validTimeZone(tz: string | undefined): string {
  try { if (tz) return new Intl.DateTimeFormat("en", { timeZone: tz }).resolvedOptions().timeZone; } catch { /* fall through */ }
  return HOME_TIME_ZONE;
}
/** The person's own date and hour, wherever the server is. */
export function clockIn(tz: string | undefined, now = Date.now()): Clock {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: validTimeZone(tz), year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
    .formatToParts(now).map((x) => [x.type, x.value]));
  return { now, day: `${p["year"]}-${p["month"]}-${p["day"]}`, hour: Number(p["hour"]) };
}
