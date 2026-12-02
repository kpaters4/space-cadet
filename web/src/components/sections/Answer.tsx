import { MetricsTable } from "@/components/ResultsSection";
import { FINAL_TEST } from "@/content/results";
import SectionHead from "./SectionHead";

// D6: the final answer comes from the test years only (validation numbers stay in D3), plus bias / fallacy
// risks with checks. Test numbers: FINAL_TEST in results.ts, from docs/results/test/test_results.csv and
// test_space_weather.csv (the final-report numbers). "+0.002 on 2022 validation, interval crossing zero":
// junk_only_run/RESULTS.md "Does space weather help?" (hist_gb delta_pr_auc 0.0018) and MODELING_NOTE.md §3
// ("well inside the bootstrap interval"); the wording was supplied by the team. Risk sources: PLAN.md "Known gaps" (solar-period shift;
// test split viewed once, Decision 15) and the errors by group (docs/results/test/test_error_by_group.csv).

const f = (v: number) => v.toFixed(3);
const signed = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(3)}`;
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const [model, , physics, baseRate] = FINAL_TEST.table;
const sun = FINAL_TEST.sunPrAuc;

const RISKS = [
  ["Solar-period shift", "Only 5.2% of training rows reentered within a year, against 29.9% in 2022 and 20.9% from 2024, and the later years were busier solar years.", "We rank with PR-AUC, check space weather with time-ordered cross-validation inside training, and score the test years once."],
  ["Tracking bias", "Small debris is tracked unevenly and older records are thinner, so the catalogue is not a random sample.", "Test errors are reported by object type and perigee band, with row counts."],
  ["Reusing the test set", "The test years were viewed once during development, so they are not a completely untouched test.", "We say so, and nothing was retuned on them."],
  ["Prediction, not cause", "A feature that helps the model does not show that it causes reentry.", "We make no causal claims, including about space weather."],
];

export default function Answer() {
  return (
    <section id="answer" className="chapter">
      <div className="reveal space-y-6">
        <SectionHead step="D6 · Final results" title="Our answer">
          The frozen model and both baselines, scored on the test years (2024 onward).
        </SectionHead>

        <div className="panel space-y-4">
          <h3 className="text-xl font-semibold text-amber">Final test results (2024 onward)</h3>
          <p>
            {FINAL_TEST.rows.toLocaleString("en-US")} snapshots of {FINAL_TEST.objects.toLocaleString("en-US")} objects,{" "}
            {pct(FINAL_TEST.positiveRate)} of which reentered within a year. PR-AUC, higher is better:
          </p>
          <div className="big-numbers">
            <div className="big-number big-number-lead">
              <span className="big-number-value">{f(model.prAuc)}</span>
              <span className="big-number-label">Gradient boosting</span>
              <span className="big-number-note">95% interval {f(model.prAucCi![0])}–{f(model.prAucCi![1])}</span>
            </div>
            <div className="big-number">
              <span className="big-number-value">{f(physics.prAuc)}</span>
              <span className="big-number-label">Physics rule</span>
            </div>
            <div className="big-number">
              <span className="big-number-value">{f(baseRate.prAuc)}</span>
              <span className="big-number-label">Base rate</span>
            </div>
          </div>
          <details className="metrics-toggle">
            <summary>Show all test metrics</summary>
            <MetricsTable
              rows={FINAL_TEST.table}
              caption="Test, 2024 onward. Fit on 2015–2020 only; PR-AUC with a 95% interval from 1,000 object resamples. The base rate flags every object, so its recall is 1 with 100% false alarms."
            />
          </details>
          <p className="text-sm opacity-80">
            The test years were viewed once during development, so they are reported as a development holdout, not
            an untouched test.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="panel space-y-2">
            <h3 className="text-xl font-semibold text-amber">Can we predict it? Yes.</h3>
            <p>
              Gradient boosting ranks the objects that will reenter within a year far better than the physics rule
              ({f(model.prAuc)} vs {f(physics.prAuc)} PR-AUC on the test years).
            </p>
          </div>
          <div className="panel space-y-2">
            <h3 className="text-xl font-semibold text-amber">Does space weather help? A little.</h3>
            <p>
              {signed(sun.delta)} PR-AUC on test, interval above zero ({signed(sun.lo)} to {signed(sun.hi)}). On
              2022 validation the effect was +0.002 with an interval crossing zero; on the test years it is small but
              consistently above zero.
            </p>
          </div>
        </div>

        <div className="panel space-y-3">
          <h3 className="text-xl font-semibold text-amber">Where this could mislead, and how we checked</h3>
          <ul className="risks">
            {RISKS.map(([name, what, check]) => (
              <li key={name}>
                <strong>{name}.</strong> {what} <span className="risk-check">Check: {check}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
