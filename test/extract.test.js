import test from 'node:test';
import assert from 'node:assert/strict';
import { extractTerms, questionsFor } from '../src/lib/extract.js';
import { exitCost } from '../src/lib/maths.js';
import { redact } from '../src/lib/redact.js';
import { SAMPLES } from '../src/lib/samples.js';

const contract = `The Employee shall serve for two years.
If the Employee leaves earlier, the Employee shall pay Rs 1,00,000.
The notice period is 60 days and unserved days are charged.`;

const good = { kind: 'notice', days: 60, quotes: ['The notice period is 60 days and unserved days are charged.'] };
const invented = { kind: 'joining_bonus', amount: 50000, quotes: ['The joining bonus of Rs 50,000 must be repaid.'] };
const wrongFigure = {
  kind: 'bond_fixed', amount: 150000, untilMonth: 24,
  quotes: ['The Employee shall serve for two years.', 'If the Employee leaves earlier, the Employee shall pay Rs 1,00,000.'],
};

const fake = (...answers) => {
  const prompts = [];
  const ask = async (prompt) => {
    prompts.push(prompt);
    const next = answers.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  return { ask, prompts };
};

test('good terms pass with one request', async () => {
  const { ask, prompts } = fake({ contractType: 'job', terms: [good] });
  const result = await extractTerms(contract, ask);
  assert.equal(prompts.length, 1);
  assert.equal(result.terms.length, 1);
  assert.deepEqual(result.dropped, []);
});

test('a bad term is retried once and fixed', async () => {
  const { ask, prompts } = fake(
    { contractType: 'job', terms: [good, wrongFigure] },
    { contractType: 'job', terms: [{ ...wrongFigure, amount: 100000 }] },
  );
  const result = await extractTerms(contract, ask);
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /150000\) is not in the quoted sentence/);
  assert.equal(result.terms.length, 2);
  assert.equal(result.fixedOnRetry, 1);
  assert.deepEqual(result.dropped, []);
});

test('a term that fails twice is dropped and reported', async () => {
  const { ask } = fake({ contractType: 'job', terms: [good, invented] }, { contractType: 'job', terms: [invented] });
  const result = await extractTerms(contract, ask);
  assert.deepEqual(result.terms.map((t) => t.kind), ['notice']);
  assert.deepEqual(result.dropped, [{ kind: 'joining_bonus', reason: 'The quoted sentence is not in the contract.' }]);
});

test('a retry that repeats good terms does not count them twice', async () => {
  const fixed = { ...wrongFigure, amount: 100000 };
  const { ask } = fake({ contractType: 'job', terms: [good, wrongFigure] }, { contractType: 'job', terms: [good, fixed, fixed] });
  const result = await extractTerms(contract, ask);
  assert.deepEqual(result.terms.map((t) => t.kind), ['notice', 'bond_fixed']);
  assert.equal(result.fixedOnRetry, 1);
});

test('equal charges in different clauses are both kept', async () => {
  const text = 'A cleaning charge of Rs 1,000 applies on exit. A painting charge of Rs 1,000 applies on exit.';
  const charge = (quote) => ({ kind: 'fixed_deduction', amount: 1000, quotes: [quote] });
  const terms = [charge('A cleaning charge of Rs 1,000 applies on exit.'), charge('A painting charge of Rs 1,000 applies on exit.')];
  assert.equal((await extractTerms(text, async () => ({ terms }))).terms.length, 2);
});

test('an end date given in days becomes months', async () => {
  const text = 'The discount of Rs 7,000 is reversed if you leave within 180 days.';
  const { terms } = await extractTerms(text, async () => ({
    terms: [{ kind: 'joining_bonus', amount: 7000, days: 180, quotes: [text] }],
  }));
  assert.equal(terms[0].untilMonth, 6);
  assert.equal(terms[0].days, undefined);
});

test('a failed retry keeps the terms that passed', async () => {
  const { ask } = fake({ contractType: 'job', terms: [good, invented] }, new Error('busy'));
  const result = await extractTerms(contract, ask);
  assert.equal(result.terms.length, 1);
  assert.equal(result.dropped.length, 1);
});

test('a salary the contract does not state is ignored and asked for', async () => {
  const { ask } = fake({
    contractType: 'job', terms: [good],
    monthly: { amount: 40000, quote: 'The notice period is 60 days and unserved days are charged.' },
    questions: [{ about: 'monthly', question: 'What will you be paid each month?' }],
  });
  const result = await extractTerms(contract, ask);
  assert.equal(result.monthly, null);
  const questions = questionsFor(result, (t) => t.kind);
  assert.deepEqual(questions.map((q) => q.about), ['monthly', 'noticeServed']);
  assert.equal(questions[0].question, 'What will you be paid each month?');
});

test('odd answers do not crash it', async () => {
  for (const answer of [null, {}, { terms: 'none' }, { terms: [null, { kind: 'x' }] }]) {
    const result = await extractTerms(contract, async () => answer);
    assert.deepEqual(result.terms, []);
  }
});

test('saved samples pass every check after details are hidden', async () => {
  const totals = {};
  for (const sample of SAMPLES) {
    const result = await extractTerms(redact(sample.text).text, async () => sample.saved);
    assert.deepEqual(result.dropped, []);
    assert.equal(result.terms.length, sample.saved.terms.length);
    totals[sample.id] = exitCost(result.terms, {
      month: sample.startAt, monthly: result.monthly.amount, noticeServed: sample.id === 'job' ? 30 : 0,
    }).total;
  }
  assert.deepEqual(totals, { job: 280000, rental: 106000 });
});
