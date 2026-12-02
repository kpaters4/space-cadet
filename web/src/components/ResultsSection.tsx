import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SERVED, SUN, VALIDATION, type Row } from "@/content/results";

const f = (v: number, d = 3) => v.toFixed(d);
const signed = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(3)}`;

function MetricsTable({ rows, caption }: { rows: Row[]; caption: string }) {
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

export default function ResultsSection() {
  return (
    <div className="space-y-6">
      <div className="panel space-y-4">
        <h3 className="text-xl font-semibold text-amber">Both models beat both baselines by a wide margin</h3>
        <p>
          On validation data, gradient boosting ranks objects far better than the physics baseline (PR-AUC{" "}
          {f(best.prAuc)} vs {f(physics.prAuc)}) or simply guessing the training rate ({f(rate.prAuc)}). PR-AUC is
          the main metric because only a minority of snapshots reenter within a year.
        </p>
        <MetricsTable rows={VALIDATION.table}
          caption={`Validation (2022): ${VALIDATION.rows.toLocaleString()} snapshots of ${VALIDATION.objects} objects, ${(VALIDATION.positiveRate * 100).toFixed(1)}% reentered within a year. Models trained on 2015–2020 only. PR-AUC brackets are 95% intervals from resampling objects. The training-rate baseline flags every object, so its recall is 1 with 100% false alarms. Source: docs/results/junk_only_run/results_valid.csv.`} />
      </div>

      <div className="panel space-y-3">
        <h3 className="text-xl font-semibold text-amber">Does knowing the Sun help? No clear effect yet</h3>
        <p>We fitted each model with and without 32 solar and geomagnetic features and compared them on the same objects.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>On validation: PR-AUC {signed(SUN.validBoosting)} for gradient boosting and {signed(SUN.validLogistic)} for logistic regression with the Sun, both well inside the 95% intervals above.</li>
          <li>Time-ordered cross-validation within training (five folds): mean PR-AUC {signed(SUN.cvBoosting)} for gradient boosting, {signed(SUN.cvLogistic)} for logistic regression.</li>
        </ul>
        <p>
          Every validation snapshot falls in a period of high solar activity, so that split cannot tell &ldquo;the Sun
          does not matter&rdquo; apart from &ldquo;this year never tested it&rdquo;. The cross-validation spans a real
          range of solar activity, which is why it is the main Sun test.
        </p>
        <p className="text-xs opacity-80">
          Sources: docs/results/junk_only_run/RESULTS.md (validation) and CV_SUN_CHECK.md (cross-validation).
        </p>
      </div>
    </div>
  );
}

/** The D4 model behind the live API, shown next to the Predict form. */
export function ServedModelCard() {
  return (
    <div className="panel space-y-3">
      <h3 className="text-lg font-semibold text-amber">The model behind this form (deployed API)</h3>
      <MetricsTable rows={SERVED.table}
        caption={`Validation (2022): ${SERVED.rows.toLocaleString()} snapshots of ${SERVED.objects} objects. Source: docs/results/d4/serving_model_comparison.csv.`} />
      <p className="text-sm">
        These numbers differ from the D3 results below because the API model uses fewer inputs (only the fields in
        this form) and a different fit.
      </p>
    </div>
  );
}
