import SectionHead from "./SectionHead";

// D1: problem, domain and the research question.
// Sources: README.md (research question and game idea), PLAN.md Decisions 1 (365-day target) and 5 (junk only),
// Decision 8 (space weather from the day before).
export default function Background() {
  return (
    <section id="background" className="chapter">
      <div className="reveal space-y-6">
        <SectionHead step="D1 · Problem and question" title="Which pieces of space junk will fall on their own?">
          Dead fragments and spent rocket stages share low orbit with working satellites. Drag slowly pulls them
          down, and space weather changes how strong that drag is.
        </SectionHead>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="panel space-y-3">
            <h3 className="text-xl font-semibold text-amber">Why it matters</h3>
            <ul className="list-disc space-y-2 pl-5">
              <li>A piece that will reenter within a year clears itself. One that stays up for decades remains a hazard.</li>
              <li>Anyone deciding which debris to worry about, or which to remove, needs that split first.</li>
              <li>It joins orbital physics, space weather and a real tracking catalogue, and it maps straight onto a game
                decision: shoot it, or leave it to reenter on its own.</li>
            </ul>
          </div>

          <div className="panel space-y-3">
            <h3 className="text-xl font-semibold text-amber">Our question</h3>
            <p className="text-lg">
              Will this object reenter within a year? And does knowing space weather make that prediction better?
            </p>
            <dl className="space-y-2 text-sm">
              <div><dt className="inline font-semibold">One observation: </dt><dd className="inline">one tracked junk object on the 1st of a month, 2015 onward.</dd></div>
              <div><dt className="inline font-semibold">Outcome: </dt><dd className="inline">reenters within 365 days (yes or no).</dd></div>
              <div><dt className="inline font-semibold">Known at prediction time: </dt><dd className="inline">the orbit as of that date, object type and radar size, and space weather up to the day before.</dd></div>
            </dl>
          </div>
        </div>

        {/* TODO(esa): "Context (ESA)" chart of re-entered objects per year, drawn as SVG from figures the team
            will provide. Source: ESA Space Environment Report, https://sdup.esoc.esa.int/discosweb/statistics/ */}
      </div>
    </section>
  );
}
