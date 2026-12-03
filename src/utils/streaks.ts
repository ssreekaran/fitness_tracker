/**
 * Pure streak helpers, shared by the workout summary and analytics.
 *
 * The current-streak loop used to live in two places with the same bug:
 * it compared the gap to the previous workout date against the running
 * streak count (`daysDiff === currentStreak`), so two consecutive days
 * (Dec 1 then Nov 30) stopped the streak at 1 — and, worse, a one-day
 * gap was counted as part of the streak. A streak is simply the run of
 * consecutive calendar days ending today (or yesterday, if the user has
 * not worked out yet today).
 *
 * All comparisons use local calendar-day keys, not millisecond gaps, so
 * daylight-saving transitions (23/25-hour days) cannot split a streak.
 */

/** Local calendar-day key, e.g. "2026-12-1". */
const toLocalDayKey = (date: Date): string => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

const uniqueDayKeys = (dates: Date[]): Set<string> =>
  new Set(dates.map(toLocalDayKey));

/**
 * Consecutive workout days ending today. If there is no workout today,
 * a streak ending yesterday still counts (the user has not broken it
 * yet today). Returns 0 when the most recent workout was 2+ days ago.
 */
export const calculateCurrentStreak = (
  dates: Date[],
  today: Date = new Date()
): number => {
  const days = uniqueDayKeys(dates);
  if (days.size === 0) return 0;

  const cursor = new Date(today);
  cursor.setHours(0, 0, 0, 0);
  // No workout today yet: the streak counts from yesterday.
  if (!days.has(toLocalDayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }

  let streak = 0;
  while (days.has(toLocalDayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
};

/** Longest run of consecutive workout days anywhere in the history. */
export const calculateBestStreak = (dates: Date[]): number => {
  const days = uniqueDayKeys(dates);
  if (days.size === 0) return 0;

  let best = 0;
  for (const key of days) {
    const [year, month, day] = key.split("-").map(Number);
    // Only start counting at the first day of a run.
    if (days.has(toLocalDayKey(new Date(year, month, day - 1)))) continue;

    let run = 0;
    const cursor = new Date(year, month, day);
    while (days.has(toLocalDayKey(cursor))) {
      run++;
      cursor.setDate(cursor.getDate() + 1);
    }
    best = Math.max(best, run);
  }
  return best;
};
