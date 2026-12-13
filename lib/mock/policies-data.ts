/** Demo company policies (Markdown, rendered by features/policies/components/PolicyMarkdown.tsx). Invented text. */

export type DemoPolicy = {
  id: number;
  title: string;
  category: string | null;
  summary: string | null;
  content: string;
  status: 'DRAFT' | 'PUBLISHED';
  effectiveDate: string | null;
  version: number;
  publishedAt: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
};

const LEAVE = `## Purpose

This policy explains how much paid leave you get, how to ask for it and how it is approved.

## Entitlement

| Leave type | Days per year | Notes |
| --- | --- | --- |
| Annual leave | 18 | Grows by 1 day for every 3 years of service |
| Sick leave | 7 | A doctor's note is needed for more than 2 days in a row |
| Special leave | 7 | Marriage, a new baby, or a death in the family |
| Maternity leave | 90 | Paid at 50% by the company and 50% by NSSF |

## Asking for leave

1. Open **Leave** and choose **Request leave**.
2. Pick the type, the dates and, for half days, morning or afternoon.
3. Your line manager reviews it first; HR gives the final approval.

> Ask at least **3 working days** ahead for annual leave. Sick leave can be asked on the day.

## Carry-over

- Up to **5 unused annual days** move to the next year and must be used by 31 March.
- Days above that are lost; they are not paid out.

## Public holidays

Public holidays shown in the **Calendar** do not count as leave days.`;

const REMOTE = `## Who can work remotely

Anyone who has passed probation may work from home up to **2 days a week**, agreed with their manager.

## Rules

- Be reachable on chat during core hours, **09:30–16:00**.
- Check in from the app as usual; remote check-in records your location only once.
- Join meetings with your camera on when you present.
- Keep company data on company devices and use the VPN.

## When it is not possible

Your manager may ask you to come in for releases, workshops, onboarding of a new team member, or customer visits.

---

Working abroad for more than 5 days needs written approval from HR.`;

const CONDUCT = `## Our values

We treat each other with **respect**, act with **honesty**, and take **ownership** of our work.

## Expected behaviour

- Speak up early when something blocks you.
- Give feedback on the work, never on the person.
- Keep customer and colleague information private.

## Not accepted

- Harassment or discrimination of any kind, online or offline.
- Sharing passwords, badges or another person's account.
- Accepting gifts worth more than **$50** from suppliers or customers.

## Reporting a concern

Talk to your manager or to HR. You can also write to *ethics@example.com*; reports are handled in confidence and nobody is penalised for raising a concern in good faith.`;

const OVERTIME = `## When overtime applies

Overtime is work your manager asked for beyond your scheduled hours. It must be requested **before** the work is done, except in an emergency.

## Rates

| Day | Rate |
| --- | --- |
| Weekday (after 17:00) | 150% |
| Weekend | 200% |
| Public holiday | 200% |

## Limits

- At most **2 hours** on a weekday and **8 hours** on a weekend day.
- At most **40 hours** in a month.

Overtime hours can be paid in the next payroll or taken as time off within 3 months.`;

const EXPENSES = `## Draft — not yet published

Travel and expense rules for 2027 are being reviewed with Finance.

- Per diem for travel inside Cambodia: **$25** a day.
- Hotel up to **$60** a night, booked through HR.
- Keep every receipt; submit them within **10 days** of returning.`;

export const policySeed = (): DemoPolicy[] => [
  {
    id: 1,
    title: 'Leave policy',
    category: 'Time off',
    summary:
      'How much leave you get, how to request it and how it is approved.',
    content: LEAVE,
    status: 'PUBLISHED',
    effectiveDate: '2026-01-01',
    version: 3,
    publishedAt: '2026-01-02T10:00:00',
    updatedAt: '2026-01-02T10:00:00',
    updatedBy: 'Sophea Chan'
  },
  {
    id: 2,
    title: 'Overtime policy',
    category: 'Time off',
    summary: 'When overtime applies, the rates paid and the monthly limits.',
    content: OVERTIME,
    status: 'PUBLISHED',
    effectiveDate: '2026-01-01',
    version: 2,
    publishedAt: '2026-01-02T10:05:00',
    updatedAt: '2026-01-02T10:05:00',
    updatedBy: 'Sophea Chan'
  },
  {
    id: 3,
    title: 'Remote work',
    category: 'Working here',
    summary: 'Working from home up to two days a week, and what is expected.',
    content: REMOTE,
    status: 'PUBLISHED',
    effectiveDate: '2026-03-01',
    version: 1,
    publishedAt: '2026-02-20T14:30:00',
    updatedAt: '2026-02-20T14:30:00',
    updatedBy: 'Sophea Chan'
  },
  {
    id: 4,
    title: 'Code of conduct',
    category: 'Working here',
    summary:
      'How we work together, what is not accepted and how to raise a concern.',
    content: CONDUCT,
    status: 'PUBLISHED',
    effectiveDate: '2025-01-06',
    version: 1,
    publishedAt: '2025-01-06T09:00:00',
    updatedAt: '2025-01-06T09:00:00',
    updatedBy: 'Sophea Chan'
  },
  {
    id: 5,
    title: 'Travel and expenses',
    category: 'Money',
    summary: 'Per diem, hotels and receipts for business trips.',
    content: EXPENSES,
    status: 'DRAFT',
    effectiveDate: null,
    version: 0,
    publishedAt: null,
    updatedAt: '2026-11-28T16:00:00',
    updatedBy: 'Sophea Chan'
  }
];
