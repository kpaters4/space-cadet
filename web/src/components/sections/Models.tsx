import ModelResults from "@/components/ResultsSection";
import SectionHead from "./SectionHead";

// D3: two baselines vs two models, validation results and the space-weather check.
// Sources: docs/results/junk_only_run/RESULTS.md, results_valid.csv, CV_SUN_CHECK.md.
export default function Models() {
  return (
    <section id="models" className="chapter">
      <div className="reveal space-y-6">
        <SectionHead step="D3 · Model evaluation" title="Gradient boosting beats both baselines">
          Two simple baselines against two learned models, each trained on 2015–2020 and scored on 2022.
        </SectionHead>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="panel space-y-2">
            <h3 className="text-lg font-semibold text-amber">Baselines</h3>
            <ul className="list-disc space-y-1 pl-5">
              <li><strong>Base rate:</strong> give every object the training share that reentered within a year.</li>
              <li><strong>Physics rule:</strong> days until perigee reaches 120 km at its current 30-day descent rate.</li>
            </ul>
          </div>
          <div className="panel space-y-2">
            <h3 className="text-lg font-semibold text-amber">Models</h3>
            <ul className="list-disc space-y-1 pl-5">
              <li><strong>Logistic regression:</strong> a scaled linear model.</li>
              <li><strong>Gradient boosting:</strong> boosted decision trees. Both are scikit-learn pipelines, fitted on training data only.</li>
            </ul>
          </div>
        </div>

        <ModelResults />
      </div>
    </section>
  );
}
