import { describe, it, expect, beforeEach, vi } from "vitest";
import emailjs from "@emailjs/browser";
import { sendContactEnquiryEmail } from "../contactEmail";

vi.mock("@emailjs/browser", () => ({
  default: {
    send: vi.fn(() => Promise.resolve({ status: 200, text: "OK" })),
  },
}));

const mockedSend = vi.mocked(emailjs.send);

describe("sendContactEnquiryEmail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends the enquiry with the EmailJS service, template and public key", async () => {
    await sendContactEnquiryEmail({
      name: "Test User",
      email: "test@example.com",
      subject: "App feedback",
      message: "Love the app!",
    });

    expect(mockedSend).toHaveBeenCalledWith(
      "service_b2qf4ep",
      "template_yq9ut3e",
      {
        from_name: "Test User",
        reply_to: "test@example.com",
        subject: "App feedback",
        message: "Love the app!",
      },
      { publicKey: "6iBqYokD1iyflDuNC" }
    );
  });

  it("defaults the subject when none is given", async () => {
    await sendContactEnquiryEmail({
      name: "Test User",
      email: "test@example.com",
      message: "Hello",
    });

    expect(mockedSend).toHaveBeenCalledWith(
      "service_b2qf4ep",
      "template_yq9ut3e",
      expect.objectContaining({ subject: "Contact Form Submission" }),
      { publicKey: "6iBqYokD1iyflDuNC" }
    );
  });

  it("throws when the EmailJS send fails", async () => {
    mockedSend.mockRejectedValueOnce(new Error("EmailJS down"));

    await expect(
      sendContactEnquiryEmail({
        name: "Test User",
        email: "test@example.com",
        subject: "Hi",
        message: "Hello",
      })
    ).rejects.toThrow("EmailJS down");
  });
});
