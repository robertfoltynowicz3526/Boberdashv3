export const dateKey = date => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  .map(part => String(part).padStart(2, '0')).join('-');

export function datesBetween(start, end) {
  const dates = [];
  const cursor = new Date(start + 'T12:00:00');
  while (dateKey(cursor) <= end && Number.isFinite(cursor.getTime())) {
    dates.push(dateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

const holidays = new Map();
function polishHolidays(year) {
  if (holidays.has(year)) return holidays.get(year);
  const fixed = ['01-01', '05-01', '05-03', '08-15', '11-01', '11-11', '12-25', '12-26'];
  if (year >= 2011) fixed.push('01-06');
  if (year >= 2025) fixed.push('12-24');
  if (year === 2018) fixed.push('11-12');
  const days = new Set(fixed.map(day => year + '-' + day));
  // Gregorian Easter (Meeus/Jones/Butcher), then Pentecost and Corpus Christi.
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const correction = Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3);
  const h = (19 * a + b - Math.floor(b / 4) - correction + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7;
  const offset = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  for (const delta of [0, 1, 49, 60]) {
    days.add(dateKey(new Date(year, Math.floor(offset / 31) - 1, offset % 31 + 1 + delta)));
  }
  holidays.set(year, days);
  return days;
}

export const holiday = day => polishHolidays(Number(day.slice(0, 4))).has(day);
export const weekday = day => new Date(day + 'T12:00:00').getDay();
export const workingDay = day => ![0, 6].includes(weekday(day)) && !holiday(day);

export function normHours(days) {
  let hours = 0;
  for (const day of days) {
    const dow = weekday(day);
    if (!dow) continue;
    if (dow !== 6) hours += 8;
    if (holiday(day)) hours -= 8;
  }
  return Math.max(0, hours);
}

export function monthDays(key) {
  const [year, month] = key.split('-').map(Number);
  return datesBetween(key + '-01', dateKey(new Date(year, month, 0)));
}

export const monthNorm = key => normHours(monthDays(key));
export const absorption = (hours, norm) => norm > 0 ? hours / norm * 100 : 0;

export function annualAbsorption(year, invoices, now = new Date()) {
  const months = year < now.getFullYear() ? 12 : year > now.getFullYear() ? 0 : now.getMonth() + 1;
  let norm = 0;
  let billed = 0;
  for (let month = 1; month <= months; month++) {
    const key = year + '-' + String(month).padStart(2, '0');
    norm += monthNorm(key);
    billed += invoices.get(key)?.invoicedHours || 0;
  }
  return { months, norm, billed, percent: absorption(billed, norm) };
}

const thresholds = [
  { name: 'I', min: 84, rate: 2 },
  { name: 'II', min: 109, rate: 5 },
  { name: 'III', min: 134, rate: 7 }
];

export function quarterlyBonus(total) {
  const average = total / 3;
  const threshold = thresholds.findLast(item => average >= item.min) || null;
  const nextThreshold = thresholds.find(item => average < item.min) || null;
  const grossBonus = total * (threshold?.rate || 0);
  return { average, threshold, nextThreshold, grossBonus, netBonus: grossBonus * 0.7,
    missingHours: nextThreshold ? nextThreshold.min * 3 - total : 0 };
}
