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
| Interface redesign, all screens | Done |
| Make.com workflows | Connected and tested. All seven event types ran in practice mode, and one real email (a lesson reminder) was accepted by Gmail on 26 December |
| Gemini features | Working. All four features answered with the real key on 26 December |
| Cloudinary storage | Built, never tried with a real account. Local storage works |
| WhatsApp sending | Built and connected to a Meta test number, switched off. No real message sent yet |
| SMS sending | Not built. Staff copy a draft |
| Deployment | Files ready, nothing deployed |

## Interface

The whole interface was redesigned on 26 December in graphite, white and vermilion, with the Manrope and Inter typefaces served by the app itself.

- `/login` is a role page. Each role has its own sign-in page: `/login/owner`, `/login/staff`, `/login/instructor`, `/login/learner` and `/login/parent`. The page only sets the look. The server decides what an account can open.
- Each role has its own home page. The calendar has day and week views, and a list by day on phones.
- Flowcharts for enquiries, joining, lessons, licences, breakdowns and automation are drawn from real records.
- Light and dark themes. Invoices always print on white, without the menus.
- The photographs and the learner car are AI-generated. They do not show real people, staff or vehicles.
- Pictures of the new screens, with a before and after, are in [screenshots](screenshots).

## What was tested

- **API tests:** 72 of 72 pass. They cover booking rules, two people booking the same slot at once, money, licence rules, permissions, automation and AI fallback.
- **Browser:** the full demonstration from enquiry to owner dashboard, and the forms for each role, including moving, cancelling, starting and completing a lesson. Also the notification bell, learner search, themes and menu size.
- **Screen sizes:** the main pages were checked in Chrome at 14 widths, from 320 to 1920 pixels. None scrolls sideways.
- **Keyboard:** the role page, learner sign-in, owner dashboard, booking dialog and finance tabs were used with the keyboard only.
- **Production mode:** the built site ran with the hosting security headers on this computer.
- **Clean install:** `npm run setup` worked on a fresh copy, and `npm run dev` starts everything.
- **Make:** 9 of 9 live checks pass: seven event types, a repeated event, and a wrong token. Real events from the app also arrived.

There are no automated browser tests.

### Speed

Measured with Lighthouse 13.9.1 on this computer, with the production build. The phone figures simulate a slow phone and network, and change a little from run to run.

| Page | Performance | Accessibility | Best practices | Largest item shown after |
|---|---|---|---|---|
| Role page, phone | 90 to 100 | 100 | 96 | 1.0 to 3.5 s |
| Learner sign-in, phone | 98, once 69 | 100 | 96 | 2.2 s |
| Learner home, phone | 88 to 94 | 100 | 100 | 2.8 to 3.3 s |
| Role page, desktop | 100 | 100 | 96 | 0.7 s |
| Owner home, desktop | 100 | 100 | 100 | 0.8 s |

The single 69 came from a pause that Lighthouse could not link to the app's code. Two repeat runs gave 98.

The sign-in pages lose four points in best practices because the browser logs a "401" when the app asks whether someone is already signed in. This is expected.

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
