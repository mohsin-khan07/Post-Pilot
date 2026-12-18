export const CONTENT_PILLARS = [
  {
    notionName: "AI Projects",
    label: "Building AI projects & agents",
    shortLabel: "AI Projects",
    targetPct: 40,
    color: "#eab308", // amber/yellow matching Notion option
    barClass: "bg-amber-400",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    dotClass: "bg-amber-400",
  },
  {
    notionName: "AI Concepts",
    label: "AI concepts, learning & tutorials",
    shortLabel: "AI Concepts",
    targetPct: 30,
    color: "#38bdf8", // sky/blue matching Notion option
    barClass: "bg-sky-400",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    dotClass: "bg-sky-400",
  },
  {
    notionName: "Business Automation",
    label: "Business automation use cases",
    shortLabel: "Business Automation",
    targetPct: 20,
    color: "#a855f7", // purple matching Notion option
    barClass: "bg-purple-400",
    badgeClass: "bg-purple-500/15 text-purple-300 border-purple-500/30",
    dotClass: "bg-purple-400",
  },
  {
    notionName: "Personal Learnings",
    label: "Personal learnings & opinions",
    shortLabel: "Personal Learnings",
    targetPct: 10,
    color: "#fb923c", // warm orange/brown complement
    barClass: "bg-orange-400",
    badgeClass: "bg-orange-500/15 text-orange-300 border-orange-500/30",
    dotClass: "bg-orange-400",
  },
] as const;

export type PillarNotionName = (typeof CONTENT_PILLARS)[number]["notionName"];

export const PILLAR_NAMES = CONTENT_PILLARS.map((p) => p.notionName) as [
  PillarNotionName,
  ...PillarNotionName[],
];

export const CONTENT_FORMATS = [
  "Text",
  "Thread",
  "Carousel",
  "Image",
  "Video",
] as const;

export type ContentFormat = (typeof CONTENT_FORMATS)[number];

export const PLATFORMS = ["X", "LinkedIn"] as const;

export type Platform = (typeof PLATFORMS)[number];

export const TEST_TITLE_REGEX = /^test\b|^test/i;

export function isDummyTestTitle(title: string): boolean {
  const normalized = title.trim().toLowerCase();
  if (!normalized) return false;
  return (
    normalized === "test" ||
    normalized === "test 3" ||
    normalized.startsWith("test")
  );
}

export function normalizePillar(value: string): PillarNotionName {
  const cleaned = value.trim().toLowerCase();
  if (
    cleaned.includes("project") ||
    cleaned.includes("agent") ||
    cleaned === "ai projects"
  ) {
    return "AI Projects";
  }
  if (
    cleaned.includes("concept") ||
    cleaned.includes("learning & tutorial") ||
    cleaned.includes("tutorial")
  ) {
    return "AI Concepts";
  }
  if (cleaned.includes("automation") || cleaned.includes("business")) {
    return "Business Automation";
  }
  if (cleaned.includes("personal") || cleaned.includes("opinion")) {
    return "Personal Learnings";
  }
  return "AI Projects";
}

export function normalizeFormat(value: string): ContentFormat {
  const cleaned = value.trim().toLowerCase();
  if (cleaned.includes("thread")) return "Thread";
  if (cleaned.includes("carousel") || cleaned.includes("slide")) return "Carousel";
  if (cleaned.includes("image") || cleaned.includes("diagram")) return "Image";
  if (cleaned.includes("video") || cleaned.includes("demo")) return "Video";
  return "Text";
}

export function getPillarMeta(notionName: string) {
  return (
    CONTENT_PILLARS.find(
      (p) => p.notionName.toLowerCase() === notionName.trim().toLowerCase()
    ) ?? CONTENT_PILLARS[0]
  );
}

export interface PostRecord {
  id: string;
  postId: number | null;
  title: string;
  status: string;
  platforms: string[];
  pillar: string | null;
  format: string | null;
  topic: string;
  hook: string;
  scheduledDate: string | null;
  publishedDate: string | null;
  publishedUrl: string | null;
  url: string;
  isPublishedStrict: boolean;
}

export interface PillarStat {
  notionName: PillarNotionName;
  label: string;
  targetPct: number;
  activeCount: number;
  activePct: number;
  publishedCount: number;
  publishedPct: number;
  activeDeltaPct: number;
  publishedDeltaPct: number;
}

export interface DashboardStats {
  totalRawRows: number;
  ignoredTestRows: number;
  activeCount: number;
  publishedCount: number;
  draftCount: number;
  ideaCount: number;
  coldStartMode: boolean;
  pillars: PillarStat[];
  recentPosts: Array<{
    id: string;
    title: string;
    status: string;
    pillar: string | null;
    format: string | null;
    topic: string;
    hook: string;
    platforms: string[];
    scheduledDate: string | null;
    url: string;
  }>;
  envStatus: {
    notionConfigured: boolean;
    geminiConfigured: boolean;
    missingVars: string[];
  };
}

export interface PostIdea {
  id: number;
  title: string;
  pillar: PillarNotionName;
  format: ContentFormat;
  topic: string;
  hook: string;
  rationale: string;
  isWeeklyBreakdownCandidate: boolean;
}

export interface DraftOutput {
  hook: string;
  postContent: string;
  cta: string;
}
