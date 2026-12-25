import { useEffect, useRef } from 'react';

// The contract, with every clause that costs money marked.
export default function ContractText({ text, terms, active }) {
  const pane = useRef(null);

  useEffect(() => {
    const mark = pane.current?.querySelector('mark.is-active');
    if (mark) pane.current.scrollTo({ top: mark.offsetTop - 60, behavior: 'smooth' });
  }, [active]);

  const cuts = new Set([0, text.length]);
  terms.forEach((t) => t.spans.forEach((s) => cuts.add(s.start).add(s.end)));
  const points = [...cuts].sort((a, b) => a - b);

  return (
    <section className="card contract" aria-labelledby="contract-title">
      <h2 id="contract-title">The contract</h2>
      <div className="contract-text" ref={pane} tabIndex={0} role="region" aria-label="Contract text">
        {points.slice(0, -1).map((start, i) => {
          const end = points[i + 1];
          const owners = terms.filter((t) => t.spans.some((s) => s.start <= start && s.end >= end));
          const part = text.slice(start, end);
          if (!owners.length) return part;
          return (
            <mark key={start} className={owners.some((t) => t.id === active) ? 'is-active' : ''}>
              {part}
            </mark>
          );
        })}
      </div>
    </section>
  );
}
