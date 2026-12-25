// Exit cost maths. Ordinary code, no AI.
//
// A term is one clause that costs money when you leave:
//   { id, kind, quote, amount, monthsOfPay, days, fromMonth, untilMonth }
// `amount` is in rupees. `monthsOfPay` is used when the clause is written as
// "two months' rent" instead of a figure. A term applies while
// fromMonth <= months since start < untilMonth (untilMonth null = always).

export const KINDS = {
  bond_fixed: { job: 'Bond', rental: 'Early exit charge' },
  bond_reducing: { job: 'Bond, reducing', rental: 'Early exit charge, reducing' },
  notice: { job: 'Notice not served', rental: 'Notice not served' },
  joining_bonus: { job: 'Joining bonus repaid', rental: 'Move-in discount repaid' },
  lock_in: { job: 'Pay for the lock-in left', rental: 'Rent for the lock-in left' },
  fixed_deduction: { job: 'Fixed deduction', rental: 'Fixed deduction' },
};

const NEEDS_AMOUNT = new Set(['bond_fixed', 'bond_reducing', 'joining_bonus', 'fixed_deduction']);
const NEEDS_END = new Set(['bond_fixed', 'bond_reducing', 'joining_bonus', 'lock_in']);

export const isNumber = (n) => typeof n === 'number' && Number.isFinite(n);

export function labelFor(term, contractType) {
  const names = KINDS[term.kind];
  return names ? names[contractType === 'rental' ? 'rental' : 'job'] : term.kind;
}

// --- Dates. Everything is UTC so daylight saving can never add or lose a day.

const DAY = 86400000;

export function parseDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export const toISO = (date) => date.toISOString().slice(0, 10);

export function addDays(iso, days) {
  return toISO(new Date(parseDate(iso).getTime() + days * DAY));
}

export function addMonths(iso, months) {
  const start = parseDate(iso);
  const y = start.getUTCFullYear();
  const m = start.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return toISO(new Date(Date.UTC(y, m, Math.min(start.getUTCDate(), lastDay))));
}

export const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / DAY);

// Whole calendar months, plus the fraction of the month in progress.
export function monthsBetween(startIso, endIso) {
  if (endIso <= startIso) return 0;
  const a = parseDate(startIso);
  const b = parseDate(endIso);
  let whole = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();
  if (addMonths(startIso, whole) > endIso) whole -= 1;
  const from = addMonths(startIso, whole);
  const to = addMonths(startIso, whole + 1);
  return whole + daysBetween(from, endIso) / daysBetween(from, to);
}

// --- Money

const rupees = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

export const formatRs = (n) => `Rs ${rupees.format(Math.round(n))}`;

const trim = (n) => String(Math.round(n * 100) / 100);
const plural = (n, word) => `${trim(n)} ${word}${trim(n) === '1' ? '' : 's'}`;

export function amountOf(term, monthly) {
  if (isNumber(term.amount)) return term.amount;
  if (isNumber(term.monthsOfPay) && isNumber(monthly)) return term.monthsOfPay * monthly;
  return null;
}

// What we still need to know before the total can be trusted.
export function missingFor(terms, { monthly } = {}) {
  const gaps = [];
  const usesMonthly = terms.some(
    (t) =>
      t.kind === 'notice' ||
      t.kind === 'lock_in' ||
      (NEEDS_AMOUNT.has(t.kind) && !isNumber(t.amount) && isNumber(t.monthsOfPay)),
  );
  if (usesMonthly && !isNumber(monthly)) gaps.push({ about: 'monthly' });
  for (const t of terms) {
    if (NEEDS_AMOUNT.has(t.kind) && !isNumber(t.amount) && !isNumber(t.monthsOfPay)) {
      gaps.push({ about: 'amount', termId: t.id, kind: t.kind });
    }
    if (NEEDS_END.has(t.kind) && !isNumber(t.untilMonth)) {
      gaps.push({ about: 'untilMonth', termId: t.id, kind: t.kind });
    }
    if (t.kind === 'notice' && !isNumber(t.days)) {
      gaps.push({ about: 'days', termId: t.id, kind: t.kind });
    }
  }
  return gaps;
}

// Cost of one term. Returns { cost, how }, with cost null if a figure is missing.
export function termCost(term, { month, monthly, noticeServed = 0 }) {
  const from = isNumber(term.fromMonth) ? term.fromMonth : 0;
  const until = isNumber(term.untilMonth) ? term.untilMonth : null;

  if (NEEDS_END.has(term.kind) && until === null) return { cost: null, how: 'End month missing' };
  if (month < from) return { cost: 0, how: `Starts at month ${trim(from)}` };
  if (until !== null && month >= until) return { cost: 0, how: `Ended at month ${trim(until)}` };

  const amount = amountOf(term, monthly);
  const left = until === null ? null : until - month;

  switch (term.kind) {
    case 'bond_reducing':
      if (amount === null) return { cost: null, how: 'Amount missing' };
      return {
        cost: Math.round((amount * left) / until),
        how: `${formatRs(amount)} × ${trim(left)} of ${plural(until, 'month')} left`,
      };
    case 'notice': {
      if (!isNumber(term.days)) return { cost: null, how: 'Notice period missing' };
      const short = Math.max(0, term.days - noticeServed);
      if (short === 0) return { cost: 0, how: `All ${plural(term.days, 'day')} served` };
      if (!isNumber(monthly)) return { cost: null, how: 'Monthly amount missing' };
      return {
        cost: Math.round((short * monthly) / 30),
        how: `${plural(short, 'day')} short × ${formatRs(monthly)} / 30`,
      };
    }
    case 'lock_in':
      if (!isNumber(monthly)) return { cost: null, how: 'Monthly amount missing' };
      return {
        cost: Math.round(monthly * left),
        how: `${formatRs(monthly)} × ${plural(left, 'month')} left`,
      };
    case 'bond_fixed':
    case 'joining_bonus':
      if (amount === null) return { cost: null, how: 'Amount missing' };
      return { cost: Math.round(amount), how: `Full amount until month ${trim(until)}` };
    case 'fixed_deduction':
      if (amount === null) return { cost: null, how: 'Amount missing' };
      return { cost: Math.round(amount), how: 'Charged whenever you leave' };
    default:
      return { cost: null, how: 'Unknown kind of cost' };
  }
}

export function exitCost(terms, { month, monthly, noticeServed = 0 }) {
  const lines = terms.map((term) => ({ term, ...termCost(term, { month, monthly, noticeServed }) }));
  return {
    total: lines.reduce((sum, l) => sum + (l.cost ?? 0), 0),
    lines,
    complete: lines.every((l) => l.cost !== null),
  };
}

// Runs one month past the last change, so the slider covers all of it.
export function horizonMonths(...termLists) {
  const ends = termLists.flat().flatMap((t) => [t.untilMonth, t.fromMonth]).filter(isNumber);
  return Math.min(120, Math.max(12, ...ends.map(Math.ceil)) + 1);
}

// One point per day, so steps in the cost land on the right day.
export function costSeries(terms, { startDate, months, monthly, noticeServed }) {
  const days = daysBetween(startDate, addMonths(startDate, months));
  return Array.from({ length: days + 1 }, (_, day) => {
    const month = monthsBetween(startDate, addDays(startDate, day));
    return { day, month, total: exitCost(terms, { month, monthly, noticeServed }).total };
  });
}

// changes: { [termId]: { amount?, days?, untilMonth?, monthsOfPay? } }
export function applyChanges(terms, changes) {
  return terms.map((t) => (changes[t.id] ? { ...t, ...changes[t.id] } : t));
}
