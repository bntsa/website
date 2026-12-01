import type { Metadata } from "next";
import Entry from "./Entry";

export const metadata: Metadata = {
  title: "Open Durak",
  description:
    "The Russian card game Durak, played with every hand face up. Open a private party, share the code, and play on any device.",
};

export default function DurakPage() {
  return <Entry />;
}
