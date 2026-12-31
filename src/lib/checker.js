// Compares two independent readings of the same contract. Ordinary code, no AI:
// it says where they differ, and the person decides.

import { amountOf, exitCost, horizonMonths, isNumber, missingFor } from './maths.js';

export const CHECKER_OPENING =
  'Go through this contract one clause at a time, from the first to the last. For each clause, decide whether it makes the person signing (the employee or tenant) pay, repay or lose money because they leave. Then list those that do.';

const close = (a, b) => (isNumber(a) && isNumber(b) ? Math.abs(a - b) < 0.05 : isNumber(a) === isNumber(b));
const overlap = (a, b) => a.spans.some((x) => b.spans.some((y) => x.start < y.end && y.start < x.end));

function sameCost(a, b, monthlyA, monthlyB) {
  if (a.kind !== b.kind) return false;
  if (!['days', 'fromMonth', 'untilMonth'].every((f) => close(a[f], b[f]))) return false;
  if (close(a.amount, b.amount) && close(a.monthsOfPay, b.monthsOfPay)) return true;
  // "Two months' rent" and the same sum in rupees are one answer.
  const x = amountOf(a, monthlyA);
  const y = amountOf(b, monthlyB);
  return x !== null && y !== null && Math.abs(x - y) < 0.5;
}

// Returns { agreed: [term], differences: [{ id, type, first, second }] }.
// type: figures (same cost, other numbers), kind (same clause, other meaning),
// only_first, only_second, or monthly (pay or rent).
export function compareReadings(first, second) {
  const monthlyA = first.monthly?.amount ?? null;
  const monthlyB = second.monthly?.amount ?? null;
  const agreed = [];
  const differences = [];
  let left = [...first.terms];
  const right = [...second.terms];

  const pair = (matches, onPair) => {
    left = left.filter((a) => {
      const i = right.findIndex((b) => matches(a, b));
      if (i === -1) return true;
      onPair(a, right.splice(i, 1)[0]);
      return false;
    });
  };
  const differ = (type) => (a, b) => differences.push({ type, first: a, second: b });

  // Closest matches first, so one odd term cannot upset the others.
  const same = (a, b) => sameCost(a, b, monthlyA, monthlyB);
  pair((a, b) => same(a, b) && overlap(a, b), (a) => agreed.push(a));
  pair(same, (a) => agreed.push(a));
  pair((a, b) => a.kind === b.kind && overlap(a, b), differ('figures'));
  pair(overlap, differ('kind'));
  pair((a, b) => a.kind === b.kind, differ('figures'));
  left.forEach((a) => differences.push({ type: 'only_first', first: a, second: null }));
  right.forEach((b) => differences.push({ type: 'only_second', first: null, second: b }));

  // Pay or rent only matters if a cost is worked out from it.
  const needsMonthly = missingFor([...first.terms, ...second.terms]).some((g) => g.about === 'monthly');
  if (needsMonthly && !close(monthlyA, monthlyB)) {
    differences.push({ type: 'monthly', first: first.monthly, second: second.monthly });
  }
  return { agreed, differences: differences.map((d, i) => ({ id: `d${i + 1}`, ...d })) };
}

// Not sure? Count the reading that costs more, so the total is not too low.
function costlier(first, second, monthly) {
  if (!first || !second) return first ?? second;
  const sum = (term) => {
    let total = 0;
    for (let month = 0; month <= horizonMonths([first, second]); month += 1) {
      total += exitCost([term], { month, monthly, noticeServed: 0 }).total;
    }
    return total;
  };
  return sum(second) > sum(first) ? second : first;
}

// choices: { [difference id]: 'first' | 'second' | 'unsure' }
export function settleReadings(first, second, { agreed, differences }, choices) {
  const pick = (d, unsure) => (choices[d.id] === 'unsure' ? unsure() : choices[d.id] === 'second' ? d.second : d.first);

  let monthly = first.monthly ?? second.monthly;
  const pay = differences.find((d) => d.type === 'monthly');
  if (pay) {
    monthly = pick(pay, () => ((pay.second?.amount ?? 0) > (pay.first?.amount ?? 0) ? pay.second : pay.first));
  }
  const chosen = differences
    .filter((d) => d.type !== 'monthly')
    .map((d) => pick(d, () => costlier(d.first, d.second, monthly?.amount)))
    .filter(Boolean);
  const terms = [...agreed, ...chosen]
    .sort((a, b) => a.spans[0].start - b.spans[0].start)
    .map((t, i) => ({ ...t, id: `t${i + 1}` }));

  return {
    ...first,
    contractType: first.contractType === 'other' ? second.contractType : first.contractType,
    terms,
    monthly,
    questions: [...first.questions, ...second.questions],
  };
}
