import { describe, it, expect, beforeEach, vi } from "vitest";
import { addDoc } from "firebase/firestore";
import { submitContactMessage } from "../contactService";

const mockedAddDoc = vi.mocked(addDoc);

describe("submitContactMessage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("saves the enquiry with trimmed fields and a createdAt timestamp", async () => {
    const id = await submitContactMessage({
      name: "  Test User ",
      email: " test@example.com ",
      subject: "  App feedback ",
      message: "  Love the app! ",
    });

    expect(id).toBe("mock-id");
    expect(mockedAddDoc).toHaveBeenCalledTimes(1);
    const [, data] = mockedAddDoc.mock.calls[0] as unknown as [
      unknown,
      Record<string, unknown>,
    ];
    expect(data.name).toBe("Test User");
    expect(data.email).toBe("test@example.com");
    expect(data.subject).toBe("App feedback");
    expect(data.message).toBe("Love the app!");
    expect(data.createdAt).toBeDefined();
  });

  it("defaults an empty subject to 'Contact Form Submission'", async () => {
    await submitContactMessage({
      name: "Test User",
      email: "test@example.com",
      subject: "   ",
      message: "Hello",
    });

    const [, data] = mockedAddDoc.mock.calls[0] as unknown as [
      unknown,
      Record<string, unknown>,
    ];
    expect(data.subject).toBe("Contact Form Submission");
  });

  it("rejects when a required field is missing", async () => {
    await expect(
      submitContactMessage({
        name: "Test User",
        email: "test@example.com",
        message: "   ",
      })
    ).rejects.toThrow(/required/i);
    expect(mockedAddDoc).not.toHaveBeenCalled();
  });

  it("rejects an email without an @", async () => {
    await expect(
      submitContactMessage({
        name: "Test User",
        email: "not-an-email",
        message: "Hello",
      })
    ).rejects.toThrow(/valid email/i);
    expect(mockedAddDoc).not.toHaveBeenCalled();
  });
});
