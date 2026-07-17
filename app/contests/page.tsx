import { Suspense } from "react";
import SetupScreen from "./SetupScreen";

export default function ContestsPage() {
  return (
    <Suspense fallback={null}>
      <SetupScreen />
    </Suspense>
  );
}
