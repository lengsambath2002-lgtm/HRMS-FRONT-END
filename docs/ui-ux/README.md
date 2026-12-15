# UI/UX: Board and Organization

How the Board (company news) and the Organization chart and table look and behave, and the rules
behind them. Keep new screens consistent with this. The screenshots use made-up sample posts.

- Board page: `app/(summary)/board/page.tsx`, parts in `features/board/components/`
- Organization: `app/(summary)/admin/organization/page.tsx`, `features/org/components/OrgChart.tsx`
  and `OrgTable.tsx`
- Tests that check this behaviour: `e2e/board.spec.ts`, `e2e/org-table.spec.ts`

## Principles

1. **Our brand, not a copy.** Ideas can come from other products; the look stays E-HRMS: indigo
   actions, soft white cards, rounded corners, small coloured chips.
2. **Say what matters first.** Things that need the reader (a post to confirm) come before the
   list, in a banner, not hidden in a filter.
3. **Never lose work by accident.** Closing a form with something typed asks first. Drafts exist
   so a half-written post can wait.
4. **Numbers mean something.** A red number asks for action; a dot only says "new". Counts include
   everything they claim to count (all pages, all sub-units).
5. **Works on a phone.** Every screen fits 390px wide with no sideways scrolling.
6. **Two languages.** Every word is in `lib/i18n/messages.ts` in English and Khmer.

## Colours and chips

| Meaning                       | Colour                            | Where                                   |
| ----------------------------- | --------------------------------- | --------------------------------------- |
| Main action, selected item    | Indigo (`indigo-600`, `#4F46E5`)  | New post, Publish, Export, selected tab |
| Page icons                    | Brand blue `#596AF4`              | Page header icons                       |
| Must read, needs confirmation | Rose (`rose-50` / `rose-600/700`) | Must read chip, banner, confirm button  |
| Confirmed                     | Emerald                           | "✓ Confirmed" chip, confirmed box       |
| Pinned                        | Amber text with 📌                | Pinned posts and pinned boards          |
| Draft                         | Amber chip                        | Draft posts                             |
| Hidden, private               | Grey chip (🔒 for private)        | Hidden posts and boards, private posts  |
| Unread                        | Small indigo dot "New"            | Cards, sidebar menu                     |
| Danger (delete, discard)      | Red button                        | Confirm boxes                           |
| Missing data                  | Orange text                       | "No head" on units                      |

Each board has its own colour (chosen when it is made). It appears as the dot in the board list
and in the board chip on every post.

## Board page

![Board page](board-page.png)

**Layout (computer):** the page header with **Mark all as read** (only when something is unread)
and **New post** (only for people who can post). Below it, two columns:

- **Left, the lists:** All posts, Unread, To confirm, My posts, Drafts (only when you have
  drafts), then **Boards**. Each line shows its count. Your pinned boards come first, with 📌.
  Hovering a board shows the pin button, and for HR the edit pencil. HR also gets **+** (add a
  board) and **Manage boards**.
- **Right, the posts:** the "needs your confirmation" banner, the board's description (when one
  board is chosen), the search box, then post cards. **Load more** appears under the 20th post.

**Post card:** board chip, then tags (📌 Pinned, Must read or ✓ Confirmed, Draft, 🔒 Private,
Hidden, New), the writer and time on the right, the title (bold when unread), three lines of
text and the first picture. The bottom line has reactions, comments, "seen by n/N", and for HR on
must-read posts "✓ confirmed n/N". Edit and delete appear on hover for the writer and HR.

Clicking a card opens the post window; a draft opens the form instead.

### On a phone

![Board on a phone](board-phone.png)

The lists become one sideways row, and the boards become a dropdown under it ("All boards", pinned
ones first). The cards, banner and search fill the screen width.

## Post window

![Post window](board-post-window.png)

Board chip and tags, title, writer and time at the top. The content shows formatting, tables and
links (links open in a new tab). Pictures and files come next, then reactions, then two tabs:
**Comments** and **Seen by n of N**. The comment box stays at the bottom. If the board has
comments or reactions turned off, those parts are hidden and a short note says so.

### Must read

![Must read box](board-must-read.png)

A must-read post shows a rose box: "Please read this post and confirm" with **I have read this**.
After confirming, the box turns green: "You confirmed this post." The post also counts as read.

For HR, the **Seen by** tab adds a confirmations section: "n of N confirmed", a Confirmed list
(with times), a Not confirmed list and **Remind n**. Reminding works once an hour, and only while
someone has not confirmed.

## Writing a post

![Post form](board-post-form.png)

Fields, top to bottom: **Board** (only boards you can post on), **Title**, **Private question**
(only you and HR can see it; nobody is notified), **Post** (the editor), **Attach files** (drag
and drop or click; 10MB each), then options:

- HR only: **Pinned to the top**, **Must read**, **Shown to employees** (when editing).
- New posts: **Notify employees** (on by default; not for private questions).

Buttons: **Cancel**, **Save draft** (only while it is a draft), **Preview** (shows the post as
readers will see it; **Back to edit** returns), **Publish** (or **Save** when editing a published
post). On a phone, Publish takes the full width under the others.

**The editor:** bold, italic, underline, strike-through, left / centre / right, bullet and
numbered lists, link, picture, table. The buttons show which styles are on. Rules:

- Pasting a copied Excel range makes a real table; colours, fonts and classes are dropped.
- **Link** opens a small box under the toolbar (not the browser's pop-up). Enter adds it;
  Escape closes only the box. Web and e-mail addresses typed as plain text become links by
  themselves when saved.
- Pictures upload right away. Pictures you remove, or all of them when the post is cancelled,
  are deleted from storage.
- The server cleans every post: scripts, event handlers, other styles and unsafe links are
  removed, whatever the browser sends.

### Closing with unsaved work

![Discard question](board-discard.png)

Escape, the ✕, Cancel or clicking outside: if anything was typed or changed, the form asks
**Discard this post?** with **Keep writing** (focused, so Enter is safe) and **Discard**. An
untouched form closes straight away. The question is drawn inside the form, so it is always on top.

## Notifications and badges

- Publishing notifies everyone who can see the board (unless **Notify employees** is off). A
  must-read post sends a must-read notification; **Remind** sends a reminder. Drafts and private
  questions never notify.
- The bell opens the post: board notifications link to `/board?post=<id>`, which opens the post
  window even if the Board page is already open.
- Sidebar **Board**: a red number for must-read posts you still have to confirm; otherwise a small
  dot when there is unread news; nothing when you are up to date.

## Confirm boxes

"Are you sure?" questions use `confirmAction()` from `components/ui/confirm.tsx`. It is a Radix
dialog like every other window, so it opens on top of an open window (for example deleting a
comment inside a post). The red button is the action; **Cancel** does nothing. Use it for deletes
and anything that cannot be undone. Don't use the browser's `window.confirm` or `window.prompt`.

## Empty, loading and error states

- Loading: grey skeleton cards in the shape of the content, not a spinner.
- Empty: an icon and one sentence that says what to do ("Your company has no boards yet. Add one
  to start posting." with **Add a board** for HR).
- Search with no results: "No posts match" / "Nothing matches your search."
- Errors: a red toast with the server's message, or a short fallback ("Could not save the post").
- Success: a green toast in plain words ("Published. 12 people notified.", "Draft saved. Only you
  can see it.").

## Organization

Tabs: **Overview**, **Org chart**, **Table**, **Reporting lines**. Editing units, jobs and
approvals happens in Settings → Organization structure.

### Org chart

![Org chart](org-chart.png)

- Opens zoomed to fit (between 50% and 100%) and centred on the top unit. − / + zoom, ↻ resets.
- When the top unit is the company or group itself, there is no second company box above it.
- Each card: type chip, people count (**everyone in the unit and its sub-units**), name, head (or
  "No head" in orange), and Hide / Show sub-units. Three levels are open at first.
- **Show people** lists the people on each card. Editors can drag a unit onto another unit to
  move it, and (with Show people on) drag a person onto a unit. A green ring means the drop is
  allowed, red with a reason means it is not.

### Table

![Org table](org-table.png)

Laid out like a table in an official document, so what you see is what you print or send.

- **Units** and **People** switch with their counts, and a search box (every word must match).
- The table sits on a white "page": a centred title (**Organization structure** or **Staff list
  by unit**), then the company, "as of <date>" and the search when there is one.
- Full grid borders, a grey header row, a **No.** column, and a **Total** row at the bottom.
- **Units:** one column per level, named after the unit types found there (for example
  Division | Team). A unit with units under it is merged down over them, shows "n people in total"
  under its name, and has its own **Head office** row for its head and the people directly in it.
  Then Head, Position, Staff. When the top unit is the company itself, it is the first row.
  Search keeps the matching units and the units above them, so the structure stays readable.
- **People:** the unit merged down over its people (its path underneath), the head first and
  marked **Head**, then name, employee ID, position, reports to, email.
- Export what is shown (search applied), with the same title, merges, borders and total:
  - **Excel**: a formatted `.xlsx`, landscape, header row frozen.
  - **Word**: a `.doc` Word opens directly, A4 landscape.
  - **Print / PDF**: the browser's print window with only the document, A4 landscape; choose
    "Save as PDF". This route is used because the browser draws Khmer correctly and PDF
    libraries do not.
- File names: `<company> organization <date>` and `<company> staff list <date>`.
- The shared code is `lib/docTable.ts`: describe a table once (`DocTable`) and show, print or
  save it. Use it for other document-style tables.

## Accessibility

- Every icon-only button has a label (`aria-label`), for example "Pin to top HR News", "Bold".
- Lists and filters are buttons with `aria-pressed`; the Units / People switch uses tabs.
- Cards open with Enter as well as a click. Dialogs trap focus and close with Escape.
- Pictures in the editor and posts have an `alt` attribute.
- Colour is never the only signal: chips also have words (Must read, Draft, Private).

## Known gaps

- A post with a table shows its cells as plain text in the card preview ("Day Status 31 Dec
  Closed…").
- The board list loads every post's read and confirmed state to keep the counts right; for many
  thousands of posts this should move to the database.
- New post opens on the first board you can post on, not the board you are looking at, when you
  are on a list such as All posts.
