# Architecture

Four AI agents do the reading, choosing and writing. Ordinary code runs them, does all the maths, and decides whether they succeeded. Everything runs in the browser. There is no server of ours and no database.

```mermaid
flowchart TD
    C[Contract] --> H[Hide personal details]
    H --> G[Keep orders to an AI away from the AI]
    G --> R([Reader])
    G --> K([Checker])
    R --> Q[Check every quote and figure]
    K --> Q
    Q --> M{Do the two readings agree?}
    M -- No --> S[/Student chooses/]
    M -- Yes --> A
    S --> A[Work out the cost and compare it with the goal]
    B[/Goal: month, budget, notice/] --> A
    A -- Fits, impossible or 4 rounds --> E[Stop and explain]
    A -- Over budget --> N([Negotiator])
    N <-- calculate, compare, finish --> T[Our calculator]
    N --> V{Does it really fit?}
    V -- No, or the AI failed --> P[Plain code finds a change]
    V -- Yes --> W([Writer])
    P --> W
    W --> F{Figures right, and asks for the change?}
    F -- Yes --> O[/Student sends the message/]
    F -- No --> L[Use a template]
    L --> O
    O --> Y[Company's reply]
    Y --> Z([Reader reads the offer])
    Z --> A
```

Rounded boxes are AI. Everything else is code or the student.

## The agents

| Agent | Job | Models, in order | Tools it may use |
|---|---|---|---|
| Reader | Finds each cost, with the exact sentences. Also reads replies. | `gemini-3.5-flash-lite`, tried twice | None |
| Checker | Reads the contract again without seeing the Reader's answer | `gemini-3.1-flash-lite`, tried twice | None |
| Negotiator | Tries changes and picks the smallest ask that fits | `gemini-3.1-flash-lite`, then `gemini-3.5-flash-lite` | `calculate`, `compare`, `finish` |
| Writer | Writes the message | `gemini-3.5-flash-lite`, then `gemini-3.1-flash-lite` | `calculate`, `compare` |

- **Least access.** `src/lib/agents.js` is the only place an agent is given a tool. A call to any other tool is refused and recorded.
- **The Checker never uses the Reader's model**, so the second reading is independent.
- **The Negotiator never sees the contract's words**, only confirmed figures, so a contract's text cannot give it orders.
- **No agent can send anything.** The student copies the message.

## What code decides

| Rule | Where |
|---|---|
| Every quote must be in the contract, and every figure in its quote. A failed term gets one retry, then is dropped and the student is told. | `extract.js`, `quotes.js` |
| Text written to an AI is kept from the agents and shown to the student. Lines about paying to leave that nobody counted are listed. | `guard.js` |
| All costs, for any month | `maths.js` |
| A change is accepted only if it fits the budget and asks for no more than it needs | `negotiate.js` |
| At most 6 tool calls a round and 4 rounds. Never cut a figure by more than 75%, or repeat an ask they turned down. | `agents.js`, `negotiate.js` |
| A message may use only figures we gave it, and must ask for the change | `ai.js`, `message.js` |
| An offer counts only if the reply states it. Otherwise the student fills in a form. | `reply.js` |
| The order of the steps, and when to stop | `orchestrator.js` |

## The maths

| Cost | Formula |
|---|---|
| Bond, fixed | Full amount until the bond ends |
| Bond, reducing | Amount x months left / total months |
| Notice not served | Days short x monthly pay or rent / 30 |
| Joining bonus or discount | Full amount if you leave before its date |
| Lock-in | Rent x months left in the lock-in |
| Fixed deductions | As written |

## State and trace

A run is one plain object: the contract text with details hidden, the goal, both readings, the student's choices, the current offer, everything asked so far, each round, and each step. It is saved in the browser after every change, so closing the tab does not lose it. If a round was cut off, code finishes it without spending AI requests. **Delete this** removes it.

Each step records the agent, the models tried, time taken, requests, tool calls with results, and why it ended. That is what the trace panel shows and what the JSON download contains.

## When something fails

| Problem | What happens |
|---|---|
| A model is slow, at its limit or gives a bad answer | The next try or model in the list is used |
| The Checker fails | The run goes on, and says "Second check not available" |
| The Reader fails | The Checker's reading is used alone, and the page says "Read once" |
| Both fail | The samples use saved terms, labelled as such. Other contracts show the reason and keep the goal for another try. |
| The Negotiator fails | Code searches round figures for a change that fits, and the page says no AI chose it |
| The Writer fails | A template is used, and the page says so |
| A reply cannot be read | The student fills in what was offered |

## Privacy and access

- Personal details are hidden in the browser before anything is sent, and the student can edit the text first.
- Firebase App Check with reCAPTCHA Enterprise limits AI use to our sites.
- The page has no secret keys. A Firebase web key only identifies the project.

## How to test it

`npm test` runs 111 tests with fake AI answers. They cover the maths, quotes, hiding details, tool limits, the orchestrator, fallbacks, replies, and tricks.

`/proof.html` on the dev server runs the live tests: accuracy, planted mistakes, trick contracts and goals. [RESULTS.md](RESULTS.md) has the results.

On the live site, try this:

1. Pick the job sample and run it.
2. Press **Use a made-up reply**, then **Read their reply**.
3. Open **What the agent did**.

## Known limits

- One free AI limit is shared by all visitors. A full run with one reply takes 12 to 15 requests.
- Two AIs can make the same mistake. The code check for uncounted lines looks for wording, so it can miss some.
- Runs are kept in one browser and do not follow the student to another device.
