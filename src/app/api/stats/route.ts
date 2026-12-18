import { NextResponse } from "next/server";
import { CONTENT_PILLARS, type DashboardStats } from "@/lib/constants";
import { computeDashboardStats, fetchPostPilotRecords } from "@/lib/notion";
import { getEnvStatus } from "@/lib/strategy";

export const dynamic = "force-dynamic";

function emptyStats(): DashboardStats {
  return {
    totalRawRows: 0,
    ignoredTestRows: 0,
    activeCount: 0,
    publishedCount: 0,
    draftCount: 0,
    ideaCount: 0,
    coldStartMode: true,
    pillars: CONTENT_PILLARS.map((p) => ({
      notionName: p.notionName,
      label: p.label,
      targetPct: p.targetPct,
      activeCount: 0,
      activePct: 0,
      publishedCount: 0,
      publishedPct: 0,
      activeDeltaPct: -p.targetPct,
      publishedDeltaPct: -p.targetPct,
    })),
    recentPosts: [],
    envStatus: getEnvStatus(),
  };
}

export async function GET() {
  const envStatus = getEnvStatus();

  if (!envStatus.notionConfigured) {
    return NextResponse.json({
      stats: emptyStats(),
      warning: `Notion is not configured yet. Add ${envStatus.missingVars.filter((v) => v.startsWith("NOTION")).join(" and ")} to .env.local.`,
    });
  }

  try {
    const { posts, totalRawRows, ignoredTestRows } =
      await fetchPostPilotRecords();
    const stats = computeDashboardStats(posts, totalRawRows, ignoredTestRows);
    return NextResponse.json({ stats });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load Notion stats.";
    return NextResponse.json(
      { error: message, stats: emptyStats() },
      { status: 500 }
    );
  }
}
