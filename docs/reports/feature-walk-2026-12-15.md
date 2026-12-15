# Feature walk with Playwright — 15 Dec 2026

How: demo mode (`NEXT_PUBLIC_MOCK=1`), signed in as **HR admin** (`hr.admin`, also a platform admin) and as a plain
**employee** (`employee`). Each of 21 pages opened on desktop (1440 px), on a phone (390 px) and in Khmer;
every tab on a page clicked. Checked: page errors, console errors, failed requests, raw i18n keys, horizontal
overflow on the phone, English left on Khmer screens. Screenshots looked at by eye.

## Result in one line

No crashes, no console errors, no failed requests, no raw text keys, no page wider than the phone, and every admin
page is blocked for the employee ("You don't have access to this page"). What's left is layout, wording,
duplicate pages and Khmer gaps.

## Fix (wrong today)

| #   | Where                                                         | Problem                                                                                                                                                  |
| --- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | Leave requests, Overtime requests, Approval (desktop 1440 px) | The table is wider than the page: the **Reject** action is cut off at the right edge.                                                                    |
| F2  | Board, phone                                                  | The filter row is cut ("To confi…"): it does not wrap or scroll visibly.                                                                                 |
| F3  | Settings → Company, Khmer                                     | The logo and icon help texts and buttons ("Upload logo", "Main colour", "Preview", "Save branding") are hard-coded English (`CompanyBranding.tsx`).      |
| F4  | Header, employee                                              | The role under the name shows the raw value **USER**; it should say "Employee" (en/km).                                                                  |
| F5  | Summary → team leave, phone                                   | Dates read "Dec 15, 2026(AM) ~ Dec 15, 2026(PM)": different date style from the rest of the app and no space before "(AM)".                              |
| F6  | Board, demo mode                                              | Always empty ("No boards yet.") because demo mode has no mock for `v1/board*`, while Summary shows 5 posts. Demo only; the real backend is not affected. |

## Remove or merge (duplicates)

| #   | What                                                                                                                                                                                          | Suggestion                                                                                                                      |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **Approval** (`/approvals`, phone bottom bar) and **Leave requests** + **Overtime requests** (`/admin/leavems`, `/admin/otms`, sidebar) are the same lists with the same filters and buttons. | Keep one: "Approvals" with Leave / Overtime tabs, used by both sidebar and bottom bar. Two names for one job confuses managers. |
| R2  | Two pages are called **Settings**: the personal one (`/account`) and the company one (`/admin/snp`).                                                                                          | Rename the personal one to **My account**.                                                                                      |
| R3  | "No boards yet." is used for an empty post list.                                                                                                                                              | Say "No posts yet." when boards exist but have no posts.                                                                        |

## Improve

| #   | Where                   | Suggestion                                                                                                                                                          |
| --- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I1  | Summary → overtime card | "12 HOURS 0 MINUTES" in capitals wraps on the phone. Show "12 h" / "34 h 30 min".                                                                                   |
| I2  | Summary → leave card    | "1.5 days counted for late or missed check-ins (not taken off your leave)" is hard to understand. Say what it means for the person, or link to the attendance list. |
| I3  | Header                  | The page name next to the logo (SUMMARY, LEAVE, …) shows on some pages and not on others (Approval, Board, Settings). Show it on all or none.                       |
| I4  | Calendar, Khmer         | Cambodian public holiday names stay in English. Give them Khmer names.                                                                                              |
| I5  | Organization, phone     | The tab row (Overview, Org chart, Table, Reporting…) runs off the screen with no sign that it scrolls. Add a fade or make it a select.                              |
| I6  | Settings, phone         | "Use a computer for this" for all of company set-up. Company information (name, contacts, HR contact) is simple enough to allow on the phone.                       |
| I7  | Page speed              | In dev mode some first visits took 20–100 s (page build). Measure on a production build (`npm run build && npm start`) before judging.                              |

## Not covered

- The real backend (this walk used demo data); Google sign-in; the authenticator app with a real phone.
- Creating, editing and deleting records end to end (the walk opens pages and tabs, it does not submit forms).

## Done (same day)

- F1: table rows show two actions (Approve, Reject); View and Delete moved under "⋯". Table cells are a little
  tighter below 1536 px. The leave table now fits at 1440 px (checked: 1150 / 1150 px).
- F2: Board filters are two per row on phones.
- F3: Logo and colour settings are in en and km.
- F4: The header shows Employee / Manager / HR admin / CEO instead of USER.
- F5: Team leave dates use the app style ("15 Dec 2026", half days say "(morning)" / "(afternoon)").
- F6: Demo mode has a read-only "Company news" board.
- R1: One approvals inbox. Leave requests and Overtime requests share the Leave | Overtime switch; the phone's
  Approval tab opens the same page; `/approvals` forwards there.
- R2: The personal page is now "My account".
- R3: No change needed: "No posts yet" already shows when boards exist.
- Also: a new profile photo shows in the header right away; Tax ID is optional.
- I1: Overtime reads "12 h" / "34 h 30 min" (Khmer: "ម៉ោង" / "នាទី"); card numbers are no longer in capitals.
- I2: The leave card says "Warning: your late or missed check-ins this year add up to 1.5 days. Your leave is
  not reduced." with a "See attendance" link.
- I3: The page name next to the logo now shows on every page (same name as the phone header and browser tab).
- I4: Cambodian public holiday names show in Khmer (matched by keywords; unknown names stay as they are).
- I5: Organization tabs on phones fade at the right edge to show they scroll.
- I6: New page `/admin/company` with company information only, usable on a phone. HR reaches it from My account
  and from the "Use a computer" note on Settings. Logo and colours stay on the computer.
- I7: Production build (demo data, 1440 px): every page tested loads in about 1 s (0.8–1.2 s including a 0.5 s
  idle wait). The 20–100 s seen in the walk was development-mode compiling only.
