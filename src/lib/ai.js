// Everything that talks to Gemini, through Firebase AI Logic. The AI reads and
// writes. It never does the maths: for figures it has to call our own code.

import { AGENTS, createToolbox, HYDROGEN, LITE, LITE_31 } from './agents.js';
import { exitCost, formatRs, labelFor } from './maths.js';
import { unknownFigures } from './message.js';
import { negotiatorTools, optionsFor } from './negotiate.js';
import { figureIsIn, numbersIn } from './quotes.js';

const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

export const MODELS = [HYDROGEN, LITE];
export const aiReady = Boolean(config.apiKey && config.projectId && config.appId);

// Which model answered last, for the accuracy report.
export const lastRun = { model: null };

// Usual answers take 2 to 8 seconds. The Checker's model takes about 2, so if it
// stalls, asking again soon beats waiting.
const timeoutFor = (model) => (model === LITE_31 ? 15000 : 25000);
// The Negotiator and Writer send short requests and have a second model waiting.
const TOOL_TIMEOUT = 12000;
let connection;

// Firebase loads only when it is needed, so the page itself stays quick.
function connect() {
  connection ??= (async () => {
    const [{ initializeApp }, sdk, appCheck] = await Promise.all([
      import('firebase/app'),
      import('firebase/ai'),
      import('firebase/app-check'),
    ]);
    const app = initializeApp(config);
    // Local work uses a debug token from .env.development.local, which the
    // production build never reads. The live site uses reCAPTCHA Enterprise.
    const debugToken = import.meta.env.DEV && import.meta.env.VITE_APPCHECK_DEBUG_TOKEN;
    if (debugToken) self.FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken;
    if (debugToken || env.VITE_RECAPTCHA_SITE_KEY) {
      appCheck.initializeAppCheck(app, {
        provider: debugToken
          ? new appCheck.CustomProvider({ getToken: () => Promise.reject(new Error('Debug token only')) })
          : new appCheck.ReCaptchaEnterpriseProvider(env.VITE_RECAPTCHA_SITE_KEY),
        isTokenAutoRefreshEnabled: true,
      });
    }
    return { sdk, ai: sdk.getAI(app, { backend: new sdk.GoogleAIBackend() }) };
  })().catch((err) => {
    connection = undefined;
    throw err;
  });
  return connection;
}

// What went wrong, in words the person can act on.
const PROBLEMS = {
  limit: 'The AI has hit its free limit for now. Wait a minute, then try again.',
  refused: 'The AI refused this request. Check the Firebase and App Check settings.',
  timeout: 'The AI took too long to answer. Try again.',
  bad_answer: 'The AI gave an answer we could not use. Try again.',
  gave_up: 'The AI used up its tool calls without settling on a change that fits.',
  failed: 'The AI did not answer. Check your connection and try again.',
};

function problemWith(err) {
  if (err?.problem) return err.problem;
  const status = err?.customErrorData?.status;
  if (status === 429) return 'limit';
  if (status === 401 || status === 403) return 'refused';
  if (err?.name === 'AbortError' || /timed? ?out|abort/i.test(err?.message ?? '')) return 'timeout';
  if (err instanceof SyntaxError || err?.unusable) return 'bad_answer';
  return 'failed';
}

const stop = (problem) => Object.assign(new Error(PROBLEMS[problem]), { problem });
const unusable = (message) => Object.assign(new Error(message), { unusable: true });

// Tries each model in turn. Returns { value, model }. onEvent hears about every
// request, failed ones included, for the trace.
async function withBackup(run, models = MODELS, onEvent = () => {}) {
  if (!aiReady) throw new Error('The AI is not set up on this copy of the app.');
  const { sdk, ai } = await connect().catch((err) => {
    console.warn('The AI could not be loaded:', err);
    throw stop('failed');
  });
  const spent = new Set();
  let problem = 'failed';
  for (const model of models) {
    if (spent.has(model)) continue;
    const started = Date.now();
    // Working with tools takes several requests, so count each one.
    let sent = 0;
    const talk = (chat, message) => {
      sent += 1;
      return chat.sendMessage(message);
    };
    try {
      const value = await run({ sdk, ai, model, talk });
      onEvent({ type: 'request', model, ok: true, ms: Date.now() - started, sent: Math.max(1, sent) });
      return { value, model };
    } catch (err) {
      console.warn(`${model} failed:`, err);
      problem = problemWith(err);
      onEvent({ type: 'request', model, ok: false, ms: Date.now() - started, sent: Math.max(1, sent), problem: PROBLEMS[problem] });
      // Asking the same model again cannot fix these.
      if (problem === 'limit' || problem === 'refused') spent.add(model);
      // Tool calls are limited for the whole round, so another model has none left.
      if (problem === 'gave_up') break;
    }
  }
  throw new Error(PROBLEMS[problem]);
}

function termsSchema({ Schema }) {
  const number = () => Schema.number();
  return Schema.object({
    properties: {
      contractType: Schema.enumString({ enum: ['job', 'rental', 'other'] }),
      monthly: Schema.object({ properties: { amount: number(), quote: Schema.string() } }),
      terms: Schema.array({
        items: Schema.object({
          properties: {
            kind: Schema.enumString({
              enum: ['bond_fixed', 'bond_reducing', 'notice', 'joining_bonus', 'lock_in', 'fixed_deduction'],
            }),
            quotes: Schema.array({ items: Schema.string() }),
            amount: number(),
            monthsOfPay: number(),
            days: number(),
            fromMonth: number(),
            untilMonth: number(),
          },
          optionalProperties: ['amount', 'monthsOfPay', 'days', 'fromMonth', 'untilMonth'],
        }),
      }),
      questions: Schema.array({
        items: Schema.object({
          properties: {
            about: Schema.enumString({ enum: ['monthly', 'amount', 'untilMonth', 'days', 'noticeServed'] }),
            question: Schema.string(),
          },
        }),
      }),
    },
    optionalProperties: ['monthly', 'questions'],
  });
}

function replySchema({ Schema }) {
  return Schema.object({
    properties: {
      stance: Schema.enumString({ enum: ['accepted', 'refused', 'counter', 'unclear'] }),
      changes: Schema.array({
        items: Schema.object({
          properties: {
            clause: Schema.string(),
            field: Schema.enumString({ enum: ['amount', 'monthsOfPay', 'untilMonth', 'days'] }),
            value: Schema.number(),
            quote: Schema.string(),
            dropped: Schema.boolean(),
          },
          optionalProperties: ['dropped'],
        }),
      }),
      other: Schema.array({ items: Schema.string() }),
    },
    optionalProperties: ['other'],
  });
}

export const askForTerms = (prompt, models, onEvent) => askForJson(prompt, termsSchema, models, onEvent);
export const askForReply = (prompt, models, onEvent) => askForJson(prompt, replySchema, models, onEvent);

async function askForJson(prompt, schema, models, onEvent) {
  const { value, model: used } = await withBackup(async ({ sdk, ai, model }) => {
    const gemini = sdk.getGenerativeModel(
      ai,
      {
        model,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: schema(sdk),
          // Gemma models refuse this setting.
          ...(model.startsWith('gemma') ? {} : { thinkingConfig: { thinkingLevel: sdk.ThinkingLevel.LOW } }),
        },
      },
      { timeout: timeoutFor(model) },
    );
    const result = await gemini.generateContent(prompt);
    return JSON.parse(result.response.text());
  }, models, onEvent);
  lastRun.model = used;
  return value;
}

const answerTo = (call, response) => ({
  type: 'functionResponse',
  functionResponse: { ...(call.id ? { id: call.id } : {}), name: call.name, response },
});

// A message that leaves out the new figure is no use, whatever else it says.
const statesChange = (text, { field, to }) => {
  const [wanted] = numbersIn(to);
  return !wanted || figureIsIn(text, field, wanted.value);
};

// The AI gets two tools, both plain code, and must use them for every total.
export async function draftMessage({ before, after, changes, contractType, month, monthly, noticeServed, isReply = false }, onEvent = () => {}) {
  const known = [monthly, ...[...before, ...after].map((t) => t.amount)].filter(Boolean);
  const total = (terms, m) => {
    const at = Math.max(0, Number(m) || 0);
    const cost = exitCost(terms, { month: at, monthly, noticeServed }).total;
    known.push(cost);
    return cost;
  };
  const tools = {
    calculate: ({ deal, month: m }) => ({
      exitCost: formatRs(total(deal === 'proposed' ? after : before, m)),
    }),
    compare: ({ month: m }) => {
      const a = total(before, m);
      const b = total(after, m);
      known.push(Math.abs(a - b));
      return { current: formatRs(a), proposed: formatRs(b), saving: formatRs(a - b) };
    },
  };

  const { value } = await withBackup(async ({ sdk, ai, model, talk }) => {
    const { Schema } = sdk;
    const useTool = createToolbox({ agent: 'writer', tools, onCall: (call) => onEvent({ type: 'tool', ...call }) });
    const gemini = sdk.getGenerativeModel(
      ai,
      {
        model,
        generationConfig: { thinkingConfig: { thinkingLevel: sdk.ThinkingLevel.LOW } },
        tools: [
          {
            functionDeclarations: [
              {
                name: 'calculate',
                description: 'Cost of leaving in a given month, under the current or proposed deal.',
                parameters: Schema.object({
                  properties: {
                    deal: Schema.enumString({ enum: ['current', 'proposed'] }),
                    month: Schema.number({ description: 'Months since the start date' }),
                  },
                }),
              },
              {
                name: 'compare',
                description: 'Cost of leaving in a given month under both deals, and the difference.',
                parameters: Schema.object({
                  properties: { month: Schema.number({ description: 'Months since the start date' }) },
                }),
              },
            ],
          },
        ],
      },
      { timeout: TOOL_TIMEOUT },
    );
    const chat = gemini.startChat();
    const who = contractType === 'rental' ? 'a tenant writing to a PG or flat owner' : 'a candidate writing to an HR team';
    let result = await talk(chat, `Write a short, polite message from ${who}, asking for ${isReply ? 'this further change' : 'these changes'} before signing:
${changes.map((c) => `- ${c.label}: from ${c.from} to ${c.to}`).join('\n')}

${isReply ? 'They have already replied with an offer. Thank them for it in a few words, without repeating its terms, and treat it as the current deal. ' : ''}${month === null ? 'Do not mention what leaving would cost.' : `First call compare for month ${month} and use its figures for that month. Never work out a figure yourself.`}
Under 120 words, plain English, warm but direct. Say they want to go ahead. Do not mention laws, courts or whether a clause is valid, and do not threaten. Do not invent facts about them. End with [Your name]. Return only the message, with no subject line.`);

    for (let turn = 0; turn < 4; turn += 1) {
      const calls = result.response.functionCalls();
      if (!calls?.length) break;
      result = await talk(chat, calls.map((call) => answerTo(call, useTool(call.name, call.args))));
    }
    const text = result.response.text().trim();
    if (!text) throw unusable('Empty message');
    const wrong = unknownFigures(text, known);
    if (wrong.length) throw unusable(`Message used figures we did not give it: ${wrong.join(', ')}`);
    const missing = changes.filter((c) => !statesChange(text, c));
    if (missing.length) throw unusable(`Message did not ask for: ${missing.map((c) => `${c.label} ${c.to}`).join(', ')}`);
    return text;
  }, AGENTS.writer.models, onEvent);
  return value;
}

// The Negotiator tries changes with our tools until one meets the goal. It never
// sees the contract's words, only the confirmed figures, so nothing written in a
// contract can instruct it. Returns { asks, why, tried }, already accepted by our code.
export async function chooseAsk({ terms, contractType, facts, isReply = false }, onEvent = () => {}, models = AGENTS.negotiator.models) {
  const { month, budget, noticeServed, monthly } = facts;
  const toolkit = negotiatorTools(terms, facts, contractType);
  // One toolbox for the round, so a second model cannot start the count again.
  const useTool = createToolbox({
    agent: 'negotiator',
    tools: toolkit.tools,
    describe: toolkit.describe,
    onCall: (call) => onEvent({ type: 'tool', ...call }),
  });
  const deadline = Date.now() + 45000;
  const options = optionsFor(terms, facts);
  const costs = exitCost(terms, facts).lines.map(({ term, cost, how }) => ({
    clause: term.id,
    what: labelFor(term, contractType),
    cost: formatRs(cost),
    how,
    canChange: options.filter((o) => o.clause === term.id).map(({ field, now, lowest }) => ({ field, now, lowest })),
  }));

  const { value } = await withBackup(async ({ sdk, ai, model, talk }) => {
    const { Schema } = sdk;
    const changes = () =>
      Schema.array({
        items: Schema.object({
          properties: {
            clause: Schema.enumString({ enum: [...new Set(options.map((o) => o.clause))] }),
            field: Schema.enumString({ enum: [...new Set(options.map((o) => o.field))] }),
            value: Schema.number({ description: 'The new, lower figure' }),
          },
        }),
      });
    const gemini = sdk.getGenerativeModel(
      ai,
      {
        model,
        generationConfig: { thinkingConfig: { thinkingLevel: sdk.ThinkingLevel.LOW } },
        toolConfig: { functionCallingConfig: { mode: sdk.FunctionCallingMode.ANY } },
        tools: [
          {
            functionDeclarations: [
              {
                name: 'calculate',
                description: 'What leaving would cost with these changes, and whether it fits the budget.',
                parameters: Schema.object({ properties: { changes: changes() } }),
              },
              {
                name: 'compare',
                description: 'The same for two different sets of changes, side by side.',
                parameters: Schema.object({ properties: { first: changes(), second: changes() } }),
              },
              {
                name: 'finish',
                description: 'Settle on the changes to ask for. Refused if they do not fit the budget or ask for more than is needed.',
                parameters: Schema.object({
                  properties: {
                    changes: changes(),
                    why: Schema.string({ description: 'One plain sentence to the person on why you chose this over the others you tried. No figures. Only say what the results showed.' }),
                  },
                }),
              },
            ],
          },
        ],
      },
      { timeout: TOOL_TIMEOUT },
    );
    const chat = gemini.startChat();
    const who = contractType === 'rental' ? 'tenant' : 'new employee';
    let result = await talk(
      chat,
      `You decide what a ${who} should ask to change before signing, so that leaving fits their budget.

They might leave after ${month} months, can give ${noticeServed} days of notice, and can pay at most ${formatRs(budget)}.${monthly ? ` Their monthly ${contractType === 'rental' ? 'rent' : 'pay'} is ${formatRs(monthly)}.` : ''}
${isReply ? 'Under the latest offer they were given' : 'As written'}, leaving then costs ${formatRs(exitCost(terms, facts).total)}. Where it comes from, and what may be changed:
${JSON.stringify(costs, null, 1)}

untilMonth is the month a clause ends, days is the notice period. No figure may go below its "lowest".

Find the smallest ask that fits:
- Change as few figures as possible. One is best.
- Then prefer the smallest percentCut.
- Use round figures a company or owner would write: 6, 12, 18 or 24 months, and 15, 30, 45, 60 or 90 days.
- If two are about equal, shorten a period instead of cutting a sum.

You have ${useTool.left()} tool calls in total, and the last one must be finish.
In your first reply, make three or four calculate calls together, each trying a single change to a different clause or figure. Then finish with the best one that fits. Only try more if none fits. Never work out a cost yourself.`,
    );

    for (let turn = 0; turn < 8; turn += 1) {
      const calls = result.response.functionCalls() ?? [];
      if (!calls.length) throw unusable('The Negotiator did not use its tools');
      const answers = [];
      for (const call of calls) {
        const answer = useTool(call.name, call.args);
        if (toolkit.accepted()) return toolkit.accepted();
        answers.push(answerTo(call, answer));
      }
      if (useTool.left() === 0) throw stop('gave_up');
      if (Date.now() > deadline) throw stop('timeout');
      result = await talk(chat, answers);
    }
    throw stop('gave_up');
  }, models, onEvent);
  return value;
}
