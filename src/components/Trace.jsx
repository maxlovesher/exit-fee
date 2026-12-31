import { summariseSteps } from '../lib/orchestrator.js';

const STATUS = { running: 'Working…', ok: 'Done', failed: 'Failed', skipped: 'Skipped', stopped: 'Stopped' };
const seconds = (ms) => (ms < 1000 ? 'under 1 s' : `${(ms / 1000).toFixed(1)} s`);
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const show = (value) =>
  Object.entries(value ?? {})
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
    .join(', ') || 'nothing';

// Everything the run did, in order: who, which model, how long, and what for.
export default function Trace({ run, open = false }) {
  const { steps } = run;
  if (!steps.length) return null;
  const { requests, failed, tools } = summariseSteps(steps);

  function download() {
    const { id, sampleId, phase, goal, rounds, offer, asked, result, compared, choices } = run;
    const file = new Blob([JSON.stringify({ id, sampleId, phase, goal, steps, compared, choices, result, rounds, offer, asked }, null, 2)], {
      type: 'application/json',
    });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = `exit-fee-trace-${id}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  return (
    <details className="card trace" open={open}>
      <summary>
        <h2>What the agent did</h2>
        <span className="small">
          {count(steps.length, 'step')}, {count(requests, 'AI request')}
          {failed > 0 && ` (${failed} failed)`}
          {tools > 0 && `, ${count(tools, 'tool call')}`}
        </span>
      </summary>
      <ol>
        {steps.map((s) => (
          <li key={s.id} className={`is-${s.status}`}>
            <span className="who">{s.agent}</span>
            <div className="what">
              <strong>{s.title}</strong>
              {(s.status !== 'ok' || s.requests.length > 0) && (
                <span className="small">
                  {STATUS[s.status]}
                  {s.requests.length > 0 && s.ms !== null && ` in ${seconds(s.ms)}`}
                </span>
              )}
              {s.detail && <p>{s.detail}</p>}
              {(s.requests.length > 0 || s.tools.length > 0) && (
                <ul>
                  {s.requests.map((r, i) => (
                    <li key={`r${i}`}>
                      <code>{r.model}</code> {r.ok ? 'answered' : 'failed'} in {seconds(r.ms)}
                      {r.sent > 1 && ` over ${r.sent} requests`}
                      {r.problem && `. ${r.problem}`}
                    </li>
                  ))}
                  {s.tools.map((t, i) => (
                    <li key={`t${i}`}>
                      Used <code>{t.name}</code> {t.said ? `on ${t.said}` : `with ${show(t.input)}`}. Got {show(t.result)}.
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        ))}
      </ol>
      <button type="button" className="secondary" onClick={download}>
        Download as JSON
      </button>
    </details>
  );
}
