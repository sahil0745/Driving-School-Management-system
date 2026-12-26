# Demonstration guide

About eight minutes. Run `npm run dev` and open http://localhost:5173. Choose a role, then sign in with its account from the [README](../README.md#demo-accounts). Each role has its own sign-in page and its own home page. A second browser, or a private window, saves signing out between roles.

**Before you start:** set `RUN_SCHEDULER=false` in `server/.env` and restart. Otherwise lesson reminders go to Make as soon as the app opens and can use up the day's 15 sends before you reach the breakdown alert. Each send costs about six of the 1,000 monthly Make credits. Set it back to `true` afterwards.

| # | As | Do this | Point out |
|---|---|---|---|
| 1 | Staff | Enquiries, New enquiry. Paste: *Hi, I am Meera Joshi, 90000 12345, want to learn car driving, mornings, pickup from Baner* | A message from WhatsApp or the phone |
| 2 | Staff | Fill in the form, check it, save | AI fills the form; a person approves it |
| 3 | Staff | Convert to learner, choose Car Learner | Account, enrolment and fee are created together |
| 4 | Learner | Book a lesson | Only times that really work are offered |
| 5 | Staff | Try to book the same instructor at that time | The clash is refused and other times are shown |
| 6 | Instructor | Today: start and complete a lesson, then add feedback and skill scores | A lesson can be started only once its time has come |
| 7 | Learner or Parent | Progress | Lessons done, skills, what to practise. A parent sees only their own child |
| 8 | Staff | Licence & RTO | Earliest test date, expiry dates, missing documents |
| 9 | Instructor | Vehicles, It broke down | The car is taken out of service at once |
| 10 | Staff | Fleet, open the vehicle, Reassign all | Every replacement is checked against the booking rules |
| 11 | Owner | Automation, Run checks now | The breakdown alert went through Make. Do this only once: it also sends waiting reminders |
| 12 | Owner | Dashboard, Finance, Reports | The day's changes are already there |

If the internet fails, everything except Make and Gemini still works: events wait in the queue and AI text falls back to rules.

To start again with clean data, stop DriveFlow, delete the folder `server/.pgdata`, and run `npm run setup`. This deletes everything in the local database.

## Likely questions

- **What stops two people taking the same slot?** Row locks and a second rule check on the server, and a PostgreSQL constraint behind them.
- **What if Make is down?** Nothing is lost. Events are stored first and tried again.
- **What does the AI see?** Enquiry notes with phone numbers and emails masked, and lesson feedback and daily totals. It cannot change data.
- **Is any figure on the dashboard fixed?** No. Each one is calculated from the database.
