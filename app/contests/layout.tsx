import type { Metadata } from "next";
import { Baloo_2 } from "next/font/google";
import Link from "next/link";
import "katex/dist/katex.min.css";
import AttributionFooter from "./components/AttributionFooter";
import styles from "./contests.module.css";

const display = Baloo_2({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-display",
});

export const metadata: Metadata = {
  title: {
    default: "Contest Simulator",
    template: "%s · Contest Simulator",
  },
  description:
    "Timed mock maths-olympiad papers built from real contest problems, with full solutions at the end.",
};

export default function ContestsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${styles.shell} ${display.variable}`}>
      <header className={styles.header}>
        <Link href="/contests" className={styles.brand}>
          Contest <span>Simulator</span>
        </Link>
        <nav className={styles.nav}>
          <Link href="/contests" className={styles.navLink}>
            New contest
          </Link>
          <Link href="/contests/history" className={styles.navLink}>
            History
          </Link>
          <Link href="/" className={styles.navLink}>
            bentsa.eu
          </Link>
        </nav>
      </header>
      <main className={styles.content}>{children}</main>
      <AttributionFooter />
    </div>
  );
}
