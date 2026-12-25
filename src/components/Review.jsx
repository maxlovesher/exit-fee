import { useMemo, useState } from 'react';
import { aiReady } from '../lib/ai.js';
import { redact } from '../lib/redact.js';

const NAMES = {
  NAME: ['name', 'names'],
  PHONE: ['phone number', 'phone numbers'],
  EMAIL: ['email', 'emails'],
  ID: ['ID number', 'ID numbers'],
  ADDRESS: ['address', 'addresses'],
  OTHER: ['word you added', 'words you added'],
};

export default function Review({ original, isSample, busy, error, onBack, onFind }) {
  const [extra, setExtra] = useState([]);
  const [word, setWord] = useState('');
  const [edited, setEdited] = useState(null);

  const cleaned = useMemo(() => redact(original, extra), [original, extra]);
  const text = edited ?? cleaned.text;
  const hidden = Object.entries(cleaned.counts).map(([type, n]) => `${n} ${NAMES[type][n === 1 ? 0 : 1]}`);

  function hideWord(event) {
    event.preventDefault();
    if (word.trim().length < 2) return;
    if (edited === null) setExtra([...extra, word]);
    else setEdited(redact(edited, [word]).text);
    setWord('');
  }

  return (
    <div className="narrow">
      <h1>Check what gets sent</h1>
      <p className="lead">
        {hidden.length
          ? `We hid ${new Intl.ListFormat('en-IN').format(hidden)}.`
          : 'We found no names, phone numbers, emails or ID numbers to hide.'}{' '}
        This can miss things, so read it through and hide or edit anything else personal.
      </p>

      <div className="card">
        <form className="row hide-word" onSubmit={hideWord}>
          <label htmlFor="hide">Also hide</label>
          <input id="hide" value={word} onChange={(e) => setWord(e.target.value)} placeholder="A name or address" />
          <button type="submit" className="secondary">
            Hide it
          </button>
        </form>
        <label htmlFor="cleaned" className="visually-hidden">
          Contract text with personal details hidden
        </label>
        <textarea
          id="cleaned"
          className="paper"
          rows={18}
          value={text}
          onChange={(e) => setEdited(e.target.value)}
          spellCheck={false}
          disabled={busy}
        />
      </div>

      <p className="small">
        {aiReady
          ? 'This text goes to Google’s Gemini. On its free plan, Google may use it to improve its products. That is why we hide details first.'
          : 'The AI is not set up on this copy, so nothing leaves your browser.'}
        {isSample && ' If the AI is busy, this sample uses saved terms instead.'}
      </p>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button type="button" className="primary" disabled={busy || !text.trim()} onClick={() => onFind(text)}>
          {busy ? 'Reading the clauses…' : 'Find the exit costs'}
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={onBack}>
          Back
        </button>
      </div>
      <p className="visually-hidden" role="status">
        {busy ? 'Reading the clauses. This can take up to a minute.' : ''}
      </p>
    </div>
  );
}
