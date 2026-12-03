import { renderWithoutRouter, screen } from "../../utils/test-utils";
import userEvent from "@testing-library/user-event";
import { vi, describe, it, expect, beforeEach } from "vitest";
import NotificationCenter from "../fitness/NotificationCenter";

const mockClearAll = vi.fn();
const mockRemoveNotification = vi.fn();

let mockNotifications: Array<{
  title: string;
  message: string;
  type: string;
  icon: string;
  duration: number;
}> = [];

// Mock the notification service hook
vi.mock("../../services/notificationService", () => ({
  useNotifications: () => ({
    notifications: mockNotifications,
    removeNotification: mockRemoveNotification,
    clearAll: mockClearAll,
  }),
}));

const notification = (title: string) => ({
  title,
  message: `${title} message`,
  type: "celebration",
  icon: "✅",
  duration: 4000,
});

describe("NotificationCenter dismiss-all", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockNotifications = [];
  });

  it("renders nothing when there are no notifications", () => {
    const { container } = renderWithoutRouter(<NotificationCenter />);
    expect(container.querySelector(".notification-center")).toBeNull();
  });

  it("shows a dismiss-all button that clears the whole stack in one click", async () => {
    mockNotifications = [notification("Workout Logged"), notification("Goal Met")];
    const user = userEvent.setup();

    renderWithoutRouter(<NotificationCenter />);

    expect(screen.getByText("Notifications (2)")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Dismiss all notifications" })
    );
    expect(mockClearAll).toHaveBeenCalledTimes(1);
  });

  it("shows the dismiss-all button even for a single notification", async () => {
    mockNotifications = [notification("Workout Logged")];
    const user = userEvent.setup();

    renderWithoutRouter(<NotificationCenter />);

    // The old "Clear All" button only appears for 2+ notifications, but the
    // dismiss-all button must always be available.
    expect(screen.queryByRole("button", { name: "Clear All" })).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Dismiss all notifications" })
    );
    expect(mockClearAll).toHaveBeenCalledTimes(1);
  });
});
