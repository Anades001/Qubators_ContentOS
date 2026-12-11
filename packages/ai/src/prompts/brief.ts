import { z } from "zod";
import { brandContextBlock, type BrandContext, type ContentFormat, type PlatformName } from "./shared";

export const BRIEF_PROMPT_VERSION = "brief-generate@1";

export interface BriefIdea {
  title: string;
  description?: string | null;
  goal?: string | null;
  pillar?: string | null;
  product?: string | null;
  angle?: string | null;
  format?: ContentFormat | null;
  platform?: PlatformName | null;
}

const clip = (max: number) =>
  z.preprocess((v) => (typeof v === "string" ? v.trim().slice(0, max) : ""), z.string());

export const briefSectionSchema = z.object({
  purpose: z.string().trim().min(1).max(80),
  copy: clip(600),
  visual: clip(300),
});

export const briefSchema = z.object({
  title: z.string().trim().min(3).max(140),
  hook: z.string().trim().min(3).max(200),
  objective: clip(300),
  targetAudience: clip(300),
  sections: z.array(briefSectionSchema).min(2).max(12),
  cta: clip(200),
});
export type BriefDraft = z.output<typeof briefSchema>;

export const BRIEF_SYSTEM = `You are ContentOS's brief writer. Turn one content idea into a production-ready brief
that a designer or the creator can execute without further questions.
- Write all copy in the brand's voice; use its preferred CTAs and phrases where they fit.
- Never use the brand's "never say" phrases. Never invent statistics, awards, certifications or guarantees.
- Be concrete: real copy, real visual directions — not placeholders.
Respond with ONLY a JSON object, no prose.`;

/** How to structure `sections` for each format. */
export function structureFor(format: ContentFormat | null | undefined): string {
  switch (format) {
    case "CAROUSEL":
      return "5-8 slides. Slide 1 is the hook, the last slide is the CTA. Each slide: purpose, on-slide copy (short), visual.";
    case "REEL":
    case "VIDEO_SCRIPT":
      return "4-7 beats in order. Beat 1 is the hook (first 2 seconds). Each beat: purpose, spoken/on-screen copy, shot description.";
    case "STORY":
      return "3-5 story frames. Each frame: purpose, overlay text, visual (and sticker/poll idea if useful).";
    case "THREAD":
      return "4-8 posts in the thread. Each: purpose, post text, optional visual.";
    case "EMAIL":
      return "Sections: subject line, opening, body points, CTA. Each: purpose, copy, visual (if any).";
    default:
      return "3-6 parts of the post (hook, body points, CTA). Each: purpose, copy, visual for the image.";
  }
}

export function buildBriefPrompt(ctx: BrandContext, idea: BriefIdea): string {
  return [
    brandContextBlock(ctx),
    "",
    "IDEA:",
    `Title: ${idea.title}`,
    idea.description ? `Description: ${idea.description}` : "",
    idea.angle ? `Angle: ${idea.angle}` : "",
    idea.goal ? `Goal: ${idea.goal}` : "",
    idea.pillar ? `Pillar: ${idea.pillar}` : "",
    idea.product ? `Product: ${idea.product}` : "",
    `Format: ${idea.format ?? "POST"}`,
    `Platform: ${idea.platform ?? "INSTAGRAM"}`,
    "",
    `STRUCTURE: ${structureFor(idea.format)}`,
    "",
    "Return:",
    `{
  "title": string,
  "hook": string            // the opening line that stops the scroll
  "objective": string       // what this post must achieve
  "targetAudience": string  // who exactly it speaks to
  "sections": [{ "purpose": string, "copy": string, "visual": string }],
  "cta": string
}`,
  ]
    .filter((l) => l !== "")
    .join("\n");
}

/** Deterministic brief for AI_DRIVER=mock. */
export function mockBrief(ctx: BrandContext, idea: BriefIdea): BriefDraft {
  const product = idea.product ?? ctx.profile.products[0] ?? "our product";
  const cta = ctx.dna?.ctas[0] ?? "Save this and share it with a friend";
  const isVideo = idea.format === "REEL" || idea.format === "VIDEO_SCRIPT";
  const unit = isVideo ? "Beat" : idea.format === "STORY" ? "Frame" : "Slide";
  const visual = ctx.profile.visualStyle ?? "clean, natural light";
  const parts = ["Hook", "Context", "Detail", "Proof", "Takeaway", "CTA"];
  return {
    title: idea.title,
    hook: `${idea.title} — here's what most people don't see.`,
    objective: idea.goal ?? "Build trust and drive interest",
    targetAudience: ctx.profile.audience ?? "Potential customers",
    sections: parts.map((purpose, i) => ({
      purpose,
      copy:
        purpose === "Hook"
          ? `${idea.title}?`
          : purpose === "CTA"
            ? cta
            : `${unit} ${i + 1}: ${purpose.toLowerCase()} about the ${product.toLowerCase()}, in ${ctx.profile.name}'s voice.`,
      visual: `${unit} ${i + 1}: ${visual}`,
    })),
    cta,
  };
}
