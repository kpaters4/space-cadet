import GameEmbed from "@/components/GameEmbed";

// The game (game/current/world.html, copied in by scripts/copy-game.mjs). How to play is inside the game.
// Models: game/README.md and PLAN.md Decision 18.
export default function Play() {
  return (
    <section id="play" className="chapter chapter-game">
      <div className="panel reveal max-w-2xl space-y-3">
        <p className="eyebrow">Debris field · The game</p>
        <h2>Now you decide</h2>
        <p className="lead">
          A sky full of real junk and limited shots: shoot the pieces that will stay up, leave the ones that will
          reenter on their own.
        </p>
        <p className="text-sm">
          The game runs on its own built-in models and saved predictions: the scan card uses logistic regression,
          and the AI opponent and hint use gradient boosting, both trained on 2015–2020 only. It does not call the
          live API; the &ldquo;Ask the model&rdquo; section does.
        </p>
      </div>
      <GameEmbed />
    </section>
  );
}
