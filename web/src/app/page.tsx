import { ArrowDown, Gamepad2, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import LaunchScene from "@/components/LaunchScene";
import Answer from "@/components/sections/Answer";
import Background from "@/components/sections/Background";
import Data from "@/components/sections/Data";
import LiveApp from "@/components/sections/LiveApp";
import Models from "@/components/sections/Models";
import Pipeline from "@/components/sections/Pipeline";
import Play from "@/components/sections/Play";
import Team from "@/components/sections/Team";

// The page follows the course story in talk order: question (D1), data (D2), models (D3), pipeline (D4),
// live app (D5), answer (D6), then the game and the team. Section ids match content/chapters.ts.
export default function Home() {
  return (
    <>
      <LaunchScene />

      <main className="chapters">
        <section id="launch" className="chapter chapter-hero">
          <div className="panel reveal max-w-xl space-y-5">
            <p className="eyebrow">DTSC 3602 · Team 8</p>
            <h1>Space Cadet</h1>
            <p className="lead">
              Will this piece of space junk reenter within a year? And does knowing space weather make that
              prediction better?
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg">
                <a href="#background"><ArrowDown aria-hidden="true" /> Start</a>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href="#predict"><Rocket aria-hidden="true" /> Try the model</a>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href="#play"><Gamepad2 aria-hidden="true" /> Play the game</a>
              </Button>
            </div>
            <p className="text-sm opacity-80">
              Press <kbd className="kbd">→</kbd> for the next section, <kbd className="kbd">←</kbd> to go back, or
              just scroll.
            </p>
          </div>
        </section>

        <Background />

        {/* The climb: open sky between the question and space. */}
        <div className="climb" aria-hidden="true" />

        <Data />
        <Models />
        <Pipeline />
        <LiveApp />
        <Answer />
        <Play />
        <Team />
      </main>
    </>
  );
}
