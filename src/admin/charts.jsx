/* eslint-disable react/prop-types, react-refresh/only-export-components */
import { useEffect, useRef, useState } from "react";

/* Chart colors (validated for colour-blind separation against the white card surface):
 * series-1 green = collected / main series, series-2 gold = pending. Gold is under 3:1
 * contrast, so every chart that uses it ships a legend and a table view. */
export const VIZ = {
  series1: "#25875a",
  series2: "#d08a1c",
};

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/** Rounded max and evenly spaced ticks: 0, step, 2·step ... */
function niceScale(max, count = 4) {
  if (max <= 0) return { top: 1, ticks: [0, 1] };
  const rough = max / count;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= rough);
  const top = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(v);
  return { top, ticks };
}

const PAD = { top: 14, right: 14, bottom: 28, left: 52 };

/** Sits inside the plot, to the right of the hovered point (left of it near the right edge). */
function Tooltip({ x, width, children }) {
  const w = 190;
  const gap = 14;
  const left = x + gap + w <= width ? x + gap : Math.max(x - gap - w, 0);
  return (
    <div className="adm-viz-tooltip" style={{ left, width: w, top: PAD.top }} role="status">
      {children}
    </div>
  );
}

function Axes({ ticks, top, plotW, plotH, formatAxis, xLabels }) {
  return (
    <g>
      {ticks.map((t) => {
        const y = PAD.top + plotH * (1 - t / top);
        return (
          <g key={t}>
            <line x1={PAD.left} x2={PAD.left + plotW} y1={y} y2={y} className="adm-viz-grid" />
            <text x={PAD.left - 8} y={y} dy="0.32em" textAnchor="end" className="adm-viz-axis">
              {formatAxis(t)}
            </text>
          </g>
        );
      })}
      {xLabels.map(({ x, label }) => (
        <text key={`${label}-${x}`} x={x} y={PAD.top + plotH + 18} textAnchor="middle" className="adm-viz-axis">
          {label}
        </text>
      ))}
    </g>
  );
}

/** Single-series line + soft area, with crosshair tooltip. data: [{ label, fullLabel?, value }] */
export function AreaChart({ data, format, formatAxis = format, height = 240, color = VIZ.series1, seriesName, partialLast = false }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const n = data.length;
  const plotW = Math.max(width - PAD.left - PAD.right, 10);
  const plotH = height - PAD.top - PAD.bottom;
  const { top, ticks } = niceScale(Math.max(...data.map((d) => d.value), 0));
  const x = (i) => PAD.left + (n === 1 ? plotW / 2 : (i * plotW) / (n - 1));
  const y = (v) => PAD.top + plotH * (1 - v / top);

  const toPath = (points) => points.map((d, i) => `${i ? "L" : "M"}${x(d.i)},${y(d.value)}`).join("");
  const indexed = data.map((d, i) => ({ ...d, i }));
  const line = toPath(indexed);
  const area = `${line}L${x(n - 1)},${PAD.top + plotH}L${x(0)},${PAD.top + plotH}Z`;
  // An unfinished last period (e.g. this month so far) is drawn dashed so its dip doesn't read as a drop.
  const solid = partialLast && n > 1 ? toPath(indexed.slice(0, -1)) : line;
  const dashed = partialLast && n > 1 ? toPath(indexed.slice(-2)) : null;
  const every = Math.max(1, Math.ceil(n / Math.max(plotW / 52, 1)));
  const xLabels = data
    .map((d, i) => ({ x: x(i), label: d.label, i }))
    .filter(({ i }) => i % every === 0 || i === n - 1);

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const i = Math.round(((px - PAD.left) / plotW) * (n - 1));
    setHover(Math.min(Math.max(i, 0), n - 1));
  };

  const h = hover !== null ? data[hover] : null;

  return (
    <div ref={ref} className="adm-viz" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
          <Axes ticks={ticks} top={top} plotW={plotW} plotH={plotH} formatAxis={formatAxis} xLabels={xLabels} />
          <path d={area} fill={color} opacity="0.1" />
          <path d={solid} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {dashed && <path d={dashed} fill="none" stroke={color} strokeWidth="2" strokeDasharray="4 4" strokeLinecap="round" />}
          {h && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} className="adm-viz-crosshair" />
              <circle cx={x(hover)} cy={y(h.value)} r="5" fill={color} stroke="#fff" strokeWidth="2" />
            </g>
          )}
          <rect x={PAD.left} y={PAD.top} width={plotW} height={plotH} fill="transparent" />
        </svg>
      )}
      {h && (
        <Tooltip x={x(hover)} width={width}>
          <div className="adm-viz-tooltip__title">{h.fullLabel || h.label}</div>
          <div className="adm-viz-tooltip__row">
            <span className="adm-swatch" style={{ background: color }} />
            <span>{seriesName}</span>
            <strong>{format(h.value)}</strong>
          </div>
        </Tooltip>
      )}
    </div>
  );
}

function topRoundedRect(x, y, w, h, r) {
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

/** Stacked columns. data: [{ label, fullLabel?, values: { key: number } }], series: [{ key, label, color }] (bottom → top) */
export function StackedBarChart({ data, series, format, formatAxis = format, height = 260 }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const n = data.length;
  const plotW = Math.max(width - PAD.left - PAD.right, 10);
  const plotH = height - PAD.top - PAD.bottom;
  const totals = data.map((d) => series.reduce((s, sr) => s + (d.values[sr.key] || 0), 0));
  const { top, ticks } = niceScale(Math.max(...totals, 0));
  const band = plotW / n;
  const barW = Math.min(40, band * 0.62);
  const cx = (i) => PAD.left + band * i + band / 2;
  const every = Math.max(1, Math.ceil(n / Math.max(plotW / 44, 1)));
  const xLabels = data.map((d, i) => ({ x: cx(i), label: d.label, i })).filter(({ i }) => i % every === 0);
  const GAP = 2;

  return (
    <div ref={ref} className="adm-viz" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} onPointerLeave={() => setHover(null)}>
          <Axes ticks={ticks} top={top} plotW={plotW} plotH={plotH} formatAxis={formatAxis} xLabels={xLabels} />
          {data.map((d, i) => {
            let base = PAD.top + plotH;
            const visible = series.filter((sr) => (d.values[sr.key] || 0) > 0);
            return (
              <g key={d.label} opacity={hover === null || hover === i ? 1 : 0.45}>
                {visible.map((sr, si) => {
                  const full = (plotH * d.values[sr.key]) / top;
                  const isTop = si === visible.length - 1;
                  const hgt = Math.max(full - (si > 0 ? GAP : 0), 1);
                  const yTop = base - (si > 0 ? GAP : 0) - hgt;
                  const el = isTop ? (
                    <path key={sr.key} d={topRoundedRect(cx(i) - barW / 2, yTop, barW, hgt, 4)} fill={sr.color} />
                  ) : (
                    <rect key={sr.key} x={cx(i) - barW / 2} y={yTop} width={barW} height={hgt} fill={sr.color} />
                  );
                  base = yTop;
                  return el;
                })}
                <rect
                  x={PAD.left + band * i}
                  y={PAD.top}
                  width={band}
                  height={plotH}
                  fill="transparent"
                  onPointerEnter={() => setHover(i)}
                  onPointerDown={() => setHover(i)}
                />
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && (
        <Tooltip x={cx(hover)} width={width}>
          <div className="adm-viz-tooltip__title">{data[hover].fullLabel || data[hover].label}</div>
          {[...series].reverse().map((sr) => (
            <div key={sr.key} className="adm-viz-tooltip__row">
              <span className="adm-swatch" style={{ background: sr.color }} />
              <span>{sr.label}</span>
              <strong>{format(data[hover].values[sr.key] || 0)}</strong>
            </div>
          ))}
          <div className="adm-viz-tooltip__row adm-viz-tooltip__total">
            <span />
            <span>Total</span>
            <strong>{format(totals[hover])}</strong>
          </div>
        </Tooltip>
      )}
    </div>
  );
}

/** Ranked horizontal bars with the value written on each row. rows: [{ label, value, note? }] */
export function BarList({ rows, format, color = VIZ.series1 }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="adm-barlist">
      {rows.map((r) => (
        <li key={r.label} className="adm-barlist__row">
          <div className="adm-barlist__head">
            <span className="adm-barlist__label">{r.label}</span>
            <span className="adm-barlist__value">
              {format(r.value)}
              {r.note && <span className="adm-barlist__note"> · {r.note}</span>}
            </span>
          </div>
          <div className="adm-barlist__track">
            <div className="adm-barlist__bar" style={{ width: `${(r.value / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Legend({ series }) {
  return (
    <div className="adm-legend">
      {series.map((s) => (
        <span key={s.key} className="adm-legend__item">
          <span className="adm-swatch" style={{ background: s.color }} />
          {s.label}
        </span>
      ))}
    </div>
  );
}

/** Card wrapper with a Chart / Table switch so the numbers are always readable as text. */
export function ChartCard({ title, subtitle, action, table, children, className = "" }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className={`adm-card ${className}`}>
      <header className="adm-card__head">
        <div>
          <h2 className="adm-card__title">{title}</h2>
          {subtitle && <p className="adm-card__sub">{subtitle}</p>}
        </div>
        <div className="adm-card__tools">
          {action}
          {table && (
            <div className="adm-seg" role="group" aria-label="Display as">
              <button type="button" className={!asTable ? "is-on" : ""} onClick={() => setAsTable(false)}>
                <i className="bi bi-bar-chart" /> <span className="visually-hidden">Chart</span>
              </button>
              <button type="button" className={asTable ? "is-on" : ""} onClick={() => setAsTable(true)}>
                <i className="bi bi-table" /> <span className="visually-hidden">Table</span>
              </button>
            </div>
          )}
        </div>
      </header>
      {asTable && table ? (
        <div className="adm-table-wrap">
          <table className="adm-table adm-table--compact">
            <thead>
              <tr>
                {table.columns.map((c, i) => (
                  <th key={c} className={i ? "text-end" : ""}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci} className={ci ? "text-end" : ""}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}
