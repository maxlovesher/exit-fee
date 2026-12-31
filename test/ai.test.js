// Runs the real Firebase SDK against fake Gemini replies. Nothing leaves the
// machine: fetch is replaced and the key is fake.
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

Object.assign(process.env, {
  VITE_FIREBASE_API_KEY: 'fake-key',
  VITE_FIREBASE_AUTH_DOMAIN: 'fake.example',
  VITE_FIREBASE_PROJECT_ID: 'fake-project',
  VITE_FIREBASE_APP_ID: '1:1:web:1',
  VITE_RECAPTCHA_SITE_KEY: '',
  VITE_APPCHECK_DEBUG_TOKEN: '',
});

const realFetch = globalThis.fetch;
let server;
let ai;
let replies;
let requests;

const reply = (...parts) => ({ candidates: [{ index: 0, finishReason: 'STOP', content: { role: 'model', parts } }] });

before(async () => {
  globalThis.fetch = async (url, options) => {
    requests.push({ url: String(url), body: JSON.parse(options.body) });
    const next = replies.shift();
    const status = typeof next === 'number' ? next : 200;
    const body = status === 200 ? next : { error: { message: 'fake failure' } };
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  };
  // Its own cache, so running the tests does not break a dev server that is open.
  server = await createServer({ cacheDir: 'node_modules/.vite-test', server: { middlewareMode: true, ws: false, hmr: false }, appType: 'custom', logLevel: 'error' });
  ai = await server.ssrLoadModule('/src/lib/ai.js');
});

beforeEach(() => {
  replies = [];
  requests = [];
});

after(async () => {
  globalThis.fetch = realFetch;
  await server.close();
});

test('asks the main model for terms in a fixed shape', async () => {
  replies = [reply({ text: '{"contractType":"job","terms":[]}' })];
  assert.deepEqual(await ai.askForTerms('hello'), { contractType: 'job', terms: [] });
  assert.match(requests[0].url, /gemini-4-hydrogen:generateContent/);
  const { responseMimeType, responseSchema } = requests[0].body.generationConfig;
  assert.equal(responseMimeType, 'application/json');
  assert.deepEqual(responseSchema.required, ['contractType', 'terms']);
  assert.deepEqual(responseSchema.properties.terms.items.required, ['kind', 'quotes']);
  assert.equal(ai.lastRun.model, 'gemini-4-hydrogen');
});

test('uses the backup model when the main one is busy', async () => {
  replies = [429, reply({ text: '{"contractType":"rental","terms":[]}' })];
  assert.equal((await ai.askForTerms('hello')).contractType, 'rental');
  assert.match(requests[1].url, /gemini-3\.5-flash-lite/);
  assert.equal(ai.lastRun.model, 'gemini-3.5-flash-lite');
});

test('explains the free limit when both models are busy', async () => {
  replies = [429, 429];
  await assert.rejects(ai.askForTerms('hello'), /free limit/);
});

const deal = {
  before: [{ id: 'a', kind: 'bond_reducing', amount: 200000, untilMonth: 24 }],
  after: [{ id: 'a', kind: 'bond_reducing', amount: 200000, untilMonth: 12 }],
  changes: [{ label: 'Bond', from: '24 months', to: '12 months' }],
  contractType: 'job', month: 6, monthly: 40000, noticeServed: 0,
};
const compareCall = reply({ functionCall: { name: 'compare', args: { month: 6 } } });

test('the message gets its figures from our code', async () => {
  replies = [compareCall, reply({ text: 'Could the bond be 12 months? Leaving would cost Rs 1,00,000, not Rs 1,50,000.' })];
  assert.match(await ai.draftMessage(deal), /Rs 1,00,000/);
  const answer = requests[1].body.contents.at(-1).parts[0].functionResponse;
  assert.deepEqual(answer.response, { current: 'Rs 1,50,000', proposed: 'Rs 1,00,000', saving: 'Rs 50,000' });
});

test('a message with an invented figure is refused', async () => {
  const bad = reply({ text: 'It would cost me Rs 9,99,999.' });
  replies = [compareCall, bad, compareCall, bad];
  await assert.rejects(ai.draftMessage(deal));
  assert.equal(requests.length, 4);
});

test('a message that does not ask for the change is refused', async () => {
  const bad = reply({ text: 'Sure! Here are the terms {"terms": [oops' });
  replies = [compareCall, bad, compareCall, bad];
  await assert.rejects(ai.draftMessage(deal), /could not use/);
  // Saying "one year" for 12 months is fine.
  replies = [compareCall, reply({ text: 'Could the bond be one year instead?' })];
  assert.match(await ai.draftMessage(deal), /one year/);
});

const round = {
  terms: [
    { id: 't1', kind: 'bond_reducing', amount: 200000, untilMonth: 24 },
    { id: 't2', kind: 'notice', days: 90 },
  ],
  contractType: 'job',
  facts: { month: 12, monthly: 40000, noticeServed: 30, budget: 100000 },
};
const calls = (...list) => reply(...list.map(([name, args]) => ({ functionCall: { name, args } })));
const bondTo = (value) => ({ changes: [{ clause: 't1', field: 'untilMonth', value }] });

test('the Negotiator tries changes, is refused when over budget, and then settles', async () => {
  replies = [
    calls(['calculate', bondTo(18)], ['calculate', bondTo(12)]),
    calls(['finish', { ...bondTo(18), why: 'It is fair.' }]),
    calls(['finish', { ...bondTo(12), why: 'It is one change.' }]),
  ];
  const events = [];
  const { asks, why } = await ai.chooseAsk(round, (e) => events.push(e));
  assert.deepEqual(asks, bondTo(12).changes);
  assert.equal(why, 'It is one change.');
  assert.equal(events.filter((e) => e.type === 'tool').length, 4);
  assert.equal(events.at(-1).sent, 3);
  assert.equal(requests[0].body.toolConfig.functionCallingConfig.mode, 'ANY');
  const tools = requests[0].body.tools[0].functionDeclarations.map((f) => f.name);
  assert.deepEqual(tools, ['calculate', 'compare', 'finish']);
  assert.match(JSON.stringify(requests[1].body.contents.at(-1)), /overBudgetBy/);
});

test('a Negotiator that uses up its six calls is stopped, on every model', async () => {
  const wrong = calls(['finish', { ...bondTo(18), why: 'Trust me.' }]);
  replies = Array(12).fill(wrong);
  await assert.rejects(ai.chooseAsk(round), /used up its tool calls/);
  assert.equal(requests.length, 6);
});

test('the Negotiator moves to its other model when the first has hit its limit', async () => {
  replies = [429, calls(['finish', { ...bondTo(12), why: 'It is one change.' }])];
  assert.deepEqual((await ai.chooseAsk(round)).asks, bondTo(12).changes);
  assert.match(requests[0].url, /gemini-3\.1-flash-lite/);
  assert.match(requests[1].url, /gemini-3\.5-flash-lite/);
});
