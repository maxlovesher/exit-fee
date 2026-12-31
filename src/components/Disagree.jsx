import { useState } from 'react';
import { formatRs, isNumber, labelFor } from '../lib/maths.js';

const round = (n) => Math.round(n * 100) / 100;

function figures(term) {
  return [
    isNumber(term.amount) && formatRs(term.amount),
    isNumber(term.monthsOfPay) && `${round(term.monthsOfPay)} month${term.monthsOfPay === 1 ? '' : 's'} of pay or rent`,
    isNumber(term.days) && `${term.days} days`,
    isNumber(term.fromMonth) && `from month ${round(term.fromMonth)}`,
    isNumber(term.untilMonth) && `until month ${round(term.untilMonth)}`,
  ].filter(Boolean);
}

const HEADINGS = {
  figures: 'The figures are different',
  kind: 'They read this clause differently',
  only_first: 'Only the first reading found this',
  only_second: 'Only the second reading found this',
  monthly: 'The monthly pay or rent is different',
};

function describe(d, side, contractType) {
  const found = d[side];
  if (d.type === 'monthly') {
    return found
      ? { title: `${formatRs(found.amount)} a month`, quotes: [found.span.text] }
      : { title: 'The contract does not say', quotes: [] };
  }
  if (!found) return { title: 'Not a cost, leave it out', quotes: [] };
  return {
    title: [labelFor(found, contractType), ...figures(found)].join(', '),
    quotes: found.spans.map((s) => s.text),
  };
}

// Shown only where the Reader and the Checker differ. The person decides.
export default function Disagree({ compared, contractType, onDecide }) {
  const { agreed, differences } = compared;
  const [choices, setChoices] = useState({});
  const left = differences.filter((d) => !choices[d.id]).length;

  function submit(event) {
    event.preventDefault();
    if (!left) onDecide(choices);
  }

  return (
    <form className="narrow" onSubmit={submit}>
      <h1>{differences.length === 1 ? 'Please settle one point' : `Please settle ${differences.length} points`}</h1>
      <p className="lead">
        Two AI models read your contract separately.{' '}
        {agreed.length > 0 && `They agree on ${agreed.length} cost${agreed.length === 1 ? '' : 's'}. `}
        Here they differ, so read the clause and choose what it says.
      </p>
      {differences.map((d) => (
        <fieldset key={d.id} className="card differ">
          <legend>{HEADINGS[d.type]}</legend>
          {['first', 'second'].map((side) => {
            const { title, quotes } = describe(d, side, contractType);
            return (
              <label key={side} className="option">
                <input
                  type="radio"
                  name={d.id}
                  checked={choices[d.id] === side}
                  onChange={() => setChoices({ ...choices, [d.id]: side })}
                />
                <span>
                  <span className="small">{side === 'first' ? 'First reading' : 'Second reading'}</span>
                  <strong>{title}</strong>
                  {quotes.map((q) => (
                    <q key={q}>{q}</q>
                  ))}
                </span>
              </label>
            );
          })}
          <label className="option">
            <input
              type="radio"
              name={d.id}
              checked={choices[d.id] === 'unsure'}
              onChange={() => setChoices({ ...choices, [d.id]: 'unsure' })}
            />
            <span>
              <strong>Not sure</strong>
              <span className="small">We count the higher cost, so the total is not too low.</span>
            </span>
          </label>
        </fieldset>
      ))}
      <div className="row">
        <button type="submit" className="primary" disabled={left > 0}>
          Continue
        </button>
        {left > 0 && <span className="small">{left} left to choose</span>}
      </div>
    </form>
  );
}
