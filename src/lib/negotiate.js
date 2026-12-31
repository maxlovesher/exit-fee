// Working towards the budget. Ordinary code, no AI: what may be asked for, what
// each ask would cost, whether it meets the goal, and a search that finds one
// when the AI cannot.
//
// facts: { month, monthly, noticeServed, budget, floors?, closed? }
//   floors and closed come from limitsFor, once they have replied
// ask:   { clause: term id, field, value }

import { applyChanges, exitCost, formatRs, isNumber } from './maths.js';
import { askLabel, describeChanges, EDITABLE, showValue } from './message.js';
import { numbersIn } from './quotes.js';

// We never ask to cut a figure by more than this. Without a floor every budget
// could be "met" by asking for the clause to disappear.
export const MAX_CUT = 0.75;

// Figures people would really write in a contract.
const ROUND = {
  untilMonth: [60, 48, 36, 30, 24, 18, 12, 9, 6, 3, 2, 1],
  days: [180, 120, 90, 60, 45, 30, 15, 7],
  monthsOfPay: [12, 6, 3, 2, 1, 0.5],
};

function lowestFor(field, now) {
  const floor = now * (1 - MAX_CUT);
  return field === 'monthsOfPay' ? Math.ceil(floor * 2) / 2 : Math.ceil(floor);
}

const lowestOf = (term, field, facts) => facts.floors?.[term.id]?.[field] ?? lowestFor(field, term[field]);

function valuesFor(term, field, facts) {
  const now = term[field];
  const lowest = lowestOf(term, field, facts);
  const step = now >= 20000 ? 1000 : 100;
  const round = field === 'amount' ? [0.75, 0.5].map((k) => Math.round((now * k) / step) * step) : ROUND[field];
  return [...new Set([...round, lowest])].filter((v) => v < now && v >= lowest).sort((a, b) => b - a);
}

const costOf = (terms, facts) => exitCost(terms, facts).total;
const change = (changes, { clause, field, value }) => ({ ...changes, [clause]: { ...changes[clause], [field]: value } });

// Later changes win. Both are { [term id]: { field: value } }.
export const mergeChanges = (a, b) =>
  Object.keys({ ...a, ...b }).reduce((all, id) => ({ ...all, [id]: { ...a?.[id], ...b?.[id] } }), {});

export const toChanges = (asks) => asks.reduce(change, {});
export const toAsks = (changes) =>
  Object.entries(changes).flatMap(([clause, fields]) => Object.entries(fields).map(([field, value]) => ({ clause, field, value })));

// What their replies rule out. The 75% limit is measured from the contract, so
// it cannot grow round by round. A figure they turned down is not asked for
// again, and a clause they have answered on is left alone (see `closed`).
export function limitsFor(contract, offer, asked) {
  const floors = {};
  for (const term of contract) {
    const now = offer.find((t) => t.id === term.id);
    for (const field of EDITABLE[term.kind].filter((f) => isNumber(term[f]))) {
      const gap = { amount: now[field] >= 20000 ? 1000 : 100, monthsOfPay: 0.5 }[field] ?? 1;
      const refused = asked.filter((a) => a.clause === term.id && a.field === field && a.value < now[field]);
      floors[term.id] = { ...floors[term.id], [field]: Math.max(lowestFor(field, term[field]), ...refused.map((a) => a.value + gap)) };
    }
  }
  return { floors, closed: [...new Set(asked.map((a) => a.clause))] };
}

// Every figure worth asking about: one that can go down, and that costs
// something in the month they might leave.
export function optionsFor(terms, facts) {
  return terms.filter((t) => !facts.closed?.includes(t.id)).flatMap((term) =>
    EDITABLE[term.kind]
      .filter((field) => isNumber(term[field]) && lowestOf(term, field, facts) < term[field])
      .map((field) => ({ clause: term.id, field, now: term[field], lowest: lowestOf(term, field, facts) }))
      .filter((o) => costOf(applyChanges(terms, change({}, { ...o, value: o.lowest })), facts) < costOf(terms, facts)),
  );
}

// What a set of asks would cost, or why it is not allowed.
export function judge(terms, asks, facts) {
  if (!Array.isArray(asks)) return { error: 'Give changes as a list.' };
  let changes = {};
  let size = 0;
  for (const ask of asks) {
    const term = terms.find((t) => t.id === ask?.clause);
    if (!term) return { error: `There is no clause ${ask?.clause}.` };
    if (facts.closed?.includes(term.id)) return { error: `They have already answered on clause ${term.id}. Ask about another one.` };
    const now = EDITABLE[term.kind].includes(ask.field) ? term[ask.field] : undefined;
    if (!isNumber(now)) return { error: `Clause ${term.id} has no ${ask.field} to change.` };
    if (!isNumber(ask.value) || ask.value >= now) return { error: `Clause ${term.id}: ${ask.field} must be below ${now}.` };
    const lowest = lowestOf(term, ask.field, facts);
    if (ask.value < lowest) return { error: `Clause ${term.id}: ${ask.field} cannot go below ${lowest}. That is too much to ask.` };
    changes = change(changes, ask);
    size += 1 - ask.value / now;
  }
  const { total, complete } = exitCost(applyChanges(terms, changes), facts);
  return { changes, total, size, fits: complete && total <= facts.budget };
}

// Where things stand before anyone asks for anything.
export function assess(terms, facts) {
  const { total, complete } = exitCost(terms, facts);
  if (!complete) return { status: 'incomplete', cost: total };
  if (total <= facts.budget) return { status: 'fits', cost: total };
  const best = judge(terms, optionsFor(terms, facts).map((o) => ({ ...o, value: o.lowest })), facts);
  if (best.fits) return { status: 'over', cost: total };
  return { status: 'impossible', cost: total, lowest: best.total, fitsFrom: firstMonthThatFits(terms, facts) };
}

function firstMonthThatFits(terms, facts) {
  for (let month = Math.ceil(facts.month); month <= 120; month += 1) {
    if (costOf(terms, { ...facts, month }) <= facts.budget) return month;
  }
  return null;
}

// The plain-code answer: change as few figures as possible, then cut them as
// little as possible. Returns a list of asks, or null if nothing fits.
export function findAsk(terms, facts) {
  const options = optionsFor(terms, facts).map((o) => ({ ...o, values: valuesFor(terms.find((t) => t.id === o.clause), o.field, facts) }));
  let best = null;
  const consider = (asks) => {
    const { total, size, fits } = judge(terms, asks, facts);
    if (!fits) return;
    if (!best || size < best.size - 1e-9 || (Math.abs(size - best.size) <= 1e-9 && total < best.total)) best = { asks, size, total };
  };
  const pick = (from, left, asks) => {
    if (!left) {
      consider(asks);
      return;
    }
    for (let i = from; i <= options.length - left; i += 1) {
      const { clause, field, values } = options[i];
      for (const value of values) pick(i + 1, left - 1, [...asks, { clause, field, value }]);
    }
  };
  for (let n = 1; n <= Math.min(3, options.length); n += 1) {
    pick(0, n, []);
    if (best) return best.asks;
  }

  // Four or more changes: start from the lowest of everything and give back
  // whatever is not needed.
  let asks = options.map(({ clause, field, lowest }) => ({ clause, field, value: lowest }));
  if (!asks.length || !judge(terms, asks, facts).fits) return null;
  for (const { clause, field, values } of options) {
    const others = asks.filter((a) => a.clause !== clause || a.field !== field);
    if (judge(terms, others, facts).fits) {
      asks = others;
      continue;
    }
    const value = values.find((v) => judge(terms, [...others, { clause, field, value: v }], facts).fits);
    asks = [...others, { clause, field, value }];
  }
  return asks;
}

// --- The Negotiator's tools. `finish` is only a request: this code decides.

export function negotiatorTools(terms, facts, contractType) {
  let accepted = null;
  // Every set of changes it has seen the cost of.
  const tried = new Map();
  const known = [facts.budget, facts.month, facts.noticeServed, facts.monthly, costOf(terms, facts)];
  terms.forEach((t) => known.push(t.amount, t.monthsOfPay, t.days, t.untilMonth));

  const inWords = (asks) => {
    if (!Array.isArray(asks) || !asks.length) return 'the deal as written';
    const { changes, error } = judge(terms, asks, facts);
    if (error) {
      return asks
        .map((a) => {
          const term = terms.find((t) => t.id === a?.clause);
          const known = term && EDITABLE[term.kind].includes(a.field) && isNumber(a.value);
          return known ? `${askLabel(term, contractType)} to ${showValue(a.field, a.value)}` : 'a change we could not read';
        })
        .join(' and ');
    }
    return describeChanges(terms, applyChanges(terms, changes), contractType)
      .map((c) => `${c.label} from ${c.from} to ${c.to}`)
      .join(' and ');
  };

  const look = (asks = []) => {
    const { error, total, size, fits } = judge(terms, asks, facts);
    if (error) return { error };
    const gap = Math.abs(facts.budget - total);
    if (asks.length) tried.set(inWords(asks), { asks, total, size, fits });
    known.push(total, gap, Math.round(size * 100), ...asks.map((a) => a.value));
    return {
      exitCost: formatRs(total),
      fitsBudget: fits,
      [total <= facts.budget ? 'underBudgetBy' : 'overBudgetBy']: formatRs(gap),
      percentCut: Math.round(size * 100),
    };
  };

  const refuse = (problem) => ({ accepted: false, problem });

  // Why this asks for more than it needs to, or null.
  const tooMuch = (asks, size) => {
    const spare = asks.find((a) => judge(terms, asks.filter((b) => b !== a), facts).fits);
    if (spare) return `It fits without changing ${spare.field} in clause ${spare.clause}. Ask for less.`;
    for (const ask of asks) {
      const term = terms.find((t) => t.id === ask.clause);
      const milder = valuesFor(term, ask.field, facts).find(
        (value) => value > ask.value && judge(terms, asks.map((a) => (a === ask ? { ...a, value } : a)), facts).fits,
      );
      if (milder) return `It still fits with ${ask.field} at ${milder} in clause ${ask.clause}. Ask for less.`;
    }
    const smaller = [...tried].find(([, t]) => t.fits && t.asks.length <= asks.length && t.size < size - 0.01);
    return smaller ? `You tried a smaller ask that also fits: ${smaller[0]}.` : null;
  };

  const tools = {
    calculate: ({ changes }) => look(changes),
    compare: ({ first, second }) => ({ first: look(first), second: look(second) }),
    finish: ({ changes: asks, why }) => {
      const { error, changes, total, size, fits } = judge(terms, asks, facts);
      if (error) return refuse(error);
      if (!asks.length) return refuse('You have not asked for any change.');
      if (!fits) return refuse(`This costs ${formatRs(total)}, which is ${formatRs(total - facts.budget)} over the budget.`);
      const problem = tooMuch(asks, size);
      if (problem) return refuse(problem);
      look(asks);
      const others = [...tried].filter(([said]) => said !== inWords(asks)).map(([said, t]) => ({ said, total: t.total, fits: t.fits }));
      accepted = { asks, changes, why: reason(why, known), tried: others };
      return { accepted: true, exitCost: formatRs(total) };
    },
  };

  return {
    tools,
    describe: (name, input) =>
      name === 'compare' ? `${inWords(input?.first)}, against ${inWords(input?.second)}` : inWords(input?.changes),
    accepted: () => accepted,
  };
}

// The AI's reason is shown to the person, so it may not contain a figure we
// cannot trace. If it does, it is left out and the figures speak for themselves.
function reason(why, known) {
  const text = typeof why === 'string' ? why.replace(/\s+/g, ' ').trim() : '';
  if (text.length > 300) return '';
  const traced = numbersIn(text).every(({ value }) => value <= 3 || known.some((k) => isNumber(k) && Math.abs(k - value) < 1e-6));
  return traced ? text : '';
}

export const describeGoal = ({ month, budget, noticeServed }) =>
  `Leave after ${showValue('untilMonth', month)} and pay no more than ${formatRs(budget)}` +
  (isNumber(noticeServed) ? `, serving ${showValue('days', noticeServed)} of notice.` : '.');
