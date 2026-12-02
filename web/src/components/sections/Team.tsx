import { API_URL } from "@/lib/api";

// Footer: team, AI disclosure, credits and links.
// Names and roles as provided by the team (2026-12-02).
const TEAM = [
  ["Kaylee", "Team lead"],
  ["Nisna", "EDA"],
  ["Jonathan", "Classification model"],
  ["AK", "Game making and team management"],
  ["Leilanni", "Regression model"],
  ["Hayden", "Website and API"],
];

export default function Team() {
  return (
    <footer id="team" className="chapter chapter-team">
      <div className="reveal grid gap-6 lg:grid-cols-2">
        <div className="panel space-y-3">
          <p className="eyebrow">DTSC 3602 · Team 8</p>
          <h2>The team</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-lg">
            {TEAM.map(([name, role]) => (
              <div key={name} className="contents">
                <dt className="font-semibold">{name}</dt>
                <dd>{role}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="panel space-y-3 text-sm">
          <h3 className="text-lg font-semibold text-amber">Credits and disclosure</h3>
          <p>AI assistance (Claude Code and Codex) was used within the course policy. The final report lists each member&apos;s contribution.</p>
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
