import { dayLinks, manualDrive } from './entries.js';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

const resolveDayKey = (value) => {
  if (!value) return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const yyyy = value.getFullYear();
    const mm = String(value.getMonth() + 1).padStart(2, '0');
    const dd = String(value.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  const text = String(value).trim();
  const dayKey = text.slice(0, 10);
  if (DATE_RE.test(dayKey)) return dayKey;
  return '';
};

const resolveMonthKey = (entry = {}) => {
  const date = resolveDayKey(entry.date || entry.id || entry.day);
  if (date) return date.slice(0, 7);
  const directMonth = String(entry?.monthKey || entry?.billingMonth || '').trim();
  if (MONTH_RE.test(directMonth)) return directMonth;
  return '';
};

export const readEntryDriveHours = (entry = {}) =>
  dayLinks(entry).reduce((sum, link) => sum + link.jazda, manualDrive(entry));

export const aggregateMonthlyDriveHours = (entries = []) => {
  const totals = new Map();
  (entries || []).forEach((entry) => {
    const monthKey = resolveMonthKey(entry);
    if (!monthKey) return;
    const drive = readEntryDriveHours(entry);
    totals.set(monthKey, (totals.get(monthKey) || 0) + drive);
  });
  return totals;
};

export const getMonthlyDriveHoursFromCalendar = (entries = [], monthKey = '') => {
  if (!MONTH_RE.test(String(monthKey || ''))) return 0;
  return aggregateMonthlyDriveHours(entries).get(monthKey) || 0;
};

