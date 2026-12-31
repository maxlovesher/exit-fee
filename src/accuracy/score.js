// Scores one contract. A term counts only if its kind and every figure match.

import { exitCost } from '../lib/maths.js';

const FIGURES = ['amount', 'monthsOfPay', 'days', 'fromMonth', 'untilMonth'];
export const key = (t) => [t.kind, ...FIGURES.map((f) => t[f] ?? '-')].join(' ');

export function scoreContract(contract, result) {
  const left = result.terms.map(key);
  const missed = [];
  for (const wanted of contract.terms.map(key)) {
    const i = left.indexOf(wanted);
    if (i === -1) missed.push(wanted);
    else left.splice(i, 1);
  }
  const { month, noticeServed, total } = contract.check;
  const monthly = contract.check.monthly ?? result.monthly?.amount ?? null;
  const got = exitCost(result.terms, { month, noticeServed, monthly });
  return {
    id: contract.id,
    expected: contract.terms.length,
    found: contract.terms.length - missed.length,
    missed,
    extra: left,
    dropped: result.dropped.length,
    totalWanted: total,
    totalGot: got.total,
    totalRight: got.complete && got.total === total,
  };
}

export function summarise(scores) {
  const sum = (f) => scores.reduce((n, s) => n + f(s), 0);
  return {
    contracts: scores.length,
    totalsRight: sum((s) => (s.totalRight ? 1 : 0)),
    termsExpected: sum((s) => s.expected),
    termsFound: sum((s) => s.found),
    extraTerms: sum((s) => s.extra.length),
    failedRuns: sum((s) => (s.error ? 1 : 0)),
  };
}
