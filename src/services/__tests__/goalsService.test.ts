import { vi, describe, it, expect, beforeEach } from "vitest";

// vi.mock factories are hoisted, so everything they reference must come
// from vi.hoisted. Mock Timestamp: the service uses `instanceof
// Timestamp`, static Timestamp.now()/fromDate(), and instance toDate().
const {
  MockTimestamp,
  mockGetDoc,
  mockSetDoc,
  mockDoc,
  mockShowAchievementUnlock,
  mockShowLevelUp,
} = vi.hoisted(() => {
  class MockTimestamp {
    constructor(private date: Date) {}
    toDate(): Date {
      return this.date;
    }
    static now(): MockTimestamp {
      return new MockTimestamp(new Date("2026-12-01T12:00:00Z"));
    }
    static fromDate(date: Date): MockTimestamp {
      return new MockTimestamp(date);
    }
  }
  return {
    MockTimestamp,
    mockGetDoc: vi.fn(),
    mockSetDoc: vi.fn(),
    mockDoc: vi.fn(() => ({ id: "test-user" })),
    mockShowAchievementUnlock: vi.fn(),
    mockShowLevelUp: vi.fn(),
  };
});

vi.mock("firebase/firestore", () => ({
  doc: mockDoc,
  getDoc: mockGetDoc,
  setDoc: mockSetDoc,
  Timestamp: MockTimestamp,
}));

vi.mock("firebase/auth", () => ({
  getAuth: () => ({ currentUser: { uid: "test-user" } }),
}));

vi.mock("../../firebase", () => ({ db: {} }));

vi.mock("../../utils/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock("../notificationService", () => ({
  notificationService: {
    showAchievementUnlock: mockShowAchievementUnlock,
    showLevelUp: mockShowLevelUp,
  },
}));

import { checkAchievements, getUserGoals, unlockAchievement } from "../goalsService";

// Stored userGoals doc as Firestore actually returns it: locked
// achievements have NO unlockedAt key at all.
const storedGoals = (): Record<string, unknown> => ({
  userId: "test-user",
  weeklyWorkoutTarget: 3,
  weeklyGoalThreshold: 2,
  goalTrackingWeeks: 4,
  totalPoints: 0,
  level: 1,
  createdAt: new MockTimestamp(new Date("2026-12-01T12:00:00Z")),
  updatedAt: new MockTimestamp(new Date("2026-12-01T12:00:00Z")),
  achievements: [
    {
      id: "first_workout",
      name: "Getting Started",
      description: "Complete your first workout",
      icon: "🏃‍♂️",
      type: "milestone",
      category: "workout",
      requirement: { type: "total", value: 1 },
      points: 10,
      isUnlocked: false,
      rarity: "common",
    },
    {
      id: "week_streak",
      name: "Consistent Performer",
      description: "Maintain a 7-day workout streak",
      icon: "🔥",
      type: "streak",
      category: "workout",
      requirement: { type: "streak", value: 7 },
      points: 50,
      isUnlocked: false,
      rarity: "rare",
    },
    {
      id: "month_goal",
      name: "Monthly Champion",
      description: "Complete your monthly workout goal",
      icon: "🏆",
      type: "milestone",
      category: "workout",
      requirement: { type: "consistency", value: 80, period: "month" },
      points: 100,
      isUnlocked: false,
      rarity: "epic",
    },
    {
      id: "calorie_crusher",
      name: "Calorie Crusher",
      description: "Burn 5000 calories in a week",
      icon: "🔥",
      type: "milestone",
      category: "calories",
      requirement: { type: "total", value: 5000, period: "week" },
      points: 75,
      isUnlocked: false,
      rarity: "rare",
    },
    {
      id: "early_bird",
      name: "Early Bird",
      description: "Complete 10 morning workouts (before 9 AM)",
      icon: "🌅",
      type: "special",
      category: "workout",
      requirement: { type: "morning", value: 10 },
      points: 30,
      isUnlocked: false,
      rarity: "common",
    },
  ],
  customGoals: [],
});

const hasUndefinedDeep = (value: unknown): boolean => {
  if (value === undefined) return true;
  if (Array.isArray(value)) return value.some(hasUndefinedDeep);
  if (value !== null && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).some(
      hasUndefinedDeep
    );
  }
  return false;
};

describe("goalsService achievement unlock persistence", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSetDoc.mockResolvedValue(undefined);
  });

  it("getUserGoals does not materialize unlockedAt: undefined for locked achievements", async () => {
    mockGetDoc.mockResolvedValue({ exists: () => true, id: "test-user", data: storedGoals });
    const goals = await getUserGoals();
    const locked = goals.achievements.find((a) => a.id === "first_workout");
    expect(locked?.isUnlocked).toBe(false);
    // The key must be absent, not present-with-undefined: Firestore
    // rejects undefined values on write, which is what broke unlocks.
    expect("unlockedAt" in (locked as object)).toBe(false);
    expect(hasUndefinedDeep(goals)).toBe(false);
  });

  it("checkAchievements persists the first-workout unlock with no undefined values in the write", async () => {
    // First getUserGoals call (inside checkAchievements) returns the
    // stored doc; unlockAchievement re-reads it; updateUserGoals reads
    // it again and then returns fresh data.
    mockGetDoc.mockResolvedValue({ exists: () => true, id: "test-user", data: storedGoals });
    const unlocked = await checkAchievements({
      totalWorkouts: 1,
      currentStreak: 0,
      completionRate: 0,
    });

    expect(unlocked.map((a) => a.id)).toEqual(["first_workout"]);
    expect(mockSetDoc).toHaveBeenCalled();
    const written = mockSetDoc.mock.calls[0][1] as {
      achievements: Array<{ id: string; isUnlocked: boolean }>;
      totalPoints: number;
    };
    expect(hasUndefinedDeep(written)).toBe(false);
    expect(
      written.achievements.find((a) => a.id === "first_workout")?.isUnlocked
    ).toBe(true);
    expect(written.totalPoints).toBe(10);
  });

  it("unlockAchievement only shows the toast after the write succeeds", async () => {
    mockGetDoc.mockResolvedValue({ exists: () => true, id: "test-user", data: storedGoals });
    mockSetDoc.mockRejectedValueOnce(new Error("permission-denied"));

    await expect(unlockAchievement("first_workout")).rejects.toThrow(
      "Failed to unlock achievement"
    );
    // No toast for an unlock that never persisted.
    expect(mockShowAchievementUnlock).not.toHaveBeenCalled();
  });

  it("unlockAchievement shows the toast once the write succeeds", async () => {
    mockGetDoc.mockResolvedValue({ exists: () => true, id: "test-user", data: storedGoals });
    await unlockAchievement("first_workout");
    expect(mockShowAchievementUnlock).toHaveBeenCalledWith(
      "Getting Started",
      10,
      "🏃‍♂️"
    );
  });

  it("Early Bird does not unlock on total workouts alone", async () => {
    mockGetDoc.mockResolvedValue({ exists: () => true, id: "test-user", data: storedGoals });
    // 14 workouts total, but only 9 before 9 AM: the reported bug
    // unlocked Early Bird after any 10th workout.
    const unlocked = await checkAchievements({
      totalWorkouts: 14,
      currentStreak: 1,
      completionRate: 0,
      morningWorkouts: 9,
    });
    expect(unlocked.map((a) => a.id)).not.toContain("early_bird");
  });

  it("Early Bird unlocks with 10 morning workouts", async () => {
    mockGetDoc.mockResolvedValue({ exists: () => true, id: "test-user", data: storedGoals });
    const unlocked = await checkAchievements({
      totalWorkouts: 10,
      currentStreak: 1,
      completionRate: 0,
      morningWorkouts: 10,
    });
    expect(unlocked.map((a) => a.id)).toContain("early_bird");
  });

  it("Consistent Performer unlocks on a past 7-day best streak", async () => {
    mockGetDoc.mockResolvedValue({ exists: () => true, id: "test-user", data: storedGoals });
    // Current streak is only 1 (rest day broke it), but the best
    // streak is 19 days: achievements are earned once, so a streak
    // held in the past counts.
    const unlocked = await checkAchievements({
      totalWorkouts: 21,
      currentStreak: 1,
      bestStreak: 19,
      completionRate: 0,
    });
    expect(unlocked.map((a) => a.id)).toContain("week_streak");
  });

  it("Consistent Performer stays locked when neither streak reaches 7 days", async () => {
    mockGetDoc.mockResolvedValue({ exists: () => true, id: "test-user", data: storedGoals });
    const unlocked = await checkAchievements({
      totalWorkouts: 6,
      currentStreak: 2,
      bestStreak: 3,
      completionRate: 0,
    });
    expect(unlocked.map((a) => a.id)).not.toContain("week_streak");
  });

  it("Calorie Crusher unlocks on 5000 calories in a week", async () => {
    mockGetDoc.mockResolvedValue({ exists: () => true, id: "test-user", data: storedGoals });
    const unlocked = await checkAchievements({
      totalWorkouts: 5,
      currentStreak: 1,
      completionRate: 0,
      weeklyCalories: 5200,
    });
    expect(unlocked.map((a) => a.id)).toContain("calorie_crusher");
  });

  it("Monthly Champion unlocks at 80% monthly completion", async () => {
    mockGetDoc.mockResolvedValue({ exists: () => true, id: "test-user", data: storedGoals });
    const unlocked = await checkAchievements({
      totalWorkouts: 20,
      currentStreak: 1,
      completionRate: 85,
    });
    expect(unlocked.map((a) => a.id)).toContain("month_goal");
  });

  it("checkAchievements does not re-unlock an already unlocked achievement", async () => {
    const data = storedGoals();
    const achievements = data.achievements as Array<Record<string, unknown>>;
    achievements[0] = {
      ...achievements[0],
      isUnlocked: true,
      unlockedAt: new MockTimestamp(new Date("2026-12-01T13:35:00Z")),
    };
    mockGetDoc.mockResolvedValue({ exists: () => true, id: "test-user", data });
    const unlocked = await checkAchievements({
      totalWorkouts: 5,
      currentStreak: 0,
      completionRate: 0,
    });
    expect(unlocked).toEqual([]);
    expect(mockSetDoc).not.toHaveBeenCalled();
  });
});
