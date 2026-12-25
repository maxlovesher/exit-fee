import { useEffect, useState } from 'react';
import { aiReady, draftMessage } from '../lib/ai.js';
import { exitCost, isNumber, labelFor } from '../lib/maths.js';
import { describeChanges, EDITABLE, FIELD_LABELS, monthToCompare, showValue, templateMessage } from '../lib/message.js';

export default function ChangeDeal({ terms, changed, changes, setChanges, contractType, month, monthly, noticeServed }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const asks = describeChanges(terms, changed, contractType);

  // A message written for an older version of the deal would have wrong figures.
  useEffect(() => {
    setDraft(null);
    setCopied(false);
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
    const at = monthToCompare(terms, changed, { month, monthly, noticeServed });
    const facts = { changes: asks, contractType, month: at };
    const cost = (list) => (at === null ? null : exitCost(list, { month: at, monthly, noticeServed }).total);
    const checked =
      at === month
        ? 'Its figures match the ones above.'
        : at === null
          ? 'Your change does not lower the exit cost, so it leaves cost out.'
          : `Its figures are for month ${at}, where your change makes a difference.`;
    const plain = () => templateMessage({ ...facts, before: cost(terms), after: cost(changed) });
    setCopied(false);
    if (!aiReady) {
      setDraft({ text: plain(), by: 'Filled in from a template. The AI was not used.' });
      return;
    }
    setBusy(true);
    try {
      const text = await draftMessage({ ...facts, before: terms, after: changed, monthly, noticeServed });
      setDraft({ text, by: `Written by AI. ${checked}` });
    } catch {
      setDraft({ text: plain(), by: 'The AI did not give a usable message, so this is filled in from a template.' });
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft.text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="card" aria-labelledby="change-title">
      <div className="card-head">
        <h2 id="change-title">Change the deal</h2>
        {asks.length > 0 && (
          <button type="button" className="link" onClick={() => setChanges({})}>
            Undo all changes
          </button>
        )}
      </div>
      <p>Try a better version of a clause. The orange line shows what it would cost instead.</p>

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
          {draft && (
            <>
              <label htmlFor="message">Your message</label>
              <textarea
                id="message"
                rows={14}
                value={draft.text}
                onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              />
              <div className="row">
                <button type="button" className="secondary" onClick={copy}>
                  {copied ? 'Copied' : 'Copy message'}
                </button>
                <span className="small" role="status">
                  {draft.by} Read it before you send it.
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
