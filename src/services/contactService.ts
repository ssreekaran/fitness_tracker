/**
 * Contact form submissions — saved to Firestore so enquiries are actually
 * delivered instead of relying on the visitor's mail app.
 *
 * The Contact Us page used to open a `mailto:` link on submit and show a
 * success message whether or not any mail client opened, so visitors
 * without a mail app configured lost their message entirely. Submissions
 * are now stored in the `contactMessages` collection, which Sarmilan can
 * read in the Firebase console (Firestore Database → contactMessages).
 *
 * NOTE: the live Firestore rules do not allow public writes to this
 * collection yet. Until the rule below is published in the Firebase
 * console (Firestore Database → Rules), writes will be denied and the
 * form will show an error instead of a false success:
 *
 *   match /contactMessages/{messageId} {
 *     allow create: if request.resource.data.keys().hasAll(['name', 'email', 'message', 'createdAt'])
 *       && request.resource.data.name is string
 *       && request.resource.data.name.size() > 0
 *       && request.resource.data.name.size() <= 100
 *       && request.resource.data.email is string
 *       && request.resource.data.email.size() > 0
 *       && request.resource.data.email.size() <= 254
 *       && request.resource.data.subject is string
 *       && request.resource.data.subject.size() <= 200
 *       && request.resource.data.message is string
 *       && request.resource.data.message.size() > 0
 *       && request.resource.data.message.size() <= 5000;
 *     allow read, update, delete: if false;
 *   }
 */
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";

export interface ContactMessageInput {
  name: string;
  email: string;
  subject?: string;
  message: string;
}

const MAX_NAME_LENGTH = 100;
const MAX_EMAIL_LENGTH = 254;
const MAX_SUBJECT_LENGTH = 200;
const MAX_MESSAGE_LENGTH = 5000;

/**
 * Saves a contact form enquiry to the `contactMessages` collection.
 * Works for signed-out visitors — no user id is attached.
 * Throws if the required fields are missing or the write fails.
 */
export const submitContactMessage = async (
  input: ContactMessageInput
): Promise<string> => {
  const name = input.name.trim();
  const email = input.email.trim();
  const subject = (input.subject ?? "").trim();
  const message = input.message.trim();

  if (!name || !email || !message) {
    throw new Error("Name, email and message are required.");
  }
  if (!email.includes("@")) {
    throw new Error("Please enter a valid email address.");
  }

  const docRef = await addDoc(collection(db, "contactMessages"), {
    name: name.slice(0, MAX_NAME_LENGTH),
    email: email.slice(0, MAX_EMAIL_LENGTH),
    subject: subject
      ? subject.slice(0, MAX_SUBJECT_LENGTH)
      : "Contact Form Submission",
    message: message.slice(0, MAX_MESSAGE_LENGTH),
    createdAt: serverTimestamp(),
  });

  return docRef.id;
};
