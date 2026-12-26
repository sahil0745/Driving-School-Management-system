# Implementation report

26 December 2026

DriveFlow is built and runs on this computer. All five roles, the booking engine, finance, fleet, licences and dashboards work on a real PostgreSQL database. It has not been deployed. The app stays in email practice mode until you turn on real email.

## Status

| Area | Status |
|---|---|
| Accounts, roles, permissions | Done |
| Enquiries, follow-ups, conversion to learner | Done |
| Courses, enrolments, extra lessons, upgrades | Done |
| Booking, moving, cancelling, conflict checks | Done |
| Lesson feedback, progress, test readiness, mock tests | Done |
| Licences, RTO tests, documents | Done |
| Fleet, breakdowns, replacements, fuel, fines | Done |
| Payments, refunds, invoices, expenses, payouts | Done |
| Dashboards and reports | Done |
| Make.com workflows | Connected and tested. All seven event types ran in practice mode, and one real email (a lesson reminder) was accepted by Gmail on 26 December |
| Gemini features | Working. All four features answered with the real key on 26 December |
| Cloudinary storage | Built, never tried with a real account. Local storage works |
| WhatsApp sending | Built and connected to a Meta test number, switched off. No real message sent yet |
| SMS sending | Not built. Staff copy a draft |
| Deployment | Files ready, nothing deployed |

## What was tested

- **API tests:** 72 of 72 pass. They cover booking rules, two people booking the same slot at once, money, licence rules, permissions, automation and AI fallback.
- **Browser:** the full demonstration from enquiry to owner dashboard, and the forms for each role. The last step of moving a lesson was checked by the API tests, not in the browser.
- **Production mode:** the built site ran with the hosting security headers on this computer.
- **Clean install:** `npm run setup` worked on a fresh copy, and `npm run dev` starts everything.
- **Make:** 9 of 9 live checks pass: seven event types, a repeated event, and a wrong token. Real events from the app also arrived.

There are no automated browser tests.

## Database

One migration, applied. 42 tables. PostgreSQL refuses overlapping lessons for an instructor, vehicle or learner.

## Security

- Passwords are hashed with bcrypt. Access tokens last 15 minutes; the longer session is an httpOnly cookie that scripts cannot read.
- Role and permissions are read from the database on every request.
- Another learner's records return "not found".
- Sign-in, sign-up, password reset, public enquiry and AI requests are rate limited.
- Uploads are checked by content, limited to 5 MB, and opened only after an access check.
- Secrets exist only in `server/.env`. None were found in the built site or the source.
- `npm audit` found no known problems on the day of this report.

This was not an independent security review.

## Known limits

- The Make Free plan allows about 1,000 credits a month, roughly 160 events. The app stops at 15 attempts a day. Real use at this school's size needs a paid plan.
- Email goes out from the Gmail account connected in Make for DriveFlow.
- A school car used on RTO test day is not blocked in the calendar.
- A trial lesson is recorded on the enquiry and does not reserve an instructor or car.
- When Gemini is busy or slow, the app tries a lighter model, then built-in rules. The screen says when rules were used.
- There is no online payment. Staff record payments.
- Without a delivery channel for password-reset links, staff create the link and pass it on.

## Next steps

1. When you are ready, follow [Turning on real email](MAKE.md#turning-on-real-email).
2. Put the project on GitHub and follow [Deployment](DEPLOYMENT.md).
