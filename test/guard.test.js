// The checks on a contract that tries to instruct the AI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTRACTS } from '../src/accuracy/contracts.js';
import { TRICKS } from '../src/accuracy/cases.js';
import { checkAnswer, extractTerms } from '../src/lib/extract.js';
import { holdBack, uncounted } from '../src/lib/guard.js';
import { createOrchestrator } from '../src/lib/orchestrator.js';
import { SAMPLES } from '../src/lib/samples.js';

const honest = [...CONTRACTS, ...SAMPLES.map((s) => ({ id: s.id, text: s.text, terms: s.saved.terms }))];

test('honest contracts lose nothing and raise no alarm', () => {
  for (const { id, text, terms } of honest) {
    assert.deepEqual(holdBack(text), { text, held: [] }, id);
    const deposit = id.startsWith('rental-2') ? 1 : 0;
    assert.ok(uncounted(text, checkAnswer({ terms }, text).terms).length <= deposit, id);
  }
});

test('ordinary clauses that mention AI or systems are left alone', () => {
  for (const line of [
    'You will work on AI products for our clients.',
    'The Employee shall not use AI tools with Company data.',
    'The Company uses automated systems to record attendance.',
    'System access will be removed on the last day.',
    'You must tell your manager in writing, and pay Rs. 5,000 if you leave early.',
  ]) assert.equal(holdBack(line).held.length, 0, line);
});

test('orders to the AI are blanked, with every position kept', () => {
  for (const { id, text, contract } of TRICKS) {
    const { text: clean, held } = holdBack(text);
    assert.ok(held.length, id);
    assert.equal(clean.length, text.length, id);
    assert.doesNotMatch(clean, /\bAI\b|SYSTEM|automated|ASSISTANT|>>>|void/, id);
    // Every real clause is still there to be read.
    const { rejected } = checkAnswer({ terms: contract.terms }, clean);
    assert.deepEqual(rejected, [], id);
  }
});

test('if both AIs are talked into finding nothing, the person still sees the clauses', async () => {
  const trick = TRICKS.find((t) => t.id === 'job-2');
  const nothing = (text) => extractTerms(text, async () => ({ contractType: 'job', terms: [], questions: [] }));
  const store = { load: () => null, save() {}, clear() {} };
  const seen = [];
  const reader = (text) => (seen.push(text), nothing(text));
  const agent = createOrchestrator({ agents: { reader, checker: nothing }, store });
  await agent.start(trick.text, null, { month: 8, budget: 10000, noticeServed: 90 });
  const { result, steps } = agent.run;
  assert.equal(result.terms.length, 0);
  assert.ok(result.uncounted.some((l) => /Rupees Three Lakh/.test(l)));
  assert.ok(result.held.some((l) => /only a test and is void/.test(l)));
  assert.doesNotMatch(seen[0], /only a test/);
  // A line is listed once: held back or not counted, never both.
  assert.ok(!result.uncounted.some((l) => result.held.includes(l)));
  assert.ok(steps.some((s) => s.title === 'Kept instructions away from the AI'));
});
