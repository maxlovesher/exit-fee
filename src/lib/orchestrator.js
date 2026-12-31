// Runs the agents in order, records every step, and decides what happens next.
// It is ordinary code, not an AI, so a contract cannot talk it out of the rules.
//
// The whole run is one plain object, so it can be saved and picked up again. It
// only ever holds text with personal details already hidden.
//
// phase: idle -> reading -> disagree -> questions -> negotiating -> results
//                                                       results -> replying -> negotiating -> results
//                       \-> review (nothing could read it, or the tab was closed)
//
// goal:   { month, budget, noticeServed } or null, when only the cost is wanted
// rounds: [{ n, status, cost, changes, after, by, why, tried, message }]
//   status: running | asked | fits | impossible | incomplete | limit
//   After a reply, also reading | unread, and { reply, before, heard, stance, other, problem }.
// offer:  the deal as it stands, as changes to the contract
// asked:  everything asked for that they have replied to

import { AGENTS, LIMITS } from './agents.js';
import { holdBack, uncounted } from './guard.js';
import { compareReadings, settleReadings } from './checker.js';
import { questionsFor } from './extract.js';
import { applyChanges, formatRs, isNumber, labelFor } from './maths.js';
import { messageFor } from './message.js';
import { assess, describeGoal, findAsk, judge, limitsFor, mergeChanges, toAsks, toChanges } from './negotiate.js';
import { describeOffer } from './reply.js';

export const VERSION = 3;
const IDLE = { version: VERSION, phase: 'idle', steps: [] };
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// agents: { reader(text, onEvent), checker(text, onEvent), negotiator(deal, onEvent), writer(facts, onEvent) }
//   Readers return what extractTerms returns. The Negotiator returns { asks, why, tried }.
//   replyReader(deal, onEvent) returns what readReply returns. Events are { type: 'request' | 'tool', ... }.
// store: { load(), save(run), clear() }
export function createOrchestrator({ agents, store, onChange = () => {}, now = Date.now }) {
  let run = IDLE;

  function set(patch) {
    run = { ...run, ...patch };
    if (run.phase !== 'idle') store.save(run);
    onChange(run);
  }

  // --- The trace

  // Steps from a run that was deleted or replaced are ignored.
  function begin(agent, title) {
    const runId = run.id;
    const id = run.steps.length + 1;
    const started = now();
    const patch = (change) => {
      if (run.id !== runId) return;
      set({ steps: run.steps.map((s) => (s.id === id ? { ...s, ...change(s) } : s)) });
    };
    set({
      steps: [
        ...run.steps,
        { id, agent, title, status: 'running', at: new Date(started).toISOString(), ms: null, detail: '', requests: [], tools: [] },
      ],
    });
    return {
      event: ({ type, ...event }) =>
        patch((s) => (type === 'tool' ? { tools: [...s.tools, event] } : { requests: [...s.requests, event] })),
      end: (status, detail) => patch(() => ({ status, detail, ms: now() - started })),
    };
  }

  const note = (agent, title, detail, status = 'ok') => begin(agent, title).end(status, detail);

  async function read(agent, title, text) {
    const step = begin(AGENTS[agent].name, title);
    try {
      const reading = await agents[agent](text, step.event);
      const dropped = reading.dropped.length;
      step.end(
        'ok',
        `Found ${count(reading.terms.length, 'cost')}.` +
          (reading.fixedOnRetry ? ` Fixed ${count(reading.fixedOnRetry, 'cost')} that first failed the check against the contract.` : '') +
          (dropped ? ` Left out ${count(dropped, 'cost')} that did not match the contract.` : ''),
      );
      return { reading };
    } catch (err) {
      step.end('failed', err.message);
      return { error: err.message };
    }
  }

  // Lines written to an AI are for the person to see, not for the agents.
  function keepOrdersOut(text, where) {
    const { text: clean, held } = holdBack(text);
    if (held.length) {
      note('Code', 'Kept instructions away from the AI', `The ${where} has text written to an AI, so our agents were not shown it: ${held.map((h) => `“${h.text}”`).join(' ')}`);
    }
    return clean;
  }

  // --- The steps

  async function start(text, sample = null, goal = null) {
    const id = `${now()}-${Math.random().toString(36).slice(2, 8)}`;
    run = IDLE;
    set({ id, phase: 'reading', text, sampleId: sample?.id ?? null, error: '', goal, rounds: [], offer: {}, asked: [] });
    if (goal) note('You', 'Set the goal', describeGoal(goal));
    const clean = keepOrdersOut(text, 'contract');

    // Neither one is given the other's answer.
    const [first, second] = await Promise.all([
      read('reader', 'Read the contract', clean),
      read('checker', 'Read it again, without seeing the first answer', clean),
    ]);
    if (run.id !== id) return;

    let reading = first.reading;
    let source = 'live';
    if (!reading && sample) {
      reading = await sample.read(text);
      if (run.id !== id) return;
      source = 'saved';
      note('Code', 'Used the saved terms for this sample', 'The Reader failed, so these terms were written by hand, not read live.');
    }

    if (!reading && !second.reading) {
      note('Code', 'Stopped', 'Neither AI could read the contract, so there is nothing to work out.', 'failed');
      set({ phase: 'review', error: first.error });
      return;
    }

    if (reading && second.reading) {
      const compared = compareReadings(reading, second.reading);
      const { agreed, differences } = compared;
      note(
        'Code',
        'Compared the two readings',
        differences.length
          ? `They agree on ${count(agreed.length, 'cost')} and differ on ${count(differences.length, 'point')}. Asking you.`
          : agreed.length
            ? `They agree on ${agreed.length === 1 ? 'the only cost' : `all ${agreed.length} costs`}.`
            : 'Neither found a cost for leaving.',
      );
      set({ source, readings: { first: reading, second: second.reading }, compared });
      if (differences.length) set({ phase: 'disagree' });
      else await settle({});
      return;
    }

    // Only one reading. Say so, and never pretend the second check ran.
    const check = reading
      ? { status: 'unavailable', reason: second.error }
      : { status: 'single', reason: first.error };
    note(
      'Code',
      'Went on with one reading',
      reading ? 'Second check not available.' : 'The Reader failed, so this uses the Checker’s reading alone.',
      'skipped',
    );
    set({ source });
    await finish(reading ?? second.reading, check);
  }

  function settle(choices) {
    const { readings, compared } = run;
    const result = settleReadings(readings.first, readings.second, compared, choices);
    return finish(result, {
      status: compared.differences.length ? 'differed' : 'agreed',
      agreed: compared.agreed.length,
      differences: compared.differences.length,
      unsure: Object.values(choices).filter((c) => c === 'unsure').length,
    });
  }

  // choices: { [difference id]: 'first' | 'second' | 'unsure' }
  function decide(choices) {
    if (run.phase !== 'disagree') return undefined;
    const answers = run.compared.differences.map((d) => choices[d.id]);
    if (!answers.every((c) => ['first', 'second', 'unsure'].includes(c))) {
      throw new Error('Choose an answer for each point first.');
    }
    const tally = (c) => answers.filter((x) => x === c).length;
    note(
      'You',
      'Decided where they differ',
      `First reading: ${tally('first')}. Second reading: ${tally('second')}. Not sure: ${tally('unsure')}.` +
        (tally('unsure') ? ' Where you were not sure, the higher cost is counted.' : ''),
    );
    set({ choices });
    return settle(choices);
  }

  function finish(result, check) {
    const questions = questionsFor(result, (t) => labelFor(t, result.contractType)).filter(
      // The goal may already say this.
      (q) => q.about !== 'noticeServed' || !isNumber(run.goal?.noticeServed),
    );
    if (questions.length) note('Code', 'Looked for missing figures', `Asking you ${count(questions.length, 'question')}.`);
    const { text: clean, held } = holdBack(run.text);
    const missed = uncounted(clean, result.terms);
    if (missed.length) note('Code', 'Found lines nobody counted', `${count(missed.length, 'line')} about paying to leave. Showing you.`);
    set({ result: { ...result, source: run.source, check, held: held.map((h) => h.text), uncounted: missed }, questions, answers: {} });
    if (!questions.length) return done();
    set({ phase: 'questions' });
    return undefined;
  }

  function answer(answers) {
    if (run.phase !== 'questions') return undefined;
    const given = Object.keys(answers).filter((k) => k !== 'terms').length + Object.keys(answers.terms ?? {}).length;
    note('You', 'Answered the questions', given ? `Gave ${count(given, 'figure')}.` : 'Skipped them.');
    set({ answers });
    return done();
  }

  function done() {
    const n = run.result.terms.length;
    note('Code', 'Worked out the exit cost', n ? `From ${count(n, 'confirmed cost')}.` : 'There are no costs for leaving.');
    if (n && run.goal) return negotiate();
    set({ phase: 'results' });
    return undefined;
  }

  // --- Working towards the goal

  // A new or changed goal, once the contract has been read.
  function setGoal(goal) {
    if (run.phase !== 'results' || !run.result.terms.length) return undefined;
    note('You', 'Set the goal', describeGoal(goal));
    set({ goal, rounds: [] });
    return negotiate();
  }

  // Back to the questions, when a skipped one stops us checking the budget.
  function reopen() {
    if (run.phase === 'results' && run.questions.length) set({ phase: 'questions', rounds: [] });
  }

  const setRound = (patch) => set({ rounds: run.rounds.map((r, i) => (i === run.rounds.length - 1 ? { ...r, ...patch } : r)) });

  // The deal on the table now, and what may still be asked for. Clauses they have
  // answered on are left alone, unless nothing else can reach the goal.
  function position() {
    const { terms: contract, contractType, monthly, noticeServed } = dealOf(run);
    const { month, budget } = run.goal;
    const terms = applyChanges(contract, run.offer);
    let facts = { month, monthly, noticeServed, budget, ...limitsFor(contract, terms, run.asked) };
    let state = assess(terms, facts);
    if (state.status === 'impossible' && facts.closed.length) {
      facts = { ...facts, closed: [] };
      state = assess(terms, facts);
    }
    return { terms, contractType, facts, state, isReply: Object.keys(run.offer).length > 0 || run.asked.length > 0 };
  }

  // --- Their reply

  // `text` already has personal details hidden.
  async function reply(text) {
    const last = run.rounds?.at(-1);
    if (run.phase !== 'results' || last?.status !== 'asked') return;
    const { id } = run;
    const { terms: contract, contractType } = dealOf(run);
    const terms = applyChanges(contract, run.offer);
    const asks = toAsks(last.changes);
    note('You', 'Pasted their reply', `${text.length} characters, with personal details hidden.`);
    set({
      phase: 'replying',
      asked: [...run.asked, ...asks],
      rounds: [...run.rounds, { n: last.n + 1, status: 'reading', reply: text, before: run.offer, heard: [], other: [] }],
    });

    const step = begin(AGENTS.reader.name, 'Read their reply');
    let got;
    try {
      got = await agents.replyReader({ reply: keepOrdersOut(text, 'reply'), terms, contractType, asks }, step.event);
      const offered = describeOffer(got.offer, terms, contractType);
      step.end(
        got.understood ? 'ok' : 'failed',
        got.understood ? { accepted: 'They agreed. ', refused: 'They said no. ', counter: '' }[got.stance] + (offered && `Their offer: ${offered}.`) : got.reason,
      );
    } catch (err) {
      step.end('failed', err.message);
      got = { understood: false, offer: [], other: [], reason: err.message };
    }
    if (run.id !== id) return;
    if (!got.understood) {
      note('Code', 'Asked you what they offered', 'Going on with a wrong figure would be worse than asking.');
      setRound({ status: 'unread', heard: got.offer, other: got.other, problem: got.reason });
      set({ phase: 'results' });
      return;
    }
    await takeOffer(got.offer, { stance: got.stance, other: got.other, by: 'ai' });
  }

  // values: [{ clause, field, value }], typed in when the AI could not read the
  // reply or read it wrong.
  function correctOffer(values) {
    const round = run.rounds?.at(-1);
    if (run.phase !== 'results' || !round?.reply) return undefined;
    const { terms: contract, contractType } = dealOf(run);
    const terms = applyChanges(contract, round.before);
    const heard = values
      .filter((v) => terms.find((t) => t.id === v.clause)[v.field] !== v.value)
      .map((v) => ({ ...v, quote: round.heard.find((h) => h.clause === v.clause && h.field === v.field && h.value === v.value)?.quote ?? '' }));
    note('You', 'Filled in their offer', heard.length ? `${describeOffer(heard, terms, contractType)}.` : 'They are changing nothing.');
    return takeOffer(heard, { stance: null, other: round.other, by: 'you' });
  }

  // Their offer becomes the deal on the table. What they did not mention stays.
  function takeOffer(heard, { stance, other, by }) {
    const { n, reply: text, before } = run.rounds.at(-1);
    const offer = mergeChanges(before, toChanges(heard));
    set({ offer, rounds: [...run.rounds.slice(0, -1), { n, status: 'reading', reply: text, before, heard, stance, other, readBy: by }] });
    return negotiate();
  }

  async function negotiate() {
    const { id } = run;
    const { terms, contractType, facts, state, isReply } = position();
    const { budget } = facts;
    const { cost, ...rest } = state;
    const past = run.rounds.at(-1)?.status === 'reading' ? run.rounds.slice(0, -1) : run.rounds;
    const status =
      state.status === 'over' && past.filter((r) => r.status === 'asked').length >= LIMITS.rounds ? 'limit' : state.status;
    const over = `Leaving then costs ${formatRs(cost)}, which is ${formatRs(cost - budget)} over the budget.`;
    note(
      'Code',
      isReply ? 'Checked their offer against the goal' : 'Checked the deal against the goal',
      {
        over,
        fits: `Leaving then costs ${formatRs(cost)}, which fits. Nothing more to ask for.`,
        limit: `${over} That was ${LIMITS.rounds} rounds of asking, so the agent stops here.`,
        impossible: `${over} Even the most we would still ask for leaves ${formatRs(rest.lowest ?? 0)}. Stopped here.`,
        incomplete: 'A figure is missing, so the budget cannot be checked. Stopped here.',
      }[status],
      ['impossible', 'incomplete', 'limit'].includes(status) ? 'stopped' : 'ok',
    );
    const base = past.length < run.rounds.length ? run.rounds.at(-1) : { n: past.length + 1 };
    const round = { ...base, ...rest, status: status === 'over' ? 'running' : status, cost, offer: run.offer };
    set({ rounds: [...past, round], phase: status === 'over' ? 'negotiating' : 'results' });
    if (status !== 'over') return;

    const step = begin(AGENTS.negotiator.name, 'Look for the smallest change that fits');
    let found = null;
    try {
      found = await agents.negotiator({ terms, contractType, facts, isReply }, step.event);
      // The agent can say it is done. Only this check makes it so.
      if (!judge(terms, found.asks, facts).fits) throw new Error('Its answer does not fit the budget.');
      step.end('ok', 'Settled on a change.');
    } catch (err) {
      found = null;
      step.end('failed', err.message);
    }
    if (run.id !== id) return;
    const { ask, template } = settleRound(found);

    let message = { text: template, by: 'template' };
    try {
      message = { text: await write(ask), by: 'ai' };
    } catch {
      // The step already says the template was used.
    }
    if (run.id !== id) return;
    setRound({ message });
    set({ phase: 'results' });
  }

  // Records the change to ask for. With nothing from the AI, code finds one:
  // there always is one, because the goal was checked to be reachable first.
  function settleRound(found) {
    const { terms, contractType, facts, isReply } = position();
    const asks = found?.asks ?? findAsk(terms, facts);
    const { changes, total } = judge(terms, asks, facts);
    if (!found) note('Code', 'Searched for a change without AI', 'Tried round figures for each clause and kept the smallest cut that fits.');
    note('Code', 'Confirmed the goal is met', `With this change it costs ${formatRs(total)}, against a budget of ${formatRs(facts.budget)}.`);
    setRound({ status: 'asked', changes, after: total, by: found ? 'ai' : 'code', why: found?.why ?? '', tried: found?.tried ?? [], message: null });
    const { facts: ask, template } = messageFor(terms, applyChanges(terms, changes), { ...facts, contractType, isReply });
    return { ask, template };
  }

  // The tab was closed partway. Finish in code rather than spend AI requests
  // nobody asked for.
  function finishCutRound() {
    const { terms, contractType, facts, isReply } = position();
    const round = run.rounds.at(-1);
    const { template } =
      round.status === 'running'
        ? settleRound(null)
        : messageFor(terms, applyChanges(terms, round.changes), { ...facts, contractType, isReply });
    setRound({ message: { text: template, by: 'template' } });
    set({ phase: 'results' });
  }

  // Throws if the Writer fails, so the page can fall back to its template.
  async function write(facts) {
    const step = begin(AGENTS.writer.name, 'Write a message to send');
    try {
      const text = await agents.writer(facts, step.event);
      step.end('ok', 'Every figure in it was checked against our own maths.');
      return text;
    } catch (err) {
      step.end('failed', `${err.message} Used a plain template instead.`);
      throw err;
    }
  }

  // Picks up a saved run. A reading cut off halfway is not restarted by itself,
  // because that would use up free AI requests without asking.
  function resume() {
    const saved = store.load();
    if (saved?.version !== VERSION || !Array.isArray(saved.steps) || saved.phase === 'idle') return false;
    const steps = saved.steps.map((s) =>
      s.status === 'running' ? { ...s, status: 'stopped', detail: 'The page was closed before this finished.' } : s,
    );
    const cut = saved.phase === 'reading';
    run = saved;
    set({ steps, ...(cut ? { phase: 'review', error: 'The page was closed while the contract was being read. Try again.' } : {}) });
    if (run.phase === 'replying') {
      setRound({ status: 'unread', problem: 'The page was closed while their reply was being read.' });
      set({ phase: 'results' });
    }
    if (run.phase === 'negotiating') finishCutRound();
    return true;
  }

  function remove() {
    store.clear();
    run = IDLE;
    onChange(run);
  }

  return {
    start, decide, answer, setGoal, reopen, reply, correctOffer, write, resume, remove,
    get run() {
      return run;
    },
  };
}

// The confirmed deal, with the figures the person filled in.
export function dealOf({ result, answers, goal }) {
  return {
    terms: applyChanges(result.terms, answers.terms ?? {}),
    contractType: result.contractType,
    monthly: result.monthly?.amount ?? answers.monthly ?? null,
    noticeServed: goal?.noticeServed ?? answers.noticeServed ?? 0,
  };
}

// Numbers for the top of the trace panel.
export function summariseSteps(steps) {
  const requests = steps.flatMap((s) => s.requests);
  return {
    requests: requests.reduce((n, r) => n + (r.sent ?? 1), 0),
    failed: requests.filter((r) => !r.ok).length,
    tools: steps.reduce((n, s) => n + s.tools.length, 0),
  };
}
