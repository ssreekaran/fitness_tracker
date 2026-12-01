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
