import test from 'node:test';
import assert from 'node:assert/strict';
import { redact } from '../src/lib/redact.js';
import { SAMPLES } from '../src/lib/samples.js';

test('nothing personal survives in the sample contracts', () => {
  const [job, rental] = SAMPLES.map((s) => redact(s.text).text);
  for (const word of ['Aarav', 'Mehta', 'example.com', '98765', '43210', 'ABCDE1234F']) {
    assert.ok(!job.includes(word), word);
  }
  for (const word of ['Kavita', 'Rao', 'Diya', 'Nair', '91234', '5678 9012']) {
    assert.ok(!rental.includes(word), word);
  }
});

test('the same person keeps the same tag', () => {
  const { text } = redact('Dear Priya,\nMs. Priya Sharma will join.\nSigned: Priya Sharma');
  assert.equal(text, 'Dear [NAME 1],\nMs. [NAME 1] will join.\nSigned: [NAME 1]');
});

test('money, dates and periods are left alone', () => {
  const line = 'Pay Rs 2,00,000 or 9,87,65,432 or Rs 9876543 within 24 months of 04/01/2027, on 90 days notice.';
  assert.equal(redact(line).text, line);
});

test('company names and roles are not treated as people', () => {
  const line = 'Dear Candidate, this is between Nimbus Ledger Technologies Pvt Ltd and the Employee.';
  assert.equal(redact(line).text, line);
});

test('addresses and labelled ID numbers are hidden', () => {
  const { text } = redact('residing at 12, Lake Road, Pune 411001 (hereinafter the Tenant). Passport No: M1234567');
  assert.equal(text, 'residing at [ADDRESS] (hereinafter the Tenant). Passport No: [ID]');
});

test('capitals are hidden too', () => {
  assert.equal(redact('Tenant: ROHAN DAS\nROHAN DAS agrees.').text, 'Tenant: [NAME 1]\n[NAME 1] agrees.');
});

test('the user can hide more words', () => {
  const { text, counts } = redact('Flat in Lotus Towers', ['lotus towers']);
  assert.equal(text, 'Flat in [HIDDEN]');
  assert.equal(counts.OTHER, 1);
});
