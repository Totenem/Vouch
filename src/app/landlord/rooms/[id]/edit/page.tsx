import { Suspense } from "react";
import EditListing from "./EditListing";

export default function EditListingPage() {
  return (
    <Suspense fallback={<div className="mx-auto mt-24 h-6 w-40 animate-pulse rounded bg-line" />}>
      <EditListing />
    </Suspense>
  );
}
