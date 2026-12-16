import {
  EmploymentType,
  LocationMode,
  PipelineStage,
  PriorityLevel,
} from '../types/hr';
import { addDaysIso, getLocalTodayIso } from '../utils/reminders';

export interface SheetTabInfo {
  sheetId: number;
  title: string;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  sheets: SheetTabInfo[];
}

export interface SheetTableData {
  headers: string[];
  rows: string[][];
}

export interface LinkedSheetConfig {
  spreadsheetUrl: string;
  spreadsheetId: string;
  spreadsheetTitle: string;
  recruitmentSheetTitle: string;
  hiringSheetTitle: string;
  lastSyncedAt?: string;
}

export interface CandidateColumnMap {
  candidateName: number;
  roleTitle: number;
  department: number;
  stage: number;
  priority: number;
  source: number;
  targetDate: number;
  notes: number;
}

export interface HiringColumnMap {
  roleTitle: number;
  department: number;
  employmentType: number;
  headcount: number;
  priority: number;
  targetStartDate: number;
  locationMode: number;
  budgetRange: number;
  justification: number;
}

export class SheetsAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SheetsAuthError';
  }
}

const LINKED_SHEET_KEY_PREFIX = 'studymedic_hr_linked_sheet_v1_';

export function loadLinkedSheetConfig(uid: string): LinkedSheetConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${LINKED_SHEET_KEY_PREFIX}${uid}`);
    if (!raw) return null;
    return JSON.parse(raw) as LinkedSheetConfig;
  } catch {
    return null;
  }
}

export function saveLinkedSheetConfig(uid: string, config: LinkedSheetConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${LINKED_SHEET_KEY_PREFIX}${uid}`, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLinkedSheetConfig(uid: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${LINKED_SHEET_KEY_PREFIX}${uid}`);
  } catch {
    // Ignore storage quota errors
  }
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{15,120}$/.test(trimmed)) return trimmed;
  return null;
}

export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMetadata> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=properties.title,sheets.properties(sheetId,title)`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401) {
    throw new SheetsAuthError(
      'Your Google Sheets authorization has expired. Please reconnect Google Sheets.'
    );
  }
  if (res.status === 403) {
    throw new SheetsAuthError(
      'Permission denied for this Google Sheet. Make sure your Google account has view access and Sheets permission was granted.'
    );
  }
  if (res.status === 404) {
    throw new Error('Spreadsheet not found. Check the Google Sheet link or ID.');
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Google Sheets error (${res.status}): ${body.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    properties?: { title?: string };
    sheets?: { properties?: { sheetId?: number; title?: string } }[];
  };

  return {
    spreadsheetId,
    title: data.properties?.title || 'Linked Google Sheet',
    sheets:
      data.sheets
        ?.map((s) => ({
          sheetId: s.properties?.sheetId ?? 0,
          title: s.properties?.title || 'Sheet',
        }))
        .filter((s) => Boolean(s.title)) || [],
  };
}

export async function fetchSheetTabRows(
  spreadsheetId: string,
  sheetTitle: string,
  accessToken: string
): Promise<SheetTableData> {
  const escapedTitle = sheetTitle.replace(/'/g, "''");
  const range = encodeURIComponent(`'${escapedTitle}'!A1:Z500`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${range}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401) {
    throw new SheetsAuthError(
      'Your Google Sheets authorization has expired. Please reconnect Google Sheets.'
    );
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Could not read tab "${sheetTitle}": ${body.slice(0, 180)}`);
  }

  const data = (await res.json()) as { values?: unknown[][] };
  const rawValues = Array.isArray(data.values) ? data.values : [];
  if (rawValues.length === 0) {
    return { headers: [], rows: [] };
  }

  const headerRow = (rawValues[0] || []).map((cell) => String(cell ?? '').trim());
  const colCount = headerRow.length;
  const rows = rawValues
    .slice(1)
    .map((row) =>
      Array.from({ length: colCount }, (_, idx) => String(row[idx] ?? '').trim())
    )
    .filter((row) => row.some((cell) => cell.length > 0));

  return { headers: headerRow, rows };
}

function findHeaderIndex(headers: string[], keywords: string[]): number {
  const normalized = headers.map((h) => h.toLowerCase().trim());
  for (const kw of keywords) {
    const exact = normalized.findIndex((h) => h === kw);
    if (exact !== -1) return exact;
  }
  for (const kw of keywords) {
    const partial = normalized.findIndex((h) => h.includes(kw));
    if (partial !== -1) return partial;
  }
  return -1;
}

export function autoDetectCandidateMapping(headers: string[]): CandidateColumnMap {
  return {
    candidateName: findHeaderIndex(headers, [
      'candidate name',
      'candidate',
      'applicant',
      'full name',
      'name',
    ]),
    roleTitle: findHeaderIndex(headers, [
      'role title',
      'job title',
      'position',
      'role',
      'opening',
      'title',
    ]),
    department: findHeaderIndex(headers, ['department', 'dept', 'team', 'division']),
    stage: findHeaderIndex(headers, ['stage', 'pipeline', 'status', 'round']),
    priority: findHeaderIndex(headers, ['priority', 'urgency']),
    source: findHeaderIndex(headers, ['source', 'channel', 'referral', 'origin']),
    targetDate: findHeaderIndex(headers, [
      'target date',
      'deadline',
      'due date',
      'interview date',
      'date',
    ]),
    notes: findHeaderIndex(headers, ['notes', 'remarks', 'comments', 'feedback', 'summary']),
  };
}

export function autoDetectHiringMapping(headers: string[]): HiringColumnMap {
  return {
    roleTitle: findHeaderIndex(headers, [
      'role title',
      'job title',
      'position',
      'role',
      'requirement',
      'title',
    ]),
    department: findHeaderIndex(headers, ['department', 'dept', 'team', 'division']),
    employmentType: findHeaderIndex(headers, [
      'employment type',
      'employment',
      'job type',
      'contract',
      'type',
    ]),
    headcount: findHeaderIndex(headers, [
      'headcount',
      'openings',
      'positions',
      'vacancies',
      'count',
      'qty',
    ]),
    priority: findHeaderIndex(headers, ['priority', 'urgency']),
    targetStartDate: findHeaderIndex(headers, [
      'target start date',
      'start date',
      'target date',
      'needed by',
      'date',
    ]),
    locationMode: findHeaderIndex(headers, [
      'work mode',
      'location mode',
      'location',
      'mode',
      'remote',
    ]),
    budgetRange: findHeaderIndex(headers, [
      'budget',
      'compensation',
      'salary',
      'ctc',
      'band',
      'pay',
    ]),
    justification: findHeaderIndex(headers, [
      'justification',
      'requirements',
      'skills',
      'description',
      'details',
      'reason',
      'notes',
    ]),
  };
}

export function parseSheetDate(raw: string, fallbackIso: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return fallbackIso;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const slashMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    let y = Number(slashMatch[3]);
    if (y < 100) y += 2000;
    const month = a > 12 ? b : a;
    const day = a > 12 ? a : b;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${String(y).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(
        day
      ).padStart(2, '0')}`;
    }
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    const iso = `${y}-${m}-${d}`;
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  }

  return fallbackIso;
}

export function normalizeStage(raw: string): PipelineStage {
  const val = raw.toLowerCase();
  if (val.includes('screen')) return 'Screening';
  if (val.includes('interview') || val.includes('round') || val.includes('panel')) return 'Interview';
  if (val.includes('offer')) return 'Offer';
  if (val.includes('hire') || val.includes('join') || val.includes('selected')) return 'Hired';
  if (val.includes('archiv') || val.includes('reject') || val.includes('drop') || val.includes('declin')) {
    return 'Archived';
  }
  return 'Sourcing';
}

export function normalizePriority(raw: string): PriorityLevel {
  const val = raw.toLowerCase();
  if (val.includes('urgent') || val.includes('critical') || val.includes('p0')) return 'urgent';
  if (val.includes('high') || val.includes('p1')) return 'high';
  if (val.includes('low') || val.includes('p3')) return 'low';
  return 'medium';
}

export function normalizeEmploymentType(raw: string): EmploymentType {
  const val = raw.toLowerCase();
  if (val.includes('part')) return 'Part-time';
  if (val.includes('contract') || val.includes('freelance') || val.includes('consult')) return 'Contract';
  if (val.includes('intern') || val.includes('trainee')) return 'Intern';
  return 'Full-time';
}

export function normalizeLocationMode(raw: string): LocationMode {
  const val = raw.toLowerCase();
  if (val.includes('remote') || val.includes('wfh')) return 'Remote';
  if (val.includes('onsite') || val.includes('on-site') || val.includes('office')) return 'Onsite';
  return 'Hybrid';
}

export function cellValue(row: string[], index: number): string {
  if (index < 0 || index >= row.length) return '';
  return (row[index] || '').trim();
}

export function buildCandidateFromRow(row: string[], map: CandidateColumnMap) {
  const fallbackDate = addDaysIso(getLocalTodayIso(), 14);
  return {
    candidateName: cellValue(row, map.candidateName) || 'Unnamed Candidate',
    roleTitle: cellValue(row, map.roleTitle) || 'Open Role',
    department: cellValue(row, map.department) || 'General',
    stage: normalizeStage(cellValue(row, map.stage)),
    priority: normalizePriority(cellValue(row, map.priority)),
    source: cellValue(row, map.source) || 'Google Sheet',
    targetDate: parseSheetDate(cellValue(row, map.targetDate), fallbackDate),
    notes: cellValue(row, map.notes),
  };
}

export function buildHiringRequestFromRow(row: string[], map: HiringColumnMap) {
  const fallbackDate = addDaysIso(getLocalTodayIso(), 30);
  const rawHeadcount = Number.parseInt(cellValue(row, map.headcount), 10);
  const headcount = Number.isFinite(rawHeadcount) ? Math.min(20, Math.max(1, rawHeadcount)) : 1;
  const rawJustification = cellValue(row, map.justification);
  const roleTitle = cellValue(row, map.roleTitle) || 'New Requirement';
  const department = cellValue(row, map.department) || 'General';
  const justification =
    rawJustification.length >= 5
      ? rawJustification
      : `Imported from Google Sheet for ${roleTitle} (${department}).`;

  return {
    roleTitle,
    department,
    employmentType: normalizeEmploymentType(cellValue(row, map.employmentType)),
    headcount,
    priority: normalizePriority(cellValue(row, map.priority)),
    targetStartDate: parseSheetDate(cellValue(row, map.targetStartDate), fallbackDate),
    locationMode: normalizeLocationMode(cellValue(row, map.locationMode)),
    budgetRange: cellValue(row, map.budgetRange),
    justification,
  };
}
