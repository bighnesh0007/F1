"use client";

import Link from "next/link";
import { Calendar, Trophy } from "lucide-react";
import { useApi } from "@/lib/useApi";
import { countryFlag } from "@/lib/format";
import { Card, Skeleton } from "@/components/ui";

type OnThisDayRace = {
  season: number;
  round: number;
  name: string;
  circuit: string;
  country: string;
  winner: { name: string; team: string } | null;
};

export function OnThisDay() {
  const { data } = useApi<OnThisDayRace[]>("/api/on-this-day");

  if (!data) return <Skeleton className="h-48 rounded-2xl" />;
  if (data.length === 0) return null;

  const today = new Date();
  const label = today.toLocaleDateString("en-GB", { month: "long", day: "numeric" });

  return (
    <Card title={`On this day · ${label}`} icon={<Calendar size={15} />}>
      <ul className="space-y-2">
        {data.slice(0, 5).map((race) => (
          <li key={`${race.season}-${race.round}`}>
            <Link
              href={`/schedule/${race.round}?year=${race.season}`}
              className="flex items-start gap-3 rounded-xl px-2 py-1.5 hover:bg-surface-2"
            >
              <span className="tnum w-12 shrink-0 font-display text-lg font-bold text-accent">{race.season}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">
                  {countryFlag(race.country)} {race.name.replace(" Grand Prix", " GP")}
                </span>
                <span className="block text-xs text-muted">{race.circuit}</span>
                {race.winner && (
                  <span className="flex items-center gap-1 text-xs text-muted">
                    <Trophy size={10} className="text-yellow" />
                    {race.winner.name} · {race.winner.team}
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
