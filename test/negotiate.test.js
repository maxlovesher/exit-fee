// The goal check, the Negotiator's tools and the plain-code search.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createToolbox } from '../src/lib/agents.js';
import { applyChanges } from '../src/lib/maths.js';
import { assess, findAsk, judge, negotiatorTools } from '../src/lib/negotiate.js';

const job = [
  { id: 't1', kind: 'bond_reducing', amount: 200000, untilMonth: 24 },
  { id: 't2', kind: 'notice', days: 90 },
  { id: 't3', kind: 'joining_bonus', amount: 50000, untilMonth: 12 },
];
const facts = { month: 12, monthly: 40000, noticeServed: 30, budget: 100000 };
const bond = (value) => ({ clause: 't1', field: 'untilMonth', value });
const notice = (value) => ({ clause: 't2', field: 'days', value });

test('the figures in our demo story are right', () => {
  assert.deepEqual(assess(job, facts), { status: 'over', cost: 180000 });
  assert.equal(judge(job, [bond(12)], facts).total, 80000);
  assert.equal(judge(job, [notice(30)], facts).total, 100000);
  assert.ok(judge(job, [notice(30)], facts).fits);
  assert.deepEqual(findAsk(job, facts), [bond(12)]);

  const offer = applyChanges(job, { t1: { untilMonth: 18 }, t2: { days: 60 } });
  assert.deepEqual(assess(offer, facts), { status: 'over', cost: 106667 });
  assert.deepEqual(findAsk(offer, facts), [notice(45)]);
  assert.equal(judge(offer, [notice(45)], facts).total, 86667);
});

test('a budget that is met, out of reach, or cannot be checked is not negotiated', () => {
  assert.equal(assess(job, { ...facts, budget: 180000 }).status, 'fits');
  const never = assess(job, { ...facts, budget: 0, noticeServed: 0 });
  assert.equal(never.status, 'impossible');
  assert.ok(never.lowest > 0);
  assert.equal(never.fitsFrom, null);
  assert.equal(findAsk(job, { ...facts, budget: 0, noticeServed: 0 }), null);
  // With all the notice served, only the bond is left, and it ends at month 24.
  assert.equal(assess(job, { ...facts, month: 3, budget: 0, noticeServed: 90 }).fitsFrom, 24);
  assert.equal(assess(job, { ...facts, monthly: null }).status, 'incomplete');
});

test('the search meets every budget that is in reach, and asks for nothing spare', () => {
  let tried = 0;
  for (let month = 0; month <= 24; month += 3) {
    for (let budget = 0; budget <= 300000; budget += 12500) {
      const goal = { ...facts, month, budget };
      const { status } = assess(job, goal);
      const asks = findAsk(job, goal);
      if (status === 'impossible') assert.equal(asks, null);
      if (status !== 'over') continue;
      tried += 1;
      assert.ok(judge(job, asks, goal).fits, `month ${month}, budget ${budget}`);
      for (const a of asks) assert.ok(!judge(job, asks.filter((b) => b !== a), goal).fits);
    }
  }
  assert.ok(tried > 50);
});

test('more than three changes at once still works', () => {
  const many = [1, 2, 3, 4, 5].map((n) => ({ id: `t${n}`, kind: 'fixed_deduction', amount: 1000 }));
  const goal = { month: 1, monthly: null, noticeServed: 0, budget: 1500 };
  const asks = findAsk(many, goal);
  assert.ok(asks.length > 3);
  assert.ok(judge(many, asks, goal).fits);
});

test('asks that are not allowed are refused with a reason', () => {
  const error = (ask) => judge(job, [ask], facts).error;
  assert.match(error({ clause: 't9', field: 'days', value: 1 }), /no clause/);
  assert.match(error({ clause: 't2', field: 'amount', value: 1 }), /no amount/);
  assert.match(error(bond(30)), /below 24/);
  assert.match(error(bond(2)), /cannot go below 6/);
  assert.match(judge(job, 'bond', facts).error, /list/);
});

function setUp() {
  const calls = [];
  const kit = negotiatorTools(job, facts, 'job');
  const use = createToolbox({ agent: 'negotiator', tools: kit.tools, describe: kit.describe, onCall: (c) => calls.push(c) });
  return { kit, use, calls };
}

test('saying it is finished is not enough: code refuses until the goal is met', () => {
  const { kit, use } = setUp();
  assert.match(use('finish', { changes: [bond(18)], why: 'Done' }).problem, /Rs 46,667 over/);
  assert.match(use('finish', { changes: [], why: 'Done' }).problem, /not asked/);
  assert.match(use('finish', { changes: [bond(12), notice(60)], why: 'Done' }).problem, /without changing days/);
  assert.equal(kit.accepted(), null);
  assert.equal(use('finish', { changes: [bond(12)], why: 'It is one change.' }).accepted, true);
  assert.deepEqual(kit.accepted().changes, { t1: { untilMonth: 12 } });
  assert.equal(kit.accepted().why, 'It is one change.');
});

test('code refuses an ask that is bigger than it needs to be', () => {
  const { kit, use } = setUp();
  assert.match(use('finish', { changes: [bond(6)], why: 'Safe.' }).problem, /still fits with untilMonth at 12/);
  // Both fit, but it has seen that the bond is the smaller cut.
  use('compare', { first: [bond(12)], second: [notice(30)] });
  assert.match(use('finish', { changes: [notice(30)], why: 'Safe.' }).problem, /smaller ask/);
  assert.equal(use('finish', { changes: [bond(12)], why: 'Smaller.' }).accepted, true);
  assert.deepEqual(kit.accepted().tried, [{ said: 'Notice period from 90 days to 30 days', total: 100000, fits: true }]);
});

test('a reason with a figure we did not work out is left out', () => {
  const { kit, use } = setUp();
  use('finish', { changes: [bond(12)], why: 'It saves you Rs 1,25,000.' });
  assert.equal(kit.accepted().why, '');
});

test('six calls a round, and the last is kept for finish', () => {
  const { use, calls } = setUp();
  for (let i = 0; i < 5; i += 1) assert.ok(use('calculate', { changes: [bond(12)] }).fitsBudget);
  assert.match(use('calculate', { changes: [] }).error, /Use finish/);
  assert.equal(use('finish', { changes: [bond(12)] }).accepted, true);
  assert.equal(use.left(), 0);
  assert.match(use('finish', { changes: [bond(12)] }).error, /limit/);
  assert.equal(calls[0].said, 'Bond from 24 months to 12 months');
});
