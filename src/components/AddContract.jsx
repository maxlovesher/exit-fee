import { useRef, useState } from 'react';
import { aiReady } from '../lib/ai.js';
import { readPdf } from '../lib/pdf.js';
import { SAMPLES } from '../lib/samples.js';

export default function AddContract({ onAdd, initial, saved }) {
  const [text, setText] = useState(initial);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const [over, setOver] = useState(false);
  const picker = useRef(null);

  async function open(file) {
    if (!file) return;
    setError('');
    setReading(true);
    try {
      onAdd(await readPdf(file));
    } catch (err) {
      setError(err.message);
      setReading(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (text.trim().length < 80) {
      setError('Paste the full contract, or at least the clauses about pay, notice and leaving.');
      return;
    }
    onAdd(text.trim());
  }

  return (
    <div className="add">
      <section className="sign hero">
        <span className="sign-tab">Before you sign</span>
        <div className="sign-face">
          <h1>What would it cost to leave?</h1>
          <p>
            Add a job offer with a bond, or a PG or flat agreement. Pick any day and see the exit cost, with the clause
            behind every rupee.
          </p>
        </div>
      </section>

      {saved && (
        <section className="card" aria-labelledby="saved">
          <h2 id="saved">Your last contract is still here</h2>
          <div className="row">
            <button type="button" className="primary" onClick={saved.onOpen}>
              Pick up where you stopped
            </button>
            <button type="button" className="secondary" onClick={saved.onRemove}>
              Delete this
            </button>
          </div>
        </section>
      )}

      <section aria-labelledby="try">
        <h2 id="try">Try a sample</h2>
        <div className="samples">
          {SAMPLES.map((s) => (
            <button key={s.id} type="button" className="sample" onClick={() => onAdd(s.text, s)}>
              <strong>{s.title}</strong>
              <span>{s.detail}</span>
            </button>
          ))}
        </div>
      </section>

      <form
        onSubmit={submit}
        className={`card drop ${over ? 'is-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          open(e.dataTransfer.files[0]);
        }}
      >
        <h2>
          <label htmlFor="contract">Add your own contract</label>
        </h2>
        {!aiReady && (
          <p className="notice">The AI is not set up on this copy of the app, so only the two samples will give a result.</p>
        )}
        <textarea
          id="contract"
          rows={8}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste the contract text, or drop a PDF here"
          aria-describedby="privacy"
        />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="row">
          <button type="submit" className="primary">
            Check this contract
          </button>
          <button type="button" className="secondary" disabled={reading} onClick={() => picker.current.click()}>
            {reading ? 'Reading the PDF…' : 'Choose a PDF'}
          </button>
          <input
            ref={picker}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            onChange={(e) => {
              open(e.target.files[0]);
              e.target.value = '';
            }}
          />
        </div>
        <p id="privacy" className="small">
          Nothing is sent yet. Next, you see the text with personal details hidden, and decide.
        </p>
      </form>
    </div>
  );
}
