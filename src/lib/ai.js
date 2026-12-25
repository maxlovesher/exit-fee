// Everything that talks to Gemini, through Firebase AI Logic. The AI reads and
// writes. It never does the maths: for figures it has to call our own code.

import { exitCost, formatRs } from './maths.js';
import { unknownFigures } from './message.js';

const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

export const MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
export const aiReady = Boolean(config.apiKey && config.projectId && config.appId);

// Which model answered last, for the accuracy report.
export const lastRun = { model: null };

const TIMEOUT = 25000; // Usual answers take 2 to 8 seconds.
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

// Tries the main model, then the backup. Returns { value, model }.
async function withBackup(run, models = MODELS) {
  if (!aiReady) throw new Error('The AI is not set up on this copy of the app.');
  const { sdk, ai } = await connect();
  let last;
  for (const model of models) {
    try {
      return { value: await run({ sdk, ai, model }), model };
    } catch (err) {
      console.warn(`${model} failed:`, err);
      last = err;
    }
  }
  const status = last?.customErrorData?.status;
  if (status === 429) throw new Error('The AI has hit its free limit for now. Wait a minute, then try again.');
  if (status === 401 || status === 403) throw new Error('The AI refused this request. Check the Firebase and App Check settings.');
  throw new Error('The AI did not answer. Check your connection and try again.');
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

export async function askForTerms(prompt, models) {
  const { value, model: used } = await withBackup(async ({ sdk, ai, model }) => {
    const gemini = sdk.getGenerativeModel(
      ai,
      {
        model,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: termsSchema(sdk),
          thinkingConfig: { thinkingLevel: sdk.ThinkingLevel.LOW },
        },
      },
      { timeout: TIMEOUT },
    );
    const result = await gemini.generateContent(prompt);
    return JSON.parse(result.response.text());
  }, models);
  lastRun.model = used;
  return value;
}

// The AI gets two tools, both plain code, and must use them for every total.
export async function draftMessage({ before, after, changes, contractType, month, monthly, noticeServed }) {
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

  const { value } = await withBackup(async ({ sdk, ai, model }) => {
    const { Schema } = sdk;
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
      { timeout: TIMEOUT },
    );
    const chat = gemini.startChat();
    const who = contractType === 'rental' ? 'a tenant writing to a PG or flat owner' : 'a candidate writing to an HR team';
    let result = await chat.sendMessage(`Write a short, polite message from ${who}, asking for these changes before signing:
${changes.map((c) => `- ${c.label}: from ${c.from} to ${c.to}`).join('\n')}

${month === null ? 'Do not mention what leaving would cost.' : `First call compare for month ${month} and use its figures for that month. Never work out a figure yourself.`}
Under 120 words, plain English, warm but direct. Say they want to go ahead. Do not mention laws, courts or whether a clause is valid, and do not threaten. Do not invent facts about them. End with [Your name]. Return only the message, with no subject line.`);

    for (let turn = 0; turn < 4; turn += 1) {
      const calls = result.response.functionCalls();
      if (!calls?.length) break;
      result = await chat.sendMessage(
        calls.map((call) => ({
          type: 'functionResponse',
          functionResponse: {
            ...(call.id ? { id: call.id } : {}),
            name: call.name,
            response: tools[call.name]?.(call.args ?? {}) ?? { error: 'No such tool' },
          },
        })),
      );
    }
    const text = result.response.text().trim();
    if (!text) throw new Error('Empty message');
    const wrong = unknownFigures(text, known);
    if (wrong.length) throw new Error(`Message used figures we did not give it: ${wrong.join(', ')}`);
    return text;
  });
  return value;
}
