import { z } from "zod";
import {
  CONTENT_ANGLES,
  CONTENT_FORMATS,
  PLATFORM_NAMES,
  brandContextBlock,
  lenientEnum,
  optionalShort,
  type BrandContext,
  type ContentFormat,
  type PlatformName,
} from "./shared";

export const IDEAS_PROMPT_VERSION = "ideas-generate@1";

export interface IdeaRequest {
  /** Free text, e.g. "I want to promote my new crochet phone pouch". */
  prompt: string;
  goal?: string | null;
  platform?: PlatformName | null;
  pillar?: string | null;
  product?: string | null;
  format?: ContentFormat | null;
  count: number;
}

export const ideaSchema = z.object({
  title: z.string().trim().min(3).max(140),
  description: z.preprocess((v) => (typeof v === "string" ? v.trim().slice(0, 500) : ""), z.string()),
  angle: optionalShort(40),
  format: lenientEnum(CONTENT_FORMATS),
  platform: lenientEnum(PLATFORM_NAMES),
  pillar: optionalShort(80),
  goal: optionalShort(140),
  rationale: optionalShort(400),
});
export type IdeaDraft = z.output<typeof ideaSchema>;

export const ideasSchema = z.object({ ideas: z.array(ideaSchema).min(1).max(15) });

export const IDEAS_SYSTEM = `You are ContentOS's idea engine for creators and small businesses.
Generate specific, postable content ideas grounded in the brand below — never generic.
Mix angles (${CONTENT_ANGLES.join(", ")}) unless the request narrows it.
Each idea must be distinct from the others and from the brand's existing ideas.
Never invent statistics, awards, certifications or guarantees.
Respond with ONLY a JSON object, no prose.`;

export function buildIdeasPrompt(
  ctx: BrandContext,
  req: IdeaRequest,
  extras: { existingTitles: string[]; activeCampaigns: string[] },
): string {
  const constraints = [
    req.goal && `Goal: ${req.goal}`,
    req.platform && `Platform: ${req.platform} (use this platform for every idea)`,
    req.pillar && `Content pillar: ${req.pillar} (every idea should fit it)`,
    req.product && `Product/service to feature: ${req.product}`,
    req.format && `Format: ${req.format} (use this format for every idea)`,
  ].filter(Boolean);
  return [
    brandContextBlock(ctx),
    "",
    `REQUEST: ${req.prompt.trim() || "Suggest a fresh mix of content ideas for this brand."}`,
    constraints.length ? `CONSTRAINTS:\n- ${constraints.join("\n- ")}` : "",
    extras.activeCampaigns.length ? `Active campaigns: ${extras.activeCampaigns.join(", ")}` : "",
    extras.existingTitles.length
      ? `Existing ideas (do NOT repeat these):\n- ${extras.existingTitles.slice(0, 25).join("\n- ")}`
      : "",
    "",
    `Return exactly ${req.count} ideas as:`,
    `{"ideas": [{
  "title": string            // the post's working title, max ~10 words
  "description": string      // 1-2 sentences: what the post shows/says
  "angle": string            // one of: ${CONTENT_ANGLES.join(", ")}
  "format": string           // one of: ${CONTENT_FORMATS.join(", ")}
  "platform": string         // one of: ${PLATFORM_NAMES.join(", ")}
  "pillar": string           // which content pillar it serves
  "goal": string             // what it achieves, e.g. "Build trust", "Drive pre-orders"
  "rationale": string        // one sentence: why this idea, for this brand and audience, now
}]}`,
  ]
    .filter((l) => l !== "")
    .join("\n");
}

const MOCK_PLAN: {
  angle: (typeof CONTENT_ANGLES)[number];
  format: ContentFormat;
  title: (p: string) => string;
}[] = [
  { angle: "Educational", format: "CAROUSEL", title: (p) => `Why ${p} is worth it: what goes into one` },
  { angle: "Behind the scenes", format: "REEL", title: (p) => `Making the ${p}, start to finish` },
  { angle: "Product showcase", format: "CAROUSEL", title: (p) => `3 ways to style the ${p}` },
  { angle: "FAQ", format: "STORY", title: (p) => `Your top questions about the ${p}, answered` },
  { angle: "Testimonial", format: "POST", title: (p) => `What customers say after a month with the ${p}` },
  { angle: "Promotional", format: "REEL", title: (p) => `The ${p} is here — first look` },
  { angle: "Community", format: "STORY", title: (p) => `Help us pick the next ${p} colour` },
  { angle: "Storytelling", format: "CAROUSEL", title: (p) => `The story behind the ${p}` },
];

const article = (word: string) => (/^[aeiou]/i.test(word) ? "an" : "a");

/**
 * Deterministic ideas for AI_DRIVER=mock. `offset` (the number of existing ideas) rotates the
 * plan so repeated batches don't repeat titles.
 */
export function mockIdeas(ctx: BrandContext, req: IdeaRequest, offset = 0): z.input<typeof ideasSchema> {
  const product = req.product ?? ctx.profile.products[0] ?? "product";
  const pillars = ctx.dna?.pillars.length ? ctx.dna.pillars : ["Product spotlights"];
  const platform = req.platform ?? (ctx.profile.platforms[0] as PlatformName | undefined) ?? "INSTAGRAM";
  return {
    ideas: Array.from({ length: req.count }, (_, i) => {
      const n = offset + i;
      const plan = MOCK_PLAN[n % MOCK_PLAN.length]!;
      const angle = plan.angle.toLowerCase();
      const round = Math.floor(n / MOCK_PLAN.length);
      return {
        title: plan.title(product.toLowerCase()) + (round ? ` (take ${round + 1})` : ""),
        description: `${article(angle)[0]!.toUpperCase()}${article(angle).slice(1)} ${angle} ${(req.format ?? plan.format).toLowerCase().replace("_", " ")} for ${ctx.profile.name} featuring the ${product}${req.prompt.trim() ? ` — for “${req.prompt.trim().slice(0, 80)}”` : ""}.`,
        angle: plan.angle,
        format: req.format ?? plan.format,
        platform,
        pillar: req.pillar ?? pillars[i % pillars.length]!,
        goal: req.goal ?? ctx.profile.goals[0] ?? "Grow awareness",
        rationale: `${plan.angle} content gives ${ctx.profile.audience ?? "your audience"} a reason to engage beyond a sales post.`,
      };
    }),
  };
}
