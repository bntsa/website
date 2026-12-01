import { Baloo_2 } from "next/font/google";

const display = Baloo_2({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-display",
});

export default function DurakLayout({ children }: { children: React.ReactNode }) {
  return <div className={display.variable}>{children}</div>;
}
