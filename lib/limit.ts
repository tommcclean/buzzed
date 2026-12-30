// Stops anyone hammering their buzzer: at most LIMIT buzzes in any WINDOW milliseconds.
export const LIMIT = 3, WINDOW = 5000;

/** Milliseconds until the next buzz is allowed. 0 means now. `times` holds the buzzes that sounded, oldest first. */
export function wait(times: number[], now: number): number {
  const first = times.at(-LIMIT);
  return first === undefined ? 0 : Math.max(0, first + WINDOW - now);
}
