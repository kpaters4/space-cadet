import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SERVED, SUN, VALIDATION, type Row } from "@/content/results";

const f = (v: number, d = 3) => v.toFixed(d);
const signed = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(3)}`;

export function MetricsTable({ rows, caption }: { rows: Row[]; caption: string }) {
  return (
    <div className="overflow-x-auto">
      <Table className="min-w-[36rem]">
        <TableCaption className="text-left text-[#c9d6ec]">{caption}</TableCaption>
        <TableHeader>
          <TableRow className="border-white/15">
            <TableHead className="text-[#eef4ff]">Model</TableHead>
            <TableHead className="text-right text-[#eef4ff]">PR-AUC ↑</TableHead>
            <TableHead className="text-right text-[#eef4ff]">Brier ↓</TableHead>
            <TableHead className="text-right text-[#eef4ff]">ROC AUC ↑</TableHead>
            <TableHead className="text-right text-[#eef4ff]">Recall at 10% false alarms ↑</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.model} className="border-white/10">
              <TableCell className={r.kind === "baseline" ? "italic" : "font-medium"}>{r.model}</TableCell>
              <TableCell className="text-right tabular-nums">
                {f(r.prAuc)}
                {r.prAucCi && <span className="block text-xs opacity-80">[{f(r.prAucCi[0])}, {f(r.prAucCi[1])}]</span>}
              </TableCell>
              <TableCell className="text-right tabular-nums">{f(r.brier)}</TableCell>
              <TableCell className="text-right tabular-nums">{f(r.rocAuc)}</TableCell>
              <TableCell className="text-right tabular-nums">{f(r.recallAtFar10)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

const best = VALIDATION.table[0];
const physics = VALIDATION.table.find((r) => r.model.startsWith("Physics"))!;
const rate = VALIDATION.table.find((r) => r.model.startsWith("Training-rate"))!;

/** D3: three headline numbers, the full table behind a toggle, and the space-weather check. */
export default function ModelResults() {
  const big = [
    { value: best.prAuc, label: "Gradient boosting", note: "with space weather" },
    { value: physics.prAuc, label: "Physics baseline", note: "perigee descent rule" },
    { value: rate.prAuc, label: "Base rate", note: "guess the training rate" },
  ];
  return (
    <div className="space-y-6">
      <div className="panel space-y-4">
        <p className="text-sm">Validation PR-AUC (2022, higher is better)</p>
        <div className="big-numbers">
          {big.map((b, i) => (
            <div key={b.label} className={i === 0 ? "big-number big-number-lead" : "big-number"}>
              <span className="big-number-value">{f(b.value)}</span>
              <span className="big-number-label">{b.label}</span>
              <span className="big-number-note">{b.note}</span>
            </div>
          ))}
        </div>
        <p>
          PR-AUC is the main metric because only a minority of snapshots reenter within a year: it rewards putting
          the objects that will reenter at the top of the list.
        </p>
        <details className="metrics-toggle">
          <summary>Show all metrics</summary>
          <MetricsTable rows={VALIDATION.table}
            caption={`Validation (2022): ${VALIDATION.rows.toLocaleString()} snapshots of ${VALIDATION.objects} objects, ${(VALIDATION.positiveRate * 100).toFixed(1)}% reentered within a year. Models trained on 2015–2020 only. PR-AUC brackets are 95% intervals from resampling objects. The base rate flags every object, so its recall is 1 with 100% false alarms. Source: docs/results/junk_only_run/results_valid.csv.`} />
        </details>
      </div>

      <div className="panel space-y-3">
        <h3 className="text-xl font-semibold text-amber">On validation (2022): no clear effect yet</h3>
        <ul className="list-disc space-y-1 pl-5">
          <li>Each model was fitted with and without 32 space-weather features, on the same objects.</li>
          <li>On validation: PR-AUC {signed(SUN.validBoosting)} for gradient boosting and {signed(SUN.validLogistic)} for logistic regression, both well inside the 95% intervals.</li>
          <li>Time-ordered cross-validation inside training (five folds): {signed(SUN.cvBoosting)} for gradient boosting, {signed(SUN.cvLogistic)} for logistic regression.</li>
        </ul>
        <p>
          Every 2022 snapshot falls in a period of high solar activity, so validation alone cannot test space weather.
          The cross-validation spans a real range of solar activity, so it is the main check.
        </p>
        <p className="text-xs opacity-80">
          Sources: docs/results/junk_only_run/RESULTS.md (validation) and CV_SUN_CHECK.md (cross-validation).
        </p>
      </div>
    </div>
  );
}

/** D4: the model behind the live API. */
export function ServedModelCard() {
  return (
    <div className="panel space-y-3">
      <h3 className="text-lg font-semibold text-amber">The model the API serves</h3>
      <MetricsTable rows={SERVED.table}
        caption={`Validation (2022): ${SERVED.rows.toLocaleString()} snapshots of ${SERVED.objects} objects. Source: docs/results/d4/serving_model_comparison.csv.`} />
      <p className="text-sm">
        These numbers differ from the D3 results above because the API model uses fewer inputs (only the fields in
        the form) and a different fit.
      </p>
    </div>
  );
}
