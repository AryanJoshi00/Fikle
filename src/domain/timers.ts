/** Cooking times inside one step, for the timers in R7 (RCP-10). */
export interface StepTimer { minutes: number; upTo?: number }

/** Longer waits, such as soaking overnight, are not something to watch a phone for. */
export const LONGEST_TIMER = 180;

/**
 * "8 to 10 minutes" gives a timer for 8, so the food can be checked early.
 * Skips how often to stir ("every 2 minutes"), limits ("within 2 hours"), and times to take away ("1 minute less than the pack").
 */
export function stepTimers(text: string): StepTimer[] {
  const out: StepTimer[] = [];
  for (const m of text.matchAll(/(\b(?:every|within|up to)\s+)?\b(\d+)(?:\s+to\s+(\d+))?\s+(?:more\s+)?(minute|hour)s?\b(\s+less\b)?/gi)) {
    if (m[1] || m[5]) continue;
    const size = m[4]!.toLowerCase() === "hour" ? 60 : 1, minutes = Number(m[2]) * size, upTo = m[3] ? Number(m[3]) * size : undefined;
    if (minutes < 1 || minutes > LONGEST_TIMER || out.some((t) => t.minutes === minutes)) continue;
    out.push(upTo && upTo > minutes ? { minutes, upTo } : { minutes });
  }
  return out;
}

/** 65 seconds is "1:05" and 3 hours is "3:00:00". */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds)), h = Math.floor(s / 3600), two = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
