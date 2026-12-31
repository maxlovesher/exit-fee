import { useEffect, useState } from 'react';
import { aiReady } from '../lib/ai.js';
import { isNumber, labelFor } from '../lib/maths.js';
import { describeChanges, EDITABLE, FIELD_LABELS, messageFor, showValue } from '../lib/message.js';
import MessageBox from './MessageBox.jsx';

export default function ChangeDeal({ terms, changed, changes, setChanges, contractType, month, monthly, noticeServed, onWrite }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const asks = describeChanges(terms, changed, contractType);

  // A message written for an older version of the deal would have wrong figures.
  useEffect(() => {
    setDraft(null);
  }, [changes, month, monthly, noticeServed]);

  function change(term, field, raw) {
    const value = raw === '' ? null : Number(raw);
    const next = { ...changes[term.id] };
    if (value === null || !Number.isFinite(value) || value < 0 || value === term[field]) delete next[field];
    else next[field] = value;
    const all = { ...changes, [term.id]: next };
    if (!Object.keys(next).length) delete all[term.id];
    setChanges(all);
  }

  async function write() {
    const { facts, template } = messageFor(terms, changed, { contractType, month, monthly, noticeServed });
    const at = facts.month;
    const checked =
      at === month
        ? 'Its figures match the ones above.'
        : at === null
          ? 'Your change does not lower the exit cost, so it leaves cost out.'
          : `Its figures are for month ${at}, where your change makes a difference.`;
    if (!aiReady) {
      setDraft({ text: template, by: 'Filled in from a template. The AI was not used.' });
      return;
    }
    setBusy(true);
    try {
      const text = await onWrite(facts);
      setDraft({ text, by: `Written by AI. ${checked}` });
    } catch {
      setDraft({ text: template, by: 'The AI did not give a usable message, so this is filled in from a template.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="change-title">
      <div className="card-head">
        <h2 id="change-title">Try your own change</h2>
        {asks.length > 0 && (
          <button type="button" className="link" onClick={() => setChanges({})}>
            Undo all changes
          </button>
        )}
      </div>
      <p>Put in a different figure for any clause. The orange line shows what it would cost instead.</p>

      <div className="deal">
        {terms.map((term) => (
          <fieldset key={term.id}>
            <legend>{labelFor(term, contractType)}</legend>
            {EDITABLE[term.kind]
              .filter((field) => isNumber(term[field]))
              .map((field) => {
                const id = `${term.id}-${field}`;
                const value = changes[term.id]?.[field];
                return (
                  <div key={field} className="field">
                    <label htmlFor={id}>{FIELD_LABELS[field]}</label>
                    <input
                      id={id}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      className={value !== undefined ? 'is-changed' : ''}
                      value={value ?? ''}
                      placeholder={String(term[field])}
                      onChange={(e) => change(term, field, e.target.value)}
                      aria-describedby={`${id}-now`}
                    />
                    <span id={`${id}-now`} className="small">
                      Now {showValue(field, term[field])}
                    </span>
                  </div>
                );
              })}
          </fieldset>
        ))}
      </div>

      {asks.length > 0 && (
        <div className="ask">
          <button type="button" className="primary" onClick={write} disabled={busy}>
            {busy ? 'Writing…' : draft ? 'Write it again' : 'Write a message asking for this'}
          </button>
          {draft && <MessageBox id="message" text={draft.text} by={draft.by} />}
        </div>
      )}
    </section>
  );
}
