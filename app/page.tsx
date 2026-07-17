import { Baloo_2 } from "next/font/google";
import Landing from "@/app/_landing/Landing";

const display = Baloo_2({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-display",
});

export default function Home() {
  return <Landing className={display.variable} />;
}
