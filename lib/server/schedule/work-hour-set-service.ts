import 'server-only';
import { sql } from '../db';
import type { Principal } from '../auth';
import { id as companyId } from '../core/current-company';

/**
 * Port of WorkHourSetService: the company's work types (work_hour_set) with their hour sets, as the
 * WorkHourSet entity serialized ({ id, workType, name, orgId, hourSets: [HourSet without workHourSet] }).
 */
export async function listAllWorkHour(p: Principal) {
  const orgId = companyId(p);
  const kinds =
    await sql`select id, work_type, name, org_id from work_hour_set where org_id = ${orgId} order by id`;
  const hours = kinds.length
    ? await sql`
        select id, start_work_time, end_work_time, flex_minutes, org_id, work_hour_set_id
        from seting_hours where work_hour_set_id in ${sql(
          kinds.map((k) => k.id as number)
        )} order by id`
    : [];
  return kinds.map((k) => ({
    id: k.id,
    workType: k.workType,
    name: k.name,
    orgId: k.orgId,
    hourSets: hours
      .filter((h) => h.workHourSetId === k.id)
      .map((h) => ({
        id: h.id,
        startWorkTime: h.startWorkTime,
        endWorkTime: h.endWorkTime,
        flexMinutes: h.flexMinutes,
        orgId: h.orgId
      }))
  }));
}
