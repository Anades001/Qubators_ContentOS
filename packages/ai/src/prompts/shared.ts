import { z } from "zod";
import type { BrandProfile } from "./brand-dna";

export const CONTENT_FORMATS = [
  "CAROUSEL",
  "CAPTION",
  "POST",
  "REEL",
  "STORY",
  "VIDEO_SCRIPT",
  "PIN",
  "THREAD",
  "EMAIL",
  "IMAGE",
] as const;
export type ContentFormat = (typeof CONTENT_FORMATS)[number];

export const PLATFORM_NAMES = [
  "INSTAGRAM",
  "TIKTOK",
  "LINKEDIN",
  "PINTEREST",
  "FACEBOOK",
  "YOUTUBE",
  "X",
] as const;
export type PlatformName = (typeof PLATFORM_NAMES)[number];

/** Content angles from PRD §10 "Possible outputs". */
export const CONTENT_ANGLES = [
  "Educational",
  "Promotional",
  "Behind the scenes",
  "Testimonial",
  "Product showcase",
  "FAQ",
  "Community",
  "Storytelling",
  "Trend",
] as const;

const SYNONYMS: Record<string, string> = {
  VIDEO: "REEL",
  REELS: "REEL",
  SHORT: "REEL",
  SHORTS: "REEL",
  TIKTOK_VIDEO: "REEL",
  SCRIPT: "VIDEO_SCRIPT",
  STORIES: "STORY",
  CAROUSELS: "CAROUSEL",
  SLIDESHOW: "CAROUSEL",
  PIN: "PIN",
  PINS: "PIN",
  TWEET: "THREAD",
  TWITTER: "X",
  IG: "INSTAGRAM",
  INSTA: "INSTAGRAM",
  FB: "FACEBOOK",
  YT: "YOUTUBE",
};

/**
 * Small models drift on enum spelling ("Reel", "carousel post", "Twitter"). Normalise what we
 * can and drop the rest to null instead of failing the whole generation.
 */
export function lenientEnum<const T extends readonly [string, ...string[]]>(values: T) {
  return z.preprocess((raw) => {
    if (typeof raw !== "string") return null;
    const key = raw
      .trim()
      .toUpperCase()
      .replace(/[\s-]+/g, "_")
      .replace(/_POST$/, "");
    const mapped = SYNONYMS[key] ?? key;
    return (values as readonly string[]).includes(mapped) ? mapped : null;
  }, z.enum(values).nullable());
}

export const optionalShort = (max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null),
    z.string().nullable(),
  );

/** Saved Brand DNA as the prompts see it. */
export interface DnaContext {
  voice: string[];
  pillars: string[];
  ctas: string[];
  usePhrases: string[];
  avoidPhrases: string[];
  guidelines: string | null;
}

export interface BrandContext {
  profile: BrandProfile;
  dna: DnaContext | null;
}

const list = (items: string[] | undefined) => (items?.length ? items.join(", ") : "—");

/** The brand memory every generation reuses (PRD differentiator #1: Brand Memory). */
export function brandContextBlock({ profile, dna }: BrandContext): string {
  return [
    `BRAND: ${profile.name}${profile.industry ? ` (${profile.industry})` : ""}`,
    `Products/services: ${list(profile.products)}`,
    `Audience: ${profile.audience ?? "—"}`,
    `Platforms: ${list(profile.platforms)}`,
    `Goals: ${list(profile.goals)}`,
    `Tone: ${dna?.voice.length ? dna.voice.join(", ") : (profile.tone ?? "—")}`,
    `Content pillars: ${list(dna?.pillars)}`,
    `Preferred CTAs: ${list(dna?.ctas)}`,
    `Use phrases: ${list(dna?.usePhrases)}`,
    `Never say: ${list(dna?.avoidPhrases)}`,
    dna?.guidelines ? `Guidelines: ${dna.guidelines}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
