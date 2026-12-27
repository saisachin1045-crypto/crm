# Tidewell CRM test app

A small CRM built as a practice target for test automation, with a starter Playwright framework. It covers the usual CRM work: leads, accounts, contacts, opportunities, tasks, a drag-and-drop pipeline and reports.

## Run it

You need Node.js 20 or later.

```bash
npm install
npx playwright install chromium
npm start
```

Open http://localhost:4173. The demo logins are in `tests/fixtures/users.ts`. Data is kept in memory, so a restart brings back the demo data.

This is a practice app. Its passwords are public and stored as plain text, so don't deploy it or put real data in it.

## Run the tests

You don't need to start the app first. If it is already running, the tests use that copy **and reset its data**.

| Command | What it does |
|---|---|
| `npm test` | Runs everything |
| `npm run test:ui` | Browser tests only |
| `npm run test:api` | API tests only |
| `npm run test:headed` | Browser tests with the browser visible |
| `npm run report` | Opens the last HTML report |

## How the framework fits together

| Part | Job |
|---|---|
| `playwright.config.ts` | Starts the app, defines the projects, keeps traces of failures |
| `tests/auth.setup.ts` | Runs first: resets the data, logs in once and saves the session |
| `tests/pages/` | Page objects: locators and actions for each screen |
| `tests/fixtures/test.ts` | Hands page objects to the tests that ask for them |
| `tests/fixtures/data.ts` | Builds unique test data, so tests can run in parallel |
| `tests/ui/`, `tests/api/` | The tests |
| `.github/workflows/tests.yml` | Runs everything on each push |

When `npm test` runs, the config starts the app, the setup project saves a session, and the UI and API projects then run in parallel using that session.

## Business rules

| Area | Rule |
|---|---|
| Roles | Admin does everything. Rep creates and edits. Viewer only reads. |
| Leads | Emails are unique, ignoring case |
| Leads | Only a Qualified lead converts. A converted lead cannot be edited. |
| Leads | Converting reuses an account with the same name, or creates one |
| Accounts | An account with contacts or opportunities cannot be deleted |
| Opportunities | Closed Lost needs a loss reason. Probability follows the stage. |
| Tasks | A task is overdue when its due date has passed and it is not Done |

Ideas for your own tests are in [docs/EXERCISES.md](docs/EXERCISES.md).
