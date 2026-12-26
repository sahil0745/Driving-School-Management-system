# Make.com workflows

One Make scenario, **DriveFlow - Automation hub (all workflows)**, handles every workflow. The Free plan allows two active scenarios, so separate scenarios per workflow would not fit.

## How an event travels

1. Something happens in DriveFlow. The event is saved in the same database transaction, so it exists only if the change was saved.
2. The server sends it to the Make webhook.
3. Make checks the token, checks whether it has seen the event before, writes the email and sends it (or, in dry run, does everything except send).
4. Make replies with `sent`, `dry_run` or `duplicate`. Only then does DriveFlow mark the event as delivered.

If Make does not answer properly, the server tries again after 1, 5, 15 and 60 minutes. After five attempts the event is marked `DEAD` and staff can see it under Automation, where the owner can retry it. A plain `Accepted` from Make counts as a failure, because it means the scenario did not reach its reply.

## The workflows

| Event | When | Goes to |
|---|---|---|
| `enquiry.created` | A new enquiry arrives; includes a suggested reply | Office |
| `lesson.reminder` | 24 hours before a lesson | Learner |
| `licence.expiring` | 30, 7 and 1 days before a Learner Licence expires | Learner |
| `payment.due` | Weekly while money is owed | Learner |
| `vehicle.breakdown` | A breakdown is reported; lists affected lessons | Office |
| `lesson.updated` | The instructor, vehicle or time of a lesson changes | Learner |
| `report.daily` | Every evening at 20:15 | Office |

Timings are settings. Learners get email only if they agreed to be contacted. The office address is "Office inbox for alerts" in Settings, or the owner's email if that is empty.

## The request

`POST` to `MAKE_WEBHOOK_URL`, as JSON:

```json
{
  "token": "<MAKE_WEBHOOK_TOKEN>",
  "event_id": "2f0c…",
  "event_type": "vehicle.breakdown",
  "idempotency_key": "vehicle.breakdown:…",
  "occurred_at": "2026-12-26T06:30:00.000Z",
  "dry_run": true,
  "school": "FirstGear Driving School",
  "recipient": { "name": "School office", "email": "office@driveflow.example" },
  "data": { "vehicle": "Maruti Swift (MH 12 DF 1101)", "reported_by": "Vikram Patil", "description": "Clutch failed", "affected_count": 2, "affected_lessons": "Lesson one | Lesson two" }
}
```

| Event | Fields in `data` |
|---|---|
| `enquiry.created` | `name, phone, course, source, preferred_time, pickup, notes, suggested_message` |
| `lesson.reminder` | `lesson_time, course, instructor, vehicle, pickup` |
| `lesson.updated` | the same, plus `title` |
| `licence.expiring` | `expiry_date, days_left` |
| `payment.due` | `amount, course` |
| `vehicle.breakdown` | `vehicle, reported_by, description, affected_count, affected_lessons` |
| `report.daily` | `date, headline, summary, actions` |

| Reply | Meaning |
|---|---|
| 200 `{"status":"sent"}` | Email sent |
| 200 `{"status":"dry_run"}` | Everything ran, no email sent |
| 200 `{"status":"duplicate"}` | Already handled; nothing sent |
| 401 `{"status":"rejected"}` | Wrong token. DriveFlow stops retrying |
| 500 `{"status":"failed"}` | Gmail could not send it. DriveFlow tries again |

## The scenario

| Step | Module | Setting |
|---|---|---|
| 1 | Custom webhook | Fixed payload structure |
| 2 | Router | Token's SHA-256 must match the stored hash, otherwise reply 401 |
| 3 | Data store: check a record exists | Key is `idempotency_key` |
| 4 | If-else | One branch per event type sets the subject and body; values are HTML-escaped |
| 5 | Router | `dry_run` false goes to Gmail; true skips it |
| 6 | Gmail: send an email | Uses a Gmail connection made for DriveFlow, with permission to send |
| 7 | Data store: add a record | Remembers the key after a successful send |
| 8 | Webhook response | `sent` or `dry_run` |

Make holds only the hash of the token, never the token itself. To change the token, put a new value in `server/.env`, then put its SHA-256 hash in the filters of step 2.

## Turning on real email

1. Set `MAKE_TEST_RECIPIENT` to your own address and `MAKE_DRY_RUN=false`, then restart the server. Every email now goes only to you.
2. Under Automation, retry an event or send the daily report, and check your inbox.
3. Clear `MAKE_TEST_RECIPIENT` to send to real recipients.

Demo addresses ending in `.example` never receive real email.

## Credits

An event uses about six credits and the Free plan has 1,000 a month. The server therefore stops at 15 attempts a day (Settings, "Most Make.com events per day"). Urgent events go first, and a third of the daily limit is kept for them so that payment reminders cannot crowd out a breakdown alert. A school with 120 new learners a month will need a paid plan and a higher limit. In-app notifications are not limited.

## Calls from Make to DriveFlow

These work once the API has a public address. Send the header `X-Automation-Key` with the value of `AUTOMATION_API_KEY`.

| Call | Use |
|---|---|
| `POST /api/automation/enquiries` | Add a lead, for example from WhatsApp. Also needs an `Idempotency-Key` header |
| `POST /api/automation/events/:id/status` | Report a late result. Finished events are never overwritten |
| `GET /api/automation/daily-metrics` | Today's figures and summary |
| `GET /api/automation/vehicles/:id/replacements` | Vehicles that could take over each affected lesson |

None of them can change a booking or a payment.

## WhatsApp and SMS

WhatsApp uses Meta's WhatsApp Business Cloud through Make. The access token is held only in Make. After the email is sent, the scenario also sends a WhatsApp message if the event carries one. If WhatsApp refuses it, the email still counts as sent and the failure is recorded; it is not retried, because that would send the email twice.

- Learners get four kinds of message: lesson reminder, lesson change, licence expiry and payment due. Only learners who agreed to be contacted get them. Office alerts stay on email.
- `WHATSAPP_ENABLED=true` switches it on. `MAKE_DRY_RUN` must be `false` as well.
- `WHATSAPP_TEST_PHONE` sends every WhatsApp message to one number. While `MAKE_TEST_RECIPIENT` is set, or for demo learners, no other number is ever used.
- These are ordinary text messages. WhatsApp delivers them only within 24 hours of the person last writing to the sender number. For learners who have not written, Meta must approve message templates first.
- "Sent" means WhatsApp accepted the message. The app does not learn whether it was delivered.
- Meta's test number reaches only phone numbers verified in the Meta app, and its temporary token expires within about a day.

SMS is not connected. Staff can also copy a drafted message or open it in WhatsApp from the enquiry page.
