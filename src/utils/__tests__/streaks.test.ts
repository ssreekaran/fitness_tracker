import { describe, it, expect } from "vitest";
import { calculateCurrentStreak, calculateBestStreak } from "../streaks";

// Dates are constructed in local time, as the app's workout dates are.
const day = (year: number, month: number, dayOfMonth: number, hour = 12) =>
  new Date(year, month - 1, dayOfMonth, hour);

describe("calculateCurrentStreak", () => {
  it("counts two consecutive days (today and yesterday) as a 2-day streak", () => {
    // The reported bug: Nov 30 + Dec 1 showed as a 1-day streak.
    const today = day(2026, 12, 1);
    expect(
      calculateCurrentStreak([day(2026, 12, 1), day(2026, 11, 30)], today)
    ).toBe(2);
  });

  it("counts a streak ending yesterday when there is no workout today yet", () => {
    const today = day(2026, 12, 1);
    expect(
      calculateCurrentStreak(
        [day(2026, 11, 30), day(2026, 11, 29), day(2026, 11, 28)],
        today
      )
    ).toBe(3);
  });

  it("returns 0 when the most recent workout was 2+ days ago", () => {
    const today = day(2026, 12, 1);
    expect(calculateCurrentStreak([day(2026, 11, 29)], today)).toBe(0);
  });

  it("does not count a one-day gap as part of the streak", () => {
    // Dec 1 and Nov 29: the missed Nov 30 breaks the run.
    const today = day(2026, 12, 1);
    expect(
      calculateCurrentStreak([day(2026, 12, 1), day(2026, 11, 29)], today)
    ).toBe(1);
  });

  it("counts multiple workouts on the same day once", () => {
    const today = day(2026, 12, 1);
    expect(
      calculateCurrentStreak(
        [day(2026, 12, 1, 8), day(2026, 12, 1, 18), day(2026, 11, 30)],
        today
      )
    ).toBe(2);
  });

  it("returns 0 with no workouts", () => {
    expect(calculateCurrentStreak([], day(2026, 12, 1))).toBe(0);
  });
});

describe("calculateBestStreak", () => {
  it("finds a 19-day run (Nov 10-28) in the test account's history", () => {
    const dates: Date[] = [];
    for (let d = 10; d <= 28; d++) dates.push(day(2026, 11, d));
    dates.push(day(2026, 11, 30), day(2026, 12, 1));
    expect(calculateBestStreak(dates)).toBe(19);
  });

  it("returns 1 for a single workout", () => {
    expect(calculateBestStreak([day(2026, 12, 1)])).toBe(1);
  });

  it("returns 0 with no workouts", () => {
    expect(calculateBestStreak([])).toBe(0);
  });
});
