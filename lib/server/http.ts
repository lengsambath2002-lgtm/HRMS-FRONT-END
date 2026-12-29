import 'server-only';
import { NextResponse } from 'next/server';
import { nowLocal } from './time';

/**
 * Responses in the Spring backend's shapes, so the frontend and mobile app need no changes:
 *   ApiResponse   {status, statusCode, message, payload?, date}
 *   ApiResponseV2 {status, message, payload?, pagination, date}
 *   errors        {status: false, statusCode, message, date}
 */

/** Throw from a handler to answer with this status and message (Spring's AuthException & co). */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export const badRequest = (m: string) => new ApiError(400, m);
export const unauthorized = (m = 'Sign in first.') => new ApiError(401, m);
export const forbidden = (m = 'Access Denied') => new ApiError(403, m);
export const notFound = (m = 'Not found.') => new ApiError(404, m);
export const conflict = (m: string) => new ApiError(409, m);
export const payloadTooLarge = (m: string) => new ApiError(413, m);
/** A deliberate 500 with a fixed message (Java's InternalServerErrorException / RuntimeException("...")). */
export const serverError = (m = 'Something went wrong.') =>
  new ApiError(500, m);

/**
 * An ApiResponse whose fields the service chose itself (status may be false with statusCode 404/500 while
 * the HTTP status stays 200, as several Spring services did). payload is omitted when null/undefined
 * (@JsonInclude(NON_NULL)).
 */
export interface ApiResult<T = unknown> {
  status: boolean;
  statusCode: number;
  message: string;
  payload?: T | null;
}

export function envelope<T>(r: ApiResult<T>, httpStatus = 200) {
  const body: Record<string, unknown> = {
    status: r.status,
    statusCode: r.statusCode,
    message: r.message
  };
  if (r.payload !== undefined && r.payload !== null) body.payload = r.payload;
  body.date = nowLocal();
  return NextResponse.json(body, { status: httpStatus });
}

export function ok<T>(payload?: T, message = 'Success', statusCode = 200) {
  const body: Record<string, unknown> = { status: true, statusCode, message };
  if (payload !== undefined && payload !== null) body.payload = payload;
  body.date = nowLocal();
  return NextResponse.json(body, { status: statusCode });
}

export interface Pagination {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export function okPaged<T>(
  payload: T,
  pagination: Pagination,
  message = 'Success'
) {
  return NextResponse.json({
    status: true,
    message,
    payload,
    pagination,
    date: nowLocal()
  });
}

export function fail(status: number, message: string) {
  return NextResponse.json(
    { status: false, statusCode: status, message, date: nowLocal() },
    { status }
  );
}

/** Turns anything thrown in a handler into an error response. Unknown errors never leak their text. */
export function toErrorResponse(e: unknown) {
  if (e instanceof ApiError) return fail(e.status, e.message);
  // Postgres unique violation: same 409 Spring gave for EntityExistsException
  if (typeof e === 'object' && e && (e as { code?: string }).code === '23505') {
    return fail(409, 'This already exists.');
  }
  console.error('[api] unhandled error', e);
  return fail(500, 'Something went wrong.');
}

/** JSON body, or a 400 in Spring's words when it cannot be read. */
export async function readJson<T = any>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw badRequest('The request could not be read. Check the data you sent.');
  }
}
