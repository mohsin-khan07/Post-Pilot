import { readFile } from "node:fs/promises";
import path from "node:path";

function stripInlineSpanMarkers(markdown: string): string {
  return markdown.replace(/\[span_\d+\]\((?:start|end)_span\)/g, "");
}

async function readFirstExisting(candidates: string[]): Promise<string> {
  const cwd = process.cwd();
  for (const filename of candidates) {
    try {
      const content = await readFile(path.join(cwd, filename), "utf8");
      return stripInlineSpanMarkers(content).trim();
    } catch {
      // try next candidate casing
    }
  }
  return "";
}

export async function loadStrategyContext(): Promise<{
  agentRules: string;
  contentPlan: string;
}> {
  const [agentRules, contentPlan] = await Promise.all([
    readFirstExisting(["agent_rules.md", "AGENT_RULES.md"]),
    readFirstExisting(["aibuilder_contentplan.md", "AiBuilder_ContentPlan.md"]),
  ]);

  return {
    agentRules,
    contentPlan,
  };
}

export function getEnvStatus() {
  const missingVars: string[] = [];
  if (!process.env.NOTION_API_KEY?.trim()) missingVars.push("NOTION_API_KEY");
  if (!process.env.NOTION_DATABASE_ID?.trim())
    missingVars.push("NOTION_DATABASE_ID");
  if (!process.env.GEMINI_API_KEY?.trim()) missingVars.push("GEMINI_API_KEY");

  return {
    notionConfigured:
      Boolean(process.env.NOTION_API_KEY?.trim()) &&
      Boolean(process.env.NOTION_DATABASE_ID?.trim()),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    missingVars,
  };
}
