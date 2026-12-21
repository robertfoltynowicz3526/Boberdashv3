import test from 'node:test';
import assert from 'node:assert/strict';
import { absorption, annualAbsorption, datesBetween, holiday, monthDays, monthNorm, normHours, quarterlyBonus } from './workCalendar.js';
import { balance, changeDay, checklistDays, countBusinessDaysInclusive, leaveLedger, missingDay, overduePlans, planConflicts, planDates, planPayload, selectDays, totalDays, yearPlans } from './leave.js';
import { dayLinks, manualDrive } from './entries.js';
import { configureDayTotals, computeDayTotals } from './computeDayTotals.js';
import { aggregateMonthlyDriveHours, readEntryDriveHours } from './driveHoursAggregation.js';
import { buildOrderTimeIndex } from '../orders/orderTimeEntries.js';
import { normalizeDayDoc } from '../reporting/reportingData.js';
import { computeYearReport } from '../reporting/reportingAggregation.js';
import { buildSummaryRows } from '../reporting/reportingRender.js';
import { aggregateTimeStats, unbilledOrders } from '../dashboard/pulpitAggregation.js';

const none = () => null;
const date = '2026-04-10';
const invoice = { status: 'closed', settlementMonth: '2026-04', invoicedHours: 87 };
const now = new Date(2026, 3, 10);

test('statutory norms include Saturday holidays once, leap year and changing holiday law', () => {
  assert.deepEqual(Array.from({ length: 12 }, (_, i) => monthNorm('2026-' + String(i + 1).padStart(2, '0'))),
    [160, 160, 176, 168, 160, 168, 184, 160, 176, 176, 160, 160]);
  assert.equal(monthNorm('2024-02'), 168);
  assert.equal(monthDays('2024-02').length, 29);
  for (const day of ['2026-04-05','2026-04-06','2026-05-24','2026-06-04','2025-12-24','2018-11-12','2011-01-06']) assert.ok(holiday(day), day);
  for (const day of ['2024-12-24','2019-11-12','2010-01-06']) assert.ok(!holiday(day), day);
  assert.equal(normHours(datesBetween('2026-08-10','2026-08-16')), 32);
  assert.equal(normHours(datesBetween('2026-10-26','2026-11-01')), 40);
  assert.equal(absorption(87, 168).toFixed(1), '51.8');
  assert.equal(absorption(200, 160), 125);
  assert.equal(absorption(80, 0), 0);
});

test('month uses settled orders, week uses time records even if actual work differs', () => {
  const read = day => ({ totals: { work: 8, drive: 1, over: 2, billed: 6 }, isLeave: day.endsWith('10') });
  const monthly = aggregateTimeStats(monthDays('2026-04'), read, 87);
  assert.equal(monthly.absorption, absorption(87, 168));
  const week = aggregateTimeStats(datesBetween('2026-04-06','2026-04-12'), read);
  assert.equal(week.billed, 36);
  assert.equal(week.norm, 32);
  assert.equal(week.absorption, 112.5);
});

test('annual absorption includes current full month and excludes both sides of future months', () => {
  const invoices = new Map([['2026-01',{invoicedHours:80}],['2026-12',{invoicedHours:120}]]);
  assert.deepEqual(annualAbsorption(2026,invoices,new Date(2026,0,1)),{months:1,norm:160,billed:80,percent:50});
  for (const end of [new Date(2026,11,1),new Date(2027,1,1)]) {
    assert.equal(annualAbsorption(2026,invoices,end).percent, absorption(200,2008));
  }
  assert.equal(annualAbsorption(2027,invoices,now).percent,0);
  assert.equal(computeYearReport({year:2026,now}).yearlyTotals.absorpcja,0);
});

for (const [hours, expected] of [[251,0],[252,504],[324,648],[325,650],[327,1635],[399,1995],[400,2000],[402,2814],[504,3528],[505,3535],[540,3780]]) {
  test('quarterly gross for ' + hours + ' hours', () => {
    const bonus = quarterlyBonus(hours);
    assert.equal(bonus.grossBonus, expected);
    assert.equal(bonus.netBonus, expected * 0.7);
  });
}

test('fractional averages are never rounded up to qualify', () => {
  for (const [boundary,rate] of [[252,0],[327,2],[402,5]]) {
    const result = quarterlyBonus(boundary - 0.00001);
    assert.equal(result.threshold?.rate ?? 0, rate);
    assert.ok(result.missingHours > 0);
  }
  assert.equal(quarterlyBonus(540).nextThreshold, null);
});

test('single-link legacy drive is attributed once, independent equal values add', () => {
  for (const [raw,expected] of [
    [{zlecenieId:'z',jazda:2},2],
    [{zlecenieId:'z',drive:1,driveForOrderHours:2},3],
    [{drive:2,zleceniaPowiazane:[{zlecenieId:'z',jazda:2}]},4],
    [{manualDrive:0,drive:2,zleceniaPowiazane:[{zlecenieId:'z',jazda:2}]},2],
    [{czas_jazdy:'1,5'},1.5]
  ]) {
    const doc = { ...raw, id: date };
    assert.equal(readEntryDriveHours(doc),expected);
    assert.equal(aggregateMonthlyDriveHours([doc]).get('2026-04'),expected);
    assert.equal(computeYearReport({year:2026,days:[normalizeDayDoc(date,doc)]}).yearlyTotals.drive,expected);
    const normalized = { ...doc, manualDrive:manualDrive(doc), zleceniaPowiazane:dayLinks(doc) };
    assert.equal(readEntryDriveHours(normalized),expected);
  }
});

test('calendar, order index and report keep distinct identical lines and discard repeats', () => {
  for (const ids of [['A','B','A'],[null,null]]) {
    const doc = {id:date,drive:1,praca:8,nadgodziny:1,zleceniaPowiazane:ids.map(entryId=>({entryId,zlecenieId:'z',jazda:1,fakturowane:2}))};
    const day = normalizeDayDoc(date, doc);
    configureDayTotals({manualGetter:()=>day.manual,ordersGetter:()=>day.orders,leaveGetter:none});
    assert.deepEqual(computeDayTotals(date).totals,{work:8,drive:3,billed:4,over:1});
    assert.equal(buildOrderTimeIndex([doc,doc]).get('z').total,4);
    assert.equal(readEntryDriveHours(doc),3);
    const report = computeYearReport({year:2026,days:[day,day],orders:[invoice],now});
    assert.equal(report.orders.length,2);
    assert.equal(report.yearlyTotals.billed,87);
    assert.equal(report.yearlyTotals.drive,3);
    assert.deepEqual(report.orders.map(row=>row.entryId),ids[0]?['A','B']:[date+':z:0',date+':z:1']);
  }
});

test('invoice-only months and leave amounts reach annual and CSV rows', () => {
  for (const [values,expected] of [[[0.5],0.5],[[0.5,0.5],1],[[0.5,0.5,0.5,0.5],2],[[1],1],[[undefined],1]]) {
    const days = values.map((leaveAmount,i)=>normalizeDayDoc('2026-03-0'+(i+1),{flags:{urlop:true},leaveAmount}));
    days.push(normalizeDayDoc('2026-03-09',{leaveKind:'L4'}));
    days.push(normalizeDayDoc('2026-03-10',{work:8,drive:1,nadgodziny:1}));
    const report = computeYearReport({year:2026,now,days,orders:[{...invoice,invoicedHours:10},{...invoice,status:'active'}]});
    assert.deepEqual(report.months.map(m=>m.totals.billed),[0,10]);
    assert.equal(report.yearlyTotals.absorpcja,absorption(10,664));
    const total = buildSummaryRows(report).at(-1);
    assert.deepEqual(Object.values(total),['Razem','8.00','1.00','10.00','1.00','1.51',1,expected]);
  }
});

test('five planned days are debited once through partial and full use', () => {
  const plan = {startDate:'2026-04-13',endDate:'2026-04-17'};
  for (const used of [0,0.5,2,5]) {
    const status = day => Number(day.slice(-2))-13 < used ? 'URL' : null;
    const { outstanding } = leaveLedger([plan,plan], status, ()=>used===0.5?0.5:1);
    assert.equal(totalDays(outstanding),5-used);
    assert.equal(balance(2026,26,0,used,outstanding).remaining,21);
    assert.equal(balance(2026,26,-0.5,used,outstanding).remaining,20.5);
    assert.equal(balance(2026,26,1,used,outstanding).remaining,22);
  }
});

test('year split, exclusions, single days, edits, removal and overlaps', () => {
  const status = day => day==='2026-12-28'?'WOLNE':null;
  const selection = selectDays(new Map(),'2026-12-23','2027-01-04',status);
  assert.deepEqual([...selection.keys()],['2026-12-23','2026-12-29','2026-12-30','2026-12-31','2027-01-04']);
  const edited = changeDay(changeDay(selection,'2026-12-30',0),'2027-01-04',0.5);
  const plan = planPayload(edited,' test ','Urlop');
  assert.equal(plan.note,'test');
  assert.equal(yearPlans([plan],2026,status)[0].count,3);
  assert.equal(yearPlans([plan],2027,status)[0].count,0.5);
  assert.equal(planDates(plan,status).size,4);
  assert.equal(planConflicts(edited,selection).length,4);
  assert.equal(planDates({startDate:date,endDate:date,leaveDays:0.5},none).get(date),0.5);
  assert.equal(yearPlans([{startDate:'2026-12-31',endDate:'2027-01-04'}],2027,none)[0].count,1);
  assert.equal(selectDays(new Map(),'2026-08-14','2026-08-17',none).size,2);
});

test('forecast counts partial availability once and handles no workdays', () => {
  const planned = new Map([['2026-04-07',0.5],['2026-04-08',1]]);
  const status = day => ({'2026-04-07':'URL','2026-04-08':'L4','2026-04-09':'WOLNE','2026-04-10':'SZKOLENIE'})[day];
  const count = start => countBusinessDaysInclusive(new Date(2026,3,start),new Date(2026,3,12),planned,status,()=>0.5);
  assert.equal(count(6),0.5);
  assert.equal(count(8),0);
});

test('unfinished plans report each date, missing halves and conflicts, excluding future days', () => {
  const dates = Object.fromEntries(datesBetween('2026-04-13','2026-04-17').map(day=>[day,1]));
  for (const conflict of ['WOLNE','L4','SWIETO','SZKOLENIE']) {
    const status = day => day.endsWith('15') ? conflict : 'URL';
    const {outstanding} = leaveLedger([{dates}],status,day=>day.endsWith('14')?0.5:1);
    assert.deepEqual(overduePlans(outstanding,status,'2026-04-16'),[
      {day:'2026-04-14',missing:0.5,conflict:null},{day:'2026-04-15',missing:1,conflict}
    ]);
    assert.equal(overduePlans(outstanding,status,'2026-04-14').length,0);
  }
});

test('fixed checklist, completed weekdays, empty records and weekend activity', () => {
  const days = checklistDays('2026-11-26');
  assert.equal(days[0],'2026-01-01');
  assert.equal(days.at(-1),'2026-11-25');
  assert.deepEqual(checklistDays('2026-01-01'),[]);
  const missing = (day,status=null,activity=false) => missingDay(day,'2026-11-26',status,{work:0},activity);
  assert.ok(missing('2026-11-25'));
  assert.ok(missing('2026-11-25',null,true));
  assert.ok(missing('2026-11-22',null,true));
  for (const day of ['2026-11-11','2026-11-22','2026-11-26','2026-11-27']) assert.ok(!missing(day));
  for (const kind of ['URL','L4','SWIETO','WOLNE','SZKOLENIE']) assert.ok(!missing('2026-11-25',kind));
});

test('half leave preserves actual worked time and linked hours in dashboard and exports', () => {
  configureDayTotals({
    manualGetter: () => ({work: 4, drive: 1, leaveAmount: 0.5}),
    ordersGetter: () => [{orderId: 'z', billed: 2, drive: 2}],
    leaveGetter: () => 'URL'
  });
  const result = aggregateTimeStats([date]);
  const report = computeYearReport({year: 2026, days: [normalizeDayDoc(date, {
    work: 4, drive: 1, leaveAmount: 0.5, leaveKind: 'URL',
    zleceniaPowiazane: [{zlecenieId: 'z', fakturowane: 2, jazda: 2}]
  })]});
  assert.equal(result.work, 4);
  assert.equal(result.drive, 3);
  assert.equal(report.yearlyTotals.drive, result.drive);
  assert.equal(report.yearlyTotals.urlopDays, 0.5);
  assert.equal(report.orders[0].billedHours, result.billed);
});

test('unbilled orders require activity within checklist dates and a closed unpaid order', () => {
  const orders = [
    {id: 'missing'}, {id: 'legacy', wyfakturowane: '0,5'}, {id: 'paid', invoicedHours: 3},
    {id: 'open', status: 'aktywne'}, {id: 'old', completionDate: '2025-12-31'},
    {id: 'new', completionDate: '2026-02-01'}
  ].map(order => ({status: 'zakończone', ...order}));
  const index = new Map([['2026-01-31', orders.map(order => ({orderId: order.id}))]]);
  assert.deepEqual(unbilledOrders(orders, index, '2026-01-01', '2026-02-01'), ['missing']);
  assert.deepEqual(unbilledOrders(orders, index, '2026-01-01', '2026-01-31'), []);
});
