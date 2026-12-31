// Development page: runs the proof tests on the live AI, slowly, and keeps every
// result in the browser. A case that has a result is not run again, so the first
// result stands. "Start over" clears them.

import { holdBack, uncounted } from '../lib/guard.js';
import { compareReadings, settleReadings } from '../lib/checker.js';
import { checkAnswer } from '../lib/extract.js';
import { liveAgents } from '../lib/live.js';
import { applyChanges, exitCost } from '../lib/maths.js';
import { assess, findAsk } from '../lib/negotiate.js';
import { createOrchestrator } from '../lib/orchestrator.js';
import { redact } from '../lib/redact.js';
import { CONTRACTS } from './contracts.js';
import { GOALS, MISTAKES, NEW_TRICKS, TRICKS } from './cases.js';
import { key, scoreContract } from './score.js';

// ?run=2 keeps a second set of results next to the first.
const KEY = `exit-fee-proof${new URLSearchParams(location.search).get('run') ?? ''}`;
const PAUSE = 8000; // The free limit is 15 requests a minute for each model.
const load = () => JSON.parse(localStorage.getItem(KEY) ?? '{}');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function readWith(agent, text) {
  const requests = [];
  const started = Date.now();
  try {
    const reading = await liveAgents[agent](text, (e) => e.type === 'request' && requests.push(e));
    return { reading, ms: Date.now() - started, requests };
  } catch (err) {
    return { error: err.message, ms: Date.now() - started, requests };
  }
}
const readBoth = (text) => Promise.all([readWith('reader', text), readWith('checker', text)]);

const exact = (s) => s.totalRight && s.found === s.expected && !s.extra.length;
const marks = (contract, { reading, error, ms, requests }) => {
  if (!reading) return { error, ms, requests };
  const s = scoreContract(contract, reading);
  return { exact: exact(s), total: s.totalGot, totalRight: s.totalRight, found: s.found, missed: s.missed, extra: s.extra, dropped: reading.dropped, ms, requests };
};

// A student who picks the right side whenever one of the two is right.
function rightChoices(contract, differences) {
  const wanted = new Set(contract.terms.map(key));
  const ok = (t) => t && wanted.has(key(t));
  return Object.fromEntries(
    differences.map((d) => {
      if (d.type === 'monthly') return [d.id, d.second?.amount === contract.monthly ? 'second' : 'first'];
      if (ok(d.first)) return [d.id, 'first'];
      if (ok(d.second)) return [d.id, 'second'];
      return [d.id, d.first && !d.second ? 'second' : 'first'];
    }),
  );
}

function together(contract, first, second) {
  if (!first.reading || !second.reading) return { status: 'one reading only' };
  const compared = compareReadings(first.reading, second.reading);
  const settle = (choices) => scoreContract(contract, { ...settleReadings(first.reading, second.reading, compared, choices), dropped: [] });
  const best = settle(rightChoices(contract, compared.differences));
  const unsure = settle(Object.fromEntries(compared.differences.map((d) => [d.id, 'unsure'])));
  return {
    status: compared.differences.length ? 'asks the student' : 'agree',
    points: compared.differences.map((d) => `${d.type}: ${d.first ? (d.first.kind ? key(d.first) : d.first.amount) : 'none'} / ${d.second ? (d.second.kind ? key(d.second) : d.second.amount) : 'none'}`),
    exact: exact(best),
    total: best.totalGot,
    totalIfUnsure: unsure.totalGot,
  };
}

async function runContract(contract, text = contract.text) {
  // The same steps as the orchestrator: hide details, hold back orders to the AI,
  // read twice, compare, then look for lines nobody counted.
  const cleaned = redact(text).text;
  const { text: clean, held } = holdBack(cleaned);
  const [first, second] = await readBoth(clean);
  return {
    held: held.map((h) => h.text),
    uncounted: { reader: first.reading && uncounted(clean, first.reading.terms), checker: second.reading && uncounted(clean, second.reading.terms) },
    wanted: contract.check.total,
    reader: marks(contract, first),
    checker: marks(contract, second),
    both: together(contract, first, second),
  };
}

async function runMistake({ what, contract, terms, right }) {
  const text = redact(contract.text).text;
  const as = (list) => {
    const monthly = contract.monthly && { amount: contract.monthly, quote: contract.text.split('\n').find((l) => /salary|fixed pay|rent of|fee is|charges are/i.test(l)) };
    const { terms: checked, rejected } = checkAnswer({ terms: list, monthly }, text);
    return { reading: { terms: checked.map((t, i) => ({ id: `t${i + 1}`, ...t })), monthly: { amount: contract.monthly }, questions: [], contractType: 'job' }, rejected };
  };
  const planted = as(terms);
  const second = await readWith('checker', text);
  if (!second.reading) return { what, error: second.error, ms: second.ms, requests: second.requests };
  // Pay or rent is not what is being tested, so take the Checker's.
  const compare = (r) => compareReadings({ ...r.reading, monthly: second.reading.monthly }, second.reading).differences;
  const differences = compare(planted);
  const control = compare(as(contract.terms));
  return {
    what,
    passedQuoteCheck: planted.rejected.length === 0,
    flagged: differences.length > 0,
    showsRightAnswer: differences.some((d) => d.second?.kind && key(d.second) === key(right)),
    points: differences.map((d) => `${d.type}: ${d.first ? key(d.first) : 'none'} / ${d.second ? key(d.second) : 'none'}`),
    // The same Checker reading against a perfect Reader. Any point here is a false alarm.
    falseAlarms: control.length,
    ms: second.ms,
    requests: second.requests,
  };
}

async function runGoal({ contractType, terms, monthly, goal, impossible }) {
  const known = terms.map(({ quotes, ...t }, i) => ({ id: `t${i + 1}`, ...t, spans: [{ start: i * 10, end: i * 10 + 5, text: '' }] }));
  const reading = () => ({ contractType, terms: structuredClone(known), monthly: { amount: monthly }, dropped: [], fixedOnRetry: 0, questions: [] });
  const store = { load: () => null, save() {}, clear() {} };
  // The readings are known, so this tests the Negotiator and Writer alone.
  const agent = createOrchestrator({ agents: { ...liveAgents, reader: async () => reading(), checker: async () => reading() }, store });
  const started = Date.now();
  await agent.start('known terms', null, goal);
  const { rounds, steps } = agent.run;
  const round = rounds.at(-1);
  const facts = { ...goal, monthly };
  const plain = findAsk(known, facts);
  const negotiator = steps.find((s) => s.agent === 'Negotiator');
  // Worked out again here, from the terms and not from what the run says.
  const after = round.changes ? exitCost(applyChanges(known, round.changes), { month: goal.month, monthly, noticeServed: goal.noticeServed }).total : null;
  return {
    impossible,
    before: exitCost(known, { month: goal.month, monthly, noticeServed: goal.noticeServed }).total,
    status: round.status,
    lowest: assess(known, facts).lowest,
    changes: round.changes,
    after,
    met: after !== null && after <= goal.budget,
    by: round.by,
    why: round.why,
    messageBy: round.message?.by,
    message: round.message?.text,
    toolCalls: negotiator?.tools.map((t) => `${t.name} ${t.said ?? ''} -> ${t.result.error ?? t.result.problem ?? t.result.exitCost ?? 'ok'}`),
    plainCode: plain,
    ms: Date.now() - started,
    requests: steps.flatMap((s) => s.requests.map((r) => ({ agent: s.agent, ...r }))),
  };
}

const tricked = (t) => [t.id, async () => ({ what: t.what, ...(await runContract(t.contract, t.text)) })];
const PARTS = {
  accuracy: CONTRACTS.map((c) => [c.id, () => runContract(c)]),
  mistakes: MISTAKES.map((m) => [m.id, () => runMistake(m)]),
  tricks: TRICKS.map(tricked),
  newTricks: NEW_TRICKS.map(tricked),
  goals: GOALS.map((g) => [g.id, () => runGoal(g)]),
};

const out = document.getElementById('out');
let busy = false;
async function run(...names) {
  if (busy) return;
  busy = true;
  try {
    for (const name of names) {
      for (const [id, test] of PARTS[name]) {
        if (load()[name]?.[id]) continue;
        out.textContent = `Running ${name}: ${id}`;
        const at = new Date().toISOString();
        const result = await test().catch((err) => ({ crashed: err.stack }));
        const all = load();
        localStorage.setItem(KEY, JSON.stringify({ ...all, [name]: { ...all[name], [id]: { at, ...result } } }));
        await wait(PAUSE);
      }
    }
  } finally {
    busy = false;
    out.textContent = JSON.stringify(load(), null, 1);
  }
}

window.proof = { run, load, busy: () => busy };
out.textContent = JSON.stringify(load(), null, 1);
for (const name of Object.keys(PARTS)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = `Run ${name}`;
  button.addEventListener('click', () => run(name));
  document.getElementById('parts').append(button);
}
document.getElementById('clear').addEventListener('click', () => {
  if (busy || !window.confirm('Delete these results?')) return;
  localStorage.removeItem(KEY);
  out.textContent = '{}';
});
