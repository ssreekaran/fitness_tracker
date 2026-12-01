/**
 * Shared display formatters for durations and day counts.
 *
 * These live here (not in a component file) so they can be exported
 * without tripping react-refresh/only-export-components, which fails
 * the linter (the repo lints with --max-warnings 0).
 */

/**
 * Format a total workout duration in minutes for display.
 * Rounding to whole hours ("1h") misreports short totals — a single
 * 30-minute workout showed as "1h". Show minutes below an hour.
 */
export const formatDuration = (totalMinutes: number): string => {
  const minutes = Math.round(totalMinutes);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${hours}h` : `${hours}h ${remainder}m`;
};

/** "1 day" / "2 days" — avoids the "Current Streak 1 days" wording. */
export const formatDays = (days: number): string =>
  `${days} day${days === 1 ? "" : "s"}`;
