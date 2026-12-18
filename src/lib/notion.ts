import { Client } from "@notionhq/client";
import type {
  BlockObjectRequest,
  PageObjectResponse,
} from "@notionhq/client/build/src/api-endpoints";
import {
  CONTENT_PILLARS,
  type ContentFormat,
  type DashboardStats,
  type PillarNotionName,
  type Platform,
  type PostRecord,
  isDummyTestTitle,
  normalizePillar,
} from "./constants";
import { getEnvStatus } from "./strategy";

function getNotionClient(): Client {
  const apiKey = process.env.NOTION_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Missing NOTION_API_KEY in .env.local. Add your Notion integration secret to connect Post Pilot DB."
    );
  }
  return new Client({ auth: apiKey });
}

function getDatabaseId(): string {
  const databaseId = process.env.NOTION_DATABASE_ID?.trim();
  if (!databaseId) {
    throw new Error(
      "Missing NOTION_DATABASE_ID in .env.local. Set it to your Post Pilot DB ID (7ac50e3c51b2823a9fd0814b629be42a)."
    );
  }
  return databaseId;
}

function extractPlainText(prop: unknown): string {
  if (!prop || typeof prop !== "object") return "";
  const record = prop as Record<string, unknown>;

  if (record.type === "title" && Array.isArray(record.title)) {
    return record.title
      .map((item) =>
        item && typeof item === "object" && "plain_text" in item
          ? String((item as { plain_text: string }).plain_text)
          : ""
      )
      .join("")
      .trim();
  }

  if (record.type === "rich_text" && Array.isArray(record.rich_text)) {
    return record.rich_text
      .map((item) =>
        item && typeof item === "object" && "plain_text" in item
          ? String((item as { plain_text: string }).plain_text)
          : ""
      )
      .join("")
      .trim();
  }

  return "";
}

function extractSelectName(prop: unknown): string | null {
  if (!prop || typeof prop !== "object") return null;
  const record = prop as Record<string, unknown>;
  if (
    record.type === "select" &&
    record.select &&
    typeof record.select === "object" &&
    "name" in record.select
  ) {
    return String((record.select as { name: string }).name);
  }
  return null;
}

function extractStatusName(prop: unknown): string {
  if (!prop || typeof prop !== "object") return "";
  const record = prop as Record<string, unknown>;
  if (
    record.type === "status" &&
    record.status &&
    typeof record.status === "object" &&
    "name" in record.status
  ) {
    return String((record.status as { name: string }).name);
  }
  if (
    record.type === "select" &&
    record.select &&
    typeof record.select === "object" &&
    "name" in record.select
  ) {
    return String((record.select as { name: string }).name);
  }
  return "";
}

function extractMultiSelectNames(prop: unknown): string[] {
  if (!prop || typeof prop !== "object") return [];
  const record = prop as Record<string, unknown>;
  if (record.type === "multi_select" && Array.isArray(record.multi_select)) {
    return record.multi_select
      .map((item) =>
        item && typeof item === "object" && "name" in item
          ? String((item as { name: string }).name)
          : ""
      )
      .filter(Boolean);
  }
  return [];
}

function extractDateStart(prop: unknown): string | null {
  if (!prop || typeof prop !== "object") return null;
  const record = prop as Record<string, unknown>;
  if (
    record.type === "date" &&
    record.date &&
    typeof record.date === "object" &&
    "start" in record.date &&
    (record.date as { start?: string }).start
  ) {
    return String((record.date as { start: string }).start);
  }
  return null;
}

function extractUrl(prop: unknown): string | null {
  if (!prop || typeof prop !== "object") return null;
  const record = prop as Record<string, unknown>;
  if (record.type === "url" && typeof record.url === "string") {
    const trimmed = record.url.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

function extractUniqueId(prop: unknown): number | null {
  if (!prop || typeof prop !== "object") return null;
  const record = prop as Record<string, unknown>;
  if (
    record.type === "unique_id" &&
    record.unique_id &&
    typeof record.unique_id === "object" &&
    "number" in record.unique_id &&
    typeof (record.unique_id as { number: unknown }).number === "number"
  ) {
    return (record.unique_id as { number: number }).number;
  }
  return null;
}

function mapPageToPostRecord(page: PageObjectResponse): PostRecord {
  const props = page.properties;
  const title = extractPlainText(props["Post Title"]);
  const status = extractStatusName(props["Status"]);
  const publishedDate = extractDateStart(props["Published Date"]);
  const publishedUrl = extractUrl(props["Published URL"]);

  const isPublishedStrict =
    status === "Published" && (Boolean(publishedDate) || Boolean(publishedUrl));

  return {
    id: page.id,
    postId: extractUniqueId(props["Post ID"]),
    title,
    status,
    platforms: extractMultiSelectNames(props["Platform"]),
    pillar: extractSelectName(props["Content Pillar"]),
    format: extractSelectName(props["Content Format"]),
    topic: extractPlainText(props["Topic"]),
    hook: extractPlainText(props["Hook"]),
    scheduledDate: extractDateStart(props["Scheduled Date"]),
    publishedDate,
    publishedUrl,
    url: page.url,
    isPublishedStrict,
  };
}

export async function fetchPostPilotRecords(): Promise<{
  posts: PostRecord[];
  totalRawRows: number;
  ignoredTestRows: number;
}> {
  const notion = getNotionClient();
  const databaseId = getDatabaseId();

  const allPages: PageObjectResponse[] = [];
  let cursor: string | undefined;

  do {
    const response = await notion.databases.query({
      database_id: databaseId,
      start_cursor: cursor,
      page_size: 100,
    });

    for (const result of response.results) {
      if (result.object === "page" && "properties" in result) {
        allPages.push(result as PageObjectResponse);
      }
    }

    cursor = response.has_more ? (response.next_cursor ?? undefined) : undefined;
  } while (cursor);

  const posts: PostRecord[] = [];
  let ignoredTestRows = 0;

  for (const page of allPages) {
    const record = mapPageToPostRecord(page);
    if (isDummyTestTitle(record.title)) {
      ignoredTestRows += 1;
      continue;
    }
    posts.push(record);
  }

  return {
    posts,
    totalRawRows: allPages.length,
    ignoredTestRows,
  };
}

export function computeDashboardStats(
  posts: PostRecord[],
  totalRawRows: number,
  ignoredTestRows: number
): DashboardStats {
  const publishedPosts = posts.filter((p) => p.isPublishedStrict);
  const draftCount = posts.filter((p) => p.status === "Draft").length;
  const ideaCount = posts.filter((p) => p.status === "Idea").length;
  const activeCount = posts.length;
  const publishedCount = publishedPosts.length;
  const coldStartMode = publishedCount < 5;

  const activeBuckets = new Map<PillarNotionName, number>();
  const publishedBuckets = new Map<PillarNotionName, number>();

  for (const pillar of CONTENT_PILLARS) {
    activeBuckets.set(pillar.notionName, 0);
    publishedBuckets.set(pillar.notionName, 0);
  }

  for (const post of posts) {
    if (!post.pillar) continue;
    const normalized = normalizePillar(post.pillar);
    activeBuckets.set(normalized, (activeBuckets.get(normalized) ?? 0) + 1);
    if (post.isPublishedStrict) {
      publishedBuckets.set(
        normalized,
        (publishedBuckets.get(normalized) ?? 0) + 1
      );
    }
  }

  const pillars = CONTENT_PILLARS.map((pillar) => {
    const aCount = activeBuckets.get(pillar.notionName) ?? 0;
    const pCount = publishedBuckets.get(pillar.notionName) ?? 0;
    const activePct =
      activeCount > 0 ? Math.round((aCount / activeCount) * 100) : 0;
    const publishedPct =
      publishedCount > 0 ? Math.round((pCount / publishedCount) * 100) : 0;

    return {
      notionName: pillar.notionName,
      label: pillar.label,
      targetPct: pillar.targetPct,
      activeCount: aCount,
      activePct,
      publishedCount: pCount,
      publishedPct,
      activeDeltaPct: activePct - pillar.targetPct,
      publishedDeltaPct: publishedPct - pillar.targetPct,
    };
  });

  const sortedRecent = [...posts]
    .sort((a, b) => {
      const aDate = a.scheduledDate ?? a.publishedDate ?? "";
      const bDate = b.scheduledDate ?? b.publishedDate ?? "";
      if (aDate !== bDate) return bDate.localeCompare(aDate);
      return (b.postId ?? 0) - (a.postId ?? 0);
    })
    .slice(0, 8)
    .map((p) => ({
      id: p.id,
      title: p.title,
      status: p.status,
      pillar: p.pillar,
      format: p.format,
      topic: p.topic,
      hook: p.hook,
      platforms: p.platforms,
      scheduledDate: p.scheduledDate,
      url: p.url,
    }));

  return {
    totalRawRows,
    ignoredTestRows,
    activeCount,
    publishedCount,
    draftCount,
    ideaCount,
    coldStartMode,
    pillars,
    recentPosts: sortedRecent,
    envStatus: getEnvStatus(),
  };
}

function splitIntoChunks(text: string, maxLen = 1900): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [""];

  const chunks: string[] = [];
  let remaining = cleaned;

  while (remaining.length > maxLen) {
    let breakAt = remaining.lastIndexOf("\n", maxLen);
    if (breakAt < maxLen * 0.5) {
      breakAt = remaining.lastIndexOf(" ", maxLen);
    }
    if (breakAt < maxLen * 0.5) {
      breakAt = maxLen;
    }
    chunks.push(remaining.slice(0, breakAt).trim());
    remaining = remaining.slice(breakAt).trim();
  }

  if (remaining.length > 0) {
    chunks.push(remaining);
  }

  return chunks;
}

function paragraphBlocks(text: string): BlockObjectRequest[] {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const blocks: BlockObjectRequest[] = [];
  const source = paragraphs.length > 0 ? paragraphs : [text.trim()];

  for (const para of source) {
    for (const chunk of splitIntoChunks(para)) {
      blocks.push({
        object: "block",
        type: "paragraph",
        paragraph: {
          rich_text: [
            {
              type: "text",
              text: { content: chunk },
            },
          ],
        },
      });
    }
  }

  return blocks;
}

function heading2Block(text: string): BlockObjectRequest {
  return {
    object: "block",
    type: "heading_2",
    heading_2: {
      rich_text: [
        {
          type: "text",
          text: { content: text },
        },
      ],
    },
  };
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export interface CreateDraftInput {
  title: string;
  platform: Platform;
  pillar: PillarNotionName;
  format: ContentFormat;
  topic: string;
  hook: string;
  postContent: string;
  cta: string;
  scheduledDate?: string;
}

export async function createDraftPageInNotion(
  input: CreateDraftInput
): Promise<{ id: string; url: string; scheduledDate: string }> {
  const notion = getNotionClient();
  const databaseId = getDatabaseId();
  const scheduledDate = input.scheduledDate ?? getTodayIsoDate();

  const oneLineHook = input.hook.replace(/\s+/g, " ").trim().slice(0, 1900);
  const cleanTopic = input.topic.replace(/\s+/g, " ").trim().slice(0, 200);
  const cleanTitle = input.title.trim().slice(0, 200);

  const children: BlockObjectRequest[] = [
    heading2Block("Hook"),
    ...paragraphBlocks(input.hook),
    heading2Block("Post Content"),
    ...paragraphBlocks(input.postContent),
    heading2Block("CTA"),
    ...paragraphBlocks(input.cta),
  ];

  const page = await notion.pages.create({
    parent: { database_id: databaseId },
    properties: {
      "Post Title": {
        title: [{ text: { content: cleanTitle } }],
      },
      Status: {
        status: { name: "Draft" },
      },
      Platform: {
        multi_select: [{ name: input.platform }],
      },
      "Content Pillar": {
        select: { name: input.pillar },
      },
      "Content Format": {
        select: { name: input.format },
      },
      Topic: {
        rich_text: [{ text: { content: cleanTopic } }],
      },
      Hook: {
        rich_text: [{ text: { content: oneLineHook } }],
      },
      "Scheduled Date": {
        date: { start: scheduledDate },
      },
    },
    children,
  });

  const pageUrl =
    "url" in page && typeof page.url === "string"
      ? page.url
      : `https://www.notion.so/${page.id.replace(/-/g, "")}`;

  return {
    id: page.id,
    url: pageUrl,
    scheduledDate,
  };
}
