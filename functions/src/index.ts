/**
 * Cloud Functions for the Fitness Tracker app.
 *
 * notifyNewContactMessage: when a visitor submits the Contact Us form, the
 * enquiry is saved to the `contactMessages` collection (see
 * src/services/contactService.ts). This function emails the enquiry to
 * Sarmilan so it lands in his mailbox instead of only sitting in Firestore.
 *
 * Gmail credentials are NOT in this repo. They come from Firebase Functions
 * secrets (see functions/README.md):
 *   - GMAIL_USER: the Gmail account that sends the email
 *     (fitness.tracker.00001@gmail.com)
 *   - GMAIL_APP_PASSWORD: a Gmail app password for that account
 *
 * Sending goes through Gmail SMTP (smtp.gmail.com:465). No password, app
 * password, or other secret value is stored anywhere in this repository.
 */
import { initializeApp } from "firebase-admin/app";
import * as logger from "firebase-functions/logger";
import { defineSecret } from "firebase-functions/params";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import nodemailer from "nodemailer";

initializeApp();

const gmailUser = defineSecret("GMAIL_USER");
const gmailAppPassword = defineSecret("GMAIL_APP_PASSWORD");

/** Mailbox that receives the enquiry notifications. */
const NOTIFY_TO = "fitness.tracker.00001@gmail.com";
/** Sender used when the GMAIL_USER secret is not set (e.g. emulator runs). */
const DEFAULT_GMAIL_USER = "fitness.tracker.00001@gmail.com";

type Secret = ReturnType<typeof defineSecret>;

/**
 * Reads a secret, falling back to `fallback` when it is not set (local
 * emulator runs). In production the secrets are required at deploy time.
 */
function secretValue(secret: Secret, fallback: string): string {
  try {
    return secret.value() || fallback;
  } catch {
    return fallback;
  }
}

interface ContactMessageData {
  name?: unknown;
  email?: unknown;
  subject?: unknown;
  message?: unknown;
}

function asText(value: unknown, fallback: string): string {
  return typeof value === "string" && value.length > 0 ? value : fallback;
}

/**
 * Emails Sarmilan whenever a new contact form enquiry is saved to Firestore.
 */
export const notifyNewContactMessage = onDocumentCreated(
  {
    document: "contactMessages/{messageId}",
    secrets: [gmailUser, gmailAppPassword],
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) {
      logger.warn("notifyNewContactMessage: event had no document data.");
      return;
    }

    const data = snapshot.data() as ContactMessageData;
    const name = asText(data.name, "(no name)");
    const email = asText(data.email, "(no email)");
    const subject = asText(data.subject, "Contact Form Submission");
    const message = asText(data.message, "");

    const sender = secretValue(gmailUser, DEFAULT_GMAIL_USER);
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: sender,
        pass: secretValue(gmailAppPassword, ""),
      },
    });

    await transporter.sendMail({
      from: `"Fitness Tracker" <${sender}>`,
      to: NOTIFY_TO,
      replyTo: email !== "(no email)" ? email : undefined,
      subject: `New Fitness Tracker enquiry: ${subject}`,
      text: [
        "A new enquiry was submitted on the Fitness Tracker contact form.",
        "",
        `Name: ${name}`,
        `Email: ${email}`,
        `Subject: ${subject}`,
        "",
        "Message:",
        message,
        "",
        `Enquiry ID: ${event.params.messageId}`,
        "View it in Firestore: contactMessages collection, Firebase console.",
      ].join("\n"),
    });

    logger.info(
      `Emailed ${NOTIFY_TO} about contact enquiry ${event.params.messageId}.`
    );
  }
);
