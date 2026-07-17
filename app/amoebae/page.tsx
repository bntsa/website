import type { Metadata } from "next";
import { Baloo_2 } from "next/font/google";
import AmoebaeGame from "./AmoebaeGame";

const display = Baloo_2({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-display",
});

export const metadata: Metadata = {
  title: "Amoebae",
  description:
    "Sudoku with amoeba-shaped regions. Every puzzle is generated on the spot with a guaranteed unique solution.",
};

export default function AmoebaePage() {
  return <AmoebaeGame className={display.variable} />;
}
