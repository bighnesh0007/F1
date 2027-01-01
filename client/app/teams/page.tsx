import type { Metadata } from "next";
import { Suspense } from "react";
import { TeamsGrid } from "@/components/people/TeamsGrid";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Teams" };

export default function TeamsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-3xl" />}>
      <TeamsGrid />
    </Suspense>
  );
}
