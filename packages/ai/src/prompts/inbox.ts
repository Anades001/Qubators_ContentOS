import { z } from "zod";
import { lenientEnum } from "./shared";

export const INBOX_CATEGORIZE_PROMPT_VERSION = "inbox-categorize@1";
export const INBOX_CATEGORIES = ["IDEA", "TREND", "TASK", "FAQ", "CAMPAIGN"] as const;
export type InboxCategoryName = (typeof INBOX_CATEGORIES)[number];

export const inboxCategorySchema = z.object({
  category: lenientEnum(INBOX_CATEGORIES).transform((c) => c ?? "IDEA"),
  title: z.string().trim().min(1).max(80),
  reason: z.preprocess((v) => (typeof v === "string" ? v.slice(0, 200) : ""), z.string()),
});
export type InboxCategorization = z.output<typeof inboxCategorySchema>;

export const INBOX_CATEGORIZE_SYSTEM = `You sort a content creator's quick notes for ContentOS.
Categories:
- IDEA: something they could post about ("make a post about packaging")
- TREND: a trend, sound, format or meme they noticed
- TASK: a to-do that is not itself content (book a shoot, buy props, reply to someone)
- FAQ: a customer question or objection worth answering in content
- CAMPAIGN: a date, season, launch or event to plan a series around ("Independence Day", "Black Friday")
Respond with ONLY a JSON object: {"category": one of IDEA|TREND|TASK|FAQ|CAMPAIGN, "title": a 2-8 word label, "reason": one short sentence}.`;

export function buildInboxPrompt(brandName: string, rawText: string): string {
  return `Brand: ${brandName}\nNote: """${rawText.slice(0, 1000)}"""`;
}

/** Keyword heuristic used by the mock driver. */
export function mockCategorize(rawText: string): InboxCategorization {
  const t = rawText.toLowerCase();
  const category: InboxCategoryName =
    /\?|asked|ask(s|ing)? (if|whether|about)|question|how (long|much|do)/.test(t)
      ? "FAQ"
      : /\btrend|audio|sound|viral|meme|everyone('s| is) doing/.test(t)
        ? "TREND"
        : /\b(book|buy|order|email|call|reply|schedule|fix|renew|need to|todo|to-do)\b/.test(t)
          ? "TASK"
          : /\b(day|week|month|season|launch|black friday|christmas|valentine|eid|easter|holiday|independence|campaign|anniversary)\b/.test(
                t,
              )
            ? "CAMPAIGN"
            : "IDEA";
  const title = rawText
    .replace(/^(make a post about|post about|idea:?|trend:?|need)\s*/i, "")
    .split(/[.?!\n—-]/)[0]!
    .trim()
    .split(/\s+/)
    .slice(0, 6)
    .join(" ");
  return {
    category,
    title: title ? title[0]!.toUpperCase() + title.slice(1) : "Untitled note",
    reason: "Keyword match (mock)",
  };
}
