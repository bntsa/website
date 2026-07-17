export interface Project {
  title: string;
  blurb: string;
  href: string | null; // null = "coming soon" panel
  tag?: string;
}

export const PROJECTS: Project[] = [
  {
    title: "Olympiad Profile Database",
    blurb:
      "Look up results from international science olympiads, currently supports the IMO and IOI.",
    href: "/db/",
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
    title: "Something's brewing…",
    blurb: "The next project is still down here somewhere, taking shape in the dark.",
    href: null,
  },
];
