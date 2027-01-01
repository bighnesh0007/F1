"use client";

import Link from "next/link";
import { useDrivers } from "@/lib/drivers";
import { useApi } from "@/lib/useApi";
import type { Standings } from "@/lib/types";
import { Headshot, Skeleton, cn } from "@/components/ui";
import { PageTransition } from "@/components/ui/PageTransition";

export function TeamsGrid() {
  const { all } = useDrivers();
  const currentYear = new Date().getFullYear();
  const hasLiveDrivers = all.length > 0;
  const { data: standings } = useApi<Standings>("/api/standings");
  const { data: fallbackStandings } = useApi<Standings>(
    !hasLiveDrivers && standings?.constructors.length === 0 ? `/api/standings?year=${currentYear - 1}` : null,
  );

  const activeStandings = standings?.constructors.length ? standings : fallbackStandings;
  const season = activeStandings?.season ?? currentYear;

  if (hasLiveDrivers) {
    const teams = new Map<string, { colour: string; drivers: typeof all; position?: number | null; points?: number }>();
    for (const d of all) {
      if (!d.team || !d.number) continue;
      const existing = teams.get(d.team) ?? { colour: d.colour, drivers: [] };
      existing.drivers.push(d);
      teams.set(d.team, existing);
    }
    for (const c of standings?.constructors ?? []) {
      const entry = [...teams.entries()].find(([name]) => name.toLowerCase().includes(c.team.toLowerCase().split(" ")[0]));
      if (entry) {
        entry[1].position = c.position;
        entry[1].points = c.points;
      }
    }
    const sorted = [...teams.entries()].sort((a, b) => (a[1].position ?? 99) - (b[1].position ?? 99));
    if (!sorted.length) return <Skeleton className="h-96 rounded-3xl" />;

    return (
      <PageTransition>
        <div className="space-y-5">
          <div>
            <h1 className="font-display text-3xl font-bold">Teams</h1>
            <p className="text-sm text-muted">The {currentYear} constructors · {sorted.length} teams</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3">
            {sorted.map(([name, team]) => (
              <Link
                key={name}
                href={`/teams/${team.drivers[0]?.team.toLowerCase().replace(/\s+/g, "_") ?? name}`}
                className="group overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-all hover:-translate-y-0.5 hover:border-line-strong"
              >
                <div className="h-1.5" style={{ background: `#${team.colour}` }} />
                <div className="p-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl font-bold">{name}</h2>
                    {team.position != null && (
                      <span className={cn("tnum font-display text-lg font-bold", team.position <= 3 ? "text-accent" : "text-faint")}>
                        P{team.position}
                      </span>
                    )}
                  </div>
                  {team.points != null && <p className="text-xs text-muted">{team.points} points</p>}
                  <div className="mt-3 flex gap-3">
                    {team.drivers.map((d) => (
                      <div key={d.number} className="flex items-center gap-2">
                        <Headshot src={d.headshot} colour={d.colour} size={36} alt={d.fullName} />
                        <div>
                          <p className="text-sm font-semibold leading-tight">{d.lastName ?? d.fullName}</p>
                          <p className="tnum text-xs text-faint">#{d.number}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </PageTransition>
    );
  }

  if (!activeStandings?.constructors.length) return <Skeleton className="h-96 rounded-3xl" />;

  return (
    <PageTransition>
      <div className="space-y-5">
        <div>
          <h1 className="font-display text-3xl font-bold">Teams</h1>
          <p className="text-sm text-muted">{season} constructors championship · {activeStandings.constructors.length} teams</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {activeStandings.constructors.map((c) => (
            <Link
              key={c.teamId}
              href={`/teams/${c.teamId}`}
              className="group overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-all hover:-translate-y-0.5 hover:border-line-strong"
            >
              <div className="h-1.5 bg-accent" />
              <div className="p-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-bold">{c.team}</h2>
                  {c.position != null && (
                    <span className={cn("tnum font-display text-lg font-bold", c.position <= 3 ? "text-accent" : "text-faint")}>
                      P{c.position}
                    </span>
                  )}
                </div>
                <p className="tnum mt-1 text-sm font-semibold">{c.points} points</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </PageTransition>
  );
}
