import { useEffect, useRef, useState } from 'react';
import AddContract from './components/AddContract.jsx';
import Review from './components/Review.jsx';
import Questions from './components/Questions.jsx';
import Results from './components/Results.jsx';
import { aiReady, askForTerms } from './lib/ai.js';
import { extractTerms, questionsFor } from './lib/extract.js';
import { labelFor } from './lib/maths.js';

export default function App() {
  const [step, setStep] = useState('add');
  const [original, setOriginal] = useState('');
  const [sample, setSample] = useState(null);
  const [text, setText] = useState('');
  const [result, setResult] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const main = useRef(null);
  const firstRender = useRef(true);

  // Each step replaces the last, so take the reader (and focus) to its top.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [step]);

  function addContract(contract, fromSample = null) {
    setOriginal(contract);
    setSample(fromSample);
    setError('');
    setStep('review');
  }

  async function findTerms(cleaned) {
    setBusy(true);
    setError('');
    try {
      let found = null;
      let source = 'live';
      if (aiReady) {
        try {
          found = await extractTerms(cleaned, askForTerms);
        } catch (err) {
          if (!sample) throw err;
        }
      }
      if (!found && sample) {
        found = await extractTerms(cleaned, async () => sample.saved);
        source = 'saved';
      }
      if (!found) throw new Error('The AI is not set up on this copy of the app, so only the two samples work.');

      const next = questionsFor(found, (t) => labelFor(t, found.contractType));
      setText(cleaned);
      setResult({ ...found, source });
      setQuestions(next);
      setAnswers({});
      setStep(next.length ? 'questions' : 'results');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function restart() {
    setResult(null);
    setError('');
    setStep('add');
  }

  return (
    <>
      <header className="top">
        <button type="button" className="brand" onClick={restart} aria-label="Exit Fee, start again">
          <span className="brand-tab" aria-hidden="true">↗</span> Exit Fee
        </button>
        {step !== 'add' && (
          <button type="button" className="link" onClick={restart}>
            Use another contract
          </button>
        )}
      </header>

      <main ref={main} tabIndex={-1}>
        {step === 'add' && <AddContract onAdd={addContract} initial={sample ? '' : original} />}
        {step === 'review' && (
          <Review original={original} isSample={Boolean(sample)} busy={busy} error={error} onBack={restart} onFind={findTerms} />
        )}
        {step === 'questions' && (
          <Questions
            questions={questions}
            onDone={(given) => {
              setAnswers(given);
              setStep('results');
            }}
          />
        )}
        {step === 'results' && (
          <Results result={result} text={text} answers={answers} startAt={sample?.startAt ?? 6} />
        )}
      </main>

      <footer>
        <p>
          Exit Fee shows what the contract asks for. It is not legal advice, and a court may see a clause differently.
          Check anything important with someone qualified.
        </p>
      </footer>
    </>
  );
}
