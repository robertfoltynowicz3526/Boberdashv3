import {
  getOrderInvoicedHours,
  isOrderClosed,
  ORDER_TYPES,
  computeOrderAmounts,
  resolveOrderSettlementMonth,
  parseAmount
} from '../orders/invoiceStats.js';
import { normalizeDateOnly } from '../orders/orderDates.js';
import { buildRecentActiveOrders } from '../dashboard/pulpitAggregation.js';
import { getOrderTime } from '../orders/orderTimeEntries.js';
import { dateKey } from '../calendar/workCalendar.js';

export const shiftMonth = (key, step) => {
  const [year, month] = key.split('-').map(Number);
  return dateKey(new Date(year, month - 1 + step, 1)).slice(0, 7);
};
export const monthName = (key) =>
  new Date(key + '-01T12:00:00').toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' });
export function trend(key, invoices) {
  const months = [-2, -1, 0].map((step) => {
    const month = shiftMonth(key, step);
    return { month, hours: invoices.get(month)?.invoicedHours ?? 0 };
  });
  const max = Math.max(...months.map((m) => m.hours));
  const previous = months[1].hours;
  const delta = Number((months[2].hours - previous).toFixed(10));
  return {
    bars: months.map((m) => ({ ...m, height: max ? (m.hours / max) * 100 : 0 })),
    delta,
    percent: previous > 0 ? (delta / previous) * 100 : null,
    previousIndex: Number(months[1].month.slice(-2)) - 1
  };
}

export function progress(current) {
  const hours = current.totals.total;
  const target = current.nextThreshold ? hours + current.missingHours : null;
  return { ...current, hours, target, percent: target ? (hours / target) * 100 : 100 };
}

export function reading(raw) {
  if (raw == null || String(raw).trim() === '') return null;
  const n = Number(String(raw).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
}
const day = (raw) => normalizeDateOnly(raw?.toDate?.() ?? raw);
export function displayBilling(order) {
  const closed = isOrderClosed(order);
  const amounts = closed ? computeOrderAmounts(order) : null;
  const stored = (n) => (n == null || String(n).trim() === '' ? null : parseAmount(n));
  return {
    key: closed ? resolveOrderSettlementMonth(order) : null,
    billed: getOrderInvoicedHours(order),
    gross: closed ? amounts.grossCents / 100 : stored(order.grossAmount),
    net: closed ? amounts.netCents / 100 : stored(order.netAmount)
  };
}
export const completed = (order) =>
  isOrderClosed(order)
    ? day(
        order.completionDate ||
          order.completedOn ||
          order.serviceDate ||
          order.performedAt ||
          order.dataUkonczenia ||
          order.completedAt ||
          order.endDate ||
          order.endAt
      )
    : '';
export const started = (order) =>
  day(order.startDate || order.startAt || order.createdOn || order.createdDate || order.createdAt);
export const machineLabel = (machine, order) =>
  [machine?.typMaszyny, machine?.model].filter(Boolean).join(' ') || order?.machineModelText || '—';
export const partsLabel = (order) =>
  (order.uzyteCzesci || [])
    .map((p) => p.nazwa + ' × ' + p.ilosc + (p.jestOlejem ? ' (olej)' : ''))
    .join(', ');
export const orderType = (order) => ORDER_TYPES[order.typZlecenia]?.name || order.typZlecenia || '—';
const newest = (a, b) => b.date.localeCompare(a.date);

export function dashboardOrders(orders, clients, machines, index, choice) {
  const active = orders.filter((o) => o.id && o.status === 'aktywne');
  const closed = choice == null ? !active.length : choice === 'closed';
  if (!closed) {
    const byId = new Map(active.map((o) => [o.id, o]));
    const rows = buildRecentActiveOrders(active, clients, machines)
      .slice(0, 4)
      .map((row) => ({ ...row, date: started(byId.get(row.id)), hours: getOrderTime(index, row.id).total }));
    return { rows, closed, count: active.length };
  }
  const clientById = new Map(clients.map((c) => [c.id, c.nazwa]));
  const machineById = new Map(machines.map((m) => [m.id, m]));
  const rows = orders
    .filter(isOrderClosed)
    .map((order) => ({ order, date: completed(order) }))
    .sort((a, b) => newest(a, b) || (b.order.createdAt?.seconds || 0) - (a.order.createdAt?.seconds || 0))
    .slice(0, 4)
    .map(({ order: o, date }) => ({
      id: o.id,
      number: o.nrZlecenia || '—',
      date,
      machine: machineLabel(machineById.get(o.maszynaId || o.machineId), o),
      client: clientById.get(o.klientId) || o.klientNazwa || '—',
      hours: getOrderInvoicedHours(o)
    }));
  return { rows, closed, count: active.length };
}

export function serviceHistory(orders, machineId, clients) {
  const names = new Map(clients.map((c) => [c.id, c.nazwa]));
  const rows = orders
    .filter((o) => (o.maszynaId || o.machineId) === machineId && isOrderClosed(o))
    .map((o) => ({
      id: o.id,
      date: completed(o),
      number: o.nrZlecenia || '—',
      client: o.klientNazwa || names.get(o.klientId) || '—',
      type: orderType(o),
      hours: getOrderInvoicedHours(o),
      meter: reading(o.motoHours),
      fault: o.opis || '',
      repair: o.zakonczenieNotatka || '',
      parts: partsLabel(o),
      wz: o.zakonczenieNumerWZ
    }))
    .sort(newest);
  return {
    rows,
    hours: rows.reduce((s, r) => s + r.hours, 0),
    meter: rows.find((r) => r.date && r.meter !== null)?.meter ?? null,
    types: [...new Set(rows.map((r) => r.type))]
  };
}
export function serviceYears(rows, query, type) {
  const text = query.trim().toLowerCase();
  const matches = rows.filter(
    (r) =>
      (!type || type === r.type) &&
      ('#' + r.number + ' ' + r.fault + ' ' + r.repair).toLowerCase().includes(text)
  );
  return Map.groupBy(matches, (r) => r.date.slice(0, 4) || 'Bez daty');
}
