# DriveFlow

Driving school management for FirstGear Driving School, Pune: enquiries, enrolments, lesson booking, progress, licences, fleet and payments in one place, with Google Gemini for writing help and Make.com for email alerts.

- **Client:** React, Vite, Tailwind, React Router, Axios, React Hook Form, Zod, Recharts
- **Server:** Node, Express, JWT, bcrypt, Zod, Prisma
- **Database:** PostgreSQL
- **AI:** Google Gemini, called only from the server
- **Automation:** one Make.com scenario that handles every workflow

## Run it on your computer

You need Node 20 or newer. You do not need to install PostgreSQL: a private copy runs from the project folder on port 54329.

```
npm install
npm run setup
npm run dev
```

Open http://localhost:5173, choose a role and sign in. `npm run setup` creates `server/.env` with random secrets, creates the tables and loads fictional demo data. It is safe to run again.

### Demo accounts

Every account uses the password stored as `DEMO_PASSWORD` in `server/.env`.

| Role | Email |
|---|---|
| Owner | owner@driveflow.example |
| Office staff | staff@driveflow.example |
| Instructor | instructor@driveflow.example |
| Learner | learner@driveflow.example |
| Parent | parent@driveflow.example |

### Other commands

| Command | What it does |
|---|---|
| `npm test` | Runs the API tests on temporary databases; your data is not touched |
| `npm run build` | Builds the client into `client/dist` |
| `npm run db --prefix server` | Starts only the database |
| `node --env-file=.env scripts/check-make.js` (in `server`) | Sends one dry-run event per type to Make and checks the replies. Uses about 45 Make credits |

If ports 4000, 5173 or 54329 are taken, stop the other program first.

## Settings

All secrets live in `server/.env`, which git ignores. [server/.env.example](server/.env.example) explains each one. School policies such as the late-cancellation window, licence waiting period, GST rate and alert timing are not in the code: the owner changes them under Settings.

| Feature | Needs | Without it |
|---|---|---|
| Gemini | `GEMINI_API_KEY` | Rule-based text, labelled as such on screen |
| Email alerts | `MAKE_WEBHOOK_URL`, `MAKE_WEBHOOK_TOKEN` | Events wait in the queue; in-app notifications still work |
| Real email | `MAKE_DRY_RUN=false` | Make runs the workflow but sends nothing |
| Cloud documents | `STORAGE_PROVIDER=cloudinary` and its keys | Files stay in a private server folder |

## How it is organised

```
client/src/pages        one file per screen
client/src/components   shared parts of the interface
  components/auth       the role page and the five sign-in pages
client/src/index.css    colours, type and spacing, for the light and dark themes
client/public/assets    logo, photographs and vehicle pictures
server/src/modules      API routes, grouped by area
server/src/services     business rules: scheduling, finance, licence, AI, events
server/src/jobs         reminders, and sending events to Make
server/prisma           schema, migration and seed data
server/tests            API tests
```

## Rules the system enforces

- **No double booking.** The server locks the learner, instructor and vehicle, checks every rule again, and PostgreSQL itself refuses overlapping lessons.
- **The server decides.** Prices, roles, balances, payment status and availability are always worked out on the server.
- **AI only writes.** Gemini drafts text and picks fields out of notes. It never books, charges, or decides eligibility, and phone numbers and email addresses are masked before anything is sent to it. A name written in enquiry notes is sent, so that it can be picked out.
- **Make only delivers.** It receives events and sends email. It cannot change bookings or payments.
- **Private documents.** Files are checked by content and opened only through the API after an access check.

## Team

| Part | Built by |
|---|---|
| Backend API | [Lavish-Root](https://github.com/Lavish-Root) |
| Database: Prisma schema, migrations, seed data, deployment | [shreyansh-hacker](https://github.com/shreyansh-hacker) |
| Frontend | [sahil0745](https://github.com/sahil0745) and [Lavish-Root](https://github.com/Lavish-Root) |

## More documentation

- [API reference](docs/API.md)
- [Database diagram](docs/DATABASE.md)
- [Make.com workflows](docs/MAKE.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Demonstration guide](docs/DEMO.md)
- [Implementation report](docs/REPORT.md)
