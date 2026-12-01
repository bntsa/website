import type { Metadata } from "next";
import RoomClient from "./RoomClient";

export const metadata: Metadata = {
  title: "Open Durak — party",
  description: "A private table of open-handed Durak.",
  robots: { index: false, follow: false },
};

export default async function RoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <RoomClient code={code.toUpperCase()} />;
}
