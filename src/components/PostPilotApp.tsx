"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Compass,
  Loader2,
  Rocket,
  Sparkles,
  Terminal,
} from "lucide-react";
import {
  type DashboardStats,
  PLATFORMS,
  type Platform,
  type PostIdea,
  getPillarMeta,
} from "@/lib/constants";
import { IdeaCard, type SavedDraftState } from "./IdeaCard";
import { PillarBalance } from "./PillarBalance";

const EXAMPLE_LOG = `Built a retry wrapper for my Notion MCP ingestion script that was silently dropping pages when rate-limited (429).
Learned the difference between exponential backoff vs fixed sleeps, and logged the exact request IDs so debugging took 2 minutes instead of 20.
Next: wire this into a daily scheduled digest for small business ops teams.`;

export function PostPilotApp() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsNotice, setStatsNotice] = useState<string | null>(null);

  const [dailyLog, setDailyLog] = useState("");
  const [defaultPlatform, setDefaultPlatform] = useState<Platform>("X");

  const [ideating, setIdeating] = useState(false);
  const [ideateError, setIdeateError] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<PostIdea[]>([]);
  const [selectedIdeaId, setSelectedIdeaId] = useState<number | null>(null);
  const [dedupeMode, setDedupeMode] = useState<string | null>(null);

  const [cardPlatforms, setCardPlatforms] = useState<Record<number, Platform>>(
    {}
  );
  const [draftingIds, setDraftingIds] = useState<Record<number, boolean>>({});
  const [savedDrafts, setSavedDrafts] = useState<
    Record<number, SavedDraftState>
  >({});
  const [cardErrors, setCardErrors] = useState<Record<number, string>>({});

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsNotice(null);
    try {
      const res = await fetch("/api/stats", { cache: "no-store" });
      const data = await res.json();
      if (data.stats) setStats(data.stats);
      if (data.error) setStatsNotice(data.error);
      else if (data.warning) setStatsNotice(data.warning);
    } catch {
      setStatsNotice("Could not reach /api/stats. Check your local server.");
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const handleIdeate = async () => {
    setIdeateError(null);
    if (dailyLog.trim().length < 10) {
      setIdeateError(
        "Paste at least a quick sentence or bullet list about what you worked on today."
      );
      return;
    }

    setIdeating(true);
    setSavedDrafts({});
    setCardErrors({});

    try {
      const res = await fetch("/api/ideate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dailyLog, platform: defaultPlatform }),
      });
      const data = await res.json();

      if (!res.ok) {
        setIdeateError(data.error ?? "Failed to generate post ideas.");
        return;
      }

      const returnedIdeas: PostIdea[] = data.ideas ?? [];
      setIdeas(returnedIdeas);
      setSelectedIdeaId(returnedIdeas[0]?.id ?? null);
      setDedupeMode(data.dedupeMode ?? null);

      const initialPlatforms: Record<number, Platform> = {};
      for (const idea of returnedIdeas) {
        initialPlatforms[idea.id] = defaultPlatform;
      }
      setCardPlatforms(initialPlatforms);

      if (data.stats) setStats(data.stats);
    } catch {
      setIdeateError("Network error while calling /api/ideate.");
    } finally {
      setIdeating(false);
    }
  };

  const handleDraftAndSave = async (idea: PostIdea) => {
    const chosenPlatform = cardPlatforms[idea.id] ?? defaultPlatform;

    setDraftingIds((prev) => ({ ...prev, [idea.id]: true }));
    setCardErrors((prev) => {
      const next = { ...prev };
      delete next[idea.id];
      return next;
    });

    try {
      const res = await fetch("/api/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: idea.title,
          pillar: idea.pillar,
          format: idea.format,
          topic: idea.topic,
          hook: idea.hook,
          rationale: idea.rationale,
          dailyLog,
          platform: chosenPlatform,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setCardErrors((prev) => ({
          ...prev,
          [idea.id]: data.error ?? "Failed to draft and save to Notion.",
        }));
        return;
      }

      setSavedDrafts((prev) => ({
        ...prev,
        [idea.id]: {
          draft: data.draft,
          notionPage: data.notionPage,
          platform: data.platform,
        },
      }));

      if (data.stats) {
        setStats(data.stats);
      } else {
        loadStats();
      }
    } catch {
      setCardErrors((prev) => ({
        ...prev,
        [idea.id]: "Network error while calling /api/draft.",
      }));
    } finally {
      setDraftingIds((prev) => ({ ...prev, [idea.id]: false }));
    }
  };

  const missingVars = stats?.envStatus.missingVars ?? [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-400">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
                Post Pilot
              </h1>
              <span className="rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                LEARN → BUILD → SHARE → SELL
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              AI Builder content engine · Notion DB + Gemini
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] ${
              stats?.envStatus.notionConfigured
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-amber-500/30 bg-amber-500/10 text-amber-300"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                stats?.envStatus.notionConfigured
                  ? "bg-emerald-400"
                  : "bg-amber-400"
              }`}
            />
            Notion
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] ${
              stats?.envStatus.geminiConfigured
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-amber-500/30 bg-amber-500/10 text-amber-300"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                stats?.envStatus.geminiConfigured
                  ? "bg-emerald-400"
                  : "bg-amber-400"
              }`}
            />
            Gemini
          </span>
        </div>
      </header>

      {/* Env Setup Warning */}
      {(missingVars.length > 0 || statsNotice) && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div className="space-y-1">
            {missingVars.length > 0 ? (
              <>
                <p className="font-medium text-amber-100">
                  Add your API keys in{" "}
                  <code className="rounded bg-zinc-950/60 px-1.5 py-0.5 font-mono text-amber-300">
                    .env.local
                  </code>{" "}
                  to activate live ideation and Notion writeback.
                </p>
                <p className="text-amber-200/80">
                  Missing:{" "}
                  <span className="font-mono">{missingVars.join(", ")}</span>.
                  Copy <code className="font-mono">.env.example</code> to{" "}
                  <code className="font-mono">.env.local</code>, fill in your
                  keys, and restart <code className="font-mono">npm run dev</code>.
                </p>
              </>
            ) : (
              <p>{statsNotice}</p>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="space-y-6">
        {/* 1. Pillar Balance Widget */}
        <PillarBalance
          stats={stats}
          loading={statsLoading}
          onRefresh={loadStats}
        />

        {/* 2. Daily Log Input */}
        <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5 backdrop-blur-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <label
              htmlFor="daily-log"
              className="flex items-center gap-2 text-sm font-semibold tracking-tight text-zinc-100"
            >
              <Terminal className="h-4 w-4 text-sky-400" />
              What did you work on today?
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDailyLog(EXAMPLE_LOG)}
                className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-[11px] text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
              >
                Load sample log
              </button>

              <div className="inline-flex items-center rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
                {PLATFORMS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setDefaultPlatform(p)}
                    className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                      defaultPlatform === p
                        ? "bg-zinc-800 text-zinc-100"
                        : "text-zinc-500 hover:text-zinc-200"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <textarea
            id="daily-log"
            value={dailyLog}
            onChange={(e) => setDailyLog(e.target.value)}
            rows={6}
            placeholder="Paste your daily task list, commits, bugs you fixed, trade-offs you hit, or rough notes. Be honest about what broke—that makes the best build-in-public posts."
            className="w-full resize-y rounded-xl border border-zinc-800 bg-zinc-950/80 px-4 py-3 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-600 focus:border-sky-500/60 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-zinc-500">
              {stats?.coldStartMode
                ? "Deduplicating across all non-test rows (cold-start mode)."
                : "Deduplicating against published post topics and hooks."}{" "}
              Dummy rows starting with{" "}
              <code className="font-mono text-zinc-400">test</code> are always
              ignored.
            </p>

            <button
              type="button"
              onClick={handleIdeate}
              disabled={ideating}
              className="inline-flex items-center gap-2 rounded-xl bg-zinc-50 px-5 py-2.5 text-sm font-semibold text-zinc-950 shadow-sm transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {ideating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Thinking with Gemini…
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-sky-600" />
                  Generate Post Ideas
                </>
              )}
            </button>
          </div>

          {ideateError && (
            <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
              {ideateError}
            </div>
          )}
        </section>

        {/* 3. Idea Cards */}
        {ideas.length > 0 && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Rocket className="h-4 w-4 text-sky-400" />
                <h2 className="text-sm font-semibold tracking-tight text-zinc-100">
                  Shortlist ({ideas.length} ideas)
                </h2>
                {dedupeMode && (
                  <span className="rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                    {dedupeMode === "cold_start_all_non_test"
                      ? "deduped vs all active rows"
                      : "deduped vs published rows"}
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500">
                Click a card to focus, pick X or LinkedIn, then Draft &amp; Save
                to Notion.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {ideas.map((idea) => (
                <IdeaCard
                  key={idea.id}
                  idea={idea}
                  selected={selectedIdeaId === idea.id}
                  onSelect={() => setSelectedIdeaId(idea.id)}
                  platform={cardPlatforms[idea.id] ?? defaultPlatform}
                  onPlatformChange={(p) =>
                    setCardPlatforms((prev) => ({ ...prev, [idea.id]: p }))
                  }
                  isDrafting={Boolean(draftingIds[idea.id])}
                  savedDraft={savedDrafts[idea.id]}
                  error={cardErrors[idea.id]}
                  onDraftAndSave={() => handleDraftAndSave(idea)}
                />
              ))}
            </div>
          </section>
        )}

        {/* 4. Recent Non-Test Notion Records */}
        {stats && stats.recentPosts.length > 0 && (
          <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-5">
            <h2 className="mb-3 text-sm font-semibold tracking-tight text-zinc-200">
              Recent Non-Test Posts in Notion
            </h2>
            <div className="divide-y divide-zinc-800/70">
              {stats.recentPosts.map((post) => {
                const meta = post.pillar ? getPillarMeta(post.pillar) : null;
                return (
                  <div
                    key={post.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <a
                        href={post.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-zinc-200 transition hover:text-sky-300"
                      >
                        <span className="truncate">{post.title}</span>
                        <ArrowUpRight className="h-3 w-3 shrink-0 text-zinc-500" />
                      </a>
                      {post.topic && (
                        <span className="ml-2 font-mono text-[11px] text-zinc-500">
                          {post.topic}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {meta && (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] ${meta.badgeClass}`}
                        >
                          {meta.shortLabel}
                        </span>
                      )}
                      <span className="rounded-md bg-zinc-800 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                        {post.status || "No status"}
                      </span>
                      {post.scheduledDate && (
                        <span className="font-mono text-[10px] text-zinc-500">
                          {post.scheduledDate}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
