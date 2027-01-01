"use client";

import Link from "next/link";
import { useDrivers } from "@/lib/drivers";
import { useApi } from "@/lib/useApi";
import { nationalityFlag } from "@/lib/format";
import type { Standings } from "@/lib/types";
import { Headshot, Skeleton, cn } from "@/components/ui";
import { PageTransition } from "@/components/ui/PageTransition";

export function DriversGrid() {
  const { all } = useDrivers();
  const currentYear = new Date().getFullYear();
  const hasLiveDrivers = all.length > 0;
  const { data: standings } = useApi<Standings>("/api/standings");
  const { data: fallbackStandings } = useApi<Standings>(
    !hasLiveDrivers && standings?.drivers.length === 0 ? `/api/standings?year=${currentYear - 1}` : null,
  );

  const activeStandings = standings?.drivers.length ? standings : fallbackStandings;
  const season = activeStandings?.season ?? currentYear;

  const standingsMap = new Map(
    activeStandings?.drivers.map((d) => [d.driver.code, { position: d.position, points: d.points, name: d.driver.name, nationality: d.driver.nationality, team: d.team }]) ?? [],
  );

  if (hasLiveDrivers) {
    return (
      <PageTransition>
        <div className="space-y-5">
          <div>
            <h1 className="font-display text-3xl font-bold">Drivers</h1>
            <p className="text-sm text-muted">The {currentYear} grid · {all.filter((d) => d.number).length} drivers</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
            {all
              .filter((d) => d.number && d.team)
              .sort((a, b) => {
                const pa = standingsMap.get(a.tla)?.position ?? 99;
                const pb = standingsMap.get(b.tla)?.position ?? 99;
                return pa - pb;
              })
              .map((d) => {
                const s = standingsMap.get(d.tla);
                return (
                  <Link
                    key={d.number}
                    href={`/drivers/${d.fullName.toLowerCase().replace(/\s+/g, "_")}`}
                    className="group relative overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-all hover:-translate-y-0.5 hover:border-line-strong"
                  >
                    <div className="absolute inset-x-0 top-0 h-1" style={{ background: `#${d.colour}` }} />
                    <div className="flex items-center gap-3 p-4">
                      <Headshot src={d.headshot} colour={d.colour} size={56} alt={d.fullName} />
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-lg font-bold leading-tight">{d.fullName}</p>
                        <p className="truncate text-xs text-muted">{d.team}</p>
                        {s && (
                          <p className="mt-1 text-xs">
                            <span className={cn("tnum font-semibold", s.position != null && s.position <= 3 && "text-accent")}>
                              P{s.position}
                            </span>
                            <span className="text-faint"> · {s.points} pts</span>
                          </p>
                        )}
                      </div>
                      <span className="tnum font-display text-3xl font-bold text-faint/30">{d.number}</span>
                    </div>
                  </Link>
                );
              })}
          </div>
        </div>
      </PageTransition>
    );
  }

  if (!activeStandings?.drivers.length) return <Skeleton className="h-96 rounded-3xl" />;

  return (
    <PageTransition>
      <div className="space-y-5">
        <div>
          <h1 className="font-display text-3xl font-bold">Drivers</h1>
          <p className="text-sm text-muted">{season} championship standings · {activeStandings.drivers.length} drivers</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
          {activeStandings.drivers.map((d) => (
            <Link
              key={d.driver.id}
              href={`/drivers/${d.driver.id}`}
              className="group relative overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-all hover:-translate-y-0.5 hover:border-line-strong"
            >
              <div className="absolute inset-x-0 top-0 h-1 bg-accent" />
              <div className="p-4">
                <div className="flex items-center justify-between">
                  <p className="font-display text-lg font-bold leading-tight">{d.driver.name}</p>
                  <span className={cn("tnum font-display text-lg font-bold", d.position != null && d.position <= 3 ? "text-accent" : "text-faint")}>
                    P{d.position}
                  </span>
                </div>
                <p className="truncate text-xs text-muted">
                  {nationalityFlag(d.driver.nationality)} {d.team}
                </p>
                <p className="tnum mt-1 text-sm font-semibold">{d.points} points</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </PageTransition>
  );
}
