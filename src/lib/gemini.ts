import {
  type GenerateContentConfig,
  GoogleGenAI,
  Type,
} from "@google/genai";
import {
  type ContentFormat,
  type DashboardStats,
  type DraftOutput,
  PILLAR_NAMES,
  CONTENT_FORMATS,
  type PillarNotionName,
  type Platform,
  type PostIdea,
  type PostRecord,
  normalizeFormat,
  normalizePillar,
} from "./constants";
import { loadStrategyContext } from "./strategy";

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Missing GEMINI_API_KEY in .env.local. Add your Google Gemini API key to generate ideas and drafts."
    );
  }
  return new GoogleGenAI({ apiKey });
}

function getModelName(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash";
}

function getFallbackModelName(): string {
  return process.env.GEMINI_FALLBACK_MODEL?.trim() || "gemini-3.5-flash-lite";
}

async function generateWithFallback(
  ai: GoogleGenAI,
  contents: string,
  config: Omit<GenerateContentConfig, "abortSignal">
) {
  const primaryModel = getModelName();
  const fallbackModel = getFallbackModelName();
  const modelsToTry =
    primaryModel === fallbackModel
      ? [primaryModel]
      : [primaryModel, fallbackModel];

  let lastError: unknown;

  for (let i = 0; i < modelsToTry.length; i++) {
    const model = modelsToTry[i];
    const isPrimary = i === 0;
    const timeoutMs = isPrimary ? 25_000 : 30_000;

    try {
      const attemptConfig: GenerateContentConfig = {
        ...config,
        abortSignal: AbortSignal.timeout(timeoutMs),
        ...(model === "gemini-3.5-flash"
          ? { thinkingConfig: { thinkingBudget: 0 } }
          : {}),
      };

      const response = await ai.models.generateContent({
        model,
        contents,
        config: attemptConfig,
      });

      if (!isPrimary) {
        console.info(
          `[Post Pilot] Generated response with fallback model: ${model}`
        );
      }
      return response;
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      const isRetryable =
        msg.includes("503") ||
        msg.includes("500") ||
        msg.includes("429") ||
        msg.includes("high demand") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("timed out") ||
        msg.includes("aborted") ||
        (error instanceof Error &&
          (error.name === "TimeoutError" || error.name === "AbortError"));

      if (isPrimary && modelsToTry.length > 1 && isRetryable) {
        console.warn(
          `[Post Pilot] ${model} failed or timed out (${timeoutMs}ms), falling back to ${fallbackModel}: ${msg}`
        );
        continue;
      }

      throw error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Failed to generate content from Gemini.");
}

function formatHistoryForPrompt(
  posts: PostRecord[],
  coldStartMode: boolean
): string {
  const relevant = coldStartMode
    ? posts
    : posts.filter((p) => p.isPublishedStrict);

  if (relevant.length === 0) {
    return "No existing non-test posts in Post Pilot DB yet (empty cold start).";
  }

  return relevant
    .slice(0, 40)
    .map(
      (p, i) =>
        `${i + 1}. [${p.status}] "${p.title}" | Pillar: ${p.pillar ?? "Unset"} | Topic: ${p.topic || "None"} | Hook: ${p.hook || "None"}`
    )
    .join("\n");
}

function formatPillarStatsForPrompt(stats: DashboardStats): string {
  return stats.pillars
    .map(
      (p) =>
        `- ${p.notionName} (${p.label}): target ${p.targetPct}%, active ${p.activePct}% (${p.activeCount}), published ${p.publishedPct}% (${p.publishedCount})`
    )
    .join("\n");
}

export async function generatePostIdeas(params: {
  dailyLog: string;
  platform: Platform;
  existingPosts: PostRecord[];
  stats: DashboardStats;
}): Promise<PostIdea[]> {
  const ai = getGeminiClient();
  const { agentRules, contentPlan } = await loadStrategyContext();

  const dedupeScope = params.stats.coldStartMode
    ? "Cold-start mode (<5 published posts): deduplicate against Topic and Hook across ALL non-test rows (Idea, Draft, Review, Approved, Scheduled, Published)."
    : "Deduplicate against published posts' Topic and Hook.";

  const systemInstruction = `You are Post Pilot, a daily AI content planning agent for an AI Builder documenting their journey in public.
Follow the brand positioning, voice, and guardrails below strictly.

--- AGENT RULES ---
${agentRules}

--- CONTENT PLAN ---
${contentPlan}

CRITICAL SCHEMA CONSTRAINTS:
- Use ONLY these exact values for "pillar": ${PILLAR_NAMES.map((p) => `"${p}"`).join(", ")}
- Use ONLY these exact values for "format": ${CONTENT_FORMATS.map((f) => `"${f}"`).join(", ")}
- Keep "topic" to a short 2–5 word tag.
- Keep "hook" to a punchy, scannable 1-line opener (no fluff, no corporate buzzwords, no fake hype).
- Never invent metrics or fake achievements not supported by the user's log.`;

  const prompt = `Primary platform requested: ${params.platform}
Deduplication rule: ${dedupeScope}

Current Pillar Balance (test/dummy rows already excluded):
${formatPillarStatsForPrompt(params.stats)}

Existing Posts to Avoid Repeating:
${formatHistoryForPrompt(params.existingPosts, params.stats.coldStartMode)}

What the user worked on today:
"""
${params.dailyLog.trim()}
"""

Generate 4 distinct, high-signal post ideas (between 3 and 5).
Favor underrepresented pillars where natural, keep every idea grounded in today's log, avoid duplicate topics/hooks, and mark strong deep-dive ideas with isWeeklyBreakdownCandidate = true.`;

  const response = await generateWithFallback(ai, prompt, {
    systemInstruction,
    temperature: 0.7,
    responseMimeType: "application/json",
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        ideas: {
          type: Type.ARRAY,
          minItems: 3,
          maxItems: 5,
          items: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: "Clear working post title (4-10 words)",
              },
              pillar: {
                type: Type.STRING,
                enum: [...PILLAR_NAMES],
              },
              format: {
                type: Type.STRING,
                enum: [...CONTENT_FORMATS],
              },
              topic: {
                type: Type.STRING,
                description: "Short 2-5 word topic tag for deduplication",
              },
              hook: {
                type: Type.STRING,
                description: "Punchy 1-line opening hook",
              },
              rationale: {
                type: Type.STRING,
                description:
                  "Why this fits today's log, balances pillars, and avoids recent topics",
              },
              isWeeklyBreakdownCandidate: {
                type: Type.BOOLEAN,
              },
            },
            required: [
              "title",
              "pillar",
              "format",
              "topic",
              "hook",
              "rationale",
              "isWeeklyBreakdownCandidate",
            ],
          },
        },
      },
      required: ["ideas"],
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("Gemini returned an empty response while generating ideas.");
  }

  const parsed = JSON.parse(rawText) as {
    ideas?: Array<{
      title?: string;
      pillar?: string;
      format?: string;
      topic?: string;
      hook?: string;
      rationale?: string;
      isWeeklyBreakdownCandidate?: boolean;
    }>;
  };

  if (!Array.isArray(parsed.ideas) || parsed.ideas.length === 0) {
    throw new Error("Gemini response did not include any structured post ideas.");
  }

  return parsed.ideas.slice(0, 5).map((idea, index) => ({
    id: index + 1,
    title: (idea.title ?? `Idea #${index + 1}`).trim(),
    pillar: normalizePillar(idea.pillar ?? "AI Projects"),
    format: normalizeFormat(idea.format ?? "Text"),
    topic: (idea.topic ?? "AI builder log").trim(),
    hook: (idea.hook ?? "").trim(),
    rationale: (idea.rationale ?? "").trim(),
    isWeeklyBreakdownCandidate: Boolean(idea.isWeeklyBreakdownCandidate),
  }));
}

export async function generatePostDraft(params: {
  title: string;
  pillar: PillarNotionName;
  format: ContentFormat;
  topic: string;
  hook: string;
  rationale?: string;
  dailyLog?: string;
  platform: Platform;
}): Promise<DraftOutput> {
  const ai = getGeminiClient();
  const { agentRules, contentPlan } = await loadStrategyContext();

  const platformGuidance =
    params.platform === "LinkedIn"
      ? "Write for LinkedIn: crisp spacing, practical story arc, concrete builder lesson, 120–240 words, no cringey engagement bait or hashtag spam (max 3 relevant hashtags at the very end of CTA if helpful)."
      : params.format === "Thread"
        ? "Write an X Thread: format postContent as numbered tweets (1/, 2/, 3/...) where each tweet is tight, punchy, and under ~260 characters."
        : "Write for X: punchy, skimmable, builder-authentic, concrete examples/errors/fixes, no corporate buzzwords, no hashtags overload, strong rhythm with short lines.";

  const systemInstruction = `You are Post Pilot, a daily build-in-public drafting agent.

--- AGENT RULES ---
${agentRules}

--- CONTENT PLAN ---
${contentPlan}

WRITING RULES:
- Return clean JSON with exactly three string keys: hook, postContent, cta.
- hook: A single sharp 1-line opener matching the idea direction (this is also saved to the Notion Hook property).
- postContent: The main body only — do NOT repeat the hook verbatim at the top and do NOT include markdown heading prefixes like "## Post Content".
- cta: One concise, natural closing question or next-step invitation fitting a real AI builder.
- Never fabricate benchmarks, revenue numbers, or fake client results. Stick strictly to what the user shared.
- ${platformGuidance}`;

  const prompt = `Draft a ready-to-review ${params.platform} post for:
- Title: ${params.title}
- Pillar: ${params.pillar}
- Format: ${params.format}
- Topic: ${params.topic}
- Starting Hook: ${params.hook}
${params.rationale ? `- Angle / Rationale: ${params.rationale}` : ""}
${params.dailyLog ? `\nUser's original daily log:\n"""\n${params.dailyLog.trim()}\n"""` : ""}

Return the finished draft as JSON with keys: hook, postContent, cta.`;

  const response = await generateWithFallback(ai, prompt, {
    systemInstruction,
    temperature: 0.65,
    responseMimeType: "application/json",
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        hook: {
          type: Type.STRING,
          description: "1-line punchy opening hook",
        },
        postContent: {
          type: Type.STRING,
          description: "Main body copy without heading prefixes",
        },
        cta: {
          type: Type.STRING,
          description: "Natural, low-hype closing call to action",
        },
      },
      required: ["hook", "postContent", "cta"],
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("Gemini returned an empty response while drafting the post.");
  }

  const parsed = JSON.parse(rawText) as Partial<DraftOutput>;
  const hook = (parsed.hook ?? params.hook).trim();
  const postContent = (parsed.postContent ?? "").trim();
  const cta = (parsed.cta ?? "").trim();

  if (!postContent) {
    throw new Error("Gemini draft did not contain post content.");
  }

  return {
    hook,
    postContent,
    cta: cta || "What would you try differently here?",
  };
}
