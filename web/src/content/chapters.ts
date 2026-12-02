// Page sections in talk order, bottom (launch pad) to top (debris field): the course story D1 -> D6,
// then the game and the team. Used by the page, the side readout and the arrow-key navigation.
// `climbEnds` marks the first section in space: the sky-to-space climb finishes as it arrives.
export const CHAPTERS = [
  { id: "launch", label: "Launch pad", readout: "Launch pad" },
  { id: "background", label: "D1 Question", readout: "Lift-off" },
  { id: "data", label: "D2 Data", readout: "Climb", climbEnds: true },
  { id: "models", label: "D3 Models", readout: "Low orbit" },
  { id: "pipeline", label: "D4 Pipeline", readout: "Low orbit" },
  { id: "predict", label: "D5 Live app", readout: "Orbit" },
  { id: "answer", label: "D6 Answer", readout: "Upper orbit" },
  { id: "play", label: "Game", readout: "Debris field" },
  { id: "team", label: "Team", readout: "Debris field" },
] as const;

export type ChapterId = (typeof CHAPTERS)[number]["id"];
