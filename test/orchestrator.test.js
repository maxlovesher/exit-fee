// The whole run, with fake AI answers. Both samples go through the real quote
// checks, comparison and questions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { extractTerms } from '../src/lib/extract.js';
import { exitCost } from '../src/lib/maths.js';
import { createOrchestrator, summariseSteps } from '../src/lib/orchestrator.js';
import { redact } from '../src/lib/redact.js';
import { SAMPLES } from '../src/lib/samples.js';

const [job, rental] = SAMPLES;
const textOf = (sample) => redact(sample.text).text;
const says = (raw) => (text, onEvent) => {
  onEvent({ type: 'request', model: 'fake', ok: true, ms: 5 });
  return extractTerms(text, async () => structuredClone(raw), { retry: false });
};
const fails = (message) => async (_, onEvent) => {
  onEvent({ type: 'request', model: 'fake', ok: false, ms: 5, problem: message });
  throw new Error(message);
};
const saved = (sample) => ({ id: sample.id, read: (text) => extractTerms(text, async () => sample.saved) });

function setUp(agents) {
  let kept = null;
  const store = {
    load: () => JSON.parse(kept),
    save: (run) => (kept = JSON.stringify(run)),
    clear: () => (kept = null),
  };
  const make = () => createOrchestrator({ agents, store });
  return { agent: make(), make, kept: () => kept, keep: (run) => store.save(run) };
}
const steps = (agent) => agent.run.steps.map((s) => `${s.agent}: ${s.status}`);

for (const [sample, served, total] of [[job, 30, 280000], [rental, 0, 106000]]) {
  test(`${sample.id} sample: two readings agree, then a question, then the cost`, async () => {
    const { agent } = setUp({ reader: says(sample.saved), checker: says(sample.saved) });
    await agent.start(textOf(sample));
    assert.equal(agent.run.phase, 'questions');
    assert.deepEqual(agent.run.questions.map((q) => q.about), ['noticeServed']);
    agent.answer({ terms: {}, noticeServed: served });
    const { phase, result } = agent.run;
    assert.equal(phase, 'results');
    assert.equal(result.check.status, 'agreed');
    assert.equal(result.source, 'live');
    const cost = exitCost(result.terms, { month: sample.startAt, monthly: result.monthly.amount, noticeServed: served });
    assert.equal(cost.total, total);
    assert.equal(summariseSteps(agent.run.steps).requests, 2);
    assert.ok(agent.run.steps.every((s) => s.status === 'ok' && s.ms !== null));
  });
}

test('the Checker catches a missed clause and a wrong kind, and the person decides', async () => {
  const [bond, notice] = job.saved.terms;
  const wrong = { ...job.saved, terms: [{ ...bond, kind: 'bond_fixed' }, notice] };
  const { agent } = setUp({ reader: says(wrong), checker: says(job.saved) });
  await agent.start(textOf(job));
  assert.equal(agent.run.phase, 'disagree');
  assert.deepEqual(agent.run.compared.differences.map((d) => d.type), ['kind', 'only_second']);
  assert.throws(() => agent.decide({ d1: 'second' }), /each point/);
  assert.equal(agent.run.phase, 'disagree');
  agent.decide({ d1: 'second', d2: 'second' });
  assert.equal(agent.run.result.check.status, 'differed');
  assert.deepEqual(agent.run.result.terms.map((t) => t.kind).sort(), ['bond_reducing', 'joining_bonus', 'notice']);
});

test('without the Checker it goes on, and says the second check did not run', async () => {
  const { agent } = setUp({ reader: says(job.saved), checker: fails('free limit') });
  await agent.start(textOf(job));
  assert.equal(agent.run.phase, 'questions');
  assert.deepEqual(agent.run.result.check, { status: 'unavailable', reason: 'free limit' });
  assert.deepEqual(steps(agent).slice(0, 3), ['Reader: ok', 'Checker: failed', 'Code: skipped']);
});

test('without the Reader it uses the Checker alone, and says so', async () => {
  const { agent } = setUp({ reader: fails('busy'), checker: says(job.saved) });
  await agent.start(textOf(job));
  assert.equal(agent.run.result.check.status, 'single');
  assert.equal(agent.run.result.terms.length, 3);
});

test('with every model down, a sample uses saved terms and a real contract stops', async () => {
  const { agent } = setUp({ reader: fails('busy'), checker: fails('busy') });
  await agent.start(textOf(job), saved(job));
  assert.equal(agent.run.result.source, 'saved');
  assert.equal(agent.run.result.check.status, 'unavailable');
  await agent.start(textOf(job));
  assert.equal(agent.run.phase, 'review');
  assert.equal(agent.run.error, 'busy');
  assert.equal(agent.run.steps.at(-1).status, 'failed');
});

test('closing the tab and coming back picks up at the same step', async () => {
  const { agent, make, kept } = setUp({ reader: says(job.saved), checker: says(job.saved) });
  await agent.start(textOf(job));
  const back = make();
  assert.equal(back.resume(), true);
  assert.equal(back.run.phase, 'questions');
  back.answer({ terms: {}, noticeServed: 30 });
  assert.equal(back.run.phase, 'results');
  assert.doesNotMatch(kept(), /Aarav|Mehta|98765|example\.com|ABCDE1234F/);
  back.remove();
  assert.equal(kept(), null);
  assert.equal(make().resume(), false);
});

test('a reading cut off by closing the tab is not repeated without asking', async () => {
  let asked = 0;
  const never = () => {
    asked += 1;
    return new Promise(() => {});
  };
  const { agent, make } = setUp({ reader: never, checker: never });
  agent.start(textOf(job));
  const back = make();
  back.resume();
  assert.equal(back.run.phase, 'review');
  assert.match(back.run.error, /closed/);
  assert.deepEqual(steps(back), ['Reader: stopped', 'Checker: stopped']);
  assert.equal(asked, 2);
});

test('a slow answer to a deleted or replaced run is ignored', async () => {
  let release;
  const slow = (text, onEvent) => new Promise((done) => (release = done)).then(() => says(job.saved)(text, onEvent));
  const { agent, kept } = setUp({ reader: slow, checker: fails('busy') });
  const old = agent.start(textOf(job));
  agent.remove();
  release();
  await old;
  assert.equal(agent.run.phase, 'idle');
  assert.equal(kept(), null);
});

test('a saved run from another version, or a broken one, is ignored', () => {
  const { make, keep } = setUp({});
  assert.equal(make().resume(), false);
  keep({ version: 0, phase: 'results', steps: [] });
  assert.equal(make().resume(), false);
});

test('the Writer’s tool calls are in the trace, and its failures too', async () => {
  const writer = async (_, onEvent) => {
    onEvent({ type: 'tool', name: 'compare', input: { month: 12 }, result: { saving: 'Rs 1,00,000' } });
    return 'Hello';
  };
  const { agent } = setUp({ reader: says(job.saved), checker: says(job.saved), writer });
  await agent.start(textOf(job));
  agent.answer({ terms: {}, noticeServed: 0 });
  assert.equal(await agent.write({}), 'Hello');
  assert.equal(agent.run.steps.at(-1).tools[0].name, 'compare');

  const broken = setUp({ reader: says(job.saved), checker: says(job.saved), writer: fails('busy') }).agent;
  await broken.start(textOf(job));
  await assert.rejects(broken.write({}));
  assert.match(broken.run.steps.at(-1).detail, /template/);
});

// --- Working towards a goal

const goal = { month: 12, budget: 100000, noticeServed: 30 };
const readers = { reader: says(job.saved), checker: says(job.saved) };
const clause = (run, kind) => run.result.terms.find((t) => t.kind === kind).id;
const picks = (kind, field, value) => async ({ terms }) => ({
  asks: [{ clause: terms.find((t) => t.kind === kind).id, field, value }],
  why: 'It is one change.',
});

test('goal in, message out: the Negotiator picks, code confirms, the Writer writes', async () => {
  let given;
  const negotiator = (deal) => {
    given = JSON.stringify(deal);
    return picks('bond_reducing', 'untilMonth', 12)(deal);
  };
  let asked;
  const writer = async (facts) => {
    asked = facts;
    return 'Please';
  };
  const { agent } = setUp({ ...readers, negotiator, writer });
  await agent.start(textOf(job), null, goal);
  const [round] = agent.run.rounds;
  assert.equal(agent.run.phase, 'results');
  assert.deepEqual(agent.run.questions, []);
  assert.deepEqual([round.status, round.cost, round.after, round.by], ['asked', 180000, 80000, 'ai']);
  assert.deepEqual(round.changes, { [clause(agent.run, 'bond_reducing')]: { untilMonth: 12 } });
  assert.deepEqual(round.message, { text: 'Please', by: 'ai' });
  assert.equal(asked.month, 12);
  assert.deepEqual(asked.changes.map((c) => c.to), ['12 months']);
  assert.ok(agent.run.steps.every((s) => s.status === 'ok'));
  assert.ok(given.includes('bond_reducing'));
});

test('an answer from the Negotiator that misses the budget is not believed', async () => {
  const { agent } = setUp({ ...readers, negotiator: picks('bond_reducing', 'untilMonth', 18), writer: async () => 'Please' });
  await agent.start(textOf(job), null, goal);
  const [round] = agent.run.rounds;
  assert.equal(round.by, 'code');
  assert.equal(round.after, 80000);
  assert.match(agent.run.steps.find((s) => s.agent === 'Negotiator').detail, /does not fit/);
});

test('with the AI down, code finds the change and a template asks for it', async () => {
  const { agent } = setUp({ ...readers, negotiator: fails('busy'), writer: fails('busy') });
  await agent.start(textOf(job), null, goal);
  const [round] = agent.run.rounds;
  assert.deepEqual([round.status, round.by, round.after, round.message.by], ['asked', 'code', 80000, 'template']);
  assert.match(round.message.text, /12 months instead of 24 months/);
  assert.match(round.message.text, /Rs 80,000/);
  assert.ok(agent.run.steps.some((s) => s.title === 'Searched for a change without AI'));
});

test('no AI is asked when the goal is already met or out of reach, and the goal can be changed', async () => {
  let asked = 0;
  const negotiator = () => {
    asked += 1;
    throw new Error('busy');
  };
  const { agent } = setUp({ ...readers, negotiator, writer: fails('busy') });
  await agent.start(textOf(job), null, { ...goal, budget: 200000 });
  assert.equal(agent.run.rounds[0].status, 'fits');
  await agent.setGoal({ month: 3, budget: 0, noticeServed: 0 });
  assert.equal(agent.run.rounds[0].status, 'impossible');
  assert.equal(asked, 0);
  await agent.setGoal(goal);
  assert.equal(agent.run.rounds.length, 1);
  assert.equal(agent.run.rounds[0].status, 'asked');
  assert.equal(asked, 1);
});

test('notice left out of the goal is asked for, and then used', async () => {
  const { agent } = setUp({ ...readers, negotiator: fails('busy'), writer: fails('busy') });
  await agent.start(textOf(job), null, { ...goal, noticeServed: null });
  assert.equal(agent.run.phase, 'questions');
  await agent.answer({ terms: {}, noticeServed: 30 });
  assert.equal(agent.run.rounds[0].cost, 180000);
});

test('closing the tab while negotiating still ends with an answer, without more AI requests', async () => {
  for (const stuckOn of ['negotiator', 'writer']) {
    const never = () => new Promise(() => {});
    const agents = { ...readers, negotiator: picks('notice', 'days', 30), writer: never, [stuckOn]: never };
    const { agent, make } = setUp(agents);
    agent.start(textOf(job), null, goal);
    while (agent.run.steps.at(-1).agent.toLowerCase() !== stuckOn) await new Promise(setImmediate);
    const back = make();
    back.resume();
    const [round] = back.run.rounds;
    assert.equal(back.run.phase, 'results');
    assert.equal(round.message.by, 'template');
    // A change the AI had already settled on is kept.
    assert.deepEqual([round.by, round.after], stuckOn === 'writer' ? ['ai', 100000] : ['code', 80000]);
  }
});
