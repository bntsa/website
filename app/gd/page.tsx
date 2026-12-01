import type { Metadata } from "next";
import { Baloo_2 } from "next/font/google";
import Analyzer from "./Analyzer";

const display = Baloo_2({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-display",
});

export const metadata: Metadata = {
  title: "Frame Window — Geometry Dash click precision",
  description:
    "Enter a Geometry Dash level ID and see how precise every click has to be, measured tick by tick at the game's 240 Hz physics rate.",
};

export default function GdPage() {
  return <Analyzer className={display.variable} />;
}
