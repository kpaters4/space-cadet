import { API_URL } from "@/lib/api";

// Footer: team, AI disclosure, credits and links.
// TODO(team): names and roles exactly as the team provides them (step c). Nothing is guessed here.
export default function Team() {
  return (
    <footer id="team" className="chapter chapter-team">
      <div className="reveal grid gap-6 lg:grid-cols-2">
        <div className="panel space-y-3">
          <p className="eyebrow">DTSC 3602 · Team 8</p>
          <h2>The team</h2>
          <p className="text-sm opacity-80">Names and roles are added in the next step.</p>
        </div>
        <div className="panel space-y-3 text-sm">
          <h3 className="text-lg font-semibold text-amber">Credits and disclosure</h3>
          <p>AI assistance (Claude Code) was used within the course policy. The final report lists each member&apos;s contribution.</p>
          <p>
            Orbit, catalogue and reentry data: Space-Track.org. The game includes a small sample of 152 real objects
            derived from Space-Track data, published for educational use only. Space weather: CelesTrak. Map data in
            the game: OpenStreetMap contributors.
          </p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            <li><a className="text-amber underline" href="https://github.com/kpaters4/space-cadet" target="_blank" rel="noopener noreferrer">GitHub repository</a></li>
            {API_URL && <li><a className="text-amber underline" href={`${API_URL}/docs`} target="_blank" rel="noopener noreferrer">API documentation</a></li>}
            {/* A full page load on purpose: lite mode is read once when the page starts. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <li><a className="text-amber underline" href="/?lite=1">Lite mode (no 3D scene)</a></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
