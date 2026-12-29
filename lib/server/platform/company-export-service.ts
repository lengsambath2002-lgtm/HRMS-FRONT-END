import 'server-only';
import { sql } from '../db';
import type { Principal } from '../auth';
import { badRequest, forbidden, notFound, unauthorized } from '../http';
import { nowLocal, todayLocal } from '../time';
import * as activity from './platform-activity-service';
import { ZipStream } from './zip-stream';

/**
 * Port of platform/service/CompanyExportService: a copy of one company's data for the platform admin, as a
 * ZIP of CSV files (company, units, employees, leave requests, attendance). Unlike Java (built in memory),
 * the ZIP is streamed while rows are read in pages by id, so a big company fits Vercel's limits. The EXPORT
 * record is written once the whole file has been produced. Leave requests come from form_request (kind LEAVE).
 */
const PAGE = 1000;

/** Java LocalTime.toString: "08:30" when seconds are zero. */
const localTime = (t: string | null) =>
  t == null ? null : t.replace(/^(\d\d:\d\d):00(\.0+)?$/, '$1');

/** One CSV line; values with commas, quotes or line breaks are quoted; formula-like text is neutralised. */
export function row(...values: unknown[]): string {
  return values
    .map((x) => {
      let v = x == null ? '' : String(x);
      if (v !== '' && '=+-@'.includes(v[0]) && !/^-?\d+(\.\d+)?$/.test(v))
        v = "'" + v;
      if (/[,"\n\r]/.test(v)) v = '"' + v.replace(/"/g, '""') + '"';
      return v;
    })
    .join(',');
}

async function* csv(
  header: string[],
  pages: AsyncIterable<string[]>
): AsyncGenerator<string> {
  yield '\uFEFF' + row(...header) + '\r\n'; // BOM, so Excel reads Khmer text correctly
  for await (const lines of pages)
    if (lines.length) yield lines.map((l) => l + '\r\n').join('');
}

/** Checks access and the company; returns what the route needs to stream the file. */
export async function prepareExport(p: Principal | null, orgId: string | null) {
  if (!p) throw unauthorized('Sign in first.');
  if (!p.platformAdmin) throw forbidden('Only platform admins can do this.');
  const [company] = await sql`select * from organization where id = ${
    orgId ?? ''
  }`;
  if (!company) throw notFound('Company not found.');
  if (company.dataDeletedAt != null)
    throw badRequest("This company's personal data has already been deleted.");
  const name =
    'company-' +
    String(company.id).replace(/[^A-Za-z0-9_-]/g, '') +
    '-' +
    todayLocal() +
    '.zip';
  return { filename: name, stream: () => exportStream(p, company) };
}

function exportStream(
  p: Principal,
  company: Record<string, any>
): ReadableStream<Uint8Array> {
  const id: string = company.id;
  const counts = { people: 0, leaves: 0, days: 0 };

  async function* units() {
    let last = 0;
    for (;;) {
      const rows = await sql`
        select id, department_code, name, unit_type, parent_id, head_user_id, active
        from department where organization_id = ${id} and id > ${last} order by id limit ${PAGE}`;
      if (!rows.length) return;
      last = rows[rows.length - 1].id;
      yield rows.map((d) =>
        row(
          d.id,
          d.departmentCode,
          d.name,
          d.unitType ?? 'DEPARTMENT',
          d.parentId,
          d.headUserId,
          d.active
        )
      );
    }
  }

  async function* people() {
    let last = 0;
    for (;;) {
      const rows = await sql`
        select u.id, u.login_id, u.full_name, u.khmer_name, u.email, u.phone, u.gender, u.date_of_birth, u.position,
               d.name as unit, u.hired_date, u.active_status, u.address, u.emergency_contact_name, u.emergency_contact_phone
        from users u left join department d on d.id = u.department_id
        where u.organization_id = ${id} and u.id > ${last} order by u.id limit ${PAGE}`;
      if (!rows.length) return;
      last = rows[rows.length - 1].id;
      counts.people += rows.length;
      yield rows.map((u) =>
        row(
          u.id,
          u.loginId,
          u.fullName,
          u.khmerName,
          u.email,
          u.phone,
          u.gender,
          u.dateOfBirth,
          u.position,
          u.unit,
          u.hiredDate,
          (u.activeStatus ?? '').toUpperCase() === 'N' ? 'N' : 'Y',
          u.address,
          u.emergencyContactName,
          u.emergencyContactPhone
        )
      );
    }
  }

  async function* leaves() {
    let last = 0;
    for (;;) {
      const rows = await sql`
        select r.id, u.login_id, t.name as leave_type, r.start_date, r.end_date, r.days, r.status,
               case when r.values_json ~ '^\\s*\\{' then (r.values_json::jsonb ->> 'reason') end as reason,
               r.submitted_at, r.decided_at
        from form_request r join users u on u.id = r.user_id left join leave_type t on t.id = r.leave_type_id
        where r.form_kind = 'LEAVE' and u.organization_id = ${id} and r.id > ${last} order by r.id limit ${PAGE}`;
      if (!rows.length) return;
      last = rows[rows.length - 1].id;
      counts.leaves += rows.length;
      yield rows.map((l) =>
        row(
          l.id,
          l.loginId,
          l.leaveType,
          l.startDate,
          l.endDate,
          l.days,
          l.status,
          l.reason,
          l.submittedAt,
          l.status === 'APPROVED' ? l.decidedAt : null,
          l.status === 'REJECTED' ? l.decidedAt : null
        )
      );
    }
  }

  async function* attendance() {
    let lastDate = '0001-01-01';
    let lastId = 0;
    for (;;) {
      const rows = await sql`
        select a.id, a.date, u.login_id,
               coalesce((select string_agg(case s.scan_status when 0 then 'CHECK_IN' when 1 then 'CHECK_OUT' else 'null' end
                                           || ' ' || s.scan_time::text, '; ' order by s.scan_order)
                         from attendance_scans s where s.attendance_id = a.id), '') as scans
        from attendances a join users u on u.id = a.user_id
        where u.organization_id = ${id} and (a.date, a.id) > (${lastDate}::date, ${lastId})
        order by a.date, a.id limit ${PAGE}`;
      if (!rows.length) return;
      lastDate = rows[rows.length - 1].date;
      lastId = rows[rows.length - 1].id;
      counts.days += rows.length;
      yield rows.map((a) =>
        row(
          a.loginId,
          a.date,
          String(a.scans)
            .split('; ')
            .filter(Boolean)
            .map((s: string) => {
              const i = s.lastIndexOf(' ');
              return s.substring(0, i) + ' ' + localTime(s.substring(i + 1));
            })
            .join('; ')
        )
      );
    }
  }

  async function* companyRows() {
    const o = company;
    yield [
      row(
        o.id,
        o.name,
        o.code,
        o.status == null || o.status === 'ACTIVE' ? 'ACTIVE' : o.status,
        o.contactEmail,
        o.contactPhone,
        o.address,
        o.createdAt,
        o.approvedAt,
        o.plan,
        o.employeeLimit,
        o.trialEndsAt
      )
    ];
  }

  async function* zip() {
    const z = new ZipStream(nowLocal());
    yield* z.entry(
      'company.csv',
      csv(
        [
          'id',
          'name',
          'code',
          'status',
          'contact_email',
          'contact_phone',
          'address',
          'registered',
          'approved',
          'plan',
          'employee_limit',
          'trial_ends'
        ],
        companyRows()
      )
    );
    yield* z.entry(
      'units.csv',
      csv(
        [
          'id',
          'code',
          'name',
          'type',
          'parent_id',
          'head_employee_id',
          'active'
        ],
        units()
      )
    );
    yield* z.entry(
      'employees.csv',
      csv(
        [
          'id',
          'login_id',
          'full_name',
          'khmer_name',
          'email',
          'phone',
          'gender',
          'date_of_birth',
          'position',
          'unit',
          'hired',
          'active',
          'address',
          'emergency_contact',
          'emergency_phone'
        ],
        people()
      )
    );
    yield* z.entry(
      'leave_requests.csv',
      csv(
        [
          'id',
          'employee_login_id',
          'leave_type',
          'start',
          'end',
          'days',
          'status',
          'reason',
          'applied',
          'approved',
          'rejected'
        ],
        leaves()
      )
    );
    yield* z.entry(
      'attendance.csv',
      csv(['employee_login_id', 'date', 'scans'], attendance())
    );
    yield z.finish();
    await activity.record(
      p,
      id,
      activity.EXPORT,
      null,
      null,
      counts.people +
        ' employees, ' +
        counts.leaves +
        ' leave requests, ' +
        counts.days +
        ' attendance days'
    );
  }

  const it = zip();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await it.next();
        if (done) controller.close();
        else controller.enqueue(new Uint8Array(value));
      } catch (e) {
        console.error(
          `[export] company ${id} export failed: ${(e as Error)?.message}`
        );
        controller.error(e);
      }
    },
    async cancel() {
      await it.return(undefined);
    }
  });
}
