# Super admin (platform admin) audit, 2026-12-14

Checked with Playwright as `superadmin` on the local app (desktop 1440 px, phone 390 px, Khmer), plus API
calls and a read of the backend code. Nothing was approved, rejected, suspended or saved during the test.
Screenshots are not included because they show real email addresses.

## Status (same day): done in order

| #   | Fix                                | What was done                                                                                                                                                                                                                                                                                  |
| --- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2   | Suspend on your own company        | Hidden. The company shows a "Your company" tag (`mine` from the server).                                                                                                                                                                                                                       |
| 3   | One-click approve, optional reason | Approve and Reactivate ask first. Reject, Suspend and password reset need a reason, checked on the screen and on the server.                                                                                                                                                                   |
| 7   | Unclear dates                      | All dates use the app's format (for example 10 Dec 2026), in Khmer too.                                                                                                                                                                                                                        |
| 10  | Misleading cards                   | Four status cards (Pending, Active, Suspended, Rejected) open their tab. Employees are a plain line below.                                                                                                                                                                                     |
| 11  | Console 404                        | No 404s in the new run, as a super admin or as HR. The cause was not confirmed; it is likely the old icon files, which changed in the meantime.                                                                                                                                                |
| 1   | Lands on HR Summary, role "HR"     | A super admin now lands on Companies, the Platform menu comes first, and the header says "Platform admin".                                                                                                                                                                                     |
| 6   | English only                       | All text moved to `messages.ts`, English and Khmer.                                                                                                                                                                                                                                            |
| 5   | Phone view cut off                 | Companies and admins show as cards on phones. No sideways scrolling.                                                                                                                                                                                                                           |
| 9   | Adding a super admin blind         | The person is looked up first (`GET /platform/admins/lookup`), then a confirmation shows their name and company. "Remove" explains why it is disabled.                                                                                                                                         |
| 8   | Reset went to one fixed admin      | You choose which HR admin, and give a reason. **Also fixed:** the temporary password used to be shown to the super admin. Now only the user gets it, by email; a user without an email gets a clear error.                                                                                     |
| 4   | No record of who did what          | New table `platform_activity` (Flyway V11). It records approve, reject, suspend, reactivate, edits (field: old -> new), password resets, and adding or removing super admins, with who, when and why. Shown as "Recent activity" and per company (More -> Activity). `GET /platform/activity`. |
| +   | 2-step sign-in                     | A super admin's password now emails a code, and only that code (within 5 minutes) finishes the sign-in (Flyway V12, `second_step_until`). An email code alone, or Google, cannot sign in a super admin. Changing your password from the account menu still works.                              |

Checked:

- 7 new backend tests (2-step sign-in), and all backend tests pass.
- A browser run through the real 2-step sign-in, every dialog, Khmer and phone.
- API checks: a missing reason is refused, suspending your own company is refused, and an HR admin gets 403 on the activity record.

**Still open:**

- One named account per person.
- A shorter session for super admins.
- The "add" list: company detail page, closing a company, plans, overview, server paging.
- The code email takes about 5 seconds to arrive on screen, because the mail server is slow to answer.

## Real-world role

The super admin works for the company that **runs E-HRMS**, not for a customer. Their job is to
look after customer companies: approve sign-ups, fix company details, suspend and restore access, help a
locked-out HR admin, and manage the other super admins. They do not do HR work and must not see a
customer's HR data.

## What already works well

- Access is enforced on the server. An HR admin gets 403 on every `/platform/**` call.
- The super admin cannot read other companies' HR data. Other companies' departments return 404, and the
  user list shows only the 2 people in the super admin's own company.
- Unknown company IDs give a plain 404 "Company not found."
- At least one super admin always remains, and the server refuses to suspend your own company.
- Approve, reject, suspend and reactivate each email the company admin.
- "Reset admin password" asks for confirmation before it sends anything.

## What to fix (wrong now)

| #   | Problem                                                                                                                                                                              | Real-world way                                                                                                             | Size |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ---- |
| 1   | The super admin lands on the HR **Summary** page and sees the full HR menu of the small "WEHR" company. The header shows the role as **"HR"**.                                       | Open on **Companies**, show a short platform menu, and label the role "Platform admin".                                    | S    |
| 2   | Your own company shows a **Suspend** button, but the server refuses it ("You cannot suspend your own company").                                                                      | Hide Suspend on your own company.                                                                                          | XS   |
| 3   | **Approve** and **Reactivate** happen in one click with no confirmation. The reason for **Reject** and **Suspend** is optional.                                                      | Ask for confirmation, and require a reason for reject or suspend (it goes in the email and in the record).                 | XS   |
| 4   | There is **no record of who did what**: approve, reject, suspend, code change, password reset, adding a super admin. Only a few server log lines exist.                              | Keep an activity history (who, what, when, reason) and show it per company. Needs a migration.                             | M    |
| 5   | On a **phone** the table is cut off: the "All" tab is hidden, columns run off the screen, and the empty text is clipped ("No companies are waiting for appro…").                     | Show cards on phones, as the other list pages do.                                                                          | S    |
| 6   | The page is **English only**; nothing changes in Khmer.                                                                                                                              | Move the text into `messages.ts` (en and km).                                                                              | S    |
| 7   | Dates such as "12/10/2026" follow the browser's format, so day and month can be read either way.                                                                                     | Use the app's `formatDate`, as other pages do.                                                                             | XS   |
| 8   | **Reset admin password** always goes to one admin chosen by the server. You cannot pick which HR admin, and no reason is asked.                                                      | Let the super admin choose among the company's HR admins, and record a reason.                                             | S    |
| 9   | Adding a super admin takes a free-text login ID with no lookup and no confirmation, even though it gives the most powerful role. The disabled **Remove** button gives no reason why. | Look up the person and show their name, ask for confirmation, and add a tooltip: "There must be at least one super admin." | S    |
| 10  | The **"Employees in total"** card opens the "All" tab, which shows companies, not employees. Rejected companies have no card.                                                        | Make that card display-only, or add a Rejected card.                                                                       | XS   |
| 11  | One 404 error appears in the browser console when the page loads.                                                                                                                    | Find the missing file and fix it.                                                                                          | XS   |

## What to add (to match real platforms)

1. **Security for the strongest account**
   - Require the email code (it already exists) at every super admin sign-in.
   - Give each person their own named account instead of a shared `superadmin` account.
   - Use a shorter session timeout.
2. **Company detail page:** contact details, HR admins, employee count, last activity, sign-up date and status history.
3. **Close a company properly:** export its data, then delete or anonymise it after a set time (data rules, offboarding).
4. **Plans and limits** (if E-HRMS is sold): trial end date, employee limit and billing status per company.
5. **Platform overview:** new sign-ups per week, and active users in the last 30 days.
6. **Server-side search and paging** for companies once there are many (today the whole list loads at once).

## Suggested order

Start with the small fixes: 2, 3, 7, 10, 11, then 1, 6, 5, 9, 8. Do 4 (activity history) next, and treat it
as the most important larger item. Then do security item 1 from the add list.

## Test notes

- The super admin was signed in with a temporary test password for this test. Afterwards its saved
  password was put back exactly as it was. Only the "last sign-in" time changed.
