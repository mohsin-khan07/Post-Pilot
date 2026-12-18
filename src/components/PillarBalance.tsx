"use client";

import { useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { CONTENT_PILLARS, type DashboardStats } from "@/lib/constants";

interface PillarBalanceProps {
  stats: DashboardStats | null;
  loading: boolean;
  onRefresh: () => void;
}

export function PillarBalance({
  stats,
  loading,
  onRefresh,
}: PillarBalanceProps) {
  const [scope, setScope] = useState<"active" | "published">("active");

  const totalForScope =
    scope === "published"
      ? (stats?.publishedCount ?? 0)
      : (stats?.activeCount ?? 0);

  return (
    <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5 backdrop-blur-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-semibold tracking-tight text-zinc-100">
              Pillar Balance
            </h2>
            {stats?.coldStartMode && (
              <span className="inline-flex items-center rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-amber-300">
                Cold Start (&lt;5 published)
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-zinc-400">
            Actual vs target mix (40 / 30 / 20 / 10) from{" "}
            <span className="font-mono text-zinc-300">Post Pilot DB</span>
            {stats && stats.ignoredTestRows > 0 && (
              <span className="ml-2 inline-flex items-center gap-1 text-zinc-500">
                <ShieldCheck className="h-3 w-3 text-emerald-500/80" />
                {stats.ignoredTestRows} test{" "}
                {stats.ignoredTestRows === 1 ? "row" : "rows"} ignored
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setScope("active")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                scope === "active"
                  ? "bg-zinc-800 text-zinc-100 shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Active ({stats?.activeCount ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setScope("published")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                scope === "published"
                  ? "bg-zinc-800 text-zinc-100 shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Published ({stats?.publishedCount ?? 0})
            </button>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            title="Refresh from Notion"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {CONTENT_PILLARS.map((meta) => {
          const stat = stats?.pillars.find(
            (p) => p.notionName === meta.notionName
          );
          const count =
            scope === "published"
              ? (stat?.publishedCount ?? 0)
              : (stat?.activeCount ?? 0);
          const pct =
            scope === "published"
              ? (stat?.publishedPct ?? 0)
              : (stat?.activePct ?? 0);
          const delta = pct - meta.targetPct;

          return (
            <div
              key={meta.notionName}
              className="rounded-xl border border-zinc-800/70 bg-zinc-950/70 p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${meta.dotClass}`}
                  />
                  <span className="truncate text-xs font-medium text-zinc-200">
                    {meta.shortLabel}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                  {count} {count === 1 ? "post" : "posts"}
                </span>
              </div>

              <div className="mt-2.5 flex items-baseline justify-between">
                <span className="font-mono text-xl font-semibold tracking-tight text-zinc-50">
                  {pct}%
                </span>
                <span className="font-mono text-[11px] text-zinc-400">
                  target {meta.targetPct}%
                  {totalForScope > 0 && (
                    <span
                      className={`ml-1.5 ${
                        delta === 0
                          ? "text-emerald-400"
                          : delta > 0
                            ? "text-amber-300"
                            : "text-sky-300"
                      }`}
                    >
                      {delta > 0 ? `+${delta}` : delta}%
                    </span>
                  )}
                </span>
              </div>

              {/* Progress bar with target marker */}
              <div className="relative mt-2.5 h-2 w-full overflow-hidden rounded-full bg-zinc-800/80">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${meta.barClass}`}
                  style={{ width: `${Math.min(100, pct)}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-zinc-100/70"
                  style={{ left: `${meta.targetPct}%` }}
                  title={`Target: ${meta.targetPct}%`}
                />
              </div>

              <p className="mt-2 truncate text-[11px] text-zinc-500">
                {meta.label}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
