import type { Metadata } from "next";
import ContestRunner from "./ContestRunner";

export const metadata: Metadata = { title: "Contest" };

export default function RunPage() {
  return <ContestRunner />;
}
