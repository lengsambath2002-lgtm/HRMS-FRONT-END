import { listCompanyLeaveTypes } from '@/features/employees/api/management';
import { listJobTypes } from '@/features/overtime/api/jobTypes';
import { scheduleOverview, Schedule } from '@/features/schedule/api/schedules';
import { checkInSetup } from '@/features/checkin/api/checkin';
import ihttps from '@/lib/api/ihttp';
import { AreaRules, RuleArea } from '@/features/policies/api/rules';

type T = (k: string, v?: Record<string, string | number>) => string;

/** Company data each policy quotes (fetched once; anything that fails is left out). */
export type PolicyContext = {
  leaveTypes?: { name: string; days: number; description?: string }[];
  leavePeriod?: { from: string; until: string } | null;
  jobTypes?: { name: string; month: number; weekend: number }[];
  schedules?: Schedule[];
  methods?: string[];
  locations?: { name: string; radius: number }[];
};

export async function loadPolicyContext(
  area: RuleArea
): Promise<PolicyContext> {
  const ctx: PolicyContext = {};
  const safe = async (f: () => Promise<void>) => {
    try {
      await f();
    } catch {
      /* not visible to this person: the section is left out */
    }
  };
  if (area === 'leave') {
    await Promise.all([
      safe(async () => {
        const list = (await listCompanyLeaveTypes()).data?.payload || [];
        ctx.leaveTypes = list
          .filter((l: any) => l.enabled)
          .map((l: any) => ({
            name: l.name,
            days: l.defaultBalanceDay,
            description: l.description
          }));
      }),
      safe(async () => {
        const p = (
          await ihttps.get(
            `/v1/leave-ops/balances?year=${new Date().getFullYear()}`
          )
        ).data?.payload;
        ctx.leavePeriod = p?.started
          ? { from: p.validFrom, until: p.validUntil }
          : null;
      })
    ]);
  }
  if (area === 'overtime') {
    await safe(async () => {
      const list = (await listJobTypes()).data?.payload || [];
      ctx.jobTypes = list.map((j: any) => ({
        name: j.name,
        month: j.monthlyLimitHours,
        weekend: j.weekendMaxHours
      }));
    });
  }
  if (area === 'attendance') {
    await Promise.all([
      safe(async () => {
        ctx.schedules =
          (await scheduleOverview()).data?.payload?.schedules || [];
      }),
      safe(async () => {
        const s = (await checkInSetup()).data?.payload;
        ctx.methods = s?.methods || [];
        ctx.locations = (s?.locations || [])
          .filter((l: any) => l.active)
          .map((l: any) => ({ name: l.name, radius: l.radius }));
      })
    ]);
  }
  return ctx;
}

const n = (v: number) => (v === Math.round(v) ? String(v) : String(v));
const day = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
const cell = (s: string) => (s || '').replace(/\|/g, '/');

/** The policy as Markdown, written from the rules and the company's own settings. */
export function policyMarkdown(
  area: RuleArea,
  r: AreaRules,
  ctx: PolicyContext,
  t: T
): string {
  const out: string[] = [];
  if (area === 'leave') {
    if (ctx.leaveTypes?.length) {
      out.push(
        `# ${t('rp.leave.types')}`,
        '',
        `| ${t('rp.col.leaveType')} | ${t('rp.col.daysYear')} | ${t(
          'rp.col.notes'
        )} |`,
        '| --- | --- | --- |'
      );
      ctx.leaveTypes.forEach((l) =>
        out.push(
          `| ${cell(l.name)} | ${n(l.days)} | ${cell(l.description || '')} |`
        )
      );
      out.push('', t('rp.leave.partTime'), '');
    }
    out.push(
      `# ${t('rp.leave.requesting')}`,
      '',
      `1. ${t('rp.leave.req1')}`,
      `2. ${t('rp.leave.req2')}`,
      ''
    );
    out.push(
      `- ${t('rp.leave.sick', { n: n(r.sickMinDays) })}`,
      `- ${t('rp.leave.special', { n: n(r.specialMaxDays) })}`,
      `- ${t(
        Number(r.advanceDays) > 0
          ? 'rp.leave.balanceAdvance'
          : 'rp.leave.balance',
        { n: n(Number(r.advanceDays ?? 0)) }
      )}`,
      `- ${t('rp.leave.noOverlap')}`,
      ''
    );
    out.push(`# ${t('rp.leave.period')}`, '', t('rp.leave.periodText'));
    if (ctx.leavePeriod)
      out.push(
        '',
        `> ${t('rp.leave.thisYear', {
          from: day(ctx.leavePeriod.from),
          until: day(ctx.leavePeriod.until)
        })}`
      );
    out.push('');
  }
  if (area === 'overtime') {
    if (ctx.jobTypes?.length) {
      out.push(
        `# ${t('rp.ot.limits')}`,
        '',
        `| ${t('rp.col.jobType')} | ${t('rp.col.perMonth')} | ${t(
          'rp.col.dayOff'
        )} |`,
        '| --- | --- | --- |'
      );
      ctx.jobTypes.forEach((j) =>
        out.push(
          `| ${cell(j.name)} | ${n(j.month)} h | ${n(
            Math.min(j.weekend, 10)
          )} h |`
        )
      );
      out.push('');
    }
    out.push(
      `# ${t('rp.ot.weekday')}`,
      '',
      `- ${t('rp.ot.min', { n: n(r.minHours) })}`,
      `- ${t('rp.ot.normal', { n: n(r.weekdayNormalMaxHours) })}`
    );
    if (r.weekdayExceptionalMaxHours > r.weekdayNormalMaxHours)
      out.push(
        `- ${t('rp.ot.urgent', { n: n(r.weekdayExceptionalMaxHours) })}`
      );
    out.push(
      '',
      `# ${t('rp.ot.requesting')}`,
      '',
      `1. ${t('rp.ot.req1')}`,
      `2. ${t('rp.ot.req2')}`,
      `3. ${t('rp.ot.req3')}`,
      ''
    );
    out.push(`# ${t('rp.ot.period')}`, '', t('rp.ot.periodText'), '');
    out.push(
      `# ${t('rp.ot.law')}`,
      '',
      `> ${t('rp.ot.lawDay')}`,
      '',
      `- ${t('rp.ot.pay150')}`,
      `- ${t('rp.ot.pay200')}`,
      ''
    );
  }
  if (area === 'attendance') {
    if (ctx.schedules?.length) {
      out.push(
        `# ${t('rp.att.hours')}`,
        '',
        `| ${t('rp.col.hours')} | ${t('rp.col.kind')} | ${t(
          'rp.col.default'
        )} |`,
        '| --- | --- | --- |'
      );
      ctx.schedules.forEach((s) =>
        out.push(
          `| ${s.startWorkTime} – ${s.endWorkTime} | ${cell(
            s.kindName?.trim() || t(`attops.type.${s.workType || 'FULL_TIME'}`)
          )} | ${s.isDefault ? t('rp.yes') : ''} |`
        )
      );
      out.push('');
    }
    out.push(`# ${t('rp.att.checking')}`, '');
    if (ctx.methods?.length)
      out.push(
        `- ${t('rp.att.methods', {
          list: ctx.methods.map((m) => t(`rp.method.${m}`)).join(', ')
        })}`
      );
    if (ctx.methods?.includes('MOBILE'))
      out.push(`- ${t('rp.att.mobile', { m: n(r.gpsAllowanceMeters) })}`);
    out.push(
      `- ${t('rp.att.auto')}`,
      `- ${t('rp.att.repeat', { s: n(r.duplicateSeconds) })}`
    );
    if (Number(r.remindCheckInMinutes) > 0)
      out.push(`- ${t('rp.att.remindIn', { m: n(r.remindCheckInMinutes) })}`);
    if (Number(r.remindCheckOutMinutes) > 0)
      out.push(`- ${t('rp.att.remindOut', { m: n(r.remindCheckOutMinutes) })}`);
    out.push('');
    if (ctx.locations?.length) {
      out.push(
        `| ${t('rp.col.location')} | ${t('rp.col.range')} |`,
        '| --- | --- |'
      );
      ctx.locations.forEach((l) =>
        out.push(`| ${cell(l.name)} | ${n(l.radius)} m |`)
      );
      out.push('');
    }
    out.push(
      `# ${t('rp.att.late')}`,
      '',
      `- ${t('rp.att.lateRule')}`,
      `- ${t('rp.att.earlyRule')}`,
      `- ${t('rp.att.missedRule')}`,
      `- ${t('rp.att.flexRule')}`,
      ''
    );
    // late / missed check-ins, as HR set them (0 = not counted, 1 = warning, 2 = taken off annual leave)
    const mode = Number(r.penaltyMode ?? 1);
    if (mode > 0)
      out.push(
        `- ${t('rp.att.penaltyGrace', { m: n(r.lateGraceMinutes) })}`,
        `- ${t('rp.att.penaltyRates', {
          c1: n(r.lateMinorCount),
          d1: n(r.lateMinorDays),
          c2: n(r.lateMidCount),
          d2: n(r.lateMidDays),
          d3: n(r.lateMajorDays),
          mi: n(r.missInDays),
          mo: n(r.missOutDays),
          mb: n(r.missBothDays)
        })}`,
        `- ${t(mode === 2 ? 'rp.att.penaltyDeduct' : 'rp.att.penaltyWarn')}`,
        `- ${t('rp.att.penaltyNever')}`,
        ''
      );
    out.push(`# ${t('rp.att.exceptions')}`, '', t('rp.att.exceptionsText'), '');
  }
  if (r.notes?.trim()) out.push(`# ${t('rp.notes')}`, '', r.notes.trim(), '');
  return out.join('\n');
}
