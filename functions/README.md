# Fitness Tracker — Cloud Functions

## What this does

`notifyNewContactMessage` watches the Firestore `contactMessages` collection
(the Contact Us form saves enquiries there — see
`src/services/contactService.ts`). Every time a new enquiry is created, it
sends an email to **fitness.tracker.00001@gmail.com** with the visitor's name,
email, subject, and message, so enquiries land in the mailbox instead of only
sitting in Firestore.

Sending goes through Gmail SMTP (`smtp.gmail.com`, port 465). The email is
sent from the Gmail account itself, and replies go to the visitor (`Reply-To`
is set to the visitor's email address).

## Secrets — nothing secret lives in this repo

The Gmail credentials are Firebase Functions secrets. They are **never**
hardcoded and must never be committed:

| Secret               | Value                                            |
| -------------------- | ------------------------------------------------ |
| `GMAIL_USER`         | `fitness.tracker.00001@gmail.com`               |
| `GMAIL_APP_PASSWORD` | A Gmail app password for that account (see below) |

Set them from the repo root with the Firebase CLI:

```bash
firebase functions:secrets:set GMAIL_USER
# when prompted, enter: fitness.tracker.00001@gmail.com

firebase functions:secrets:set GMAIL_APP_PASSWORD
# when prompted, paste the 16-character app password
```

## Creating the Gmail app password (do this yourself)

An app password only works if 2-Step Verification is on for the account:

1. Sign in to Google as **fitness.tracker.00001@gmail.com**.
2. Go to Google Account → **Security** → **2-Step Verification** and turn it
   on (if it is not already on).
3. Go to Google Account → **Security** → **App passwords**.
4. Create a new app password (app: Mail, device: Other — name it
   "Fitness Tracker").
5. Google shows a 16-character password. Copy it and use it in the
   `GMAIL_APP_PASSWORD` secret above. Keep it private — never paste it into
   chat, a file, or a pull request. If it ever leaks, revoke it in the same
   App passwords screen and make a new one.

## Deploy

From the repo root (requires the Firebase CLI and access to the
`fitness-tracker-clean` project):

```bash
cd functions && npm install && npm run build && cd ..
firebase deploy --only functions
```

The `predeploy` hook in `firebase.json` rebuilds the TypeScript before each
deploy. Check the function afterwards with `firebase functions:log`, and test
it by submitting an enquiry on the live contact form — the email should arrive
at fitness.tracker.00001@gmail.com.

## Billing note

Calling Gmail SMTP is an external (non-Google) call, so the Firebase project
may need the **Blaze pay-as-you-go plan** for Cloud Functions to reach it.
Check the billing page in the Firebase console before deploying; this README
does not state a price, and the function itself sends only a handful of
emails (one per enquiry).

## Local development

```bash
cd functions
npm install
npm run build
firebase emulators:start --only functions
```

The emulator uses the `DEFAULT_GMAIL_USER` fallback for the sender when the
`GMAIL_USER` secret is not set, and an empty app password — so local runs
will fail at the SMTP step unless the secrets are also set for the emulator
(`firebase functions:secrets:set` works for local runs too).
