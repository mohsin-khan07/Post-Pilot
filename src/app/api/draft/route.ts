import { NextResponse } from "next/server";
import { z } from "zod";
import {
  CONTENT_FORMATS,
  PILLAR_NAMES,
  PLATFORMS,
  normalizeFormat,
  normalizePillar,
} from "@/lib/constants";
import { generatePostDraft } from "@/lib/gemini";
import {
  computeDashboardStats,
  createDraftPageInNotion,
  fetchPostPilotRecords,
} from "@/lib/notion";
import { getEnvStatus } from "@/lib/strategy";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DraftRequestSchema = z.object({
  title: z.string().trim().min(2, "Post title is required."),
  pillar: z.string().trim().min(2),
  format: z.string().trim().min(2),
  topic: z.string().trim().min(2).optional().default("AI builder log"),
  hook: z.string().trim().min(2),
  rationale: z.string().trim().optional(),
  dailyLog: z.string().trim().optional(),
  platform: z.enum(PLATFORMS).optional().default("X"),
});

export async function POST(req: Request) {
  try {
    const envStatus = getEnvStatus();
    if (envStatus.missingVars.length > 0) {
      return NextResponse.json(
        {
          error: `Missing environment variables in .env.local: ${envStatus.missingVars.join(", ")}`,
        },
        { status: 400 }
      );
    }

    const body = await req.json();
    const parsed = DraftRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid idea payload for drafting.",
        },
        { status: 400 }
      );
    }

    const pillar = (PILLAR_NAMES as readonly string[]).includes(parsed.data.pillar)
      ? (parsed.data.pillar as (typeof PILLAR_NAMES)[number])
      : normalizePillar(parsed.data.pillar);

    const format = (CONTENT_FORMATS as readonly string[]).includes(
      parsed.data.format
    )
      ? (parsed.data.format as (typeof CONTENT_FORMATS)[number])
      : normalizeFormat(parsed.data.format);

    const draft = await generatePostDraft({
      title: parsed.data.title,
      pillar,
      format,
      topic: parsed.data.topic,
      hook: parsed.data.hook,
      rationale: parsed.data.rationale,
      dailyLog: parsed.data.dailyLog,
      platform: parsed.data.platform,
    });

    const created = await createDraftPageInNotion({
      title: parsed.data.title,
      platform: parsed.data.platform,
      pillar,
      format,
      topic: parsed.data.topic,
      hook: draft.hook,
      postContent: draft.postContent,
      cta: draft.cta,
    });

    let stats = null;
    try {
      const { posts, totalRawRows, ignoredTestRows } =
        await fetchPostPilotRecords();
      stats = computeDashboardStats(posts, totalRawRows, ignoredTestRows);
    } catch {
      // Non-fatal: page was already saved cleanly
    }

    return NextResponse.json({
      draft,
      notionPage: created,
      platform: parsed.data.platform,
      pillar,
      format,
      stats,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unexpected error while drafting and saving to Notion.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
