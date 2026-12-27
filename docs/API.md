# API reference

Base path `/api`. Every request and reply is JSON, except document upload and download. Generated from the routes on 26 December 2026.

## Signing in

`POST /api/auth/login` returns an access token that lasts 15 minutes. Send it as `Authorization: Bearer <token>`. It also sets an httpOnly cookie, which `POST /api/auth/refresh` uses to issue the next token. The user's role and permissions are read from the database on every request, so a disabled account stops working at once.

## Replies

```json
{ "success": true, "data": {}, "meta": { "page": 1, "pageSize": 20, "total": 57 } }
{ "success": false, "error": { "code": "SLOT_TAKEN", "message": "That slot was just taken. Please choose another." } }
```

| Status | Meaning |
|---|---|
| 400 | The input is not valid; `error.details` lists the fields |
| 401 | Not signed in, or the session ended |
| 403 | Signed in, but not allowed |
| 404 | Not found, or it belongs to someone else |
| 409 | Clashes with something saved already, such as another booking |
| 422 | Breaks a school rule, such as no lessons left |
| 429 | Too many requests |

Money is in whole paise (`750000` is ₹7,500). Dates are `YYYY-MM-DD`; times are ISO 8601. `?` marks an optional field.

## Who can call what

"Own records" means a learner sees only their own data, a parent only linked learners, an instructor only the learners they teach, and staff everyone.

| Role | Permissions |
|---|---|
| Owner | Everything except `lessons.teach` |
| Office staff | `enquiries.manage`, `learners.manage`, `enrolments.manage`, `documents.manage`, `bookings.manage`, `instructors.view`, `vehicles.view`, `vehicles.report`, `licences.manage`, `payments.record`, `reports.view`, `automation.view`, `ai.use` |
| Instructor | `lessons.teach`, `vehicles.report` |
| Learner, parent | None; own records only |

## Shared shapes

| Name | Fields |
|---|---|
| Enquiry | `name, phone, email?, courseId?, vehiclePreference?, hasLearnerLicence?, pickupLocation?, preferredTime?, notes?, contactConsent?` plus `source, followUpDate?, assignedToId?` for staff |
| Learner | `name, email, phone, dateOfBirth?, gender?, address?, pickupLocation?, preferredTime?, prefersWomanInstructor?, holdsDrivingLicence?, contactConsent?, notes?` |
| Enrolment | `learnerId, courseId, lessons?` |
| Lesson feedback | `summary, rating, strengths?, improvements?, recommendations?, nextFocus?, handoverNote?, skills`, where `skills` is a list of `{ skillId, score }` |
| Leave | `startAt, endAt, reason` |
| Course | `code, name, description, vehicleType, pricingModel, pricePaise, extraLessonPricePaise?, lessonCount, lessonMinutes, homePickup, includesLicenceService, requiresLicence, isActive` |
| Vehicle | `registrationNumber, type, model, isDualControl?, odometerKm?, nextServiceDate, insuranceExpiry, pollutionExpiry, fitnessExpiry, assignedInstructorId?` |

## Routes

`GET /health` is public and also checks the database.

### /auth

| Method | Path | Who | Input |
|---|---|---|---|
| POST | `/api/auth/login` | Public | `email, password` |
| POST | `/api/auth/register` | Public | `name, email, phone, password, pickupLocation?, contactConsent?` |
| POST | `/api/auth/refresh` | Public |  |
| POST | `/api/auth/logout` | Public |  |
| POST | `/api/auth/forgot-password` | Public | `email` |
| POST | `/api/auth/reset-password` | Public | `token, password` |
| GET | `/api/auth/me` | Signed in, own records |  |
| PATCH | `/api/auth/me` | Signed in, own records | `name?, phone?` |
| POST | `/api/auth/change-password` | Signed in, own records | `currentPassword, newPassword` |

### /public

| Method | Path | Who | Input |
|---|---|---|---|
| GET | `/api/public/courses` | Public |  |
| POST | `/api/public/enquiries` | Public | Enquiry, without the staff fields |

### /automation

| Method | Path | Who | Input |
|---|---|---|---|
| GET | `/api/automation/daily-metrics` | `X-Automation-Key` header |  |
| GET | `/api/automation/vehicles/:id/replacements` | `X-Automation-Key` header |  |
| POST | `/api/automation/events/:id/status` | `X-Automation-Key` header | `status, detail?` |
| POST | `/api/automation/enquiries` | `X-Automation-Key` header | `name, phone, email?, notes?, source?, contactConsent?` |

### /enquiries

| Method | Path | Who | Input |
|---|---|---|---|
| GET | `/api/enquiries` | `enquiries.manage` | query: `page?, pageSize?, search?` |
| GET | `/api/enquiries/assignees` | `enquiries.manage` |  |
| POST | `/api/enquiries/extract` | `ai.use`; `enquiries.manage` | `notes` |
| POST | `/api/enquiries` | `enquiries.manage` | Enquiry |
| GET | `/api/enquiries/:id` | `enquiries.manage` |  |
| PATCH | `/api/enquiries/:id` | `enquiries.manage` | Enquiry |
| POST | `/api/enquiries/:id/follow-ups` | `enquiries.manage` | `channel, note, nextFollowUpDate?` |
| POST | `/api/enquiries/:id/draft-message` | `ai.use`; `enquiries.manage` | `stage?` |
| POST | `/api/enquiries/:id/convert` | `enquiries.manage` | `email, enrolment, learner?` |
| DELETE | `/api/enquiries/:id` | `settings.manage`; `enquiries.manage` |  |

### /learners

| Method | Path | Who | Input |
|---|---|---|---|
| GET | `/api/learners` | `learners.manage` | query: `page?, pageSize?, search?` |
| POST | `/api/learners` | `learners.manage` | Learner |
| GET | `/api/learners/linked` | Signed in, own records |  |
| GET | `/api/learners/:id` | Signed in, own records |  |
| PATCH | `/api/learners/:id` | Signed in, own records | Learner |
| GET | `/api/learners/:id/progress` | Signed in, own records |  |
| GET | `/api/learners/:id/progress-summary` | Signed in, own records |  |
| POST | `/api/learners/:id/parents` | `learners.manage` | `name, email, phone, relationship?` |
| DELETE | `/api/learners/:id/parents/:parentId` | `learners.manage` |  |
| POST | `/api/learners/:id/documents` | Signed in, own records | form data: `file, type` |
| GET | `/api/learners/:id/documents/:documentId/file` | Signed in, own records |  |
| PATCH | `/api/learners/:id/documents/:documentId` | `documents.manage` | `status, reviewNote?` |

### /courses

| Method | Path | Who | Input |
|---|---|---|---|
| GET | `/api/courses` | Signed in |  |
| GET | `/api/courses/skills` | Signed in |  |
| POST | `/api/courses` | `courses.manage` | Course |
| PATCH | `/api/courses/:id` | `courses.manage` | Course fields except `code, vehicleType, pricingModel`, plus `skillIds?` |

### /enrolments

| Method | Path | Who | Input |
|---|---|---|---|
| GET | `/api/enrolments` | `enrolments.manage` | query: `page?, pageSize?, search?` |
| POST | `/api/enrolments` | `enrolments.manage` | Enrolment |
| POST | `/api/enrolments/:id/lessons` | `enrolments.manage` | `quantity` |
| POST | `/api/enrolments/:id/upgrade` | `enrolments.manage` | `courseId` |
| PUT | `/api/enrolments/:id/modules/:moduleId` | `enrolments.manage` | `completedSessions` |

### /bookings

| Method | Path | Who | Input |
|---|---|---|---|
| GET | `/api/bookings` | Signed in, own records | query: `from?, to?, instructorId?, vehicleId?, learnerId?, status?, order?, limit?` |
| GET | `/api/bookings/slots` | Signed in, own records | query: `enrollmentId, date, instructorId?, excludeId?` |
| GET | `/api/bookings/policy` | Signed in |  |
| POST | `/api/bookings` | Signed in, own records | `enrollmentId, startAt, instructorId?, vehicleId?, pickupLocation?` |
| GET | `/api/bookings/:id` | Signed in, own records |  |
| POST | `/api/bookings/:id/reschedule` | Signed in, own records | `startAt, instructorId?, vehicleId?, reason?` |
| POST | `/api/bookings/:id/cancel` | Signed in, own records | `reason, bySchool?` |
| POST | `/api/bookings/:id/reassign` | `bookings.manage` | `vehicleId?, instructorId?, reason?` |
| POST | `/api/bookings/:id/start` | `lessons.teach` or `bookings.manage` |  |
| POST | `/api/bookings/:id/complete` | `lessons.teach` or `bookings.manage` |  |
| POST | `/api/bookings/:id/no-show` | `lessons.teach` or `bookings.manage` |  |
| PUT | `/api/bookings/:id/feedback` | `lessons.teach` | Lesson feedback |

### /instructors

| Method | Path | Who | Input |
|---|---|---|---|
| GET | `/api/instructors/me/learners` | Role INSTRUCTOR |  |
| GET | `/api/instructors` | `instructors.view` or `instructors.manage` |  |
| POST | `/api/instructors` | `instructors.manage` | `name, email, phone, profile fields, ratePerLessonPaise?` |
| PATCH | `/api/instructors/:id` | `instructors.manage` | `name, phone, profile fields, ratePerLessonPaise` |
| PUT | `/api/instructors/:id/shifts` | `instructors.manage` | `shifts` |
| POST | `/api/instructors/me/leaves` | Role INSTRUCTOR | Leave |
| GET | `/api/instructors/me/leaves` | Role INSTRUCTOR |  |
| POST | `/api/instructors/:id/leaves` | `instructors.manage` | Leave |
| PATCH | `/api/instructors/:id/leaves/:leaveId` | `instructors.manage` | `status` |
| DELETE | `/api/instructors/:id/leaves/:leaveId` | `instructors.manage` |  |

### /vehicles

| Method | Path | Who | Input |
|---|---|---|---|
| GET | `/api/vehicles` | `vehicles.view` or `vehicles.report` |  |
| POST | `/api/vehicles` | `vehicles.manage` | Vehicle |
| GET | `/api/vehicles/:id` | `vehicles.view` |  |
| PATCH | `/api/vehicles/:id` | `vehicles.manage` | Vehicle fields except `registrationNumber, type` |
| POST | `/api/vehicles/:id/status` | `vehicles.manage` | `status` |
| POST | `/api/vehicles/:id/breakdown` | `vehicles.report` | `description` |
| POST | `/api/vehicles/:id/issues` | `vehicles.report` | `description` |
| GET | `/api/vehicles/:id/affected` | `bookings.manage` |  |
| POST | `/api/vehicles/:id/reassign-affected` | `bookings.manage` |  |
| POST | `/api/vehicles/:id/maintenance` | `vehicles.manage` | `kind, description, startAt, endAt` |
| POST | `/api/vehicles/:id/maintenance/:maintenanceId/complete` | `vehicles.manage` | `costPaise, nextServiceDate` |
| POST | `/api/vehicles/:id/fuel` | `vehicles.manage` or `payments.record` | `filledAt, millilitres, amountPaise, odometerKm?` |
| POST | `/api/vehicles/:id/fines` | `vehicles.manage` | `challanNumber, offence, occurredAt, amountPaise, evidenceNote?` |
| POST | `/api/vehicles/:id/fines/:fineId/pay` | `vehicles.manage` |  |
| POST | `/api/vehicles/:id/documents` | `vehicles.manage` | `type, number, provider?, issueDate?, expiryDate` |

### /licences

| Method | Path | Who | Input |
|---|---|---|---|
| GET | `/api/licences` | `licences.manage` | query: `page?, pageSize?, search?` |
| PUT | `/api/licences/:learnerId` | `licences.manage` | `number?, issueDate?, expiryDate?, status` |
| POST | `/api/licences/:learnerId/appointments` | `licences.manage` | `appointmentAt, rtoOffice, confirmationRef?` |
| POST | `/api/licences/:learnerId/appointments/:appointmentId/confirm` | `licences.manage` | `confirmationRef` |
| POST | `/api/licences/:learnerId/appointments/:appointmentId/cancel` | `licences.manage` |  |
| POST | `/api/licences/:learnerId/appointments/:appointmentId/result` | `licences.manage` | `result, resultNote?, recommendedExtraLessons?` |

### /mock-tests

| Method | Path | Who | Input |
|---|---|---|---|
| GET | `/api/mock-tests` | Role LEARNER |  |
| GET | `/api/mock-tests/:id` | Role LEARNER |  |
| POST | `/api/mock-tests/:id/attempts` | Role LEARNER | `answers` |

### /finance

| Method | Path | Who | Input |
|---|---|---|---|
| GET | `/api/finance/summary` | `finance.view` |  |
| GET | `/api/finance/methods` | `payments.record` |  |
| GET | `/api/finance/outstanding` | `payments.record` |  |
| GET | `/api/finance/payments` | `payments.record` | query: `page?, pageSize?, search?` |
| POST | `/api/finance/accounts/:id/payments` | `payments.record` | `amountPaise, method, reference, note?` |
| POST | `/api/finance/accounts/:id/refunds` | `finance.adjust` | `amountPaise, method, reference, note` |
| POST | `/api/finance/accounts/:id/charges` | `payments.record` | `category, description, amountPaise` |
| POST | `/api/finance/accounts/:id/adjustments` | `finance.adjust` | `amountPaise, description` |
| POST | `/api/finance/accounts/:id/invoices` | `payments.record` |  |
| GET | `/api/finance/invoices/:id` | Signed in, own records |  |
| GET | `/api/finance/expenses` | `finance.view` | query: `page?, pageSize?, search?` |
| POST | `/api/finance/expenses` | `finance.view` | `category, description, amountPaise, spentAt, vehicleId?` |
| GET | `/api/finance/payouts` | `finance.view` |  |
| POST | `/api/finance/payouts/generate` | `finance.adjust` | `periodStart, periodEnd` |
| POST | `/api/finance/payouts/:id/pay` | `finance.adjust` |  |

### /dashboard

| Method | Path | Who | Input |
|---|---|---|---|
| GET | `/api/dashboard/owner` | Role OWNER |  |
| GET | `/api/dashboard/owner/summary` | Role OWNER |  |
| GET | `/api/dashboard/staff` | `reports.view` |  |
| GET | `/api/dashboard/instructor` | Role INSTRUCTOR |  |
| GET | `/api/dashboard/reports` | `reports.view` |  |

### /admin

| Method | Path | Who | Input |
|---|---|---|---|
| GET | `/api/admin/settings` | `settings.manage` |  |
| PUT | `/api/admin/settings` | `settings.manage` | setting names and new values |
| GET | `/api/admin/users` | `users.manage` | query: `page?, pageSize?, search?` |
| POST | `/api/admin/users` | `users.manage` | `name, email, phone, role` |
| PATCH | `/api/admin/users/:id/active` | `users.manage` | `isActive` |
| POST | `/api/admin/users/:id/password-link` | `users.manage` or `learners.manage` |  |
| POST | `/api/admin/users/:id/password` | `users.manage`, never for an owner's account | `password` |
| GET | `/api/admin/audit` | `audit.view` | query: `page?, pageSize?, search?` |
| GET | `/api/admin/automation` | `automation.view` | query: `page?, pageSize?, search?` |
| POST | `/api/admin/automation/run` | `automation.manage` |  |
| POST | `/api/admin/automation/daily-report` | `automation.manage` |  |
| POST | `/api/admin/automation/:id/retry` | `automation.manage` |  |

### /notifications

| Method | Path | Who | Input |
|---|---|---|---|
| GET | `/api/notifications` | Signed in, own records |  |
| POST | `/api/notifications/read` | Signed in, own records |  |
