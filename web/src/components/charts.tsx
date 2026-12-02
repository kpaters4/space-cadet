// Small SVG charts for the D2 section. No chart library: the data is a handful of
// aggregates from web/src/content/eda.json (scripts/site_eda.py, train split only).

type Bar = { label: string; rows: number; objects: number; rate: number };

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

/** Horizontal bars: share of rows that reentered within a year, with the row count on every bar. */
export function RateBars({ bars, title, caption }: { bars: Bar[]; title: string; caption: string }) {
  const max = Math.max(...bars.map((b) => b.rate), 0.0001);
  const rowH = 34, labelW = 112, chartW = 300, valueW = 56;
  const h = bars.length * rowH;
  return (
    <figure className="panel space-y-2">
      <h4 className="text-base font-semibold text-amber">{title}</h4>
      <svg viewBox={`0 0 ${labelW + chartW + valueW} ${h}`} className="w-full" role="img"
        aria-label={`${title}: ${bars.map((b) => `${b.label} ${pct(b.rate)} of ${b.rows.toLocaleString()} rows`).join("; ")}`}>
        {bars.map((b, i) => {
          const y = i * rowH;
          const w = Math.max(2, (b.rate / max) * chartW);
          return (
            <g key={b.label}>
              <text x={labelW - 8} y={y + 16} textAnchor="end" className="chart-label">{b.label}</text>
              <rect x={labelW} y={y + 4} width={w} height={16} rx={3} className="chart-bar" />
              <text x={labelW + w + 6} y={y + 16} className="chart-value">{pct(b.rate)}</text>
              <text x={labelW} y={y + 31} className="chart-note">{b.rows.toLocaleString()} rows · {b.objects.toLocaleString()} objects</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="text-xs opacity-80">{caption}</figcaption>
    </figure>
  );
}

type Month = { month: string; f107: number };
type Span = { from: string; to: string; label: string };

/** Monthly solar flux line, with the train / validation / test periods shaded. */
export function SolarLine({ months, spans, title, caption }: { months: Month[]; spans: Span[]; title: string; caption: string }) {
  const W = 460, H = 170, padL = 34, padB = 20, padT = 22;
  const toX = (m: string) => {
    const i = months.findIndex((x) => x.month >= m);
    return padL + ((i < 0 ? months.length - 1 : i) / (months.length - 1)) * (W - padL - 6);
  };
  const vals = months.map((m) => m.f107);
  const lo = Math.floor(Math.min(...vals) / 25) * 25, hi = Math.ceil(Math.max(...vals) / 25) * 25;
  const toY = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const path = months.map((m, i) => `${i ? "L" : "M"}${toX(m.month).toFixed(1)},${toY(m.f107).toFixed(1)}`).join("");
  const years = months.filter((m) => m.month.endsWith("-01") && Number(m.month.slice(0, 4)) % 2 === 1);
  return (
    <figure className="panel space-y-2">
      <h4 className="text-base font-semibold text-amber">{title}</h4>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img"
        aria-label={`${title}. ${spans.map((s) => `${s.label} ${s.from} to ${s.to}`).join("; ")}.`}>
        {spans.map((s) => (
          <g key={s.label}>
            <rect x={toX(s.from)} y={padT} width={Math.max(2, toX(s.to) - toX(s.from))} height={H - padT - padB} className="chart-span" />
            <text x={toX(s.from) + 3} y={padT - 6} className="chart-note">{s.label}</text>
          </g>
        ))}
        {[lo, (lo + hi) / 2, hi].map((v) => (
          <g key={v}>
            <line x1={padL} x2={W - 6} y1={toY(v)} y2={toY(v)} className="chart-grid" />
            <text x={padL - 4} y={toY(v) + 4} textAnchor="end" className="chart-note">{v}</text>
          </g>
        ))}
        <path d={path} className="chart-line" />
        {years.map((m) => (
          <text key={m.month} x={toX(m.month)} y={H - 4} textAnchor="middle" className="chart-note">{m.month.slice(0, 4)}</text>
        ))}
      </svg>
      <figcaption className="text-xs opacity-80">{caption}</figcaption>
    </figure>
  );
}
