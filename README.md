# Exit Fee

**See what a contract costs to leave, on any day, before you sign it.**

Students sign job offers with bonds and PG or flat agreements with lock-ins, then find out the price of leaving when they try to leave. The figures are spread over several clauses, so nobody adds them up. Exit Fee reads the contract, finds each clause that costs money when you leave, and shows the total for any day on a slider, with the exact clause behind each rupee.

It covers two kinds of contract: job offers with a bond, and PG or rental agreements.

## How it works

1. **Add a contract.** Drop a PDF, paste text, or pick a made-up sample.
2. **Hide personal details.** The browser replaces names, phone numbers, emails, addresses and ID numbers. You see and can edit the text before anything is sent.
3. **The AI finds the terms.** Gemini returns each term with the exact sentences it came from.
4. **Code checks the AI.** Each sentence must be in the contract, and each figure must be in its sentence. If not, the AI gets one more try. If it still fails, the term is dropped and the page says so.
5. **It asks what is missing.** Three questions at most, such as the notice you can serve.
6. **The slider.** Ordinary code works out the cost for every day.
7. **Change the deal.** Try a shorter bond, compare the two lines, and get a polite message asking for it.

### The maths

| Cost | Formula |
|---|---|
| Bond, fixed | Full amount until the bond ends |
| Bond, reducing | Amount x months left / total months |
| Notice not served | Days short x monthly pay or rent / 30 |
| Joining bonus or discount | Full amount if you leave before its date |
| Lock-in | Rent x months left in the lock-in |
| Fixed deductions | As written |

Part months count by the day. The AI never does this maths, and the totals in its message are checked against ours.

## What we used

| Part | Tool | What it does |
|---|---|---|
| App | React, Vite | The page |
| AI | Firebase AI Logic with `gemini-3.8-flash`, then `gemini-3.5-flash-lite` as backup | Finds terms (structured output), words the questions, drafts the message (function calling to our `calculate` and `compare` code) |
| PDF text | `pdfjs-dist` | Reads PDFs in the browser |
| Abuse protection | Firebase App Check with reCAPTCHA Enterprise | Limits AI use to this site |
| Hosting | Firebase Hosting | The live link |
| Lettering | Overpass, from `@fontsource/overpass` | Based on road sign lettering |

## Accuracy

Ten made-up contracts with known answers are in `src/accuracy/contracts.js`. **They have not been run against the live AI yet.** The score, misses included, goes here.

## Run it

You need Node 22 or newer.

```
npm install
npm run dev
npm test
```

The two samples work without any setup, using saved terms that were written by hand and are labelled as such.

### Turn on the AI

1. Create a Firebase project and add a web app.
2. In the console, open **AI Logic** and choose the **Gemini Developer API**. It needs no billing.
3. Copy `.env.example` to `.env.local` and fill in the web app's settings.
4. Open **App Check**, register the web app with reCAPTCHA Enterprise, and add the site key to `.env.local`.
5. For local work, run the app, copy the App Check debug token from the browser console, and add it under **App Check > Apps > Manage debug tokens**.

Then open `/accuracy.html` on the dev server to run the accuracy test.

### Put it online

```
npm run build
npx firebase-tools login
npx firebase-tools deploy --only hosting --project YOUR_PROJECT_ID
```

## Limits

- **Not legal advice.** It shows what the contract asks for, not what a court would enforce.
- Hiding details works by pattern, so it can miss some. Always read the text before sending it.
- On the free Gemini plan, Google may use what is sent to improve its products.
- The check proves a sentence and its figures are in the contract. It cannot prove the AI understood the sentence, such as whether a bond reduces over time, or that it found every clause.
- If a contract charges for both a lock-in and short notice, both are added, as written.
- Scanned PDFs, photos and languages other than English are not supported.

## Licence

MIT. See `LICENSE`.
