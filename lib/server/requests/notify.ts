import 'server-only';
import { sql } from '../db';
import { todayLocal } from '../time';
import {
  savedUserNotification,
  pushToUsers
} from '../core/notification-service';
import {
  notificationStatusOf,
  runSafely,
  sendBulkLeaveApprovalEmailAsync,
  sendBulkNotificationAsync,
  formatDdMmmYyyy
} from '../core/service-async';
import {
  currentStep,
  loadRecord,
  loadSteps,
  needsHrFinal,
  type ReqRecord
} from './queries';

/**
 * What the people around a request are told, after the transaction committed (never throws).
 * HR forms keep FormRequestService's wording (BoardNotifier: type FORM_REQUEST / FORM_DECIDED, status BOARD);
 * leave and overtime keep their old notification types/statuses (leave type id / overtime type, ACCEPTED…)
 * and the decision notification + email of ServiceAsync. request_id is always the form_request id.
 */

export const NOTIFY_NEW = 'FORM_REQUEST';
export const NOTIFY_DECIDED = 'FORM_DECIDED';
const MAX_BODY = 255;

export interface Actor {
  id: number;
  name: string;
  profilePhoto: string | null;
}

const shorten = (s: string) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length <= MAX_BODY ? t : t.substring(0, MAX_BODY - 1) + '…';
};

const isLeaveOrOt = (r: ReqRecord) =>
  r.formKind === 'LEAVE' || r.formKind === 'OVERTIME';

function typeOf(r: ReqRecord): string {
  if (r.formKind === 'LEAVE') return r.leaveTypeId ?? 'LEAVE';
  if (r.formKind === 'OVERTIME') return r.overtimeType ?? 'OVERTIME';
  return NOTIFY_NEW;
}

function durationOf(r: ReqRecord): string | null {
  if (r.days != null) return String(r.days);
  if (r.minutes != null)
    return String(Math.round((r.minutes / 60) * 100) / 100);
  return null;
}

async function save(
  r: ReqRecord,
  actorId: number,
  to: number[],
  title: string,
  content: string,
  type: string,
  status: string
) {
  const receivers = [...new Set(to)].filter((id) => id != null);
  if (receivers.length === 0) return;
  await savedUserNotification({
    title: shorten(title),
    content: shorten(content),
    type,
    status,
    senderId: actorId,
    requestId: r.id,
    duration: durationOf(r),
    startDate: r.startDate ?? todayLocal(),
    endDate: r.endDate ?? r.startDate ?? todayLocal(),
    receivers: receivers.map((receiverId) => ({ receiverId, status }))
  });
  await pushToUsers(receivers, {
    title: shorten(title),
    body: shorten(content)
  });
}

async function hrAdminsOf(orgId: string, except: number): Promise<number[]> {
  const rows = await sql`
    select distinct u.id from users u join user_roles ur on ur.user_id = u.id
    where u.organization_id = ${orgId} and ur.role = 'HR_ADMIN' and u.active_status is distinct from 'N' and u.id <> ${except}`;
  return rows.map((x) => Number(x.id));
}

/**
 * FormRequestService.notifyTurn: tells whoever decides next (the current step's approver; HR admins when the
 * request has no approver or waits for HR) that a request waits for them. `cc`: also tell the people in copy.
 */
export async function notifyTurn(
  orgId: string,
  requestId: number,
  sender: Actor,
  cc = false
) {
  await runSafely(`notify turn of request ${requestId}`, async () => {
    const r = await loadRecord(orgId, requestId);
    if (!r) return;
    const steps = (await loadSteps([r.id])).get(r.id) ?? [];
    const cur = currentStep(steps);
    const to = cur
      ? [cur.approverId]
      : steps.length === 0 || needsHrFinal(r)
      ? await hrAdminsOf(orgId, r.userId)
      : [];
    const who = r.empFullName ?? '';
    const status = isLeaveOrOt(r) ? notificationStatusOf(r.status) : 'BOARD';
    await save(
      r,
      sender.id,
      to,
      `${r.formName} from ${who}`,
      `${who} sent a ${r.formName} request for your approval.`,
      typeOf(r),
      status
    );
    if (cc && r.ccUserIds?.length) {
      const others = r.ccUserIds
        .map(Number)
        .filter((id) => id !== r.userId && !to.includes(id));
      await save(
        r,
        sender.id,
        others,
        `${r.formName} from ${who}`,
        `${who} sent a ${r.formName} request. You are in copy.`,
        typeOf(r),
        status
      );
    }
  });
}

/** The final decision: leave/overtime as ServiceAsync did (notification + email), HR forms as FormRequestService. */
export async function notifyDecided(
  orgId: string,
  requestIds: number[],
  actor: Actor
) {
  if (requestIds.length === 0) return;
  await runSafely('notify decided requests', async () => {
    const leaveOt: number[] = [];
    for (const id of requestIds) {
      const r = await loadRecord(orgId, id);
      if (!r) continue;
      if (isLeaveOrOt(r)) {
        leaveOt.push(r.id);
        // web push too (sendBulkNotificationAsync only reaches phones)
        await runSafely('web push', () =>
          pushToUsers([r.userId], {
            title: r.formName,
            body: `Your ${r.formName.toLowerCase()} request was ${
              r.status === 'APPROVED' ? 'approved' : 'rejected'
            }.`
          })
        );
        continue;
      }
      const outcome = r.status === 'APPROVED' ? 'approved' : 'rejected';
      const note = r.decisionNote ? ` ${r.decisionNote}` : '';
      await runSafely(`notify request ${r.id}`, () =>
        save(
          r,
          actor.id,
          [r.userId],
          `${r.formName} ${outcome}`,
          `${actor.name} ${outcome} your request.${note}`,
          NOTIFY_DECIDED,
          'BOARD'
        )
      );
    }
    if (leaveOt.length) {
      await sendBulkNotificationAsync(orgId, leaveOt, {
        id: actor.id,
        profilePhoto: actor.profilePhoto
      });
      await sendBulkLeaveApprovalEmailAsync(orgId, leaveOt);
    }
  });
}

/** cancelMyLeave / cancelMyOvertime: the approvers are told the employee withdrew the request. */
export async function notifyCancelled(
  orgId: string,
  requestId: number,
  actor: Actor
) {
  await runSafely(`notify cancel of request ${requestId}`, async () => {
    const r = await loadRecord(orgId, requestId);
    if (!r) return;
    const steps = (await loadSteps([r.id])).get(r.id) ?? [];
    const to = steps.map((s) => s.approverId).filter((id) => id !== r.userId);
    let title = `${r.formName} cancelled`;
    let content = `${actor.name} cancelled their ${r.formName} request.`;
    if (r.formKind === 'LEAVE' && r.startDate) {
      const range =
        r.startDate === r.endDate || !r.endDate
          ? formatDdMmmYyyy(r.startDate)
          : `${formatDdMmmYyyy(r.startDate)} - ${formatDdMmmYyyy(r.endDate)}`;
      title = 'Leave request cancelled';
      content = `${actor.name} cancelled their leave request for ${range}.`;
    } else if (r.formKind === 'OVERTIME' && r.startDate) {
      title = 'Overtime request cancelled';
      content = `${
        actor.name
      } cancelled their overtime request for ${formatDdMmmYyyy(r.startDate)}.`;
    }
    await save(r, actor.id, to, title, content, typeOf(r), 'CANCELLED');
  });
}
