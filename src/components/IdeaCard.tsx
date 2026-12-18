"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  BookmarkCheck,
  Check,
  Copy,
  Loader2,
  Sparkles,
} from "lucide-react";
import {
  type DraftOutput,
  PLATFORMS,
  type Platform,
  type PostIdea,
  getPillarMeta,
} from "@/lib/constants";

export interface SavedDraftState {
  draft: DraftOutput;
  notionPage: {
    id: string;
    url: string;
    scheduledDate: string;
  };
  platform: Platform;
}

interface IdeaCardProps {
  idea: PostIdea;
  selected: boolean;
  onSelect: () => void;
  platform: Platform;
  onPlatformChange: (platform: Platform) => void;
  isDrafting: boolean;
  savedDraft?: SavedDraftState;
  error?: string;
  onDraftAndSave: () => void;
}

export function IdeaCard({
  idea,
  selected,
  onSelect,
  platform,
  onPlatformChange,
  isDrafting,
  savedDraft,
  error,
  onDraftAndSave,
}: IdeaCardProps) {
  const [copied, setCopied] = useState(false);
  const pillarMeta = getPillarMeta(idea.pillar);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!savedDraft) return;
    const combined = `${savedDraft.draft.hook}\n\n${savedDraft.draft.postContent}\n\n${savedDraft.draft.cta}`;
    await navigator.clipboard.writeText(combined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <article
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`group flex flex-col rounded-2xl border p-5 text-left transition-all duration-200 ${
        savedDraft
          ? "border-emerald-500/40 bg-emerald-950/15"
          : selected
            ? "border-sky-500/60 bg-zinc-900/90 shadow-lg shadow-sky-950/20"
            : "border-zinc-800/80 bg-zinc-900/50 hover:border-zinc-700 hover:bg-zinc-900/80"
      }`}
    >
      {/* Top badges */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-xs font-semibold text-zinc-500">
            #{idea.id}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${pillarMeta.badgeClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${pillarMeta.dotClass}`} />
            {idea.pillar}
          </span>
          <span className="rounded-full border border-zinc-700/80 bg-zinc-800/70 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
            {idea.format}
          </span>
          {idea.isWeeklyBreakdownCandidate && (
            <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-300">
              Weekly Breakdown Candidate
            </span>
          )}
        </div>

        {savedDraft && (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
            <BookmarkCheck className="h-3 w-3" />
            Saved as Draft
          </span>
        )}
      </div>

      {/* Title & Hook */}
      <h3 className="mt-3 text-base font-semibold tracking-tight text-zinc-50">
        {idea.title}
      </h3>

      <div className="mt-2.5 rounded-xl border border-zinc-800/80 bg-zinc-950/70 px-3.5 py-2.5">
        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
          Hook
        </span>
        <p className="mt-1 text-sm font-medium leading-snug text-zinc-200">
          “{idea.hook}”
        </p>
      </div>

      {/* Rationale & Topic */}
      <p className="mt-3 text-xs leading-relaxed text-zinc-400">
        {idea.rationale}
      </p>

      <div className="mt-2.5 flex items-center gap-2">
        <span className="font-mono text-[11px] text-zinc-500">Topic:</span>
        <span className="rounded-md bg-zinc-800/70 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
          {idea.topic}
        </span>
      </div>

      {/* Action row */}
      <div
        className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 pt-3.5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="inline-flex items-center rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
          {PLATFORMS.map((p) => (
            <button
              key={p}
              type="button"
              disabled={isDrafting || Boolean(savedDraft)}
              onClick={() => onPlatformChange(p)}
              className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                platform === p
                  ? "bg-zinc-800 text-zinc-100 shadow-sm"
                  : "text-zinc-500 hover:text-zinc-200"
              } disabled:opacity-60`}
            >
              {p}
            </button>
          ))}
        </div>

        {!savedDraft ? (
          <button
            type="button"
            disabled={isDrafting}
            onClick={onDraftAndSave}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isDrafting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Drafting & saving…
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                Draft &amp; Save to Notion
              </>
            )}
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy post
                </>
              )}
            </button>
            <a
              href={savedDraft.notionPage.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
            >
              Open in Notion
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        )}
      </div>

      {error && (
        <div
          className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300"
          onClick={(e) => e.stopPropagation()}
        >
          {error}
        </div>
      )}

      {/* Drafted preview */}
      {savedDraft && (
        <div
          className="mt-4 space-y-3 rounded-xl border border-emerald-500/20 bg-zinc-950/90 p-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span className="font-mono uppercase tracking-wider text-emerald-400">
              Saved Draft Preview · {savedDraft.platform}
            </span>
            <span className="font-mono">
              Scheduled: {savedDraft.notionPage.scheduledDate}
            </span>
          </div>

          <div>
            <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              ## Hook
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm font-medium text-zinc-100">
              {savedDraft.draft.hook}
            </p>
          </div>

          <div>
            <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              ## Post Content
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-zinc-300">
              {savedDraft.draft.postContent}
            </p>
          </div>

          <div>
            <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              ## CTA
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-sky-300">
              {savedDraft.draft.cta}
            </p>
          </div>
        </div>
      )}
    </article>
  );
}
