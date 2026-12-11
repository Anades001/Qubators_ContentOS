import { MockLlmClient } from "./llm";
import { BRAND_DNA_SYSTEM, mockBrandDna, type BrandProfile } from "./prompts/brand-dna";
import { BRIEF_SYSTEM, mockBrief } from "./prompts/brief";
import { IDEAS_SYSTEM, mockIdeas } from "./prompts/ideas";
import { INBOX_CATEGORIZE_SYSTEM, mockCategorize } from "./prompts/inbox";
import {
  CONTENT_FORMATS,
  PLATFORM_NAMES,
  type BrandContext,
  type ContentFormat,
  type PlatformName,
} from "./prompts/shared";

/** Reads a `Label: value` line back out of a prompt (first match, optional "- " bullet). */
function field(prompt: string, label: string): string | null {
  const line = prompt
    .split("\n")
    .map((l) => l.replace(/^- /, ""))
    .find((l) => l.startsWith(`${label}: `));
  const value = line?.slice(label.length + 2).trim();
  return value && value !== "—" && !value.startsWith("(not provided") ? value : null;
}

const listField = (prompt: string, label: string) =>
  field(prompt, label)
    ?.split(", ")
    .map((s) => s.trim())
    .filter(Boolean) ?? [];

/** Strips the "(use this … for every idea)" notes the ideas prompt adds to constraints. */
const bare = (v: string | null) => v?.replace(/\s*\(.*\)$/, "") ?? null;

const asFormat = (v: string | null) =>
  CONTENT_FORMATS.includes(bare(v) as ContentFormat) ? (bare(v) as ContentFormat) : null;
const asPlatform = (v: string | null) =>
  PLATFORM_NAMES.includes(bare(v) as PlatformName) ? (bare(v) as PlatformName) : null;

/** Rebuilds the brand context from the block written by brandContextBlock(). */
function contextFromPrompt(prompt: string): BrandContext {
  const brandLine = field(prompt, "BRAND") ?? "Your brand";
  const [, name = brandLine, industry = null] = brandLine.match(/^(.*?)(?: \((.*)\))?$/) ?? [];
  const pillars = listField(prompt, "Content pillars");
  return {
    profile: {
      name,
      industry,
      products: listField(prompt, "Products/services"),
      audience: field(prompt, "Audience"),
      platforms: listField(prompt, "Platforms"),
      goals: listField(prompt, "Goals"),
      tone: field(prompt, "Tone"),
    },
    dna: pillars.length
      ? {
          voice: listField(prompt, "Tone"),
          pillars,
          ctas: listField(prompt, "Preferred CTAs"),
          usePhrases: listField(prompt, "Use phrases"),
          avoidPhrases: listField(prompt, "Never say"),
          guidelines: field(prompt, "Guidelines"),
        }
      : null,
  };
}

/**
 * AI_DRIVER=mock: answers each known prompt type with a deterministic, schema-valid draft,
 * so the whole product can be clicked through without a model.
 */
export function createMockLlm(): MockLlmClient {
  return new MockLlmClient((messages) => {
    const system = messages.find((m) => m.role === "system")?.content;
    const prompt = messages.find((m) => m.role === "user")?.content ?? "";

    switch (system) {
      case BRAND_DNA_SYSTEM: {
        const profile: BrandProfile = {
          name: field(prompt, "Name") ?? "Your brand",
          products: listField(prompt, "Products/services"),
          platforms: [],
          goals: [],
          tone: field(prompt, "Tone"),
          personality: field(prompt, "Personality"),
        };
        return JSON.stringify(mockBrandDna(profile));
      }
      case INBOX_CATEGORIZE_SYSTEM: {
        const note = prompt.match(/Note: """([\s\S]*)"""/)?.[1] ?? prompt;
        return JSON.stringify(mockCategorize(note));
      }
      case IDEAS_SYSTEM: {
        const count = Number(prompt.match(/Return exactly (\d+) ideas/)?.[1] ?? 6);
        const existing =
          prompt
            .match(/do NOT repeat these\):\n((?:- .*\n?)*)/)?.[1]
            ?.trim()
            .split("\n").length ?? 0;
        return JSON.stringify(
          mockIdeas(
            contextFromPrompt(prompt),
            {
              prompt: field(prompt, "REQUEST") ?? "",
              goal:
                field(prompt, "Goal") && prompt.includes("CONSTRAINTS:") ? bare(field(prompt, "Goal")) : null,
              platform: prompt.includes("CONSTRAINTS:") ? asPlatform(field(prompt, "Platform")) : null,
              pillar: bare(field(prompt, "Content pillar")),
              product: bare(field(prompt, "Product/service to feature")),
              format: asFormat(field(prompt, "Format")),
              count,
            },
            existing,
          ),
        );
      }
      case BRIEF_SYSTEM: {
        const idea = prompt.slice(prompt.indexOf("IDEA:"));
        return JSON.stringify(
          mockBrief(contextFromPrompt(prompt), {
            title: field(idea, "Title") ?? "Untitled idea",
            description: field(idea, "Description"),
            goal: field(idea, "Goal"),
            pillar: field(idea, "Pillar"),
            product: field(idea, "Product"),
            angle: field(idea, "Angle"),
            format: asFormat(field(idea, "Format")),
            platform: asPlatform(field(idea, "Platform")),
          }),
        );
      }
      default:
        return "{}";
    }
  });
}
