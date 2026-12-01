import { renderWithoutRouter, screen } from "../../utils/test-utils";
import { vi, describe, it, expect, beforeEach } from "vitest";
import AnalyticsDashboard from "../fitness/AnalyticsDashboard";
import { formatDuration, formatDays } from "../../utils/format";
import { getAnalyticsDashboard } from "../../services/analyticsService";

const mockedGetAnalyticsDashboard = vi.mocked(getAnalyticsDashboard);

const dashboardData = {
  period: "30d",
  workoutTrends: [{ date: "2026-12-01", workouts: 1, calories: 280, duration: 30 }],
  goalAnalytics: [
    {
      goalId: "weekly-workouts",
      goalName: "Weekly Workouts",
      category: "workout",
      completionRate: 33,
      averageProgress: 33,
      bestStreak: 1,
      currentStreak: 1,
      trend: "stable",
      weeklyProgress: [33],
      monthlyProgress: [33],
    },
  ],
  calorieBurnInsights: {
    totalCalories: 280,
    averagePerWorkout: 280,
    averagePerDay: 280,
    bestDay: { date: "2026-12-01", calories: 280 },
    topExercises: [{ exercise: "Running", calories: 280, count: 1 }],
    weeklyTrend: [280],
    monthlyTrend: [280],
  },
  frequencyAnalysis: {
    totalWorkouts: 1,
    averagePerWeek: 1,
    averagePerMonth: 1,
    mostActiveDay: "Tuesday",
    mostActiveHour: 13,
    consistencyScore: 14,
    weeklyDistribution: { Tuesday: 1 },
    hourlyDistribution: { 13: 1 },
  },
  performanceInsights: {
    improvementAreas: [],
    strengths: [],
    recommendations: [],
    riskFactors: [],
    motivationalMessage: "Keep up the great work!",
  },
  streakAnalysis: {
    currentStreak: 1,
    longestStreak: 1,
    streakHistory: [],
  },
  predictiveInsights: {
    weeklyGoalLikelihood: 33,
    monthlyGoalLikelihood: 33,
    suggestedWorkoutDays: ["Tuesday"],
    burnoutRisk: "low",
  },
};

// Mock the analytics service with minimal data
vi.mock("../../services/analyticsService", () => ({
  getAnalyticsDashboard: vi.fn(() => Promise.reject(new Error("No data"))),
}));

// Mock Firebase auth
vi.mock("../../firebase", () => ({
  auth: {
    currentUser: { uid: "test-user" },
  },
}));

describe("AnalyticsDashboard Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders analytics dashboard with loading state", async () => {
    renderWithoutRouter(<AnalyticsDashboard />);

    // Should show loading initially
    expect(
      screen.getByText(/loading your fitness analytics/i)
    ).toBeInTheDocument();
  });

  it("handles service errors gracefully", async () => {
    renderWithoutRouter(<AnalyticsDashboard />);

    // Component should render without crashing even when service fails
    expect(
      screen.getByText(/loading your fitness analytics/i)
    ).toBeInTheDocument();
  });

  it("renders without crashing", () => {
    // Simple smoke test
    expect(() => renderWithoutRouter(<AnalyticsDashboard />)).not.toThrow();
  });

  it("formats short durations in minutes, not rounded hours", () => {
    // A single 30-minute workout used to render as "1h".
    expect(formatDuration(30)).toBe("30 min");
    expect(formatDuration(0)).toBe("0 min");
    expect(formatDuration(59)).toBe("59 min");
    expect(formatDuration(60)).toBe("1h");
    expect(formatDuration(90)).toBe("1h 30m");
  });

  it("pluralizes day counts correctly", () => {
    expect(formatDays(1)).toBe("1 day");
    expect(formatDays(0)).toBe("0 days");
    expect(formatDays(3)).toBe("3 days");
  });

  it("shows 30 min (not 1h) for a single 30-minute workout", async () => {
    mockedGetAnalyticsDashboard.mockResolvedValue(dashboardData as never);
    renderWithoutRouter(<AnalyticsDashboard />);

    expect(await screen.findByText(/Total duration:/)).toBeInTheDocument();
    expect(screen.getByText(/30 min/)).toBeInTheDocument();
    expect(screen.queryByText("1h")).not.toBeInTheDocument();
    // Streak best is singular for 1 day.
    expect(screen.getByText(/Best: 1 day/)).toBeInTheDocument();
  });

  it("shows the live goal completion rate", async () => {
    mockedGetAnalyticsDashboard.mockResolvedValue(dashboardData as never);
    renderWithoutRouter(<AnalyticsDashboard />);

    expect(await screen.findByText("Weekly Workouts")).toBeInTheDocument();
    // "33%" also appears in the Predictions tab (weekly goal likelihood),
    // so assert at least one occurrence rather than exactly one.
    expect(screen.getAllByText("33%").length).toBeGreaterThanOrEqual(1);
  });
});
