import 'server-only';
import ExcelJS from 'exceljs';
import { sql } from '../db';
import type { Principal } from '../auth';
import { ApiError, badRequest } from '../http';
import { id as companyId } from '../core/current-company';
import {
  overtimeInRange,
  type OvertimeRecord
} from '../overtime/overtime-query-service';
import { isWeekend, loadHolidays } from '../overtime/overtime-rules';
import {
  add,
  compareToZero,
  decOfNumber,
  div,
  mul,
  parseDec,
  round2,
  setScale,
  toNumber,
  type Dec
} from './decimal';

/**
 * Port of salary/service/SalaryImportService (Apache POI → exceljs). Salary data is only read, never stored.
 * Overtime comes from APPROVED OVERTIME form_request rows (start_date = overtime date).
 */

/** SalaryImportValidationDto (Jackson field order; nulls are written). */
export interface SalaryImportValidationDto {
  rowNumber: number;
  internalId: string | null;
  employeeId: string | null;
  employeeName: string | null;
  team: string | null;
  overtimeDate: string | null;
  startTime: string | null; // LocalTime.toString(): "18:00" (":ss" only when not zero)
  endTime: string | null;
  totalHours: number | null;
  calTotalHours: number | null;
  basicSalary: number | null;
  overtimeFee: number | null;
  mealFee: number | null;
  totalFee: number | null;
  objective: string | null;
  dayOfWeek: string | null;
  holiday: string | null;
}

/** SalaryImportResultDto */
export interface SalaryImportResultDto {
  totalRecords: number;
  successfulRecords: number;
  failedRecords: number;
  validations: SalaryImportValidationDto[];
  message: string;
}

/** A failure while reading the file (Java: IOException → 500 "Failed to process file: …"). */
export class FileProcessingError extends Error {}

const DEFAULT_WORKING_DAYS = 22;

function emptyDto(rowNumber: number): SalaryImportValidationDto {
  return {
    rowNumber,
    internalId: null,
    employeeId: null,
    employeeName: null,
    team: null,
    overtimeDate: null,
    startTime: null,
    endTime: null,
    totalHours: null,
    calTotalHours: null,
    basicSalary: null,
    overtimeFee: null,
    mealFee: null,
    totalFee: null,
    objective: null,
    dayOfWeek: null,
    holiday: null
  };
}

// ------------------------------------------------------------------ template / export

/** GET /admin/salary-import/download-template: InternalId, Full Name, salary (empty) for active employees. */
export async function generateSalaryImportTemplate(
  p: Principal
): Promise<Buffer> {
  const orgId = companyId(p);
  const users = await sql`
    select u.internal_id, u.full_name, u.name
    from users u join department d on d.id = u.department_id
    where u.active_status = 'Y' and u.organization_id = ${orgId}
    order by (case when u.updated_by is null then 0 else 1 end) asc, d.name asc, u.update_at desc`;
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Salary Import');
  sheet.addRow(['InternalId', 'Full Name', 'salary']);
  for (const u of users) {
    const fullName = u.fullName != null ? u.fullName : u.name;
    sheet.addRow([
      u.internalId != null ? u.internalId : '',
      fullName != null ? fullName : '',
      ''
    ]);
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Excel of monthly overtime with calculations (rows already filtered to employees with overtime). */
export async function generateOvertimeExportExcel(
  validations: SalaryImportValidationDto[]
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Monthly Overtime');
  sheet.addRow([
    'Row',
    'Internal ID',
    'LoginId',
    'Employee Name',
    'Team',
    'Overtime Date',
    'Start Time',
    'End Time',
    'Total Hours',
    'Calc Total Hours',
    'Basic Salary',
    'Overtime Fee',
    'Meal Fee',
    'Total Fee',
    'Objective',
    'Day of Week',
    'Holiday'
  ]);
  const cell = (v: unknown) =>
    v == null ? '' : typeof v === 'number' ? v : String(v);
  for (const d of validations) {
    sheet.addRow([
      cell(d.rowNumber),
      cell(d.internalId),
      cell(d.employeeId),
      cell(d.employeeName),
      cell(d.team),
      d.overtimeDate ?? '',
      d.startTime ?? '',
      d.endTime ?? '',
      cell(d.totalHours),
      cell(d.calTotalHours),
      cell(d.basicSalary),
      cell(d.overtimeFee),
      cell(d.mealFee),
      cell(d.totalFee),
      cell(d.objective),
      cell(d.dayOfWeek),
      cell(d.holiday)
    ]);
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ------------------------------------------------------------------ import

interface Employee {
  id: number;
  loginId: string | null;
  internalId: string;
  fullName: string | null;
  name: string | null;
  team: string | null;
}

interface Ctx {
  startDate: string;
  endDate: string;
  workingDaysPerMonth: number;
  employees: Map<string, Employee>;
  overtimeByUser: Map<number, OvertimeRecord[]>;
  holidays: Map<string, string>;
  validations: SalaryImportValidationDto[];
}

/**
 * POST /admin/salary-import/upload and /export-overtime: validates the file and returns one row per approved
 * overtime of each listed employee in [startDate, endDate], plus a summary row per employee.
 * Salary month = endDate's year/month (its configured working days, default 22).
 */
export async function processSalaryImport(
  p: Principal,
  file: {
    name: string;
    size: number;
    arrayBuffer(): Promise<ArrayBuffer>;
  } | null,
  startDate: string,
  endDate: string
): Promise<SalaryImportResultDto> {
  if (file == null || file.size === 0)
    throw badRequest('File is empty or not provided');
  if (!startDate || !endDate)
    throw badRequest('Start date and end date are required');
  if (!(endDate > startDate))
    throw badRequest('End date must be after start date');

  const orgId = companyId(p);
  const salaryYear = Number(endDate.substring(0, 4));
  const salaryMonth = Number(endDate.substring(5, 7));
  const [wd] = await sql`
    select working_days from month_working_days
    where org_id = ${orgId} and year = ${salaryYear} and month = ${salaryMonth} limit 1`;
  const workingDaysPerMonth = wd
    ? Number(wd.workingDays)
    : DEFAULT_WORKING_DAYS;

  const filename = file.name;
  if (
    !filename ||
    (!filename.endsWith('.xlsx') &&
      !filename.endsWith('.xls') &&
      !filename.endsWith('.csv'))
  ) {
    throw badRequest(
      'Invalid file format. Only Excel (.xlsx, .xls) and CSV files are supported.'
    );
  }

  // Rows are matched only against employees of the importing HR's company (first by id per internal id).
  const employees = new Map<string, Employee>();
  const rows = await sql`
    select u.id, u.login_id, u.internal_id, u.full_name, u.name, d.name as team
    from users u left join department d on d.id = u.department_id
    where u.organization_id = ${orgId} and u.internal_id is not null and btrim(u.internal_id) <> ''
    order by u.id desc`;
  for (const r of rows) {
    const key = String(r.internalId).trim();
    if (!employees.has(key)) employees.set(key, r as unknown as Employee);
  }

  const approved = await overtimeInRange(orgId, startDate, endDate, {
    statuses: ['APPROVED']
  });
  const overtimeByUser = new Map<number, OvertimeRecord[]>();
  for (const o of approved) {
    const list = overtimeByUser.get(o.userId) ?? [];
    list.push(o);
    overtimeByUser.set(o.userId, list);
  }

  const ctx: Ctx = {
    startDate,
    endDate,
    workingDaysPerMonth,
    employees,
    overtimeByUser,
    holidays: await loadHolidays(orgId),
    validations: []
  };

  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    if (filename.endsWith('.csv')) processCsvFile(bytes, ctx);
    else await processExcelFile(bytes, ctx);
  } catch (e) {
    const inner =
      e instanceof ApiError || e instanceof FileProcessingError
        ? e.message
        : 'The file could not be read.';
    if (!(e instanceof ApiError || e instanceof FileProcessingError))
      console.error('[salary-import] file error', e);
    throw new FileProcessingError('Failed to process file: ' + inner);
  }

  const validations = ctx.validations;
  const totalRecords = validations.length;
  const recordsWithOvertime = validations.filter(
    (v) => v.overtimeDate != null
  ).length;
  const summaryRows = validations.filter(
    (v) => v.overtimeDate == null && v.overtimeFee != null && v.overtimeFee > 0
  ).length;
  const employeesWithoutOvertime = validations.filter(
    (v) =>
      v.overtimeDate == null && (v.overtimeFee == null || v.overtimeFee === 0)
  ).length;
  const successfulRecords = recordsWithOvertime + summaryRows;
  const failedRecords = employeesWithoutOvertime;
  const message = `Processed ${totalRecords} overtime records. ${successfulRecords} successful, ${failedRecords} failed. Note: Salary data is not stored as per HR policy.`;
  return {
    totalRecords,
    successfulRecords,
    failedRecords,
    validations,
    message
  };
}

/** POI getCellValueAsString */
function cellText(value: ExcelJS.CellValue | undefined): string {
  if (value == null) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number')
    return Number.isInteger(value) ? String(value) : String(value);
  if (typeof value === 'boolean') return String(value);
  if (value instanceof Date) return value.toString();
  if (typeof value === 'object') {
    const o = value as unknown as Record<string, unknown>;
    if ('formula' in o && o.formula != null) return String(o.formula);
    if ('sharedFormula' in o && o.sharedFormula != null)
      return String(o.sharedFormula);
    if (Array.isArray(o.richText))
      return (o.richText as { text: string }[])
        .map((t) => t.text)
        .join('')
        .trim();
    if ('text' in o && o.text != null)
      return cellText(o.text as ExcelJS.CellValue);
  }
  return '';
}

async function processExcelFile(bytes: Buffer, ctx: Ctx) {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    // Not an OOXML (zip) file, e.g. an old .xls: XSSFWorkbook could not open it either.
    throw new FileProcessingError('The file is not an Excel .xlsx workbook.');
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes as any);
  const sheet = wb.worksheets[0];
  if (!sheet) return;
  const rows: ExcelJS.Row[] = [];
  sheet.eachRow((row) => rows.push(row));
  let rowNumber = 2; // first row after the header, 1-based
  for (const row of rows.slice(1)) {
    const texts: string[] = [];
    const last = row.cellCount;
    for (let i = 1; i <= last; i++) texts.push(cellText(row.getCell(i).value));
    if (texts.every((t) => t.trim() === '')) {
      rowNumber++;
      continue;
    }
    try {
      const employeeId = texts[0] ?? '';
      const employeeName = texts[1] ?? '';
      const salaryStr = texts[2] ?? '';
      if (employeeId.trim() !== '')
        processEmployeeData(
          employeeId,
          employeeName,
          salaryStr,
          rowNumber,
          ctx
        );
    } catch (e) {
      console.error(
        `[salary-import] Error processing row ${rowNumber}:`,
        (e as Error)?.message
      );
    }
    rowNumber++;
  }
}

function processCsvFile(bytes: Buffer, ctx: Ctx) {
  const lines = bytes.toString('utf8').split('\n');
  if (lines.length < 2)
    throw new FileProcessingError(
      'CSV file must have at least a header row and one data row'
    );
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line === '') continue;
    const values = parseCsvLine(line);
    const rowNumber = i + 1;
    try {
      if (values.length < 3) {
        ctx.validations.push({
          ...emptyDto(rowNumber),
          employeeId: values.length > 0 ? values[0] : '',
          employeeName: values.length > 1 ? values[1] : ''
        });
        continue;
      }
      processEmployeeData(values[0], values[1], values[2], rowNumber, ctx);
    } catch (e) {
      console.error(
        `[salary-import] Error processing CSV row ${rowNumber}:`,
        (e as Error)?.message
      );
      ctx.validations.push({
        ...emptyDto(rowNumber),
        employeeId: values.length > 0 ? values[0] : '',
        employeeName: values.length > 1 ? values[1] : ''
      });
    }
  }
}

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let inQuotes = false;
  let current = '';
  for (const c of line) {
    if (c === '"') inQuotes = !inQuotes;
    else if (c === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else current += c;
  }
  values.push(current.trim());
  return values;
}

function processEmployeeData(
  employeeId: string,
  _employeeName: string,
  salaryStr: string,
  rowNumber: number,
  ctx: Ctx
) {
  if (employeeId == null || employeeId.trim() === '') return;
  const user = ctx.employees.get(employeeId.trim());
  if (!user) return; // not an employee of this company

  // Salary, with an optional $ sign and thousands separators
  const cleaned = salaryStr.trim().replace(/\$/g, '').replace(/,/g, '').trim();
  if (cleaned === '') return;
  const baseSalary = parseDec(cleaned);
  if (baseSalary == null || compareToZero(baseSalary) <= 0) return;

  const approved = ctx.overtimeByUser.get(user.id) ?? [];
  if (approved.length === 0) return; // employees with no approved overtime are not shown

  const records: SalaryImportValidationDto[] = [];
  for (const ot of approved) {
    const dto = createOvertimeRecord(ot, baseSalary, rowNumber, user, ctx);
    if (dto) records.push(dto);
  }
  ctx.validations.push(...records);
  if (records.length > 0)
    ctx.validations.push(createSummaryRow(records, rowNumber));
}

/** LocalTime.toString() of "HH:mm:ss": "18:00" or "18:00:30". */
function localTimeString(t: string): string {
  const [h, m, s] = t.split(':');
  const sec = (s ?? '00').substring(0, 2);
  return sec === '00' ? `${h}:${m}` : `${h}:${m}:${sec}`;
}

function toSeconds(t: string): number {
  const [h, m, s] = t.split(':').map((x) => Number(x));
  return h * 3600 + m * 60 + Math.trunc(s || 0);
}

const SPECIAL_HOLIDAYS = ['khmer new year', 'pchum ben', 'water festival'];

function createOvertimeRecord(
  ot: OvertimeRecord,
  baseSalary: Dec,
  rowNumber: number,
  user: Employee,
  ctx: Ctx
): SalaryImportValidationDto | null {
  if (!ot.overtimeDate || !ot.startTime || !ot.endTime) return null; // Java skipped such records

  let seconds = toSeconds(ot.endTime) - toSeconds(ot.startTime);
  if (seconds <= 0) seconds += 24 * 3600; // next-day overtime
  const totalHours = Math.trunc(seconds / 60) / 60.0;

  const weekend = isWeekend(ot.overtimeDate);
  const holidayName = ctx.holidays.get(ot.overtimeDate);
  const holiday = holidayName !== undefined;
  const dayOfWeek = holiday || weekend ? 'Holiday' : 'Weekday';

  // Weekdays count at most 2 hours (3 when the reason starts with "**"); weekends/holidays count in full.
  let calcTotalHours = totalHours;
  if (!holiday && !weekend) {
    const reason = ot.reason ?? '';
    calcTotalHours = reason.startsWith('**')
      ? Math.min(totalHours, 3.0)
      : Math.min(totalHours, 2.0);
  }

  const overtimeFee = calculateOvertimeFee(
    baseSalary,
    ctx.workingDaysPerMonth,
    calcTotalHours,
    holiday || weekend
  );
  const mealFee = calculateMealFee(
    totalHours,
    holiday || weekend,
    (holidayName ?? '').toLowerCase()
  );
  const totalFee = add(overtimeFee, mealFee);

  return {
    rowNumber,
    internalId: user.internalId != null ? user.internalId : '',
    employeeId: user.loginId,
    employeeName: user.fullName != null ? user.fullName : user.name,
    team: user.team != null ? user.team : '',
    overtimeDate: ot.overtimeDate,
    startTime: localTimeString(ot.startTime),
    endTime: localTimeString(ot.endTime),
    totalHours: round2(totalHours),
    calTotalHours: round2(calcTotalHours),
    basicSalary: toNumber(baseSalary),
    overtimeFee: toNumber(overtimeFee),
    mealFee: toNumber(mealFee),
    totalFee: toNumber(totalFee),
    objective: ot.reason != null ? ot.reason : '',
    dayOfWeek,
    holiday: holidayName ?? ''
  };
}

/** salary / working days / 8 hours (4 decimals each) × hours (2 decimals) × 150% weekday | 200% weekend/holiday. */
function calculateOvertimeFee(
  baseSalary: Dec,
  workingDaysPerMonth: number,
  calcHours: number,
  weekendOrHoliday: boolean
): Dec {
  if (calcHours <= 0) return { v: BigInt(0), s: 0 };
  const hours = setScale(decOfNumber(calcHours), 2);
  const hourlyRate = div(
    div(baseSalary, decOfNumber(workingDaysPerMonth), 4),
    decOfNumber(8),
    4
  );
  const multiplier = weekendOrHoliday ? decOfNumber(2.0) : parseDec('1.5')!;
  return setScale(mul(mul(hourlyRate, hours), multiplier), 2);
}

/**
 * Meal support: weekday $2 from 1 hour; weekend/holiday $2 from 5 hours (1-hour lunch break), $5 on the special
 * holidays (Khmer New Year, Pchum Ben, Water Festival).
 */
function calculateMealFee(
  totalHours: number,
  weekendOrHoliday: boolean,
  holidayNameLower: string
): Dec {
  const zero: Dec = { v: BigInt(0), s: 0 };
  if (weekendOrHoliday) {
    const special = SPECIAL_HOLIDAYS.some((n) => holidayNameLower.includes(n));
    if (totalHours >= 5.0) return special ? parseDec('5.0')! : parseDec('2.0')!;
    return zero;
  }
  return totalHours >= 1.0 ? parseDec('2.0')! : zero;
}

function createSummaryRow(
  records: SalaryImportValidationDto[],
  rowNumber: number
): SalaryImportValidationDto {
  const sum = (f: (r: SalaryImportValidationDto) => number | null) =>
    records.reduce((a, r) => a + (f(r) ?? 0), 0);
  return {
    rowNumber,
    internalId: '',
    employeeId: '',
    employeeName: '',
    team: '',
    overtimeDate: null,
    startTime: null,
    endTime: null,
    totalHours: round2(sum((r) => r.totalHours)),
    calTotalHours: round2(sum((r) => r.calTotalHours)),
    basicSalary: records[0].basicSalary,
    overtimeFee: round2(sum((r) => r.overtimeFee)),
    mealFee: round2(sum((r) => r.mealFee)),
    totalFee: round2(sum((r) => r.totalFee)),
    objective: '',
    dayOfWeek: '',
    holiday: ''
  };
}
