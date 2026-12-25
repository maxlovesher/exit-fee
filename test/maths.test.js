import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addMonths, applyChanges, costSeries, exitCost, formatRs, horizonMonths, missingFor, monthsBetween, termCost,
} from '../src/lib/maths.js';

const bond = { id: 'bond', kind: 'bond_reducing', amount: 200000, untilMonth: 24 };
const notice = { id: 'notice', kind: 'notice', days: 90 };
const bonus = { id: 'bonus', kind: 'joining_bonus', amount: 50000, untilMonth: 12 };
const deal = [bond, notice, bonus];

test('the worked example in PLAN.md comes to Rs 2,80,000', () => {
  const { total, lines, complete } = exitCost(deal, { month: 6, monthly: 40000, noticeServed: 30 });
  assert.deepEqual(lines.map((l) => l.cost), [150000, 80000, 50000]);
  assert.equal(total, 280000);
  assert.equal(formatRs(total), 'Rs 2,80,000');
  assert.equal(complete, true);
});

test('a fixed bond is owed in full until the day it ends', () => {
  const fixed = { id: 'b', kind: 'bond_fixed', amount: 100000, untilMonth: 12 };
  assert.equal(termCost(fixed, { month: 0 }).cost, 100000);
  assert.equal(termCost(fixed, { month: 11.99 }).cost, 100000);
  assert.equal(termCost(fixed, { month: 12 }).cost, 0);
});

test('a reducing bond starts full and ends at zero', () => {
  assert.equal(termCost(bond, { month: 0 }).cost, 200000);
  assert.equal(termCost(bond, { month: 12 }).cost, 100000);
  assert.equal(termCost(bond, { month: 24 }).cost, 0);
  assert.equal(termCost(bond, { month: 30 }).cost, 0);
});

test('notice only charges for days not served', () => {
  const at = (noticeServed) => termCost(notice, { month: 3, monthly: 30000, noticeServed }).cost;
  assert.equal(at(0), 90000);
  assert.equal(at(90), 0);
  assert.equal(at(120), 0);
});

test('probation and later notice periods never overlap', () => {
  const terms = [
    { id: 'p', kind: 'notice', days: 15, untilMonth: 6 },
    { id: 'n', kind: 'notice', days: 60, fromMonth: 6 },
  ];
  const at = (month) => exitCost(terms, { month, monthly: 30000 }).total;
  assert.equal(at(5.9), 15000);
  assert.equal(at(6), 60000);
});

test('lock-in rent covers the months left', () => {
  const lock = { id: 'l', kind: 'lock_in', untilMonth: 11 };
  assert.equal(termCost(lock, { month: 4, monthly: 12000 }).cost, 84000);
  assert.equal(termCost(lock, { month: 11, monthly: 12000 }).cost, 0);
});

test("sums written as months of rent use the monthly figure", () => {
  const paint = { id: 'x', kind: 'fixed_deduction', monthsOfPay: 0.5 };
  assert.equal(termCost(paint, { month: 40, monthly: 18000 }).cost, 9000);
});

test('missing figures are reported, not treated as zero', () => {
  const vague = { id: 'v', kind: 'bond_fixed', untilMonth: 12 };
  const { complete, lines } = exitCost([vague], { month: 1 });
  assert.equal(complete, false);
  assert.equal(lines[0].cost, null);
  assert.deepEqual(missingFor([vague, notice], {}).map((g) => g.about), ['monthly', 'amount']);
  assert.deepEqual(missingFor(deal, { monthly: 40000 }), []);
});

test('months are counted on the calendar', () => {
  assert.equal(monthsBetween('2027-01-04', '2027-07-04'), 6);
  assert.equal(monthsBetween('2027-01-31', '2027-02-28'), 1);
  assert.equal(monthsBetween('2028-02-29', '2029-02-28'), 12);
  assert.equal(monthsBetween('2027-04-01', '2027-04-16'), 0.5);
  assert.equal(monthsBetween('2027-04-01', '2027-03-01'), 0);
  assert.equal(addMonths('2027-08-31', 6), '2028-02-29');
});

test('months never go backwards as days pass, even from the 31st', () => {
  const points = costSeries(deal, { startDate: '2027-01-31', months: 25, monthly: 40000, noticeServed: 30 });
  for (let i = 1; i < points.length; i += 1) {
    assert.ok(points[i].month > points[i - 1].month, `day ${i}`);
    assert.ok(points[i].total <= points[i - 1].total, `day ${i}`);
  }
  assert.equal(points.at(-1).month, 25);
});

test('cutting the bond to 12 months lowers the cost', () => {
  const changed = applyChanges(deal, { bond: { untilMonth: 12 } });
  assert.equal(exitCost(changed, { month: 6, monthly: 40000, noticeServed: 30 }).total, 230000);
  assert.equal(bond.untilMonth, 24);
  assert.equal(horizonMonths(deal, changed), 25);
});
