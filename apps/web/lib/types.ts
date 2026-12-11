export const PLATFORMS = [
  "INSTAGRAM",
  "TIKTOK",
  "LINKEDIN",
  "PINTEREST",
  "FACEBOOK",
  "YOUTUBE",
  "X",
] as const;
export type Platform = (typeof PLATFORMS)[number];

export const PLATFORM_LABELS: Record<Platform, string> = {
  INSTAGRAM: "Instagram",
  TIKTOK: "TikTok",
  LINKEDIN: "LinkedIn",
  PINTEREST: "Pinterest",
  FACEBOOK: "Facebook",
  YOUTUBE: "YouTube",
  X: "X",
};

export interface BrandInput {
  name: string;
  industry: string;
  products: string[];
  audience: string;
  platforms: Platform[];
  personality: string;
  tone: string;
  goals: string[];
  visualStyle: string;
  colors: { primary?: string; accent?: string } | null;
}

export interface Brand
  extends Omit<BrandInput, "industry" | "audience" | "personality" | "tone" | "visualStyle"> {
  id: string;
  slug: string;
  industry: string | null;
  audience: string | null;
  personality: string | null;
  tone: string | null;
  visualStyle: string | null;
  createdAt: string;
  updatedAt: string;
  dnaVersion?: number | null;
}

export interface DnaFields {
  voice: string[];
  pillars: string[];
  ctas: string[];
  usePhrases: string[];
  avoidPhrases: string[];
  guidelines: string;
}

export interface BrandDna extends Omit<DnaFields, "guidelines"> {
  id: string;
  version: number;
  guidelines: string | null;
  sourceAiJobId: string | null;
  createdAt: string;
}

export interface GuardrailWarning {
  claim: string;
  reason: string;
}

export interface DnaDraftResponse {
  aiJobId: string;
  resultJson: DnaFields;
  model: string;
  promptVersion: string;
  evalMs: number;
  guardrailWarnings: GuardrailWarning[];
}

export const emptyBrandInput = (): BrandInput => ({
  name: "",
  industry: "",
  products: [],
  audience: "",
  platforms: [],
  personality: "",
  tone: "",
  goals: [],
  visualStyle: "",
  colors: { primary: "#E8B4B8", accent: "#C9A96A" },
});

export const brandToInput = (b: Brand): BrandInput => ({
  name: b.name,
  industry: b.industry ?? "",
  products: b.products,
  audience: b.audience ?? "",
  platforms: b.platforms,
  personality: b.personality ?? "",
  tone: b.tone ?? "",
  goals: b.goals,
  visualStyle: b.visualStyle ?? "",
  colors: b.colors ?? null,
});

export const emptyDna = (): DnaFields => ({
  voice: [],
  pillars: [],
  ctas: [],
  usePhrases: [],
  avoidPhrases: [],
  guidelines: "",
});

export const dnaToFields = (d: BrandDna): DnaFields => ({
  voice: d.voice,
  pillars: d.pillars,
  ctas: d.ctas,
  usePhrases: d.usePhrases,
  avoidPhrases: d.avoidPhrases,
  guidelines: d.guidelines ?? "",
});

// ─── Phase 2: inbox, ideas, briefs ───────────────────────────────

export const INBOX_CATEGORIES = ["IDEA", "TREND", "TASK", "FAQ", "CAMPAIGN", "UNSORTED"] as const;
export type InboxCategory = (typeof INBOX_CATEGORIES)[number];

export const INBOX_LABELS: Record<InboxCategory, { label: string; icon: string; tone: string }> = {
  IDEA: { label: "Idea", icon: "💡", tone: "bg-plum-soft text-plum" },
  TREND: { label: "Trend", icon: "📈", tone: "bg-[#E8F4FD] text-[#175CD3]" },
  TASK: { label: "Task", icon: "✓", tone: "bg-[#F2F4F7] text-[#344054]" },
  FAQ: { label: "FAQ", icon: "❓", tone: "bg-[#FFF8EB] text-[#8a5a00]" },
  CAMPAIGN: { label: "Campaign", icon: "🗓", tone: "bg-[#FCE7EC] text-[#9F1239]" },
  UNSORTED: { label: "Unsorted", icon: "•", tone: "bg-cream text-stone" },
};

export interface InboxItem {
  id: string;
  rawText: string;
  title: string | null;
  category: InboxCategory;
  status: "NEW" | "TRIAGED" | "ARCHIVED";
  convertedIdea: { id: string; title: string } | null;
  createdAt: string;
}

export const CONTENT_FORMATS = [
  "CAROUSEL",
  "POST",
  "REEL",
  "STORY",
  "VIDEO_SCRIPT",
  "CAPTION",
  "PIN",
  "THREAD",
  "EMAIL",
  "IMAGE",
] as const;
export type ContentFormat = (typeof CONTENT_FORMATS)[number];

export const FORMAT_LABELS: Record<ContentFormat, string> = {
  CAROUSEL: "Carousel",
  POST: "Post",
  REEL: "Reel",
  STORY: "Story",
  VIDEO_SCRIPT: "Video script",
  CAPTION: "Caption",
  PIN: "Pin",
  THREAD: "Thread",
  EMAIL: "Email",
  IMAGE: "Image",
};

export type IdeaStatus = "NEW" | "SELECTED" | "BRIEFED" | "DISCARDED";

export interface Idea {
  id: string;
  title: string;
  description: string | null;
  goal: string | null;
  pillar: string | null;
  product: string | null;
  angle: string | null;
  format: ContentFormat | null;
  platform: Platform | null;
  rationale: string | null;
  status: IdeaStatus;
  aiJobId: string | null;
  createdAt: string;
  _count?: { briefs: number };
  campaign?: { id: string; name: string } | null;
}

export interface BriefSection {
  slide?: number;
  purpose: string;
  copy: string;
  visual: string;
}

export interface Brief {
  id: string;
  ideaId: string;
  title: string;
  hook: string;
  objective: string | null;
  targetAudience: string | null;
  format: ContentFormat | null;
  platform: Platform | null;
  sections: BriefSection[];
  cta: string | null;
  guardrailWarnings: GuardrailWarning[];
  aiJobId: string | null;
  createdAt: string;
  updatedAt: string;
}

/** "Slide" for carousels, "Beat" for video, "Frame" for stories, "Part" otherwise. */
export function sectionUnit(format: ContentFormat | null | undefined): string {
  if (format === "CAROUSEL") return "Slide";
  if (format === "REEL" || format === "VIDEO_SCRIPT") return "Beat";
  if (format === "STORY") return "Frame";
  if (format === "THREAD") return "Post";
  return "Part";
}

export const timeAgo = (iso: string) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d}d ago` : new Date(iso).toLocaleDateString();
};
