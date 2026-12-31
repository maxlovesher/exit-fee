// What the agent works towards: when they might leave, and what they can afford.
export default function Goal({ initial, isSample, error, submitLabel, onSubmit, onSkip, onBack }) {
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (name) => (form.get(name) === '' ? null : Number(form.get(name)));
    onSubmit({ month: read('month'), budget: read('budget'), noticeServed: read('noticeServed') });
  }

  return (
    <form className="narrow" onSubmit={submit}>
      <h1>What do you need?</h1>
      <p className="lead">
        The agent works out what leaving would cost. If it is more than you can afford, it looks for the smallest change that
        fixes it and writes the message asking for it.
      </p>
      <div className="card">
        <div className="field question">
          <label htmlFor="goal-month">When might you leave?</label>
          <div className="row">
            <span aria-hidden="true">After</span>
            <input id="goal-month" name="month" type="number" inputMode="numeric" min={0} max={119} step={1} required defaultValue={initial?.month ?? ''} />
            <span>months</span>
          </div>
        </div>
        <div className="field question">
          <label htmlFor="goal-budget">What is the most you could pay to leave?</label>
          <div className="row">
            <span aria-hidden="true">Rs</span>
            <input id="goal-budget" name="budget" type="number" inputMode="numeric" min={0} step={1} required defaultValue={initial?.budget ?? ''} />
          </div>
        </div>
        <div className="field question">
          <label htmlFor="goal-notice">How many days of notice could you give?</label>
          <div className="row">
            <input id="goal-notice" name="noticeServed" type="number" inputMode="numeric" min={0} step={1} defaultValue={initial?.noticeServed ?? ''} aria-describedby="goal-notice-help" />
            <span>days</span>
          </div>
          <span id="goal-notice-help" className="small">
            {onSkip
              ? 'Leave this empty if you are not sure. We ask again if the contract has a notice period.'
              : 'If you leave this empty, we use your earlier answer, or count no notice at all.'}
          </span>
        </div>
      </div>
      {isSample && <p className="small">These figures are filled in for the sample. Change any of them.</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button type="submit" className="primary">
          {submitLabel}
        </button>
        {onSkip && (
          <button type="button" className="secondary" onClick={onSkip}>
            Just show me the cost
          </button>
        )}
        <button type="button" className="secondary" onClick={onBack}>
          Back
        </button>
      </div>
    </form>
  );
}
