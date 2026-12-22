import type { Metadata } from "next";
import { Suspense } from "react";
import AdminReports from "./AdminReports";

export const metadata: Metadata = {
  title: "Reports · Vouch admin",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="mx-auto mt-24 h-6 w-40 animate-pulse rounded bg-line" />}>
      <AdminReports />
    </Suspense>
  );
}
