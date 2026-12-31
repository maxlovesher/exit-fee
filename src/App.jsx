import { useEffect, useRef, useState } from 'react';
import AddContract from './components/AddContract.jsx';
import Review from './components/Review.jsx';
import Goal from './components/Goal.jsx';
import Plan from './components/Plan.jsx';
import Questions from './components/Questions.jsx';
import Disagree from './components/Disagree.jsx';
import Results from './components/Results.jsx';
import Trace from './components/Trace.jsx';
import { extractTerms } from './lib/extract.js';
import { liveAgents } from './lib/live.js';
import { describeGoal, mergeChanges } from './lib/negotiate.js';
import { createOrchestrator, dealOf } from './lib/orchestrator.js';
import { SAMPLES } from './lib/samples.js';
import { browserStore } from './lib/store.js';

// What the chart and the total start with: the offer on the table, plus the ask.
function shownDeal({ rounds, offer }) {
  const round = rounds.at(-1);
  const changes = mergeChanges(offer, round?.changes);
  if (!Object.keys(changes).length) return null;
  const theirs = Object.keys(offer).length > 0;
  return { changes, label: !round?.changes ? 'With their offer' : theirs ? 'With their offer and your ask' : 'With this change' };
}

const withSaved = (sample) => sample && { id: sample.id, read: (text) => extractTerms(text, async () => sample.saved) };

export default function App() {
  const [run, setRun] = useState({ phase: 'idle', steps: [] });
  const [agent] = useState(() => createOrchestrator({ agents: liveAgents, store: browserStore, onChange: setRun }));
  // Screens before a run starts. After that, the run's own phase decides.
  const [screen, setScreen] = useState('add');
  const [original, setOriginal] = useState('');
  const [sample, setSample] = useState(null);
  const [cleaned, setCleaned] = useState('');
  const main = useRef(null);
  // A failed reading goes back to the goal, where trying again starts.
  const step = screen !== 'run' ? screen : { review: 'goal', negotiating: 'results', replying: 'results' }[run.phase] ?? run.phase;
  const busy = screen === 'run' && ['reading', 'negotiating', 'replying'].includes(run.phase);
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

  // Pick up where the last visit stopped.
  useEffect(() => {
    if (agent.resume()) open();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function open() {
    setSample(SAMPLES.find((s) => s.id === agent.run.sampleId) ?? null);
    setOriginal(agent.run.text);
    setCleaned(agent.run.text);
    setScreen('run');
  }

  function addContract(contract, fromSample = null) {
    setOriginal(contract);
    setSample(fromSample);
    setScreen('review');
  }

  function read(goal) {
    setScreen('run');
    agent.start(cleaned, withSaved(sample), goal);
  }

  function remove() {
    agent.remove();
    setOriginal('');
    setSample(null);
    setScreen('add');
  }

  return (
    <>
      <header className="top">
        <button type="button" className="brand" onClick={() => setScreen('add')} aria-label="Exit Fee Agent, start again">
          <span className="brand-tab" aria-hidden="true">↗</span> Exit Fee Agent
        </button>
        {step !== 'add' && (
          <button type="button" className="link" onClick={() => setScreen('add')}>
            Use another contract
          </button>
        )}
      </header>

      <main ref={main} tabIndex={-1}>
        {step === 'add' && (
          <AddContract
            onAdd={addContract}
            initial={sample ? '' : original}
            saved={run.phase === 'idle' ? null : { onOpen: open, onRemove: remove }}
          />
        )}
        {step === 'review' && (
          <Review
            original={original}
            isSample={Boolean(sample)}
            onBack={() => setScreen('add')}
            onNext={(text) => {
              setCleaned(text);
              setScreen('goal');
            }}
          />
        )}
        {step === 'goal' && (
          <Goal
            initial={(screen === 'run' ? run.goal : null) ?? sample?.goal}
            isSample={Boolean(sample)}
            error={screen === 'run' ? run.error : ''}
            submitLabel="Read it and work it out"
            onSubmit={read}
            onSkip={() => read(null)}
            onBack={() => setScreen('review')}
          />
        )}
        {step === 'edit-goal' && (
          <Goal
            initial={run.goal ?? { month: sample?.startAt, noticeServed: run.answers.noticeServed }}
            submitLabel="Work it out"
            onSubmit={(goal) => {
              setScreen('run');
              agent.setGoal(goal);
            }}
            onBack={() => setScreen('run')}
          />
        )}
        {step === 'reading' && (
          <div className="narrow" role="status">
            <h1>Reading your contract</h1>
            <p className="lead">
              Two AI models are reading it separately. This usually takes 5 to 20 seconds.
              {run.goal && ` Your goal: ${describeGoal(run.goal)}`}
            </p>
          </div>
        )}
        {step === 'disagree' && (
          <Disagree compared={run.compared} contractType={run.readings.first.contractType} onDecide={agent.decide} />
        )}
        {step === 'questions' && <Questions questions={run.questions} onDone={agent.answer} />}
        {step === 'results' && (
          <Results
            // Starts again when the agent settles on a change, to show it.
            key={`${run.id} ${run.rounds.length} ${run.rounds.at(-1)?.status} ${JSON.stringify(run.offer)}`}
            result={run.result}
            text={run.text}
            answers={run.answers}
            startAt={run.goal?.month ?? sample?.startAt ?? 6}
            served={dealOf(run).noticeServed}
            shown={shownDeal(run)}
            plan={
              <Plan
                goal={run.goal}
                rounds={run.rounds}
                contract={dealOf(run).terms}
                contractType={run.result.contractType}
                onEditGoal={() => setScreen('edit-goal')}
                onAnswer={agent.reopen}
                uncounted={run.result.uncounted?.length ?? 0}
                exampleReply={run.rounds.length === 1 && !run.asked.length ? sample?.reply : null}
                onReply={agent.reply}
                onOffer={agent.correctOffer}
              />
            }
            onWrite={agent.write}
          />
        )}
        {screen === 'run' && (
          <div className={step === 'results' ? 'after-results' : 'narrow after'}>
            <Trace run={run} open={busy} />
            {!busy && (
              <p className="small">
                This contract, with your details hidden, is saved in this browser only.{' '}
                <button type="button" className="link" onClick={remove}>
                  Delete this
                </button>
              </p>
            )}
          </div>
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
