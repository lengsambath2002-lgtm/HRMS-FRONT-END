# UI/UX: Board, Platform and Organization

How the Board (company news), the Platform company pages and the Organization chart and table
look and behave, and the rules behind them. Keep new screens consistent with this. The
screenshots use made-up sample posts and were taken before the 2026-12 redesign: layout and
content are still right, colours and control sizes now follow the design system below.

## Design system (where the rules live)

The app-wide design system is defined once in `docs/UI_REVIEW.md`; this file only adds what is
specific to the Board and Platform screens. Read these sections instead of copying them here:

| Topic                                                                                                                                                                                                      | Where                                             |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Colour tokens (`bg-primary`, `text-muted-foreground`, `*-soft` / `*-text` pairs, `must`)                                                                                                                   | UI_REVIEW §3.1, and "Stage 2 — as built → Tokens" |
| Type scale (12px minimum), Khmer rules                                                                                                                                                                     | §3.2                                              |
| Spacing, radius (`rounded-lg` controls, `rounded-2xl` surfaces), elevation, 40px touch targets                                                                                                             | §3.3                                              |
| Focus, keyboard, ARIA, stretched-link cards, hover-only content                                                                                                                                            | §3.4                                              |
| Shared components (Button, IconButton, Badge, Tabs, Dialog, AlertDialog, FormField, NativeSelect, SearchBox, ResponsiveList, EmptyState, ErrorState, Banner, PageShell, PageHeader) and their import paths | §3.5 and "Stage 2 — as built → Components"        |
| Page patterns (list, detail page, detail dialog, form, settings)                                                                                                                                           | §4                                                |

Board and Platform pages import those components; they do not restyle them with colour classes.

- Board page: `app/(summary)/board/page.tsx`, parts in `features/board/components/`
- Platform: `app/(summary)/platform/companies/page.tsx` and `[id]/page.tsx`, parts in
  `features/platform/components/` (`PlatformAdmins`, `PlatformActivityList`, `ReasonDialog`)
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

Every chip is a `Badge` (`components/ui/badge.tsx`) with a word, never colour alone. Tokens are
the ones in UI_REVIEW §3.1; no raw hex in the TSX except the board colour palette.

| Meaning                       | Look (token / component)                                                                                                                  | Where                                            |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Main action, selected item    | `Button` primary (`bg-primary`, #4F46E5); selected = `bg-primary-soft text-primary-text` + `aria-pressed`                                 | New post, Publish, selected list or status card  |
| Page icons                    | `PageHeader` icon tile: `text-primary` on `bg-primary-soft`                                                                               | Page headers                                     |
| Must read, needs confirmation | `Badge tone="must"`, `Banner tone="must"`, `Button variant="must"`                                                                        | Must read chip, banner, I have read this, Remind |
| Confirmed                     | `Badge tone="success"` with a tick icon; `Banner tone="success"`                                                                          | Confirmed chip, confirmed box                    |
| Pinned                        | `Badge tone="warning"` with the iconsax Bookmark icon (📌 stays only inside the native board picker's option text, where icons cannot go) | Pinned posts and pinned boards                   |
| Draft                         | `Badge tone="warning"`                                                                                                                    | Draft posts                                      |
| Hidden, private               | `Badge tone="neutral"` (EyeSlash / Lock icon)                                                                                             | Hidden posts and boards, private posts           |
| Unread                        | `UnreadDot` + "New" in `text-primary-text`                                                                                                | Cards, sidebar menu                              |
| Danger (delete, discard)      | `Button variant="danger"` / `IconButton variant="danger"`                                                                                 | Confirm boxes, delete icons                      |
| Missing data                  | `text-warning-text`                                                                                                                       | "No head" on units                               |
| Company status                | `StatusPill kind="company"` (`statusTone`)                                                                                                | Platform list and detail                         |

Each board has its own colour (chosen when it is made, from `BOARD_COLORS` in
`features/board/api/board.ts`; each swatch is announced by name, `boardSet.colorName.*`). It
appears as the dot in the board list and as the dot and light tint of the board chip on every
post; the chip text stays `text-foreground`, because a board colour as text can fail contrast.

## Board page

![Board page](board-page.png)

**Layout (computer, `PageShell width="full"`):** the page header with **Mark all as read** (only
when something is unread) and **New post** (only for people who can post); the actions wrap, so
long Khmer labels never overflow. Below it, two columns from 1280px (`xl`):

- **Left, the lists:** All posts, Unread, To confirm, My posts, Drafts (only when you have
  drafts), then **Boards**. Each line is a 40px toggle button (`aria-pressed`) with its count.
  Your pinned boards come first, with a bookmark icon. Each board has a pin button (labelled
  "Pin to top <board>") and, for HR, an edit button: with a mouse they appear on hover or
  keyboard focus; on touch screens they are always visible. HR also gets **+** (add a board) and
  **Manage boards**.
- **Right, the posts:** the "needs your confirmation" `Banner` with **Show**, the board's
  description (when one board is chosen), the `SearchBox`, then post cards. **Load more** appears
  under the 20th post. A failed load shows `ErrorState` with **Try again**; nothing found shows
  `EmptyState`.

**Post card:** a plain `<article>` (no button role). Board chip, then badges (Pinned, Must read or
Confirmed, Hidden, Draft, Private, New), the writer and time on the right, the title (bold when
unread), three lines of text and the first picture. The bottom line has reactions, comments,
"seen by n/N", and for HR on must-read posts "confirmed n/N" (each number has screen-reader text).
Edit and delete (40px `IconButton`s, labelled with the post title) show for the writer and HR:
on hover/focus with a mouse on wide screens, always on touch screens and below 1280px.

The **title is the button** that opens the post window (a draft opens the form instead); its
stretched overlay makes the whole card clickable, and the reactions and edit / delete sit above
it (`relative z-10`), so there are no buttons inside a button. Enter and Space both work.

### On a phone

![Board on a phone](board-phone.png)

The lists become two per row, and the boards become a dropdown under them ("All boards", pinned
ones first). Next to it a **⋯** menu (`Board options`) offers what the computer side list has:
pin / unpin the chosen board, edit it (HR) and add a board (HR). The cards, banner and search
fill the screen width; nothing scrolls sideways at 390px.

## Post window

![Post window](board-post-window.png)

A `Dialog size="lg"` (a bottom sheet on phones). Board chip and badges, title, writer and time at
the top. The content shows formatting, tables and links (links open in a new tab). Pictures and
files come next, then reactions, then underline `Tabs` (real tab roles, arrow keys):
**Comments** and **Seen by n of N**. The comment box stays at the bottom. A comment's delete
button is always visible on touch screens, on hover or focus with a mouse. If the board has
comments or reactions turned off, those parts are hidden and a short note says so.

### Must read

![Must read box](board-must-read.png)

A must-read post shows a `Banner tone="must"`: "Please read this post and confirm" with
**I have read this** (`Button variant="must"`). After confirming, it becomes `tone="success"`:
"You confirmed this post." The post also counts as read.

For HR, the **Seen by** tab adds a confirmations section: "n of N confirmed", a Confirmed list
(with times), a Not confirmed list and **Remind n**. Reminding works once an hour, and only while
someone has not confirmed.

## Writing a post

![Post form](board-post-form.png)

A `Dialog size="xl"`, one column (form pattern, UI_REVIEW §4.3). Fields, top to bottom: **Board**
(`NativeSelect`, only boards you can post on), **Title**, **Private question** (only you and HR
can see it; nobody is notified), **Post** (the editor), **Attach files** (a button; drag and drop
or click; 10MB each), then **Options**:

- HR only: **Pinned to the top**, **Must read**, **Shown to employees** (when editing).
- New posts: **Notify employees** (on by default; not for private questions).

Buttons: **Cancel**, **Save draft** (only while it is a draft), **Preview** (shows the post as
readers will see it; **Back to edit** returns), **Publish** (or **Save** when editing a published
post). On a phone every button takes the full width and Publish is on top. A missing board,
title or text shows its message under the field (and focuses it), not in a toast.

**The editor:** bold, italic, underline, strike-through, left / centre / right, bullet and
numbered lists, link, picture, table (icons, not emoji; 40px buttons on touch). The buttons show
which styles are on (`aria-pressed`). Rules:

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
untouched form closes straight away. The question is a nested `AlertDialog` (focus is trapped in
it; Escape answers Keep writing), so it is always on top of the form.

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

## Board settings

**Manage boards** opens a `Dialog size="lg"` with the list of boards: move up / down, colour tile,
name, badges (who can see, who posts, comments / reactions off), the Shown switch, and edit /
delete `IconButton`s, each labelled with the board name. **Add / Edit board** is a form dialog:
name (required, error under the field), description, colour swatches (40px, announced by
name), and two **radio-card** groups (one `RadioCards` component with real radio inputs: who can
see, who can post), then the Shown / Comments / Reactions switches. A private board with nobody
invited says so under the invite picker. The invite picker uses segmented `Tabs`, the shared
`SearchBox` and 40px checkbox rows.

## Platform (companies)

`/platform/companies` is a list page (UI_REVIEW §4.1) with page `Tabs`: **Companies** (the red
count is companies waiting for approval), **Activity** and **Platform admins**.

- **Companies:** six status cards (Waiting approval, Active, Suspended, Rejected, Closed, All
  companies) **are the filter**: toggle buttons with `aria-pressed`, one chosen at a time; there
  is no second row of status tabs. Then the people line, the new-companies-per-week chart (the
  same numbers are in a screen-reader table), the search, and a `ResponsiveList` (table from
  768px, cards on phones; the actions column has a screen-reader name). Approve / Reject /
  Suspend / Reactivate are on the row; on computers Open, Edit details, Reset password and
  Activity are under ⋯ (on phones the card itself opens the company and the others are buttons). A rejection or suspension reason is shown in full under the company name.
- **Reason dialogs:** reject, suspend, close a company and reset an HR admin's password all use
  one `ReasonDialog`: help text, an optional extra part (who gets the password, as radio cards),
  and a required reason with its error under the field.
- **Platform admins:** add by company and login ID (the company list loads every active company
  itself, so it works on first open), then a `ResponsiveList` of admins with Remove. When only
  one admin is left, Remove is not offered and a note says why.
- **Company detail** (`/platform/companies/[id]`): detail-page pattern, `PageShell width="wide"`,
  `PageHeader` with back link, status and reason; actions Download data, Reopen, Close company.
  Cards: plan (with a usage bar), three figures, details and HR admins, organization (units,
  heads, head count), then the history. **Change plan** checks the same rules as the server: the
  employee limit is empty (no limit) or a whole number of 1 or more; a free trial needs a valid
  last day. Errors show under the fields.

## Empty, loading and error states

- Loading: grey skeleton cards in the shape of the content, not a spinner.
- Empty: `EmptyState`, an icon and one sentence that says what to do ("Your company has no boards
  yet. Add one to start posting." with **Add a board** for HR).
- Search with no results: "No posts match" / "Nothing matches your search."
- A list that cannot load: `ErrorState` in its place, with **Try again** (board posts, platform
  companies, admins and activity).
- Errors from an action: a red toast with the server's message, or a short fallback ("Could not
  save the post"). Form mistakes show under the field instead.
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

- Every icon-only button is an `IconButton` with a label, for example "Pin to top HR News",
  "Bold", "Delete post: <title>"; touch targets are at least 40px.
- Lists, filters and the platform status cards are buttons with `aria-pressed`; the post
  window's Comments / Seen by, the platform page sections and the Units / People switch use tabs.
- Post cards open from their title button (Enter or Space). Dialogs trap focus and close with
  Escape.
- Nothing is shown only on hover or only in a `title`: hover-only buttons are always visible on
  touch screens, and counts like "12/40" have screen-reader text.
- Pictures in the editor and posts have an `alt` attribute.
- Colour is never the only signal: chips also have words (Must read, Draft, Private).

## Known gaps

- A post with a table shows its cells as plain text in the card preview ("Day Status 31 Dec
  Closed…").
- The board list loads every post's read and confirmed state to keep the counts right; for many
  thousands of posts this should move to the database.
- New post opens on the first board you can post on, not the board you are looking at, when you
  are on a list such as All posts.
