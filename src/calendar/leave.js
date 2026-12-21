import { datesBetween, workingDay, dateKey, holiday, weekday } from './workCalendar.js';

export const amount = value => Number(String(value).replace(',', '.')) === 0.5 ? 0.5 : 1;
export const totalDays = days => [...days.values()].reduce((sum, value) => sum + value, 0);
export const canPlan = (day, status) => workingDay(day) && !['WOLNE', 'SWIETO'].includes(status(day));

export function planDates(plan, status) {
  if (plan.dates) return new Map(Object.entries(plan.dates).sort().map(([day, value]) => [day, amount(value)]));
  // Legacy ranges can specify a total without naming the half-day.
  let left = plan.leaveDays || Infinity;
  const days = new Map();
  for (const day of datesBetween(plan.startDate, plan.endDate)) {
    // An existing range remains auditable when a different status is entered later.
    if (!workingDay(day) || left <= 0) continue;
    days.set(day, Math.min(1, left));
    left--;
  }
  return days;
}

export function leaveLedger(plans, status, readAmount) {
  const planned = new Map();
  const outstanding = new Map();
  for (const plan of plans) {
    for (const [day, value] of planDates(plan, status)) {
      planned.set(day, Math.max(value, planned.get(day) || 0));
    }
  }
  for (const [day, value] of planned) {
    const used = status(day) === 'URL' ? amount(readAmount(day)) : 0;
    if (value > used) outstanding.set(day, value - used);
  }
  return { planned, outstanding };
}

export function balance(year, allowance, adjustments, used, outstanding) {
  const planned = totalDays(new Map([...outstanding].filter(([day]) => day.startsWith(year + '-'))));
  const pool = allowance + adjustments;
  const percent = days => pool > 0 ? Math.min(100, days * 100 / pool) : 0;
  return { planned, used, remaining: pool - used - planned, usedPercent: percent(used),
    plannedPercent: Math.min(100 - percent(used), percent(planned)) };
}

export function countBusinessDaysInclusive(start, end, planned, status, readAmount) {
  let count = 0;
  for (const day of datesBetween(dateKey(start), dateKey(end))) {
    const kind = status(day);
    if (!workingDay(day) || (kind && kind !== 'URL')) continue;
    const used = kind === 'URL' ? amount(readAmount(day)) : 0;
    count += 1 - Math.max(used, planned.get(day) || 0);
  }
  return count;
}

export const checklistStart = '2026-01-01';
export function checklistDays(today) {
  return datesBetween(checklistStart, today).slice(0, -1);
}

export function overduePlans(outstanding, status, today) {
  return [...outstanding].filter(([day]) => day >= checklistStart && day < today)
    .sort(([a], [b]) => a.localeCompare(b)).map(([day, missing]) => ({
      day, missing, conflict: status(day) === 'URL' ? null : status(day)
    }));
}

export function missingDay(day, today, status, totals, activity = false) {
  if (day >= today || status || holiday(day)) return false;
  if ([0, 6].includes(weekday(day)) && !activity) return false;
  return !Object.values(totals).some(Boolean);
}

export function selectDays(selection, first, last, status) {
  const [start, end] = [first, last].sort();
  const next = new Map(selection);
  for (const day of datesBetween(start, end)) {
    if (canPlan(day, status) && !next.has(day)) next.set(day, 1);
  }
  return next;
}

export function changeDay(selection, day, value) {
  const next = new Map(selection);
  if (!value) next.delete(day);
  else next.set(day, amount(value));
  return next;
}

export function planPayload(selection, note, type) {
  const days = [...selection.keys()].sort();
  if (!days.length) throw new Error('Wybierz dzień urlopu.');
  return { dates: Object.fromEntries(selection), startDate: days[0], endDate: days.at(-1),
    year: Number(days[0].slice(0, 4)), leaveDays: totalDays(selection), note: note.trim(), type };
}

export function planConflicts(selection, otherPlans) {
  return [...selection.keys()].filter(day => otherPlans.has(day));
}

export function yearPlans(plans, year, status) {
  return plans.flatMap(plan => {
    const dates = new Map([...planDates(plan, status)].filter(([day]) => day.startsWith(year + '-')));
    if (!dates.size) return [];
    const days = [...dates.keys()];
    return [{ plan, days, count: totalDays(dates) }];
  }).sort((a, b) => a.days[0].localeCompare(b.days[0]));
}
