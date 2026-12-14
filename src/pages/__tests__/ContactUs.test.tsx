import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderWithoutRouter, screen, waitFor } from "../../utils/test-utils";
import userEvent from "@testing-library/user-event";
import ContactUs from "../ContactUs";
import { submitContactMessage } from "../../services/contactService";
import { sendContactEnquiryEmail } from "../../services/contactEmail";

vi.mock("../../services/contactService", () => ({
  submitContactMessage: vi.fn(() => Promise.resolve("mock-message-id")),
}));

vi.mock("../../services/contactEmail", () => ({
  sendContactEnquiryEmail: vi.fn(() => Promise.resolve()),
}));

const mockedSubmit = vi.mocked(submitContactMessage);
const mockedEmailSend = vi.mocked(sendContactEnquiryEmail);

const fillForm = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByLabelText(/your name/i), "Test User");
  await user.type(screen.getByLabelText(/email address/i), "test@example.com");
  await user.type(screen.getByLabelText(/subject/i), "App feedback");
  await user.type(screen.getByLabelText(/your message/i), "Love the app!");
};

describe("ContactUs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("saves the enquiry and shows a received message on success", async () => {
    const user = userEvent.setup();
    renderWithoutRouter(<ContactUs />);

    await fillForm(user);
    await user.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() =>
      expect(mockedSubmit).toHaveBeenCalledWith({
        name: "Test User",
        email: "test@example.com",
        subject: "App feedback",
        message: "Love the app!",
      })
    );

    expect(
      await screen.findByText(/your message has been received/i)
    ).toBeInTheDocument();
    // The enquiry is also emailed via EmailJS after the Firestore save
    expect(mockedEmailSend).toHaveBeenCalledWith({
      name: "Test User",
      email: "test@example.com",
      subject: "App feedback",
      message: "Love the app!",
    });
    // Form is cleared after a successful submit
    expect(screen.getByLabelText(/your name/i)).toHaveValue("");
    expect(screen.getByLabelText(/your message/i)).toHaveValue("");
  });

  it("still shows success when the email send fails but the save worked", async () => {
    mockedEmailSend.mockRejectedValueOnce(new Error("EmailJS down"));
    const user = userEvent.setup();
    renderWithoutRouter(<ContactUs />);

    await fillForm(user);
    await user.click(screen.getByRole("button", { name: /send message/i }));

    // The enquiry is saved in Firestore, so nothing is lost
    expect(
      await screen.findByText(/your message has been received/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/couldn't send your message/i)
    ).not.toBeInTheDocument();
    // Form is cleared after a successful submit
    expect(screen.getByLabelText(/your name/i)).toHaveValue("");
    expect(screen.getByLabelText(/your message/i)).toHaveValue("");
  });

  it("shows an error and no success message when saving fails", async () => {
    mockedSubmit.mockRejectedValueOnce(new Error("Firestore denied"));
    const user = userEvent.setup();
    renderWithoutRouter(<ContactUs />);

    await fillForm(user);
    await user.click(screen.getByRole("button", { name: /send message/i }));

    expect(
      await screen.findByText(/couldn't send your message/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/your message has been received/i)
    ).not.toBeInTheDocument();
    // The email is only sent after a successful save
    expect(mockedEmailSend).not.toHaveBeenCalled();
    // The visitor's text is kept so they can retry
    expect(screen.getByLabelText(/your message/i)).toHaveValue(
      "Love the app!"
    );
  });

  it("does not submit when required fields are empty", async () => {
    const user = userEvent.setup();
    renderWithoutRouter(<ContactUs />);

    await user.click(screen.getByRole("button", { name: /send message/i }));

    expect(mockedSubmit).not.toHaveBeenCalled();
    expect(
      screen.queryByText(/your message has been received/i)
    ).not.toBeInTheDocument();
  });
});
