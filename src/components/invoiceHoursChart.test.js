import test from 'node:test';
import assert from 'node:assert/strict';
import { chartHTML } from './invoiceHoursChart.js';
import {
  trend,
  displayBilling,
  shiftMonth,
  reading,
  serviceHistory,
  serviceYears,
  progress,
  dashboardOrders,
  completed
} from './serviceModel.js';
import { quarterlyBonus } from '../calendar/workCalendar.js';

function chart(values, key = '2026-12') {
  const map = new Map(values.map((invoicedHours, i) => [shiftMonth(key, i - 2), { invoicedHours }]));
  return chartHTML(trend(key, map));
}

test('three proportional vertical bars show Polish hours and a negative comparison', () => {
  const html = chart([102.5, 97, 83.5]);
  assert.equal((html.match(/<i style=/g) || []).length, 3);
  assert.match(html, /height:100%/);
  assert.match(html, /height:94\.6341463414634%/);
  assert.match(html, /height:81\.46\d*%/);
  for (const label of ['102,5 h', '97 h', '83,5 h', '13,5 h mniej niż w listopadzie'])
    assert.ok(html.includes(label));
  assert.match(html, /data-tip="-13,92%"/);
});

test('positive and neutral comparisons retain valid percentages as tooltips', () => {
  assert.match(chart([1, 2, 3]), /data-tip="\+50%"/);
  assert.match(chart([48, 3, 92.5]), /89,5 h więcej niż w listopadzie/);
  assert.match(chart([2, 3, 3]), /Bez zmian względem listopada/);
  const empty = chart([0, 0, 0]);
  assert.equal((empty.match(/height:0%/g) || []).length, 3);
  for (const html of [empty, chart([0, 0, 10000]), chart([0, 0, 0.01])])
    assert.doesNotMatch(html, /data-tip|NaN|Infinity/);
});

test('orders comparison crosses years', () => {
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.match(chart([0, 12, 0], '2027-01'), /12 h mniej niż w grudniu/);
});

test('latest valid meter includes zero and skips invalid readings, filters combine', () => {
  for (const raw of [null, undefined, '', ' ', -1, 'bad']) assert.equal(reading(raw), null);
  const orders = [null, 0, 90].map((motoHours, i) => ({
    maszynaId: 'm',
    status: 'closed',
    completionDate: 2026 - i + '-01-02',
    motoHours,
    typZlecenia: 'G',
    invoicedHours: 2,
    zakonczenieNotatka: i ? 'abc' : 'xyz'
  }));
  const result = serviceHistory(orders.reverse(), 'm', []);
  assert.equal(result.meter, 0);
  assert.equal(result.hours, 6);
  assert.deepEqual([...serviceYears(result.rows, 'ABC', 'Gwarancja').keys()], ['2025', '2024']);
  assert.equal(serviceYears(result.rows, 'abc', 'Warsztat').size, 0);
  assert.equal(completed({ status: 'active', startDate: '2026-01-01' }), '');
});

test('dashboard selects correct hours source and falls back to completed rows', () => {
  const active = { id: 'a', status: 'aktywne', invoicedHours: 3 };
  const closed = { id: 'b', status: 'closed', invoicedHours: 8 };
  const index = new Map([['a', { total: 4 }]]);
  assert.equal(dashboardOrders([active, closed], [], [], index).rows[0].hours, 4);
  assert.equal(dashboardOrders([closed], [], [], index).rows[0].hours, 8);
  assert.equal(dashboardOrders([], [], [], index).rows.length, 0);
});

test('bonus progress follows thresholds without a synthetic fourth tier', () => {
  for (const [total, target] of [
    [0, 252],
    [252, 327],
    [327, 402],
    [402, null],
    [540, null]
  ]) {
    const p = progress({ ...quarterlyBonus(total), totals: { total } });
    assert.equal(p.target, target);
    assert.equal(p.hours, total);
  }
});

test('active orders only show confirmed amounts and never infer a completion date', () => {
  const order = { status: 'aktywne', startDate: '2026-04-04', invoicedHours: 3, typZlecenia: 'G' };
  assert.deepEqual(displayBilling(order), { key: null, billed: 3, gross: null, net: null });
  assert.equal(displayBilling({ ...order, grossAmount: 0 }).gross, 0);
  assert.equal(completed(order), '');
});
