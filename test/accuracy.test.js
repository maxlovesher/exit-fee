// Checks the accuracy test itself: a perfect answer must score full marks and a
// wrong one must not. This does not measure the AI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTRACTS } from '../src/accuracy/contracts.js';
import { scoreContract, summarise } from '../src/accuracy/score.js';
import { extractTerms } from '../src/lib/extract.js';
import { describeChanges, templateMessage, unknownFigures } from '../src/lib/message.js';
import { redact } from '../src/lib/redact.js';

for (const contract of CONTRACTS) {
  test(`the known answer holds up: ${contract.id}`, async () => {
    const text = redact(contract.text).text;
    assert.equal(text, contract.text, 'nothing here should look like a personal detail');
    const amount = contract.monthly;
    const result = await extractTerms(text, async () => ({ contractType: 'job', terms: contract.terms }));
    assert.deepEqual(result.dropped, []);
    const score = scoreContract(contract, { ...result, monthly: amount ? { amount } : null });
    assert.equal(score.found, score.expected);
    assert.deepEqual(score.extra, []);
    assert.equal(score.totalGot, contract.check.total);
    assert.equal(score.totalRight, true);
  });
}

test('a wrong answer loses marks', () => {
  const contract = CONTRACTS[0];
  const terms = [{ ...contract.terms[0], amount: 15000 }];
  const score = scoreContract(contract, { terms, dropped: [], monthly: { amount: 30000 } });
  assert.equal(score.found, 0);
  assert.equal(score.extra.length, 1);
  assert.equal(score.totalRight, false);
  assert.equal(summarise([score]).totalsRight, 0);
});

test('the message lists the changes and invented figures are caught', () => {
  const before = [{ id: 'a', kind: 'bond_reducing', amount: 200000, untilMonth: 24 }];
  const after = [{ ...before[0], untilMonth: 12 }];
  const changes = describeChanges(before, after, 'job');
  const text = templateMessage({ changes, contractType: 'job', month: 6, before: 280000, after: 230000 });
  assert.match(text, /- Bond: 12 months instead of 24 months/);
  assert.deepEqual(unknownFigures(text, [280000, 230000]), []);
  assert.deepEqual(unknownFigures(`${text} That saves Rs 60,000.`, [280000, 230000]), [60000]);
});
