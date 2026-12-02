import PredictPanel from "@/components/PredictPanel";
import SectionHead from "./SectionHead";

// D5: the working application. Postman: postman/Space Cadet reentry API.postman_collection.json
// (8 requests, 35 assertions, all passing against the deployed API).
export default function LiveApp() {
  return (
    <section id="predict" className="chapter">
      <div className="reveal space-y-6">
        <SectionHead step="D5 · Working application" title="Ask the model">
          Describe one object as it is today. This page sends it to the live API, which answers with the chance it
          reenters within a year, the base rate, and what the physics rule would have said.
        </SectionHead>
        <PredictPanel />
        <p className="panel text-sm">
          Tested from Postman against the deployed API: 8 requests and 35 assertions, covering health, pipeline
          information, valid requests and four kinds of bad input.
        </p>
      </div>
    </section>
  );
}
