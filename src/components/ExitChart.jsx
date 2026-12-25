import { useEffect, useMemo, useRef, useState } from 'react';
import { formatRs } from '../lib/maths.js';

const HEIGHT = 220;
const PAD = { top: 16, right: 18, bottom: 28, left: 66 };
const THUMB = 28;

function niceMax(value) {
  if (value <= 0) return 1000;
  const size = 10 ** Math.floor(Math.log10(value));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((n) => n * size).find((n) => n >= value);
}

// Cost for every day, with the slider lined up under it.
export default function ExitChart({ before, after, months, day, onDay, dayOfMonth, describe }) {
  const box = useRef(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  const lastDay = before.length - 1;
  const top = niceMax(Math.max(...before.map((p) => p.total), ...(after ?? []).map((p) => p.total)));
  const plotW = Math.max(100, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (d) => PAD.left + (d / lastDay) * plotW;
  const y = (v) => PAD.top + plotH - (v / top) * plotH;

  const line = (points) => points.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)} ${y(p.total).toFixed(1)}`).join('');
  const paths = useMemo(
    () => ({ before: line(before), after: after && line(after) }),
    [before, after, width, top], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const room = Math.max(2, Math.floor(plotW / 46));
  const step = [1, 2, 3, 6, 12, 24].find((s) => months / s <= room) ?? 24;
  const ticks = [];
  for (let m = 0; m <= months; m += step) ticks.push(m);

  const dayAt = (event) => {
    const left = box.current.getBoundingClientRect().left;
    const ratio = (event.clientX - left - PAD.left) / plotW;
    return Math.round(Math.min(1, Math.max(0, ratio)) * lastDay);
  };

  const tip = hover !== null && hover !== day ? hover : null;

  return (
    <div className="chart" ref={box}>
      {after && (
        <ul className="legend">
          <li><i className="key before" /> As written</li>
          <li><i className="key after" /> With your change</li>
        </ul>
      )}
      <div className="plot">
        <svg
          width={width}
          height={HEIGHT}
          aria-hidden="true"
          onPointerMove={(e) => (e.buttons ? onDay(dayAt(e)) : setHover(dayAt(e)))}
          onPointerDown={(e) => {
            setHover(null);
            onDay(dayAt(e));
          }}
          onPointerLeave={() => setHover(null)}
        >
          <rect width={width} height={HEIGHT} fill="transparent" />
          {[0, top / 2, top].map((v) => (
            <g key={v}>
              <line className="grid" x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} />
              <text className="tick" x={PAD.left - 10} y={y(v) + 4} textAnchor="end">
                {v === 0 ? '0' : formatRs(v).slice(3)}
              </text>
            </g>
          ))}
          {ticks.map((m) => (
            <text key={m} className="tick" x={x(dayOfMonth(m))} y={HEIGHT - 8} textAnchor="middle">
              {m === 0 ? 'Start' : m}
            </text>
          ))}
          {tip !== null && <line className="hover-line" x1={x(tip)} x2={x(tip)} y1={PAD.top} y2={PAD.top + plotH} />}
          <line className="now-line" x1={x(day)} x2={x(day)} y1={PAD.top} y2={PAD.top + plotH} />
          <path className="series before" d={paths.before} />
          {after && <path className="series after" d={paths.after} />}
          <circle className="dot before" cx={x(day)} cy={y(before[day].total)} r="6" />
          {after && <circle className="dot after" cx={x(day)} cy={y(after[day].total)} r="6" />}
        </svg>
        {tip !== null && (
          <div className="tip" style={{ left: Math.min(Math.max(x(tip), 80), width - 80) }}>
            <span>{describe(tip)}</span>
            <b><i className="key before" /> {formatRs(before[tip].total)}</b>
            {after && <b><i className="key after" /> {formatRs(after[tip].total)}</b>}
          </div>
        )}
      </div>
      <div className="axis-name">Months since you start</div>
      <input
        type="range"
        className="road"
        min={0}
        max={lastDay}
        value={day}
        onChange={(e) => onDay(Number(e.target.value))}
        aria-label="Day you leave"
        aria-valuetext={`${describe(day)}, ${formatRs(before[day].total)}${after ? `, or ${formatRs(after[day].total)} with your change` : ''}`}
        style={{ marginLeft: PAD.left - THUMB / 2, width: plotW + THUMB }}
      />
    </div>
  );
}
