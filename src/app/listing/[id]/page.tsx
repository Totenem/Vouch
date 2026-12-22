import { Suspense } from "react";
import ListingDetailView from "./ListingDetailView";

export default function ListingPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-72 w-full max-w-md animate-pulse bg-line" />}>
      <ListingDetailView />
    </Suspense>
  );
}
