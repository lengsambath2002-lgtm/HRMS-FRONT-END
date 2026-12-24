/**
 * Demo answers for the one request / approval API (docId): each call is sent to the demo route of
 * the old endpoint for that kind, as the backend's RequestHubController does.
 */
import { dispatch, fail, ok, route, Ctx, Reply } from '../core';

type Kind = 'leave' | 'overtime' | 'forms';

function parse(raw: any): { kind: Kind; formId: number | null } | null {
  const d = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (d === 'leave' || d === 'overtime' || d === 'forms')
    return { kind: d, formId: null };
  const m = /^form:(\d{1,18})$/.exec(d);
  return m ? { kind: 'forms', formId: Number(m[1]) } : null;
}

const call = (ctx: Ctx, method: string, url: string, opts: any = {}) =>
  dispatch(method, url, { ...opts, auth: ctx.auth });

const bad = () =>
  fail(400, 'docId must be leave, overtime, forms or form:<id>.');

function decision(raw: any): 'ACCEPTED' | 'REJECTED' | null {
  const s = String(raw ?? '').toUpperCase();
  return s === 'APPROVED' || s === 'ACCEPTED'
    ? 'ACCEPTED'
    : s === 'REJECTED'
    ? 'REJECTED'
    : null;
}

route('GET', '/v1/docs', async (ctx) => {
  const r = await call(ctx, 'GET', '/v1/request-forms');
  const forms = (r.data?.payload as any[]) ?? [];
  return [
    { docId: 'leave', kind: 'LEAVE', name: 'Leave' },
    { docId: 'overtime', kind: 'OVERTIME', name: 'Overtime' },
    ...forms.map((f) => ({
      docId: `form:${f.id}`,
      kind: f.kind,
      name: f.name,
      form: f
    }))
  ];
});

route('POST', '/v1/requests', async (ctx): Promise<Reply> => {
  const d = parse(ctx.body?.docId);
  if (!d) return bad();
  const values = ctx.body?.values ?? {};
  if (d.kind === 'leave')
    return call(ctx, 'POST', '/leave/request', { data: values });
  if (d.kind === 'overtime')
    return call(ctx, 'POST', '/overtime/request', { data: values });
  if (!d.formId) return fail(400, 'Choose one form: docId form:<id>.');
  return call(ctx, 'POST', '/v1/form-requests', {
    data: { formId: d.formId, values }
  });
});

route('GET', '/v1/requests/mine', async (ctx): Promise<Reply> => {
  const d = parse(ctx.query.docId);
  if (!d) return bad();
  const params = { ...ctx.query, docId: undefined };
  if (d.kind === 'leave')
    return call(ctx, 'GET', '/leave/my_leaves', { params });
  if (d.kind === 'overtime')
    return call(ctx, 'GET', '/overtime/my_overtime_request', { params });
  const r = await call(ctx, 'GET', '/v1/form-requests/mine');
  if (!d.formId || r.status >= 400) return r;
  return ok(
    ((r.data?.payload as any[]) ?? []).filter((x) => x.formId === d.formId)
  );
});

route('GET', '/v1/requests/:id', async (ctx): Promise<Reply> => {
  const d = parse(ctx.query.docId);
  if (!d) return bad();
  const id = ctx.params.id;
  if (d.kind === 'leave') return call(ctx, 'GET', `/leave/getLeaveBy/${id}`);
  if (d.kind === 'overtime')
    return call(ctx, 'GET', `/overtime/overtime_request_id/${id}`);
  return call(ctx, 'GET', `/v1/form-requests/${id}`);
});

route('POST', '/v1/requests/:id/cancel', async (ctx): Promise<Reply> => {
  const d = parse(ctx.query.docId);
  if (!d) return bad();
  const id = ctx.params.id;
  if (d.kind === 'leave') return call(ctx, 'POST', `/leave/${id}/cancel`);
  if (d.kind === 'overtime') return call(ctx, 'POST', `/overtime/${id}/cancel`);
  return call(ctx, 'POST', `/v1/form-requests/${id}/cancel`);
});

route('GET', '/v1/approvals', async (ctx): Promise<Reply> => {
  const d = parse(ctx.query.docId);
  if (!d) return bad();
  const params = { ...ctx.query, docId: undefined };
  if (d.kind === 'leave')
    return call(ctx, 'GET', '/team/leave-requests', { params });
  if (d.kind === 'overtime')
    return call(ctx, 'GET', '/team/overtime-requests', { params });
  return call(ctx, 'GET', '/v1/form-requests/review', {
    params: {
      status: ctx.query.status,
      ...(d.formId ? { formId: d.formId } : {})
    }
  });
});

async function decide(ctx: Ctx, ids: number[]): Promise<Reply> {
  const d = parse(ctx.body?.docId);
  if (!d) return bad();
  if (d.kind === 'forms')
    return ids.length === 1 && ctx.params.id
      ? call(ctx, 'POST', `/v1/form-requests/${ids[0]}/decide`, {
          data: ctx.body
        })
      : call(ctx, 'POST', '/v1/form-requests/decide', { data: ctx.body });
  const status = decision(ctx.body?.decision);
  if (!status) return fail(400, 'decision must be APPROVED or REJECTED.');
  if (!ids.length) return fail(400, 'Choose at least one request.');
  const area = d.kind === 'leave' ? 'leave-requests' : 'overtime-requests';
  return call(ctx, 'PUT', `/team/${area}/${ids.join(',')}/status/${status}`);
}

route('POST', '/v1/approvals/decide', (ctx) =>
  decide(
    ctx,
    ((ctx.body?.ids as any[]) ?? []).map(Number).filter(Number.isFinite)
  )
);
route('POST', '/v1/approvals/:id/decide', (ctx) =>
  decide(ctx, [Number(ctx.params.id)])
);
