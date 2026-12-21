import { dayLinks } from '../calendar/entries.js';
import { parseHours } from './invoiceStats.js';

export const ORDER_TIME_LABEL = 'Godziny fakturowane z ewidencji';
const EMPTY_TIME = { rows: [], total: 0 };

export function buildOrderTimeIndex(days) {
  const index = new Map();
  for (const day of new Map(days.map(day => [day.id, day])).values()) {
    const date = day.id;
    const totals = new Map();
    for (const entry of dayLinks(day)) {
      const orderId = entry.zlecenieId;
      if (!orderId) continue;
      totals.set(orderId, (totals.get(orderId) ?? 0) + parseHours(entry.fakturowane));
    }
    for (const [orderId, hours] of totals) {
      if (!index.has(orderId)) index.set(orderId, { rows: [], total: 0 });
      const summary = index.get(orderId);
      summary.rows.push({ date, hours });
      summary.total += hours;
    }
  }
  for (const { rows } of index.values()) rows.sort((a, b) => b.date.localeCompare(a.date));
  return index;
}

export const getOrderTime = (index, orderId) => index.get(String(orderId ?? '').trim()) ?? EMPTY_TIME;
