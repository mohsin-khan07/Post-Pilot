import { NextResponse } from "next/server";
import { z } from "zod";
import { PLATFORMS } from "@/lib/constants";
import { generatePostIdeas } from "@/lib/gemini";
import { computeDashboardStats, fetchPostPilotRecords } from "@/lib/notion";
import { getEnvStatus } from "@/lib/strategy";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const IdeateRequestSchema = z.object({
  dailyLog: z
    .string()
    .trim()
    .min(10, "Please share at least a short note about what you worked on today."),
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
    const parsed = IdeateRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Please enter your daily notes before generating ideas.",
        },
        { status: 400 }
      );
    }

    const { posts, totalRawRows, ignoredTestRows } =
      await fetchPostPilotRecords();
    const stats = computeDashboardStats(posts, totalRawRows, ignoredTestRows);

    const ideas = await generatePostIdeas({
      dailyLog: parsed.data.dailyLog,
      platform: parsed.data.platform,
      existingPosts: posts,
      stats,
    });

    return NextResponse.json({
      ideas,
      stats,
      dedupeMode: stats.coldStartMode ? "cold_start_all_non_test" : "published_only",
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unexpected error while generating post ideas.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
