"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useDrivers, useTeamColour } from "@/lib/drivers";
import type { SeasonRound } from "@/lib/types";
import { Card, cn } from "@/components/ui";
import { TrendingUp } from "lucide-react";

export function PointsProgression({ rounds }: { rounds: SeasonRound[] }) {
  const { byCode } = useDrivers();
  const teamColour = useTeamColour();

  const completedRounds = rounds.filter((r) => r.results && r.results.length > 0);
  const { data, driverIds, driverMeta } = useMemo(() => {
    const cumulative = new Map<string, number>();
    const rows: Record<string, number | string>[] = [];
    const ids = new Set<string>();
    const meta: Record<string, { name: string; code: string; teamId: string }> = {};

    for (const round of completedRounds) {
      for (const r of round.results ?? []) {
        const id = r.driver.id;
        ids.add(id);
        meta[id] = { name: r.driver.name, code: r.driver.code ?? r.driver.id, teamId: r.teamId };
        cumulative.set(id, (cumulative.get(id) ?? 0) + r.points);
      }
      for (const r of round.sprint ?? []) {
        const id = r.driver.id;
        cumulative.set(id, (cumulative.get(id) ?? 0) + r.points);
      }
      const row: Record<string, number | string> = { round: round.round, label: round.name.replace(" Grand Prix", "").replace(" GP", "") };
      for (const id of ids) row[id] = cumulative.get(id) ?? 0;
      rows.push(row);
    }

    const sorted = [...ids].sort((a, b) => (cumulative.get(b) ?? 0) - (cumulative.get(a) ?? 0));
    return { data: rows, driverIds: sorted, driverMeta: meta };
  }, [completedRounds]);

  const top = driverIds.slice(0, 10);
  const [highlighted, setHighlighted] = useState<Set<string> | null>(null);
  const shown = highlighted ?? new Set(top.slice(0, 5));

  if (data.length < 2) return null;

  const colours = useMemo(() => {
    const seen = new Map<string, number>();
    const out: Record<string, { colour: string; dash?: string }> = {};
    for (const id of driverIds) {
      const m = driverMeta[id];
      const live = byCode(m.code);
      const colour = live?.colour ?? teamColour(m.teamId);
      const n = seen.get(m.teamId) ?? 0;
      seen.set(m.teamId, n + 1);
      out[id] = { colour: `#${colour}`, dash: n > 0 ? "5 4" : undefined };
    }
    return out;
  }, [driverIds, driverMeta, byCode, teamColour]);

  const toggle = (id: string) => {
    const next = new Set(shown);
    if (next.has(id)) next.delete(id);
    else { if (next.size >= 6) return; next.add(id); }
    setHighlighted(next);
  };

  return (
    <Card title="Points progression" icon={<TrendingUp size={15} />}>
      <div className="flex flex-wrap gap-1.5 mb-3">
        {top.map((id) => {
          const m = driverMeta[id];
          const active = shown.has(id);
          return (
            <button
              key={id}
              onClick={() => toggle(id)}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                active ? "border-transparent text-ink" : "border-line text-faint hover:text-muted",
              )}
              style={active ? { background: `${colours[id].colour}25`, borderColor: colours[id].colour } : undefined}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: colours[id].colour, opacity: active ? 1 : 0.4 }} />
              {m.code}
            </button>
          );
        })}
      </div>
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="round" tick={{ fontSize: 11, fill: "var(--muted)" }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} tickLine={false} axisLine={false} />
            <Tooltip
              contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 }}
              labelFormatter={(v, payload) => {
                const row = payload?.[0]?.payload;
                return row?.label ? `Round ${v} · ${row.label}` : `Round ${v}`;
              }}
              formatter={(value: unknown, name: unknown) => {
                const key = String(name ?? "");
                const m = driverMeta[key];
                return [String(value), m?.code ?? key];
              }}
            />
            {driverIds.filter((id) => shown.has(id)).map((id) => (
              <Line
                key={id}
                type="monotone"
                dataKey={id}
                stroke={colours[id].colour}
                strokeWidth={2}
                strokeDasharray={colours[id].dash}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0 }}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
