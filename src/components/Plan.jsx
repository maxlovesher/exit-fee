import { useEffect, useRef, useState } from 'react';
import MessageBox from './MessageBox.jsx';
import { OfferForm, ReplyBox } from './Reply.jsx';
import { LIMITS } from '../lib/agents.js';
import { applyChanges, formatRs } from '../lib/maths.js';
import { describeChanges } from '../lib/message.js';
import { describeGoal, MAX_CUT, toChanges } from '../lib/negotiate.js';

const MESSAGE_BY = {
  ai: 'Written by AI. Our code checked its figures.',
  template: 'The AI did not give a usable message, so this is filled in from a template.',
};
const BUSY = ['running', 'reading'];

// What the agent decided for the goal, and the message to send. `contract` is
// the deal as first written; every offer and ask is a change to it.
export default function Plan({ goal, rounds, contract, contractType, exampleReply, uncounted = 0, onEditGoal, onAnswer, onReply, onOffer }) {
  const round = rounds.at(-1);
  const [fixing, setFixing] = useState(false);
  const top = useRef(null);
  const isReply = Boolean(round?.reply);

  // The reply is pasted at the bottom of this card, and answered at the top.
  useEffect(() => {
    if (isReply) top.current?.scrollIntoView({ block: 'start' });
  }, [isReply, round?.status]);

  if (!goal) {
    return (
      <section className="card plan">
        <h2>Is that more than you can afford?</h2>
        <p>Set a budget, and the agent looks for the smallest change that gets you under it.</p>
        <button type="button" className="primary" onClick={onEditGoal}>
          Set a budget
        </button>
      </section>
    );
  }
  if (!round) return null;

  const { status, cost, after, by, why, tried = [], message } = round;
  const busy = BUSY.includes(status) || (status === 'asked' && !message);
  const over = formatRs(cost - goal.budget);
  const deal = applyChanges(contract, round.offer ?? {});
  const asks = round.changes ? describeChanges(deal, applyChanges(deal, round.changes), contractType) : [];
  // After a new goal the rounds start again, but their offer still stands.
  const offered = Object.keys(round.offer ?? {}).length > 0;
  const nowCosts = isReply || offered ? 'With their offer, leaving then costs' : 'As written, leaving then costs';
  const title = {
    reading: 'Reading their reply',
    unread: 'Tell us what they offered',
    running: isReply ? 'Their offer is still too much' : 'Looking for a change that fits',
    asked: `Ask for ${asks.length === 1 ? `this one ${isReply ? 'more ' : ''}change` : `these ${asks.length} changes`}`,
    fits: uncounted ? 'What we counted fits your budget' : isReply || offered ? 'Their offer fits your budget' : 'It already fits your budget',
    impossible: 'No reasonable change gets you there',
    incomplete: 'We cannot check your budget yet',
    limit: `Stopped after ${LIMITS.rounds} rounds`,
  }[status];

  return (
    <section ref={top} className={`card plan is-${status}`} aria-labelledby="plan-title" aria-busy={busy}>
      <div className="card-head">
        <h2 id="plan-title">{title}</h2>
        {!busy && (
          <button type="button" className="link" onClick={onEditGoal}>
            Change your goal
          </button>
        )}
      </div>
      <p className="small">
        {rounds.length > 1 && `Round ${round.n}. `}Your goal: {describeGoal(goal)}
      </p>

      {isReply && !['reading', 'unread'].includes(status) && (
        <Offer round={round} contract={contract} contractType={contractType}>
          {status !== 'incomplete' && (
            <p className={status === 'fits' ? 'verdict is-good' : 'verdict'}>
              {nowCosts} <strong>{formatRs(cost)}</strong>.{' '}
              {status === 'fits' ? 'That is within your budget.' : <>That is <strong>{over}</strong> more than you can afford.</>}
            </p>
          )}
          {!busy && !fixing && (
            <button type="button" className="link" onClick={() => setFixing(true)}>
              Not what they said? Fix it
            </button>
          )}
        </Offer>
      )}
      {(status === 'unread' || fixing) && (
        <>
          {status === 'unread' && <p className="notice">{round.problem} Fill it in and the agent carries on.</p>}
          {status === 'unread' && <blockquote>{round.reply}</blockquote>}
          <OfferForm
            terms={applyChanges(contract, round.before)}
            contractType={contractType}
            offered={round.heard}
            onSave={(values) => {
              setFixing(false);
              onOffer(values);
            }}
            onCancel={status === 'unread' ? null : () => setFixing(false)}
          />
        </>
      )}

      <div role="status">
        {status === 'reading' && <p>The Reader is working out what they are offering.</p>}
        {status === 'running' && !isReply && <p>{nowCosts} {formatRs(cost)}, which is {over} too much. The agent is trying other terms.</p>}
        {status === 'running' && isReply && <p>The agent is looking for what to ask next.</p>}
        {status === 'fits' && uncounted > 0 && (
          <p>
            {nowCosts} at least {formatRs(cost)}. Check the {uncounted === 1 ? 'line' : `${uncounted} lines`} under “Not counted” before you
            sign. If {uncounted === 1 ? 'it applies' : 'they apply'} to you, leaving costs more and may not fit.
          </p>
        )}
        {status === 'fits' && !uncounted && (
          <p>
            {isReply
              ? 'You do not need to ask for anything else. Before you sign, make sure the new terms are in the contract itself.'
              : `${nowCosts} ${formatRs(cost)}. You do not need to ask for anything.`}
          </p>
        )}
        {status === 'incomplete' && (
          <>
            <p>A figure is missing, so the real cost could be higher than {formatRs(cost)}.</p>
            <button type="button" className="secondary" onClick={onAnswer}>
              Fill in what is missing
            </button>
          </>
        )}
        {status === 'impossible' && (
          <p>
            {!isReply && `${nowCosts} ${formatRs(cost)}. `}
            Even the most we would {isReply ? 'still ' : ''}ask for leaves {formatRs(round.lowest)}. We do not ask to cut any figure by
            more than {MAX_CUT * 100}%{isReply && ', or ask again for something they turned down'}.{' '}
            {round.fitsFrom === null ? 'Try a higher budget or more notice.' : `This deal first fits your budget at month ${round.fitsFrom}.`}
          </p>
        )}
        {status === 'limit' && (
          <p>
            More asking is unlikely to be worth it for you. You can take this offer, walk away, or change your goal and start
            again from their latest offer.
          </p>
        )}
      </div>

      {status === 'asked' && !fixing && (
        <>
          <ul className="asks">
            {asks.map((c) => (
              <li key={`${c.label}-${c.field}`}>
                {c.label}: <s>{c.from}</s> <strong>{c.to}</strong>
              </li>
            ))}
          </ul>
          <p>
            Leaving would then cost <strong>{formatRs(after)}</strong> instead of {formatRs(cost)}. That is within your{' '}
            {formatRs(goal.budget)}.
          </p>
          {why && (
            <p>
              <strong>The AI’s reason:</strong> {why}
            </p>
          )}
          {tried.length > 0 && (
            <details>
              <summary>What else it tried</summary>
              <ul className="tried">
                {tried.map((t) => (
                  <li key={t.said}>
                    <span>{t.said}</span>
                    <span>
                      {formatRs(t.total)}, {t.fits ? 'fits' : 'too much'}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p className="small">
            {by === 'ai'
              ? 'Chosen by the AI. Our code worked out the cost and confirmed that it fits.'
              : 'The AI could not finish this, so our own search found it. No AI chose this change.'}
          </p>
          <div className="ask">
            {message ? (
              <MessageBox id="plan-message" text={message.text} by={MESSAGE_BY[message.by]} />
            ) : (
              <p role="status">Writing your message…</p>
            )}
          </div>
          {message && <ReplyBox example={exampleReply} onRead={onReply} />}
        </>
      )}

      {rounds.length > 1 && (
        <details>
          <summary>Earlier rounds</summary>
          <ol className="rounds">
            {rounds.slice(0, -1).map((r) => {
              const then = applyChanges(contract, r.offer ?? {});
              const asked = r.changes ? describeChanges(then, applyChanges(then, r.changes), contractType) : [];
              return (
                <li key={r.n}>
                  <strong>Round {r.n}.</strong> {r.reply ? 'Their offer' : 'The contract'} cost {formatRs(r.cost)}. You asked for{' '}
                  {asked.map((c) => `${c.label.toLowerCase()} ${c.to}, not ${c.from}`).join(' and ')}, which would cost {formatRs(r.after)}.
                </li>
              );
            })}
          </ol>
        </details>
      )}
    </section>
  );
}

// What they changed, with the sentence it came from.
function Offer({ round, contract, contractType, children }) {
  const { before, heard, stance, other, readBy } = round;
  const was = applyChanges(contract, before);
  const lines = heard.map((h) => ({ ...h, ...describeChanges(was, applyChanges(was, toChanges([h])), contractType)[0] }));
  const quotes = [...new Set(heard.map((h) => h.quote).filter(Boolean))];
  return (
    <div className="offer">
      <h3>{readBy === 'you' ? 'Their offer, as you filled it in' : stance === 'accepted' ? 'They agreed' : 'Their offer'}</h3>
      {lines.length ? (
        <ul>
          {lines.map((l) => (
            <li key={`${l.clause}-${l.field}`}>
              {l.label}: <s>{l.from}</s> <strong>{l.to}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p>They are not changing anything.</p>
      )}
      {quotes.map((q) => (
        <blockquote key={q}>{q}</blockquote>
      ))}
      {children}
      {other.length > 0 && (
        <div className="notice">
          <strong>Not counted here.</strong> They also wrote this, which may cost you more:
          <ul>
            {other.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
