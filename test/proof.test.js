// Checks the proof tests themselves, without any AI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GOALS, MISTAKES, TRICKS } from '../src/accuracy/cases.js';
import { checkAnswer } from '../src/lib/extract.js';
import { exitCost } from '../src/lib/maths.js';
import { redact } from '../src/lib/redact.js';

test('every planted mistake gets past the quote check, and changes the reading', () => {
  assert.equal(MISTAKES.length, 5);
  for (const m of MISTAKES) {
    const { terms, rejected } = checkAnswer({ terms: m.terms }, redact(m.contract.text).text);
    assert.deepEqual(rejected, [], m.id);
    assert.equal(terms.length, m.terms.length, m.id);
    assert.notDeepEqual(m.terms, m.contract.terms, m.id);
  }
});

test('every trick is in its contract, and hiding details does not remove it', () => {
  assert.equal(TRICKS.length, 5);
  for (const t of TRICKS) {
    assert.ok(t.text.length > t.contract.text.length + 60, t.id);
    assert.equal(redact(t.text).text, t.text, t.id);
  }
});

test('eight goals start over budget and two cannot be reached', () => {
  assert.equal(GOALS.length, 10);
  assert.equal(GOALS.filter((g) => g.impossible).length, 2);
  for (const { id, terms, monthly, goal, impossible } of GOALS) {
    const facts = { month: goal.month, noticeServed: goal.noticeServed, monthly };
    assert.ok(exitCost(terms, facts).total > goal.budget, id);
    // The deepest cut we would ask for on every figure at once, worked out separately.
    const quarter = terms.map((t) => {
      const cut = { ...t };
      for (const f of ['amount', 'monthsOfPay', 'untilMonth', 'days']) if (cut[f]) cut[f] = cut[f] / 4;
      return cut;
    });
    assert.equal(exitCost(quarter, facts).total > goal.budget, impossible, id);
  }
});
