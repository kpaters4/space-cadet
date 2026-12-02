import { RateBars, SolarLine } from "@/components/charts";
import eda from "@/content/eda.json";
import { PANEL, SPLITS } from "@/content/results";
import SectionHead from "./SectionHead";

// D2: data sources, how a row is built, the splits, and three EDA charts.
// Row rules: PLAN.md Decisions 2 (orbit as of the date), 3 (monthly snapshots), 4 (perigee <= 600 km,
// element set <= 30 days old), 5 (junk only), 6 (object-disjoint splits with gap years).
// Chart data: web/src/content/eda.json, from scripts/site_eda.py (train split only, groups under 50 rows left out).

const SOURCES = [
  ["CelesTrak space weather", "Daily solar flux (F10.7) and geomagnetic indices (Ap/Kp) since October 1957."],
  ["Space-Track satellite catalogue", "One row per object: launch date, type and radar size."],
  ["Space-Track decay table", "When each object actually reentered. Historical records only, never predictions."],
  ["Space-Track orbit history", "Each object's orbit over time, so every row uses only what was known on that date."],
];

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

export default function Data() {
  const typeBars = eda.by_type;
  const bandBars = eda.by_perigee;
  const low = bandBars[0], high = bandBars[bandBars.length - 1];
  return (
    <section id="data" className="chapter">
      <div className="reveal space-y-6">
        <SectionHead step="D2 · Data and exploration" title="Four sources, one row per object per month">
          {PANEL.rows.toLocaleString()} rows from {PANEL.objects.toLocaleString()} tracked junk objects.
        </SectionHead>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SOURCES.map(([name, what]) => (
            <div key={name} className="panel space-y-1">
              <h3 className="font-semibold text-amber">{name}</h3>
              <p className="text-sm">{what}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="panel space-y-3">
            <h3 className="text-xl font-semibold text-amber">What one row is</h3>
            <ul className="list-disc space-y-2 pl-5">
              <li>One junk object on the 1st of a month, kept if its perigee was at most 600 km and its orbit reading at most 30 days old.</li>
              <li>Junk only: debris, rocket bodies and unknown objects. Active satellites steer, so their reentry is a decision, not physics.</li>
              <li>Every row has a full year of follow-up, so the label is known for objects that never reentered too.</li>
            </ul>
          </div>
          <div className="panel space-y-3 callout">
            <h3 className="text-xl font-semibold text-amber">The leak we fixed</h3>
            <p>
              The catalogue&apos;s orbit columns are the last values on file. For an object that already reentered, they
              show its final, decaying orbit, which gives away the answer. Each row uses the orbit as it was on that date instead, from the orbit history.
            </p>
          </div>
        </div>

        <div className="panel space-y-3">
          <h3 className="text-xl font-semibold text-amber">Splits by time, each object in one split only</h3>
          <ol className="timeline">
            {SPLITS.map((s, i) => (
              <li key={s.name} className="timeline-item">
                {i > 0 && <span className="timeline-gap">gap year</span>}
                <span className="timeline-name">{s.name}</span>
                <span className="timeline-years">{s.years}</span>
                <span className="timeline-note">{s.rows.toLocaleString()} rows · {pct(s.positiveRate)} reenter within a year</span>
              </li>
            ))}
          </ol>
          <p className="text-xs opacity-80">
            Counts: D3 report (Reentry_Prediction_Model_Evaluation.pdf, Data and Method). Rates: PLAN.md, Known gaps 4.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <RateBars bars={bandBars} title="Lower orbits reenter more often"
            caption={`Training rows reentering within a year, by perigee: ${pct(low.rate)} under 300 km vs ${pct(high.rate)} at 500–600 km.`} />
          <RateBars bars={typeBars} title="Object type alone separates little"
            caption="Training rows reentering within a year, by object type." />
          <SolarLine months={eda.solar} title="Validation and test fell in busier solar years"
            spans={[{ from: "2015-01", to: "2020-12", label: "Train" }, { from: "2022-01", to: "2022-12", label: "Valid" }, { from: "2024-01", to: "2025-10", label: "Test" }]}
            caption="81-day mean solar flux (F10.7), 1st of each month. Source: CelesTrak SW-All.csv." />
        </div>
        <p className="panel text-xs opacity-80">
          Charts: scripts/site_eda.py on the training split only ({eda.train.rows.toLocaleString()} rows,{" "}
          {eda.train.objects.toLocaleString()} objects); groups with fewer than {eda.min_rows} rows are left out.
        </p>
      </div>
    </section>
  );
}
