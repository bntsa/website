export interface Project {
  title: string;
  blurb: string;
  href: string | null; // null = "coming soon" panel
  tag?: string;
}

export const PROJECTS: Project[] = [
  {
    title: "UniComp",
    blurb:
      "An archive of problems, with official solutions and standings from university-level competitions – the IMC and the ICPC World Finals.",
    href: "/unicomp/",
    tag: "Live",
  },
  {
    title: "Questmate",
    blurb:
      "An in-game AI assistant for Windows: a little avatar lives in the corner of your screen and answers questions about whatever you're playing.",
    href: "https://github.com/bntsa/Questmate",
    tag: "GitHub",
  },
  {
    title: "Amoebae",
    blurb:
      "Sudoku with amoeba-shaped regions. Every puzzle is generated on the spot with a guaranteed unique solution.",
    href: "/amoebae",
    tag: "Play",
  },
  {
    title: "Contest Simulator",
    blurb:
      "Timed mock maths-olympiad papers: pick a country, topics and duration, then complete as many problems from real contests as you can.",
    href: "/contests",
    tag: "Live",
  },
  {
    title: "Open Durak",
    blurb:
      "The Russian card game, played with every hand face up. Open a private party, send the code, and play from a phone or a laptop.",
    href: "/durak",
    tag: "Play",
  },
  {
    title: "Frame Window",
    blurb:
      "Enter a Geometry Dash level ID and see how precise every click has to be, measured tick by tick at the game's 240 Hz physics rate.",
    href: "/gd",
    tag: "Live",
  },
  {
    title: "Something's brewing…",
    blurb: "The next project is still down here somewhere, taking shape in the dark.",
    href: null,
  },
];
