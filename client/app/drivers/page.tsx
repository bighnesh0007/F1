import type { Metadata } from "next";
import { Suspense } from "react";
import { DriversGrid } from "@/components/people/DriversGrid";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Drivers" };

export default function DriversPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-3xl" />}>
      <DriversGrid />
    </Suspense>
  );
}
