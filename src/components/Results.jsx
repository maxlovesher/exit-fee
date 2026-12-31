import { useMemo, useState } from 'react';
import ChangeDeal from './ChangeDeal.jsx';
import ContractText from './ContractText.jsx';
import ExitChart from './ExitChart.jsx';
import {
  addDays, addMonths, applyChanges, costSeries, daysBetween, exitCost, formatRs, horizonMonths, labelFor, monthsBetween,
  parseDate, toISO,
} from '../lib/maths.js';

const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function today() {
  const now = new Date();
  return toISO(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

// `plan` sits under the total. `shown` is the change to start with, if there is
// one: { changes, label }.
export default function Results({ result, text, answers, startAt, served, shown, plan, onWrite }) {
  const { contractType, dropped, source, held = [], uncounted: missed = [] } = result;
  const rental = contractType === 'rental';
  // Figures the user filled in for clauses that left them out.
  const terms = useMemo(() => applyChanges(result.terms, answers.terms ?? {}), [result, answers]);

  const [startDate, setStartDate] = useState(today);
  const [day, setDay] = useState(() => daysBetween(startDate, addMonths(startDate, startAt)));
  const [monthly, setMonthly] = useState(result.monthly?.amount ?? answers.monthly ?? null);
  const [noticeServed, setNoticeServed] = useState(served);
  const [first] = useState(shown);
  const [changes, setChanges] = useState(first?.changes ?? {});
  const [active, setActive] = useState(null);

  const changed = useMemo(() => applyChanges(terms, changes), [terms, changes]);
  const hasChanges = Object.keys(changes).length > 0;
  const months = Math.max(horizonMonths(terms, changed), startAt + 1);

  const before = useMemo(
    () => costSeries(terms, { startDate, months, monthly, noticeServed }),
    [terms, startDate, months, monthly, noticeServed],
  );
  const after = useMemo(
    () => (hasChanges ? costSeries(changed, { startDate, months, monthly, noticeServed }) : null),
    [hasChanges, changed, startDate, months, monthly, noticeServed],
  );

  if (!terms.length) {
    return (
      <div className="narrow">
        <h1>{missed.length ? 'We could not work out the cost' : 'No exit costs found'}</h1>
        <p className="lead">
          {missed.length
            ? 'The AI found no cost, but the lines below look like one. Do not take this to mean that leaving is free.'
            : dropped.length
            ? 'The AI suggested some costs, but none of them matched the contract text, so we left them out.'
            : 'We found no clause that charges you for leaving. Check that you added the whole contract, including any annexures.'}
        </p>
        <SecondCheck check={result.check} />
        <Missed lines={missed} />
        <Held lines={held} />
        <Dropped dropped={dropped} contractType={contractType} />
      </div>
    );
  }

  const at = Math.min(day, before.length - 1);
  const leaveDate = addDays(startDate, at);
  const month = monthsBetween(startDate, leaveDate);
  const { total, lines, complete } = exitCost(terms, { month, monthly, noticeServed });
  const changedTotal = exitCost(changed, { month, monthly, noticeServed }).total;
  const maxNotice = Math.max(0, ...terms.filter((t) => t.kind === 'notice').map((t) => t.days ?? 0));

  const dayOfMonth = (m) => daysBetween(startDate, addMonths(startDate, m));
  const describe = (d) => {
    const date = addDays(startDate, d);
    const whole = Math.floor(monthsBetween(startDate, date));
    const rest = d - dayOfMonth(whole);
    if (!rest) return `Month ${whole}`;
    return whole ? `Month ${whole}, day ${rest}` : `Day ${rest}`;
  };
  const jump = (to) => setDay(dayOfMonth(Math.min(months, Math.max(0, to))));

  function changeStart(value) {
    if (!value) return;
    // Stay on "month 6" rather than on the same number of days.
    setDay(
      month % 1 === 0
        ? daysBetween(value, addMonths(value, month))
        : Math.min(at, daysBetween(value, addMonths(value, months))),
    );
    setStartDate(value);
  }

  return (
    <div className="results">
      <div className="main-col">
        {source === 'saved' && (
          <p className="notice">
            <strong>Saved example.</strong> These terms were prepared by hand, not read live by the AI. The maths and the
            clause check are real.
          </p>
        )}
        <SecondCheck check={result.check} />
        <Missed lines={missed} />
        <Held lines={held} />
        {contractType === 'other' && (
          <p className="notice">
            This does not look like a job offer or a rental agreement, so some costs may be missing.
          </p>
        )}

        <div className="sign-group">
          <section className="sign" aria-labelledby="total">
            <span className="sign-tab">Exit at {describe(at).replace('M', 'm').replace('D', 'd')}</span>
            <div className="sign-face">
              <h1 id="total">
                <span>Leave on {dateFormat.format(parseDate(leaveDate))} and pay</span>
                <strong>
                  {(!complete || missed.length > 0) && <em>At least </em>}
                  {formatRs(total)}
                </strong>
              </h1>
            </div>
          </section>
          {hasChanges && (
            <p className="plate">
              {first && changes === first.changes ? first.label : 'With your change'} <strong>{formatRs(changedTotal)}</strong>
              {total !== changedTotal && (
                <span>
                  {formatRs(Math.abs(total - changedTotal))} {changedTotal < total ? 'less' : 'more'}
                </span>
              )}
            </p>
          )}
        </div>

        {plan}

        <section className="card" aria-label="Exit cost by day">
          <ExitChart {...{ before, after, months, dayOfMonth, describe }} day={at} onDay={setDay} />
          <div className="row steps">
            <button type="button" className="secondary" disabled={at === 0} onClick={() => jump(Math.ceil(month) - 1)}>
              1 month earlier
            </button>
            <button
              type="button"
              className="secondary"
              disabled={at === before.length - 1}
              onClick={() => jump(Math.floor(month) + 1)}
            >
              1 month later
            </button>
          </div>
          <div className="settings">
            <div className="field">
              <label htmlFor="start">{rental ? 'You move in on' : 'You join on'}</label>
              <input id="start" type="date" value={startDate} onChange={(e) => changeStart(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="monthly">{rental ? 'Monthly rent (Rs)' : 'Monthly salary (Rs)'}</label>
              <input
                id="monthly"
                type="number"
                inputMode="numeric"
                min={0}
                value={monthly ?? ''}
                onChange={(e) => setMonthly(e.target.value === '' ? null : Math.max(0, Number(e.target.value)))}
              />
            </div>
            {maxNotice > 0 && (
              <div className="field">
                <label htmlFor="served">Notice you can {rental ? 'give' : 'serve'} (days)</label>
                <input
                  id="served"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={maxNotice}
                  value={noticeServed}
                  onChange={(e) => setNoticeServed(Math.max(0, Number(e.target.value)))}
                />
              </div>
            )}
          </div>
        </section>

        <section className="card" aria-labelledby="why">
          <h2 id="why">Where it comes from</h2>
          <ul className="lines">
            {lines.map(({ term, cost, how }) => (
              <li key={term.id} className={cost === 0 ? 'is-zero' : ''}>
                <button
                  type="button"
                  aria-expanded={active === term.id}
                  onClick={() => setActive(active === term.id ? null : term.id)}
                >
                  <span className="line-name">{labelFor(term, contractType)}</span>
                  <span className="line-cost">{cost === null ? 'Not known' : formatRs(cost)}</span>
                  <span className="line-how">{how}</span>
                  <span className="line-more">{active === term.id ? 'Hide clause' : 'Show clause'}</span>
                </button>
                {active === term.id && (
                  <div className="line-quotes">
                    {term.spans.map((s) => (
                      <blockquote key={s.start}>{s.text}</blockquote>
                    ))}
                    {answers.terms?.[term.id] && <p className="small">Includes a figure you gave us.</p>}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <Dropped dropped={dropped} contractType={contractType} />
          <details>
            <summary>See the cost month by month</summary>
            <table>
              <thead>
                <tr>
                  <th scope="col">Leave after</th>
                  <th scope="col">As written</th>
                  {hasChanges && <th scope="col">With your change</th>}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: months + 1 }, (_, m) => (
                  <tr key={m}>
                    <th scope="row">{count(m, 'month')}</th>
                    <td>{formatRs(before[dayOfMonth(m)].total)}</td>
                    {after && <td>{formatRs(after[dayOfMonth(m)].total)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </section>

        <ChangeDeal
          {...{ terms, changed, changes, setChanges, contractType, monthly, noticeServed, onWrite }}
          month={Math.round(month)}
        />
      </div>

      <ContractText text={text} terms={terms} active={active} />
    </div>
  );
}

// Says plainly whether a second model really checked this.
// Found by code, not by the AI, so a trick in the contract cannot hide them.
function Missed({ lines }) {
  if (!lines.length) return null;
  return (
    <div className="notice">
      <strong>Not counted.</strong> {lines.length === 1 ? 'This line also seems' : 'These lines also seem'} to be about paying when you
      leave. Check {lines.length === 1 ? 'it' : 'them'} yourself:
      <ul>
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </div>
  );
}

function Held({ lines }) {
  if (!lines.length) return null;
  return (
    <div className="notice">
      <strong>This contract has text written to an AI, not to you.</strong> We did not show it to ours. Ask why it is there:
      <ul>
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </div>
  );
}

function SecondCheck({ check }) {
  if (check.status === 'agreed') {
    return (
      <p className="notice is-good">
        <strong>Checked twice.</strong> Two AI models read the contract separately and{' '}
        {check.agreed ? `agreed on ${check.agreed === 1 ? 'the cost' : `all ${check.agreed} costs`}.` : 'neither found a cost.'}
      </p>
    );
  }
  if (check.status === 'differed') {
    return (
      <p className="notice">
        <strong>Checked twice.</strong> Two AI models agreed on {count(check.agreed, 'cost')} and differed on{' '}
        {count(check.differences, 'point')}, which you settled.
        {check.unsure > 0 && ' Where you were not sure, the higher cost is counted.'}
      </p>
    );
  }
  return (
    <p className="notice">
      <strong>{check.status === 'single' ? 'Read once.' : 'Second check not available.'}</strong>{' '}
      {check.status === 'single' ? 'Only one of our two AI models answered' : 'Only one reading was used'}, so compare the
      clauses with your contract yourself.
    </p>
  );
}

function Dropped({ dropped, contractType }) {
  if (!dropped.length) return null;
  return (
    <div className="notice">
      <strong>
        {count(dropped.length, 'cost')} left out of the total.
      </strong>{' '}
      The AI suggested {dropped.length === 1 ? 'it' : 'them'}, but the check against the contract failed twice:
      <ul>
        {dropped.map((d, i) => (
          <li key={i}>
            {labelFor({ kind: d.kind ?? 'Unnamed cost' }, contractType)}. {d.reason}
          </li>
        ))}
      </ul>
    </div>
  );
}
