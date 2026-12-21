import { buildInvoiceStatsByMonth } from '../orders/invoiceStats.js';
import { computeFinalTotals, sumOrderContributions } from '../calendar/computeDayTotals.js';
import { uniqueEntries } from '../calendar/entries.js';
import { absorption, monthNorm, annualAbsorption } from '../calendar/workCalendar.js';
import { amount } from '../calendar/leave.js';

export const computeDayTotals = (dayRecord) => {
  const isLeave = Boolean(dayRecord?.leaveKind);
  const manual = dayRecord?.manual || { work: 0, drive: 0, billed: 0, over: 0 };
  const orderTotals = sumOrderContributions(uniqueEntries(dayRecord?.orders || [], dayRecord?.dayStr));
  const totals = computeFinalTotals(orderTotals, manual);
  const hasData =
    (dayRecord?.orders?.length || 0) > 0 ||
    totals.work !== 0 ||
    totals.drive !== 0 ||
    totals.billed !== 0 ||
    totals.over !== 0;

  return { totals, flags: { isLeave, hasData: !isLeave && hasData }, leaveKind: dayRecord.leaveKind };
};

const createMonthTotals = () => ({
  work: 0,
  drive: 0,
  billed: 0,
  over: 0,
  l4Days: 0,
  urlopDays: 0,
});

const sumTotals = (target, source) => {
  target.work += source.work;
  target.drive += source.drive;
  target.billed += source.billed;
  target.over += source.over;
  return target;
};

export const computeYearReport = ({ year, now = new Date(), days = [], orders: sourceOrdersInput = [] }) => {
  const monthMap = new Map();
  const orderRows = [];
  const clientTotalsMap = new Map();
  const sourceOrders = Array.isArray(sourceOrdersInput) ? sourceOrdersInput : [];
  const invoiceByMonth = buildInvoiceStatsByMonth(sourceOrders).monthStats;
  for (const key of invoiceByMonth.keys()) {
    if (key.startsWith(year + '-')) monthMap.set(key, createMonthTotals());
  }

  new Map(days.map(day => [day.dayStr, day])).forEach((day) => {
    const dayKey = day?.dayStr;
    if (!dayKey?.startsWith(year + '-')) return;
    const monthKey = dayKey.slice(0, 7);
    const monthTotals = monthMap.get(monthKey) || createMonthTotals();
    const { totals, flags } = computeDayTotals(day);

    sumTotals(monthTotals, totals);

    const isL4 = day?.leaveKind === 'L4' || day?.flags?.l4;
    const isUrlop = day?.leaveKind === 'URL' || day?.flags?.urlop;
    if (isL4) monthTotals.l4Days += 1;
    if (isUrlop) monthTotals.urlopDays += amount(day?.leaveAmount);

    monthMap.set(monthKey, monthTotals);

    if ((!flags.isLeave || (isUrlop && amount(day.leaveAmount) === 0.5)) && Array.isArray(day?.orders)) {
      uniqueEntries(day.orders, dayKey).forEach((order) => {
        const orderId = order?.orderId || '';
        const billedHours = Number(order?.billed) || 0;
        if (!orderId) return;
        if (billedHours <= 0) return;
        const record = {
          date: dayKey,
          entryId: order.entryId,
          clientName: order?.clientName || orderId || 'Zlecenie',
          orderId,
          workHours: Number(order?.work) || 0,
          driveHours: Number(order?.drive) || 0,
          billedHours,
          overHours: Number(order?.over) || 0,
          note: day?.note || ''
        };
        orderRows.push(record);

        const existing = clientTotalsMap.get(record.clientName) || { work: 0, drive: 0, billed: 0, over: 0 };
        existing.work += record.workHours;
        existing.drive += record.driveHours;
        existing.billed += record.billedHours;
        existing.over += record.overHours;
        clientTotalsMap.set(record.clientName, existing);
      });
    }
  });

  const months = [...monthMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, totals]) => {
      const billed = Number(invoiceByMonth.get(monthKey)?.invoicedHours || 0);
      const merged = { ...totals, billed };
      return {
        monthKey,
        totals: merged,
        absorpcja: absorption(billed, monthNorm(monthKey))
      };
    });

  const yearlyTotals = months.reduce(
    (acc, month) => {
      acc.work += month.totals.work;
      acc.drive += month.totals.drive;
      acc.billed += month.totals.billed;
      acc.over += month.totals.over;
      acc.l4Days += month.totals.l4Days;
      acc.urlopDays += month.totals.urlopDays;
      return acc;
    },
    { work: 0, drive: 0, billed: 0, over: 0, l4Days: 0, urlopDays: 0 }
  );
  const annual = annualAbsorption(year, invoiceByMonth, now);
  yearlyTotals.absorpcja = annual.percent;
  yearlyTotals.absorpcjaBaseHours = annual.norm;
  yearlyTotals.absorpcjaElapsedMonths = annual.months;

  const clientTotals = [...clientTotalsMap.entries()]
    .map(([clientName, totals]) => ({ clientName, totals }))
    .sort((a, b) => (b.totals.billed || 0) - (a.totals.billed || 0));

  return {
    year,
    months,
    yearlyTotals,
    orders: orderRows,
    clientTotals,
  };
};
