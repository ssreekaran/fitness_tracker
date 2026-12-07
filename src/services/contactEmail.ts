/**
 * Contact form email notifications — sent straight from the visitor's
 * browser via EmailJS, so enquiries land in Sarmilan's mailbox without
 * any backend.
 *
 * This replaces the Cloud Function added in PR #24
 * (notifyNewContactMessage, Gmail SMTP), which was merged but never
 * deployed — the project would have needed the Blaze pay-as-you-go plan
 * for it, so the free EmailJS route (200 emails/month) is used instead.
 *
 * The service ID, template ID and public key below are public identifiers
 * meant for client-side code — they are safe to commit. No password or
 * private key is involved.
 */
import emailjs from "@emailjs/browser";
import type { ContactMessageInput } from "./contactService";

/** EmailJS service connected to fitness.tracker.00001@gmail.com. */
const EMAILJS_SERVICE_ID = "service_b2qf4ep";
/** "Contact Form Enquiry" template — to fitness.tracker.00001@gmail.com. */
const EMAILJS_TEMPLATE_ID = "template_yq9ut3e";
/** EmailJS public key (Account → General in the dashboard). */
const EMAILJS_PUBLIC_KEY = "6iBqYokD1iyflDuNC";

/**
 * Emails a contact form enquiry to Sarmilan via EmailJS.
 * The enquiry itself is saved to Firestore separately by
 * submitContactMessage — call this only after that save succeeds, so a
 * failed email never loses the enquiry.
 */
export const sendContactEnquiryEmail = async (
  input: ContactMessageInput
): Promise<void> => {
  await emailjs.send(
    EMAILJS_SERVICE_ID,
    EMAILJS_TEMPLATE_ID,
    {
      from_name: input.name.trim(),
      reply_to: input.email.trim(),
      subject: (input.subject ?? "").trim() || "Contact Form Submission",
      message: input.message.trim(),
    },
    { publicKey: EMAILJS_PUBLIC_KEY }
  );
};
