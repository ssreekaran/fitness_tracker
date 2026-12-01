import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

// buildAchievementWorkoutData only needs getUserGoals (for the monthly
// target, weekly target x 4) when workouts are passed in explicitly;
// everything else it touches is local date math and the streak helpers.
vi.mock("../goalsService", () => ({
  getUserGoals: vi.fn(),
  checkAchievements: vi.fn(),
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  doc: vi.fn(),
  setDoc: vi.fn(),
  getDocs: vi.fn(),
  query: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
  Timestamp: class {
    constructor(private date: Date) {}
    toDate(): Date {
      return this.date;
    }
    static now() {
      return new this(new Date());
    }
    static fromDate(date: Date) {
      return new this(date);
    }
  },
  deleteDoc: vi.fn(),
}));

vi.mock("firebase/auth", () => ({
  getAuth: () => ({ currentUser: { uid: "test-user" } }),
}));

vi.mock("../../firebase", () => ({ db: {} }));

vi.mock("../../utils/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { buildAchievementWorkoutData } from "../workoutService";
import { getUserGoals } from "../goalsService";
import type { WorkoutLog } from "../workoutService";

const mockedGetUserGoals = vi.mocked(getUserGoals);

// Local-time constructor args: new Date(year, monthIndex, day, hour).
const workoutOn = (year: number, month: number, day: number, hour = 8): WorkoutLog => ({
  userId: "test-user",
  exercise: "Running",
  duration: 30,
  caloriesBurned: 280,
  date: new Date(year, month, day, hour),
});

describe("buildAchievementWorkoutData — monthly completion", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // "Today" is Dec 1, 2026, matching the live test account's state.
    vi.setSystemTime(new Date(2026, 11, 1, 12, 0, 0));
    mockedGetUserGoals.mockResolvedValue({
      weeklyWorkoutTarget: 3,
    } as never);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("counts a completed past month, not just the current month", async () => {
    // The live test account: 20 workouts Nov 10–30 (Nov 29 rest) plus
    // 1 workout on Dec 1. November is 20/12 = 167% of the monthly
    // target, so Monthly Champion's 80% consistency bar is met — the
    // old current-month-only code scored this as 1/12 = 8%.
    const workouts: WorkoutLog[] = [];
    for (let day = 10; day <= 30; day++) {
      if (day === 29) continue; // rest day
      workouts.push(workoutOn(2026, 10, day));
    }
    workouts.push(workoutOn(2026, 11, 1, 13));
    const data = await buildAchievementWorkoutData(workouts);
    expect(data.completionRate).toBe(100);
    expect(data.totalWorkouts).toBe(21);
    expect(data.currentStreak).toBe(2);
    expect(data.bestStreak).toBe(19);
  });

  it("stays below the Monthly Champion bar when no month reaches it", async () => {
    // 5 workouts in November, 1 in December: best month is 5/12 = 42%.
    const workouts: WorkoutLog[] = [
      workoutOn(2026, 10, 10),
      workoutOn(2026, 10, 12),
      workoutOn(2026, 10, 15),
      workoutOn(2026, 10, 20),
      workoutOn(2026, 10, 25),
      workoutOn(2026, 11, 1, 13),
    ];
    const data = await buildAchievementWorkoutData(workouts);
    expect(data.completionRate).toBe(42);
  });

  it("uses the current month when it is the best month", async () => {
    // 10 workouts in December alone: 10/12 = 83%.
    const workouts: WorkoutLog[] = [];
    for (let day = 1; day <= 10; day++) {
      workouts.push(workoutOn(2026, 11, day));
    }
    // Fake "today" is Dec 1, so only the Dec 1 workout counts for the
    // current streak; the month count is unaffected by that.
    const data = await buildAchievementWorkoutData(workouts);
    expect(data.completionRate).toBe(83);
  });

  it("returns 0% completion with no workouts", async () => {
    const data = await buildAchievementWorkoutData([]);
    expect(data.completionRate).toBe(0);
    expect(data.totalWorkouts).toBe(0);
  });
});
