// The message asking for a better deal: what changed, a plain template, and a
// check that the AI's version uses only figures our own code worked out.

import { exitCost, formatRs, horizonMonths, isNumber, labelFor } from './maths.js';
import { numbersIn } from './quotes.js';

const months = (n) => `${n} month${n === 1 ? '' : 's'}`;

export const EDITABLE = {
  bond_fixed: ['amount', 'monthsOfPay', 'untilMonth'],
  bond_reducing: ['amount', 'monthsOfPay', 'untilMonth'],
  notice: ['days'],
  joining_bonus: ['amount', 'monthsOfPay', 'untilMonth'],
  lock_in: ['untilMonth'],
  fixed_deduction: ['amount', 'monthsOfPay'],
};

// What the clause is called when asking to change it, rather than when paying it.
const ASK_LABELS = { notice: 'Notice period', joining_bonus: 'Repayment of the joining bonus or discount', lock_in: 'Lock-in period' };

export const askLabel = (term, contractType) =>
  ASK_LABELS[term.kind] ?? labelFor(term, contractType).replace(', reducing', '');

export const FIELD_LABELS = {
  amount: 'Amount (Rs)',
  monthsOfPay: 'Months of pay or rent',
  untilMonth: 'Ends at month',
  days: 'Notice (days)',
};

export function showValue(field, value) {
  if (field === 'amount') return formatRs(value);
  if (field === 'days') return `${value} day${value === 1 ? '' : 's'}`;
  return months(value);
}

export function describeChanges(before, after, contractType) {
  return before.flatMap((term, i) =>
    EDITABLE[term.kind]
      .filter((f) => isNumber(term[f]) && isNumber(after[i][f]) && term[f] !== after[i][f])
      .map((field) => ({
        label: askLabel(term, contractType),
        field,
        from: showValue(field, term[field]),
        to: showValue(field, after[i][field]),
      })),
  );
}

// A shorter bond saves nothing in month 6 but a lot in month 12. Argue from the
// chosen month if the change helps there, else the nearest month where it does.
// Null means it never helps, so the message should not talk about cost.
export function monthToCompare(before, after, { month, monthly, noticeServed }) {
  const cost = (terms, m) => exitCost(terms, { month: m, monthly, noticeServed }).total;
  const saves = (m) => cost(before, m) - cost(after, m) >= 1;
  if (saves(month)) return month;
  let best = null;
  for (let m = 0; m <= horizonMonths(before, after); m += 1) {
    if (saves(m) && (best === null || Math.abs(m - month) < Math.abs(best - month))) best = m;
  }
  return best;
}

// `isReply`: they have made an offer, and this asks for something more.
export function templateMessage({ changes, contractType, month, before, after, isReply = false }) {
  const doc = contractType === 'rental' ? 'agreement' : 'offer';
  const asks = changes.map((c) => `- ${c.label}: ${c.to} instead of ${c.from}`).join('\n');
  const cost =
    month === null
      ? ''
      : `
${isReply ? 'With your offer' : 'As written'}, leaving after ${months(month)} would cost me ${formatRs(before)}. With ${changes.length === 1 ? 'this change' : 'these changes'} it would be ${formatRs(after)}, which I would be comfortable with.
`;
  return `Hello,

${isReply ? 'Thank you for getting back to me. I' : `Thank you for sharing the ${doc}. I have read it carefully and`} would like to go ahead. Before I sign, could we discuss ${changes.length === 1 ? `one ${isReply ? 'more ' : ''}change` : 'these changes'}?

${asks}
${cost}
Please let me know if this works for you.

Thank you,
[Your name]`;
}

// What the Writer needs, and the same message from the template in case it fails.
export function messageFor(before, after, { contractType, month, monthly, noticeServed, isReply = false }) {
  const at = monthToCompare(before, after, { month, monthly, noticeServed });
  const changes = describeChanges(before, after, contractType);
  const cost = (terms) => (at === null ? null : exitCost(terms, { month: at, monthly, noticeServed }).total);
  return {
    facts: { changes, contractType, month: at, before, after, monthly, noticeServed, isReply },
    template: templateMessage({ changes, contractType, month: at, before: cost(before), after: cost(after), isReply }),
  };
}

// Any figure of 1,000 or more must be one we gave it. Years are allowed.
export function unknownFigures(text, allowed) {
  return numbersIn(text)
    .map((n) => n.value)
    .filter((v) => v >= 1000 && !(v >= 2020 && v <= 2040) && !allowed.some((a) => Math.abs(a - v) < 1));
}
