import type { Metadata } from "next";
import HistoryScreen from "./HistoryScreen";

export const metadata: Metadata = { title: "History" };

export default function HistoryPage() {
  return <HistoryScreen />;
}
