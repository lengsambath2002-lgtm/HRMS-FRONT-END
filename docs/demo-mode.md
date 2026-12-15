# Demo mode (no backend)

Set `NEXT_PUBLIC_MOCK=1` and the frontend runs on its own: every API call made through the axios
clients in `backend/` is answered in the browser by `lib/mock`, from sample data kept in the browser's
localStorage. Use it for a demo deployment (for example on Vercel) or to try the UI without the
Spring Boot backend.

## Demo accounts

All use the password `Demo@1234`. The sign-in page lists them in demo mode; tap one to fill it in.

| ID         | Role     | What to try                                                             |
| ---------- | -------- | ----------------------------------------------------------------------- |
| `hr.admin` | HR admin | Every admin page: employees, organization, settings, approvals, devices |
| `manager`  | Manager  | Approve leave and overtime from the team (Engineering)                  |
| `employee` | Employee | Check in/out, request leave or overtime, My requests, notifications     |
| `ceo`      | CEO      | Company-wide approvals                                                  |

The company is "E-HRMS Demo" (code `DEMO-1001`) with 15 invented people in 5 units. All names,
emails (`@example.com`) and phone numbers are made up.

## How it behaves

- Changes (requests, approvals, check-ins, settings) are saved in the browser, so each visitor has
  their own copy. **Profile menu → Reset demo data** puts the sample data back.
- Dates are relative to today, so the data always looks current.
- Google sign-in, email codes, push notifications and real file storage are not available; email
  codes accept any value.

## Run locally

```bash
NEXT_PUBLIC_MOCK=1 npm run dev
# next to the normal dev server (separate build folder and port):
NEXT_PUBLIC_MOCK=1 NEXT_DIST_DIR=.next-mock npx next dev -p 3005
```

## Deploy to Vercel

1. Import the repository in Vercel (framework: Next.js, default build command).
2. Environment variables: `NEXT_PUBLIC_MOCK=1` and `NEXTAUTH_SECRET` (any random string).
   `API_URL` and the Firebase variables are not needed.
3. Deploy, open `/signin` and pick a demo account.

## Code

- `lib/mock/core.ts`: router, response envelope, `dispatch()`.
- `lib/mock/index.ts`: `installMock()` (axios adapter) and `mockFetch()` for direct `fetch()` calls.
- `lib/mock/db.ts`: localStorage-backed tables and date helpers.
- `lib/mock/people.ts`: company, units, people and demo accounts; `lib/mock/notify.ts`: notifications.
- `lib/mock/handlers/*.ts`: one file per area (auth, leave, overtime, attendance, org, admin,
  notifications, misc). A call without a handler gets an empty success answer, and in development the
  browser console shows `[mock] no handler for METHOD path`.
