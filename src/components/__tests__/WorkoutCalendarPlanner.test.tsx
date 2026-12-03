import { renderWithoutRouter, screen, waitFor } from "../../utils/test-utils";
import userEvent from "@testing-library/user-event";
import { vi, describe, it, expect, beforeEach } from "vitest";
import WorkoutCalendarPlanner from "../fitness/WorkoutCalendarPlanner";
import {
  getUserWorkouts,
  deleteWorkout,
} from "../../services/workoutService";

// Mock the workout service (Firebase-backed in production)
vi.mock("../../services/workoutService", () => ({
  saveWorkout: vi.fn(() => Promise.resolve({})),
  getUserWorkouts: vi.fn(),
  deleteWorkout: vi.fn(() => Promise.resolve()),
}));

// Mock the in-app notification service
vi.mock("../../services/notificationService", () => ({
  notificationService: { show: vi.fn() },
}));

// The planner only uses Timestamp for an instanceof check on loaded dates;
// the mocked service returns real Dates, so a minimal stand-in is enough.
vi.mock("firebase/firestore", () => ({
  Timestamp: class Timestamp {
    static fromDate(date: Date) {
      return date as unknown as Timestamp;
    }
    toDate() {
      return new Date();
    }
  },
}));

// jsdom does not implement document.elementFromPoint, which
// react-big-calendar's drag-selection handler calls on mousedown when the
// calendar is clicked. Without this the clicks throw uncaught errors.
if (typeof document.elementFromPoint !== "function") {
  document.elementFromPoint = () => null;
}

const mockGetUserWorkouts = vi.mocked(getUserWorkouts);
const mockDeleteWorkout = vi.mocked(deleteWorkout);

const titledWorkout = () => ({
  id: "w1",
  userId: "test-user",
  exercise: "Running",
  title: "Morning Run",
  duration: 30,
  caloriesBurned: 280,
  date: new Date(),
});

describe("WorkoutCalendarPlanner", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows a saved custom title on the calendar tile, not just the exercise type", async () => {
    mockGetUserWorkouts.mockResolvedValue([titledWorkout()]);

    renderWithoutRouter(<WorkoutCalendarPlanner userWeight={70} />);

    expect(await screen.findByText("Morning Run")).toBeInTheDocument();
  });

  it("falls back to the exercise type for workouts saved without a title", async () => {
    const { title, ...untitled } = titledWorkout();
    void title;
    mockGetUserWorkouts.mockResolvedValue([untitled]);

    renderWithoutRouter(<WorkoutCalendarPlanner userWeight={70} />);

    expect(await screen.findByText("Running")).toBeInTheDocument();
  });

  it("shows the custom title in the Edit dialog", async () => {
    mockGetUserWorkouts.mockResolvedValue([titledWorkout()]);
    const user = userEvent.setup();

    renderWithoutRouter(<WorkoutCalendarPlanner userWeight={70} />);

    await user.click(await screen.findByText("Morning Run"));

    await waitFor(() => {
      expect(screen.getByText("Edit Workout")).toBeInTheDocument();
    });
    const titleInput = screen.getByPlaceholderText(
      "Enter workout name"
    ) as HTMLInputElement;
    expect(titleInput.value).toBe("Morning Run");
  });

  it("asks for confirmation before deleting and closes the Edit dialog after delete", async () => {
    mockGetUserWorkouts.mockResolvedValue([titledWorkout()]);
    const user = userEvent.setup();

    renderWithoutRouter(<WorkoutCalendarPlanner userWeight={70} />);

    await user.click(await screen.findByText("Morning Run"));
    await waitFor(() => {
      expect(screen.getByText("Edit Workout")).toBeInTheDocument();
    });

    // Clicking Delete must only open the confirmation, not delete yet.
    await user.click(screen.getByRole("button", { name: /^Delete$/ }));
    await waitFor(() => {
      expect(screen.getByText(/Are you sure you want to delete/)).toBeInTheDocument();
    });
    expect(mockDeleteWorkout).not.toHaveBeenCalled();

    // Confirming deletes the workout and closes the Edit dialog.
    await user.click(
      screen.getByRole("button", { name: "Delete Workout" })
    );
    await waitFor(() => {
      expect(mockDeleteWorkout).toHaveBeenCalledWith("w1");
    });
    await waitFor(() => {
      expect(screen.queryByText("Edit Workout")).not.toBeInTheDocument();
    });
  });

  it("cancelling the delete confirmation leaves the workout alone", async () => {
    mockGetUserWorkouts.mockResolvedValue([titledWorkout()]);
    const user = userEvent.setup();

    renderWithoutRouter(<WorkoutCalendarPlanner userWeight={70} />);

    await user.click(await screen.findByText("Morning Run"));
    await waitFor(() => {
      expect(screen.getByText("Edit Workout")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^Delete$/ }));
    await waitFor(() => {
      expect(screen.getByText(/Are you sure you want to delete/)).toBeInTheDocument();
    });

    // Both the Edit dialog and the confirmation dialog have a Cancel button;
    // the confirmation dialog renders after it in the DOM, so its Cancel is last.
    const cancelButtons = screen.getAllByRole("button", { name: "Cancel" });
    await user.click(cancelButtons[cancelButtons.length - 1]);
    expect(mockDeleteWorkout).not.toHaveBeenCalled();
    // The Edit dialog is still open after cancelling.
    expect(screen.getByText("Edit Workout")).toBeInTheDocument();
  });
});
