import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  analyzeGoalPerformance,
  isGoalOnTrack,
} from "../analyticsService";
import type { SmartGoal } from "../goalsService";

vi.mock("../workoutService", () => ({
  getUserWorkouts: vi.fn(),
}));

vi.mock("../goalsService", () => ({
  getUserGoals: vi.fn(),
}));

import { getUserWorkouts } from "../workoutService";
import { getUserGoals } from "../goalsService";

const mockedGetUserWorkouts = vi.mocked(getUserWorkouts);
const mockedGetUserGoals = vi.mocked(getUserGoals);

const makeGoal = (overrides: Partial<SmartGoal>): SmartGoal =>
  ({
    id: "weekly-workouts",
    name: "Weekly Workouts",
    description: "Build a consistent workout routine",
    type: "weekly",
    target: 3,
    originalTarget: 3,
    currentValue: 0,
    isActive: true,
    category: "workout",
    unit: "workouts",
    difficulty: "beginner",
    priority: "high",
    adaptiveTarget: false,
    milestones: [],
    reminderSettings: { enabled: false, frequency: "weekly" },
    performance: {
      goalId: "weekly-workouts",
      // The stored snapshot is stale (never updated on workout save).
      completionRate: 0,
      averageProgress: 0,
      bestStreak: 0,
      currentStreak: 0,
      totalCompletions: 0,
      lastUpdated: new Date(),
      trend: "stable",
    },
    tags: [],
    createdAt: new Date(),
    ...overrides,
  } as unknown as SmartGoal);

describe("analyzeGoalPerformance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Dec 1, 2026 is a Tuesday; the current week starts Sun Nov 29.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T13:00:00"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("derives a weekly goal's completion rate from actual workouts, not the stored 0", async () => {
    mockedGetUserWorkouts.mockResolvedValue([
      {
        date: new Date("2026-12-01T13:35:00"),
        duration: 30,
        caloriesBurned: 280,
      },
    ] as never);
    mockedGetUserGoals.mockResolvedValue({
      customGoals: [makeGoal({})],
    } as never);

    const [result] = await analyzeGoalPerformance();

    // 1 of 3 weekly workouts = 33%, even though the stored snapshot is 0.
    expect(result.completionRate).toBe(33);
  });

  it("derives a monthly goal's completion rate from the current month", async () => {
    mockedGetUserWorkouts.mockResolvedValue([
      {
        date: new Date("2026-12-01T13:35:00"),
        duration: 30,
        caloriesBurned: 280,
      },
    ] as never);
    mockedGetUserGoals.mockResolvedValue({
      customGoals: [
        makeGoal({ id: "monthly-workouts", type: "monthly", target: 3 }),
      ],
    } as never);

    const [result] = await analyzeGoalPerformance();

    expect(result.completionRate).toBe(33);
  });

  it("reports 0% when there are no workouts in the current week", async () => {
    mockedGetUserWorkouts.mockResolvedValue([]);
    mockedGetUserGoals.mockResolvedValue({
      customGoals: [makeGoal({})],
    } as never);

    const [result] = await analyzeGoalPerformance();

    expect(result.completionRate).toBe(0);
  });

  it("derives a streak goal's completion rate from the live current streak", async () => {
    // Workouts on Dec 1 and Nov 30: a 2-day current streak against a
    // 7-day target = 29%. The stored snapshot is 0, and the old code
    // fell through to it for streak-type goals.
    mockedGetUserWorkouts.mockResolvedValue([
      { date: new Date("2026-12-01T13:35:00"), duration: 30, caloriesBurned: 280 },
      { date: new Date("2026-11-30T10:00:00"), duration: 45, caloriesBurned: 400 },
    ] as never);
    mockedGetUserGoals.mockResolvedValue({
      customGoals: [
        makeGoal({
          id: "workout-streak",
          name: "Workout Streak",
          type: "streak",
          target: 7,
          category: "workout",
          unit: "days",
        }),
      ],
    } as never);

    const [result] = await analyzeGoalPerformance();

    expect(result.completionRate).toBe(29);
    expect(result.currentStreak).toBe(2);
    expect(result.bestStreak).toBe(2);
  });
});

describe("isGoalOnTrack", () => {
  const makeAnalytics = (weeklyProgress: number[], completionRate = 0) =>
    ({
      goalId: "weekly-workouts",
      goalName: "Weekly Workouts",
      category: "workout",
      completionRate,
      averageProgress: 0,
      bestStreak: 0,
      currentStreak: 0,
      trend: "stable",
      weeklyProgress,
      monthlyProgress: [],
    } as never);

  it("is on track when recent weekly progress averages at least 80%", () => {
    // 100, 100, 100, 67 averages ~92: on track even though the
    // current (incomplete) week is only at 67%.
    expect(isGoalOnTrack(makeAnalytics([100, 100, 100, 67]))).toBe(true);
  });

  it("is not on track when recent weekly progress averages below 80%", () => {
    expect(isGoalOnTrack(makeAnalytics([50, 60, 40, 30]))).toBe(false);
  });

  it("falls back to the completion rate with no weekly history", () => {
    expect(isGoalOnTrack(makeAnalytics([], 85))).toBe(true);
    expect(isGoalOnTrack(makeAnalytics([], 40))).toBe(false);
  });
});
