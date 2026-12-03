import { renderWithoutRouter, screen } from "../../utils/test-utils";
import { describe, it, expect } from "vitest";
import AchievementsSection from "../fitness/AchievementsSection";
import type { Achievement } from "../../services/goalsService";

const unlockedAchievement: Achievement = {
  id: "first_workout",
  name: "Getting Started",
  description: "Complete your first workout",
  icon: "🏃‍♂️",
  type: "milestone",
  category: "workout",
  requirement: { type: "total", value: 1 },
  points: 10,
  isUnlocked: true,
  unlockedAt: new Date("2026-12-01T13:35:00"),
  rarity: "common",
};

const lockedAchievement: Achievement = {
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
};

describe("AchievementsSection", () => {
  it("shows unlocked and locked achievements with points and state", () => {
    renderWithoutRouter(
      <AchievementsSection
        achievements={[unlockedAchievement, lockedAchievement]}
        totalPoints={10}
        level={1}
      />
    );

    expect(screen.getByText("Achievements")).toBeInTheDocument();
    expect(screen.getByText("Getting Started")).toBeInTheDocument();
    expect(screen.getByText("Consistent Performer")).toBeInTheDocument();
    expect(screen.getByText("Unlocked · 10 points")).toBeInTheDocument();
    expect(screen.getByText("Locked · 50 points")).toBeInTheDocument();
    expect(screen.getByText("1/2 unlocked")).toBeInTheDocument();
    expect(screen.getByText(/Level 1/)).toBeInTheDocument();
    // "10 points" appears twice: in the Level summary and on the
    // unlocked achievement's tag.
    expect(screen.getAllByText(/10 points/)).toHaveLength(2);
  });

  it("shows the unlock date for unlocked achievements", () => {
    renderWithoutRouter(
      <AchievementsSection
        achievements={[unlockedAchievement]}
        totalPoints={10}
        level={1}
      />
    );

    expect(screen.getByText(/Unlocked: 12\/1\/2026/)).toBeInTheDocument();
  });

  it("shows an empty state when there are no achievements", () => {
    renderWithoutRouter(
      <AchievementsSection achievements={[]} totalPoints={0} level={1} />
    );

    expect(screen.getByText("0/0 unlocked")).toBeInTheDocument();
    expect(
      screen.getByText(/No achievements yet/)
    ).toBeInTheDocument();
  });
});
