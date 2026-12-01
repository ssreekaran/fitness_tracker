import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";
import { analyzeGoalPerformance } from "../analyticsService";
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
});
