/** What every action returns to the screen. */
export type Result<T = unknown> = { ok: true; value: T } | { ok: false; message: string; signedOut?: true };
