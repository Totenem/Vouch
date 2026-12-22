import { Suspense } from "react";
import MyRooms from "./MyRooms";

export default function MyRoomsPage() {
  return (
    <Suspense fallback={<div className="mx-auto mt-24 h-6 w-40 animate-pulse rounded bg-line" />}>
      <MyRooms />
    </Suspense>
  );
}
