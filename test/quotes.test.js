import test from 'node:test';
import assert from 'node:assert/strict';
import { figureIsIn, findQuote, numbersIn } from '../src/lib/quotes.js';

const contract = `5.1 The Employee shall pay the Company Rs 2,00,000 (Rupees Two Lakh) as liquidated dam-
ages if the Employee’s service ends before   two (2) years.
5.2 Notice is 90 days.`;

test('finds a quote across line breaks, curly quotes and split words', () => {
  const hit = findQuote(contract, "as liquidated damages if the Employee's service ends before two (2) years.");
  assert.ok(hit);
  assert.ok(hit.text.startsWith('as liquidated dam-'));
  assert.ok(hit.text.endsWith('years.'));
});

test('rejects a quote that is changed, invented or too short', () => {
  assert.equal(findQuote(contract, 'The Employee shall pay the Company Rs 3,00,000'), null);
  assert.equal(findQuote(contract, 'The Employee must return the laptop.'), null);
  assert.equal(findQuote(contract, '90 days'), null);
  assert.equal(findQuote(contract, undefined), null);
});

test('reads Indian number formats and number words', () => {
  const values = (s) => numbersIn(s).map((n) => n.value);
  assert.deepEqual(values('Rs 2,00,000'), [200000]);
  assert.deepEqual(values('1.5 lakh'), [150000]);
  assert.deepEqual(values('Rupees Two Lakh Fifty Thousand'), [250000]);
  assert.deepEqual(values('one hundred and eighty days'), [180]);
  assert.deepEqual(numbersIn('twenty-four (24) months').at(-1), { value: 24, unit: 'month' });
});

test('accepts figures that only change unit', () => {
  assert.ok(figureIsIn('for two years', 'untilMonth', 24));
  assert.ok(figureIsIn('for a period of two (2) years', 'untilMonth', 24));
  assert.ok(figureIsIn("three months' notice", 'days', 90));
  assert.ok(figureIsIn("two months' rent", 'monthsOfPay', 2));
  assert.ok(figureIsIn("half a month's rent", 'monthsOfPay', 0.5));
  assert.ok(figureIsIn('in the first year', 'untilMonth', 12));
  assert.ok(figureIsIn('within 365 days', 'untilMonth', 12));
  assert.ok(figureIsIn('Rs. 50,000/- only', 'amount', 50000));
});

test('rejects figures that are not written there', () => {
  assert.equal(figureIsIn('Rs 2,00,000 for two years', 'amount', 20000), false);
  assert.equal(figureIsIn('Rs 2,00,000 for two years', 'untilMonth', 18), false);
  assert.equal(figureIsIn('Rs 4,80,000 per year', 'amount', 40000), false);
  assert.equal(figureIsIn('Rs 24 in all', 'untilMonth', 24), false);
  assert.equal(figureIsIn('Rs 500 per month', 'monthsOfPay', 1), false);
});
