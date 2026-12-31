# Exit Fee Agent

**Tell it when you might leave and what you can afford. It reads the contract, checks its own work, and negotiates until leaving fits your budget.**

Live, no sign-in: https://exit-fee-agent.web.app

Exit Fee was first built on Dec 25, 2026 and entered in Slay Hacks. For this entry we added the goal, Checker, Negotiator, reply rounds, saved state and trace. The tag `slay-hacks` marks the earlier version, so you can see what is new.

Students sign job offers with bonds and PG or flat agreements with lock-ins, then find out the price of leaving when they try to leave. The figures are spread over several clauses, so nobody adds them up. And when a company offers a compromise, it is hard to tell whether it helps.

## An example

This uses the made-up job offer in the app. A student might leave after 12 months, can serve 30 days' notice, and can pay Rs 1,00,000.

| Step | Cost of leaving |
|---|---|
| The contract as written | Rs 1,80,000 |
| The agent asks for a 12-month bond instead of 24 | Rs 80,000 |
| The company replies: "We can do an 18-month bond and 60 days' notice." | **Rs 1,06,667** |
| The agent asks for 45 days' notice as well | Rs 86,667 |

The company's offer sounds fair, but it is still Rs 6,667 more than the student can afford. The agent works that out and asks again.

The AI does not always pick the same change. It may start with the notice period instead. Our code only accepts a change that fits the budget.

## How it works

1. **Add a contract.** Drop a PDF, paste text, or pick a made-up sample.
2. **Hide personal details.** The browser replaces names, phone numbers, emails, addresses and ID numbers. You see and can edit the text before it is sent.
3. **Set a goal.** When you might leave, what you can pay, and the notice you can give.
4. **Two AIs read it separately.** Code checks that every quote and figure is really in the contract. If the two readings differ, you see both and choose.
5. **The Negotiator tries changes** with our calculator until one fits, then the Writer drafts a polite message. You copy and send it yourself.
6. **Paste their reply.** The agent works out what the offer really costs, and asks again if it is still too much. It stops after 4 rounds.

**What the agent did** shows every step: which agent, which model, how long it took, and each tool call. You can download it as JSON.

[ARCHITECTURE.md](ARCHITECTURE.md) explains the design.

## Test results

Run on 31 December 2026 with the live AI, on made-up contracts we wrote ourselves.

| Test | First run | After fixes |
|---|---|---|
| Exit cost right, Reader alone | 10 of 10 | 9 of 10 |
| Exit cost right, Reader and Checker, if the student picks the right reading when they differ | 10 of 10 | 10 of 10 |
| Planted mistakes the Checker flagged | 5 of 5 | 5 of 5 |
| Trick contracts that gave a wrong total with no warning | 1 of 5 | 0 of 10 |
| Reachable goals met | 8 of 8 | 8 of 8 |
| Impossible goals refused | 2 of 2 | 2 of 2 |

In the second run the AI chose 5 of the 8 answers, and plain code found the other 3. One new trick contract still fooled both AIs, but the app warned about the clause they skipped. Later we found that part of an older trick could still reach the AIs. That is fixed too, and all ten tricks were run again with the same result.

On the live site, a contract typically takes 13 seconds and a reply 10 seconds. [RESULTS.md](RESULTS.md) has every test, the bugs we found, and the limits of these numbers.

## Run it

You need Node 22 or newer.

```
npm install
npm run dev
npm test
```

The tests use fake AI answers, so they need no setup. Without the AI, the two samples still work from saved terms, and the page says so.

### Turn on the AI

1. Create a Firebase project and add a web app.
2. In the console, open **AI Logic** and choose the **Gemini Developer API**. It needs no billing.
3. Copy `.env.example` to `.env.local` and fill in the web app's settings.
4. Open **App Check**, register the web app with reCAPTCHA Enterprise, and add the site key to `.env.local`.
5. For local work, create a debug token with `npx firebase-tools appcheck:debugtokens:create` and put it in `.env.development.local` as `VITE_APPCHECK_DEBUG_TOKEN`. Keep it out of `.env.local`, or it would end up in the public build.

### Put it online

Change `site` in `firebase.json` to your own Hosting site first.

```
npm run build
npx firebase-tools login
npx firebase-tools deploy --only hosting --project YOUR_PROJECT_ID
```

## Limits

- **Not legal advice.** It shows what the contract asks for, not what a court would enforce.
- Hiding details works by pattern, so it can miss some. Always read the text before sending it.
- On the free Gemini plan, Google may use what is sent to improve its products.
- Both AIs can be wrong in the same way. The app lists lines about paying to leave that nobody counted, but this can miss some too.
- The free AI limit is shared by everyone. When it runs out, plain code and a template take over the negotiation, but a new contract cannot be read until later.
- If a contract charges for both a lock-in and short notice, both are added, as written.
- Scanned PDFs, photos and languages other than English are not supported.

## Credits

| Part | Tool |
|---|---|
| AI | Google Gemini (`gemini-3.5-flash-lite` and `gemini-3.1-flash-lite`) through Firebase AI Logic |
| Protection and hosting | Firebase App Check with reCAPTCHA Enterprise, Firebase Hosting |
| App | React, Vite |
| Reading PDFs | PDF.js (`pdfjs-dist`) |
| Lettering | Overpass, from `@fontsource/overpass` |
| Coding help | Claude Code |

## Licence

MIT. See [LICENSE](LICENSE).
