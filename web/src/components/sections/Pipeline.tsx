import { ExternalLink } from "lucide-react";
import { ServedModelCard } from "@/components/ResultsSection";
import { API_URL } from "@/lib/api";
import SectionHead from "./SectionHead";

// D4: the fitted pipeline and the API.
// Sources: artifacts/orbit_pipeline_metadata.json (features, fit on train + valid), api/main.py (endpoints,
// 422/503), D4 writeup "Space Cadet — D4 Fitted Pipeline and API.pdf" (local and deployed match on 10 of 10
// fixed inputs; scripts/compare_local_deployed.py with scripts/fixed_inputs.json).
const STEPS = [
  ["OrbitFeatureBuilder", "Our custom transformer: mean altitude, eccentricity, 30-day descent rates, a drag × solar term, an altitude band. It learns training ranges to flag unusual inputs."],
  ["Encoder", "One-hot encodes object type and radar size."],
  ["Gradient boosting", "Outputs the chance the object reenters within a year."],
  ["FastAPI on Modal", "/health, /pipeline-info and /predict. Bad input returns 422; a missing model returns 503."],
];

export default function Pipeline() {
  return (
    <section id="pipeline" className="chapter">
      <div className="reveal space-y-6">
        <SectionHead step="D4 · Pipeline and API" title="One fitted pipeline, served live">
          Ten raw fields in, one probability out. The saved pipeline loads once per server and is never retrained
          while serving.
        </SectionHead>

        <ol className="steps">
          {STEPS.map(([name, what], i) => (
            <li key={name} className="panel step">
              <span className="step-num">{i + 1}</span>
              <h3 className="font-semibold text-amber">{name}</h3>
              <p className="text-sm">{what}</p>
            </li>
          ))}
        </ol>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <ServedModelCard />
          <div className="panel space-y-3">
            <h3 className="text-lg font-semibold text-amber">Checked before going live</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li>The deployed API matched the local pipeline exactly on 10 of 10 fixed inputs.</li>
              <li>The deployed copy was refit on 2015–2020 plus 2022. The test years were never used.</li>
            </ul>
            {API_URL && (
              <a className="inline-flex items-center gap-1 text-sm text-amber underline" href={`${API_URL}/docs`} target="_blank" rel="noopener noreferrer">
                API documentation <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
