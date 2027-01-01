import type { Metadata } from "next";
import { Suspense } from "react";
import { DuelView } from "@/components/duel/DuelView";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Driver Duel" };

export default function DuelPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-3xl" />}>
      <DuelView />
    </Suspense>
  );
}
