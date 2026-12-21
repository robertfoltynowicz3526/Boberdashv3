import { isOrderClosed, getOrderInvoicedHours, resolveOrderCompletedOn } from '../orders/invoiceStats.js';
import { absorption, normHours } from '../calendar/workCalendar.js';
import { computeDayTotals } from '../calendar/computeDayTotals.js';

export function aggregateTimeStats(dayKeys, readDay = computeDayTotals, invoiceHours = null) {
  const sum = { work: 0, drive: 0, billed: 0, over: 0 };
  const dates = [...dayKeys];
  for (const day of dates) {
    const { totals, isLeave, partialLeave } = readDay(day);
    if (isLeave && !partialLeave) continue;
    sum.work += totals.work;
    sum.drive += totals.drive;
    sum.billed += totals.billed;
    sum.over += totals.over;
  }
  const norm = normHours(dates);
  const billed = invoiceHours ?? sum.billed;
  return { ...sum, billed, norm, monthly: invoiceHours !== null, absorption: absorption(billed, norm) };
}

function orderCreatedTime(order) {
  const createdAt = order.createdAt?.toDate?.() ?? order.createdAt;
  const parsed = createdAt == null ? NaN : new Date(createdAt).getTime();
  return Number.isFinite(parsed) ? parsed : Date.parse(order.createdOn || order.createdDate || '') || 0;
}

export function buildRecentActiveOrders(orders, clients, machines) {
  const clientById = new Map(clients.map(client => [client.id, client]));
  const machineById = new Map(machines.map(machine => [machine.id, machine]));
  return orders
    .filter(order => order.id && order.status === 'aktywne')
    .map(order => ({ order, createdTime: orderCreatedTime(order) }))
    .sort((a, b) => b.createdTime - a.createdTime)
    .slice(0, 5)
    .map(({ order }) => {
      const machine = machineById.get(order.maszynaId);
      return {
        id: order.id,
        number: order.nrZlecenia || order.id,
        client: clientById.get(order.klientId)?.nazwa || order.klientNazwa || 'Brak klienta',
        machine: [machine?.typMaszyny, machine?.model].filter(Boolean).join(' ') || order.machineModelText || 'Brak maszyny',
      };
    });
}

export function unbilledOrders(orders, ordersByDay, start, today) {
  const active = new Set();
  for (const [day, entries] of ordersByDay) {
    if (day < start || day >= today) continue;
    for (const entry of entries) active.add(entry.orderId || entry.zlecenieId || entry.id);
  }
  return orders.filter(order => {
    if (!active.has(order.id) || !isOrderClosed(order)) return false;
    const completed = resolveOrderCompletedOn(order);
    return (!completed || (completed >= start && completed < today)) && getOrderInvoicedHours(order) <= 0;
  }).map(order => order.id);
}
