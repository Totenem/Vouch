import { Suspense } from "react";
import MapExplorer from "./MapExplorer";

export default function MapPage() {
  return (
    <Suspense fallback={<div className="h-dvh w-full animate-pulse bg-line" />}>
      <MapExplorer />
    </Suspense>
  );
}
