// Development page: runs the live AI on all ten contracts and shows the score.

import { aiReady, askForTerms, lastRun, MODELS } from '../lib/ai.js';
import { extractTerms } from '../lib/extract.js';
import { redact } from '../lib/redact.js';
import { CONTRACTS } from './contracts.js';
import { scoreContract, summarise } from './score.js';

const PAUSE = 4000; // Go gently on the free limit.
// Add ?model=NAME to the address to test one model without its backup.
const only = new URLSearchParams(location.search).get('model');
const models = only ? [only] : MODELS;
const ask = (prompt) => askForTerms(prompt, models);
const button = document.getElementById('run');
const out = document.getElementById('out');

if (!aiReady) {
  button.disabled = true;
  out.textContent = 'The AI is not set up. Fill in .env.local first (see README.md).';
}

const failed = (contract, err) => ({
  id: contract.id, expected: contract.terms.length, found: 0, missed: ['run failed'], extra: [], dropped: 0,
  totalWanted: contract.check.total, totalGot: null, totalRight: false, error: err.message,
});

function report(scores, used) {
  const s = summarise(scores);
  const rows = scores.map((r) => {
    const notes = [
      r.error && `Failed: ${r.error}`,
      !r.error && r.missed.length && `Missed: ${r.missed.join('; ')}`,
      r.extra.length && `Extra: ${r.extra.join('; ')}`,
    ].filter(Boolean).join('. ');
    return `| ${r.id} | ${r.found}/${r.expected} | ${r.totalRight ? 'Yes' : `No (${r.totalGot} instead of ${r.totalWanted})`} | ${notes || '-'} |`;
  });
  return `Run on ${new Date().toISOString().slice(0, 10)} with ${[...used].join(', ') || 'no model'}

- Exit cost exactly right: ${s.totalsRight} of ${s.contracts} contracts
- Terms exactly right: ${s.termsFound} of ${s.termsExpected}
- Extra terms that should not be there: ${s.extraTerms}
- Runs that failed: ${s.failedRuns}

| Contract | Terms right | Total right | Notes |
|---|---|---|---|
${rows.join('\n')}`;
}

button.addEventListener('click', async () => {
  button.disabled = true;
  const scores = [];
  const used = new Set();
  for (const contract of CONTRACTS) {
    out.textContent = `Running ${contract.id} (${scores.length + 1} of ${CONTRACTS.length})…\n\n${report(scores, used)}`;
    try {
      const result = await extractTerms(redact(contract.text).text, ask);
      used.add(lastRun.model);
      scores.push(scoreContract(contract, result));
    } catch (err) {
      scores.push(failed(contract, err));
    }
    if (scores.length < CONTRACTS.length) await new Promise((r) => setTimeout(r, PAUSE));
  }
  out.textContent = report(scores, used);
  button.disabled = false;
});
