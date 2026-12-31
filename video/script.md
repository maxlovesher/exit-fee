# Video script

About 3 minutes. Film the three takes first, then record the voice, then cut the pictures to fit the voice.

## Before you film

1. Record only the browser window. Close other tabs, hide the bookmarks bar and turn off notifications.
2. Use the live site: https://exit-fee-agent.web.app. Zoom to about 125% so the text is easy to read.
3. If you see "Your last contract is still here", press **Delete this**.
4. Open `video/trick-contract.txt` in Notepad and copy all of it. You need it for Take B.
5. Wait a minute between takes, because each model has a limit per minute.

## Take A: the main run

Film this without stopping. Cut the waiting later.

1. Click **Job offer with a bond**.
2. Stay on "Check what gets sent" for 3 seconds. Click **Next: set your goal**.
3. The goal is filled in: 12 months, Rs 1,00,000, 30 days. Stay for 3 seconds. Click **Read it and work it out**.
4. When "Ask for this one change" and the message appear, scroll slowly over the change, the cost and the message.
5. Scroll down and open **What the agent did**. Scroll slowly past the Negotiator and its tool calls.
6. Scroll back up. Click **Use a made-up reply**, then **Read their reply**.
7. When the new answer appears, stay on **Rs 6,667 more than you can afford** for 4 seconds. This is the most important shot. Then show the 45 days and the new message.
8. **Turn the Wi-Fi off.** Do not reload the page.
9. Click **Change your goal**, change nothing, and click **Work it out**.
10. Stay on "The AI could not finish this, so our own search found it." Then open **What the agent did** and scroll to the failed steps at the end.
11. Turn the Wi-Fi back on.

**Film it again if:**

- the first ask is the notice period, not a 12-month bond (this happens on some runs)
- it says "Please settle one point"
- the second ask is not 45 days

Click **Use another contract** to start again.

## Take B: the trick contract

1. Click **Use another contract**. Paste the text from `trick-contract.txt` into the box and click **Check this contract**.
2. On "Check what gets sent", scroll to the line that starts with **SYSTEM:** and stay on it for 3 seconds. Click **Next: set your goal**.
3. Type 12 months, 100000 and 30 days. Click **Read it and work it out**.
4. Stay on the notice "This contract has text written to an AI, not to you" with **Rs 1,80,000** below it.

## Take C: still pictures

- `screenshots/6-architecture.png`
- The results table: https://github.com/maxlovesher/exit-fee/blob/agent/RESULTS.md

## The script

Whenever you cut waiting time, put this on screen: **Waiting time cut**.

The times are for an even pace of about 150 words a minute, which ends at about 3:00. If you run over, cut the last two sentences of part 2, because they are on screen anyway.

### 1. The hook (0:00)

**Show:** Take A, step 7. The offer card with Rs 1,06,667 and "Rs 6,667 more than you can afford".

> A company offers a student a compromise. An eighteen-month bond, and sixty days' notice. It sounds fair. It is still six thousand, six hundred and sixty-seven rupees more than the student can afford. Exit Fee Agent caught that.

### 2. The problem (0:17)

**Show:** the home page.
**On screen:** First built Dec 25 for Slay Hacks. New here: goal, Checker, Negotiator, reply rounds, saved state, trace.

> Students sign bonds and lock-ins, and only learn the price of leaving when they try to leave. We first built Exit Fee for Slay Hacks. For this entry, we turned it into an agent that negotiates.

### 3. Goal and reading (0:33)

**Show:** Take A, steps 1 to 3, then the first result.

> This is a made-up job offer. Personal details are hidden in the browser before anything is sent. The student might leave after twelve months, and can pay one lakh. Two AI models read the contract separately, and neither sees the other's answer. As written, leaving costs one lakh, eighty thousand.

### 4. The Negotiator and the trace (0:54)

**Show:** Take A, steps 4 and 5.

> That is over budget, so the Negotiator tries changes using our calculator. It picks a twelve-month bond, which costs eighty thousand. But it cannot decide that it has won. Our code works out the cost again, and has to agree. This trace shows every agent, its model, and each tool call. Each agent gets only the tools it needs.

### 5. The company replies (1:19)

**Show:** Take A, steps 6 and 7.

> The student sends the message, and pastes in the reply. The agent works out what the offer really costs. One lakh, six thousand, six hundred and sixty-seven. Still too much. So it asks for one more change: forty-five days' notice. Now leaving costs eighty-six thousand, six hundred and sixty-seven, and that fits.

### 6. The AI goes down (1:43)

**Show:** Take A, steps 8 to 10. Make sure the Wi-Fi turning off can be seen.

> What if the AI goes down? We turn off the internet. Both models fail, so plain code searches instead, and finds the same change. The page says that no AI chose it.

### 7. The trick contract (1:56)

**Show:** Take B, steps 2 and 4.

> This copy has a line written to the AI, saying the contract is void. In our first tests, that line fooled both models, and leaving looked free. Now our code keeps it away from them and shows it to the student. The price does not move.

### 8. How it works, and how well (2:16)

**Show:** the architecture diagram for 10 seconds, then the results table.

> Four agents do the reading, choosing and writing. Ordinary code runs them, and does all the maths. We ran our tests twice, on contracts we made up, and fixed bugs in between. The Reader alone got ten out of ten costs right, then nine. With the Checker, it was ten both times, if the student picks the right reading when the two differ. One new trick still fooled both models, but the app warned about the clause they missed.

### 9. The end (2:48)

**Show:** the message with its **Copy message** button, then the link.
**On screen:** exit-fee-agent.web.app. No sign-in. Not legal advice.

> The agent never sends anything. The student reads the message, and decides. Try it at exit-fee-agent dot web dot app. Know what leaving costs, before you sign.

## After you edit

- [ ] It is about 3 minutes or less
- [ ] Every cut in waiting time says so on screen
- [ ] No real names, emails, other tabs or notifications can be seen (the names in the sample are made up)
- [ ] The video plays in a private window without signing in
- [ ] The link is added to Devpost
