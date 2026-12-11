import { existsSync, readFileSync } from "node:fs";
import { parse as parseYaml } from "yaml";
import { ExperienceEntry } from "../schemas.js";

export const EXAMPLE_BANK_PATH = "data/experience.example.md";

/**
 * Parses the experience bank: one `### heading` per entry, each opening with a
 * `---` fenced YAML block (id, period, tags) followed by the entry's text.
 * Text before the first `###` is ignored.
 */
export function parseExperienceBank(markdown: string): ExperienceEntry[] {
  const sections = markdown.split(/^### .*$/m).slice(1);
  const entries: ExperienceEntry[] = [];
  const seen = new Set<string>();

  sections.forEach((section, i) => {
    const match = section.match(/^\s*---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!match) {
      throw new Error(`Experience entry #${i + 1} is missing its --- YAML block.`);
    }
    const meta = (parseYaml(match[1]!) ?? {}) as Record<string, unknown>;
    const result = ExperienceEntry.safeParse({ ...meta, body: match[2]!.trim() });
    if (!result.success) {
      throw new Error(`Experience entry #${i + 1} is invalid: ${result.error.issues[0]?.message}`);
    }
    if (seen.has(result.data.id)) {
      throw new Error(`Duplicate experience id "${result.data.id}".`);
    }
    seen.add(result.data.id);
    entries.push(result.data);
  });
  return entries;
}

/**
 * Loads the bank from `path`. Falls back to the committed example bank when the
 * real (git-ignored) file doesn't exist yet, so a fresh clone still runs.
 */
export function loadExperienceBank(path: string): { entries: ExperienceEntry[]; source: string } {
  const source = existsSync(path) ? path : EXAMPLE_BANK_PATH;
  if (source !== path) {
    console.warn(`[experience] ${path} not found; using ${EXAMPLE_BANK_PATH} (made-up entries).`);
  }
  return { entries: parseExperienceBank(readFileSync(source, "utf8")), source };
}

const tokenise = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .map((t) => t.replace(/^\.+|\.+$/g, ""))
    .filter((t) => t.length > 1);

export interface ScoredEntry {
  entry: ExperienceEntry;
  score: number;
  matched: string[];
}

/**
 * Ranks entries by overlap with the keywords. A keyword matching a tag scores 3,
 * one found in the body scores 1. Multi-word keywords match when all of their
 * words are present. Ties break by id so results are deterministic.
 */
export function searchExperience(
  entries: ExperienceEntry[],
  keywords: string[],
  limit = 5,
): ScoredEntry[] {
  const scored = entries.map((entry) => {
    const tags = new Set(entry.tags.map((t) => t.toLowerCase()));
    const tagWords = new Set(entry.tags.flatMap(tokenise));
    const bodyWords = new Set(tokenise(entry.body));
    let score = 0;
    const matched: string[] = [];
    for (const keyword of keywords) {
      const k = keyword.toLowerCase().trim();
      const words = tokenise(k);
      if (words.length === 0) continue;
      if (tags.has(k) || words.every((w) => tagWords.has(w))) {
        score += 3;
        matched.push(keyword);
      } else if (words.every((w) => bodyWords.has(w))) {
        score += 1;
        matched.push(keyword);
      }
    }
    return { entry, score, matched };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id))
    .slice(0, limit);
}
