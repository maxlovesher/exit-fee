// At most three questions about figures the contract left out.
export default function Questions({ questions, onDone }) {
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const answers = { terms: {} };
    questions.forEach((q, i) => {
      const raw = form.get(`q${i}`);
      const value = Number(raw);
      if (!raw || !Number.isFinite(value) || value < 0) return;
      if (q.termId) answers.terms[q.termId] = { ...answers.terms[q.termId], [q.about]: value };
      else answers[q.about] = value;
    });
    onDone(answers);
  }

  const unit = { monthly: 'Rs a month', amount: 'Rs', untilMonth: 'months', days: 'days', noticeServed: 'days' };

  return (
    <form className="narrow" onSubmit={submit}>
      <h1>{questions.length === 1 ? 'One quick question' : `${questions.length} quick questions`}</h1>
      <p className="lead">The contract does not say this, and it changes the total. You can change your answer later.</p>
      <div className="card">
        {questions.map((q, i) => (
          <div className="field question" key={`${q.about}-${q.termId ?? ''}`}>
            <label htmlFor={`q${i}`}>{q.question}</label>
            <div className="row">
              <input id={`q${i}`} name={`q${i}`} type="number" inputMode="numeric" min={0} step="any" autoFocus={i === 0} />
              <span aria-hidden="true">{unit[q.about]}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="row">
        <button type="submit" className="primary">
          Show my exit cost
        </button>
        <button type="button" className="secondary" onClick={() => onDone({ terms: {} })}>
          Skip
        </button>
      </div>
    </form>
  );
}
