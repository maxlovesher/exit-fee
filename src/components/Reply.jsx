import { useMemo, useState } from 'react';
import { showValue, FIELD_LABELS } from '../lib/message.js';
import { fieldsOf, hideInReply, MAX_REPLY_CHARS } from '../lib/reply.js';

// Paste what they wrote back. Shows exactly what will be sent to the AI.
export function ReplyBox({ example, onRead }) {
  const [text, setText] = useState('');
  const hidden = useMemo(() => hideInReply(text), [text]);

  return (
    <form
      className="ask"
      onSubmit={(event) => {
        event.preventDefault();
        onRead(hidden.text.trim());
      }}
    >
      <h3>Did they reply?</h3>
      <p>Paste it here. The agent works out what their offer really costs, and what to ask next if it is still too much.</p>
      <label htmlFor="reply">Their reply</label>
      <textarea id="reply" rows={5} maxLength={MAX_REPLY_CHARS} value={text} onChange={(e) => setText(e.target.value)} />
      {text.trim() && (
        <div className="sends">
          <span className="small">
            This is what goes to Google’s Gemini. If you see a name or anything else personal, delete it above.
          </span>
          <p className="paper">{hidden.text}</p>
        </div>
      )}
      <div className="row">
        <button type="submit" className="primary" disabled={text.trim().length < 2}>
          Read their reply
        </button>
        {example && (
          <button type="button" className="secondary" onClick={() => setText(example)}>
            Use a made-up reply
          </button>
        )}
      </div>
    </form>
  );
}

// Their offer, figure by figure: when the AI could not read it, or got it wrong.
export function OfferForm({ terms, contractType, offered, onSave, onCancel }) {
  const fields = fieldsOf(terms, contractType);

  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSave(
      fields.map(({ clause, field, now }) => {
        const raw = form.get(`${clause}-${field}`);
        return { clause, field, value: raw === '' ? now : Number(raw) };
      }),
    );
  }

  return (
    <form className="ask" onSubmit={submit}>
      <h3>What are they offering?</h3>
      <p>Change only what they changed. Put 0 for anything they dropped.</p>
      <div className="deal">
        {fields.map(({ clause, field, now, label }) => {
          const id = `offer-${clause}-${field}`;
          return (
            <div className="field" key={id}>
              <label htmlFor={id}>
                {label}: {FIELD_LABELS[field].toLowerCase().replace('(rs)', '(Rs)')}
              </label>
              <input
                id={id}
                name={`${clause}-${field}`}
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                defaultValue={offered.find((o) => o.clause === clause && o.field === field)?.value ?? now}
                aria-describedby={`${id}-now`}
              />
              <span id={`${id}-now`} className="small">
                Before their reply: {showValue(field, now)}
              </span>
            </div>
          );
        })}
      </div>
      <div className="row">
        <button type="submit" className="primary">
          Use these figures
        </button>
        {onCancel && (
          <button type="button" className="secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
