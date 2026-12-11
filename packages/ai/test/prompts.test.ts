import { describe, expect, it } from "vitest";
import {
  BRIEF_SYSTEM,
  IDEAS_SYSTEM,
  INBOX_CATEGORIZE_SYSTEM,
  briefSchema,
  buildBriefPrompt,
  buildIdeasPrompt,
  buildInboxPrompt,
  createMockLlm,
  generateStructured,
  ideasSchema,
  inboxCategorySchema,
  lenientEnum,
  mockCategorize,
  structureFor,
  CONTENT_FORMATS,
  type BrandContext,
} from "../src";

const ctx: BrandContext = {
  profile: {
    name: "Ombra Fiore",
    industry: "Crochet fashion",
    products: ["Crochet phone pouch", "Mini handbag"],
    audience: "Young fashion-conscious customers",
    platforms: ["INSTAGRAM", "TIKTOK"],
    goals: ["Launch the pouch"],
    tone: "Warm",
  },
  dna: {
    voice: ["Warm", "Artistic"],
    pillars: ["Craftsmanship", "Styling"],
    ctas: ["Shop the pouch — link in bio"],
    usePhrases: ["stitch by stitch"],
    avoidPhrases: ["cheap", "100% organic"],
    guidelines: "Lead with texture.",
  },
};

describe("lenientEnum", () => {
  const format = lenientEnum(CONTENT_FORMATS);
  it.each([
    ["Carousel", "CAROUSEL"],
    ["carousel post", "CAROUSEL"],
    ["Reels", "REEL"],
    ["video script", "VIDEO_SCRIPT"],
    ["Instagram Story", null],
    ["podcast", null],
    [42, null],
  ])("%s → %s", (input, expected) => {
    expect(format.parse(input)).toBe(expected);
  });
});

describe("inbox categorisation", () => {
  it.each([
    ["Make a post about packaging.", "IDEA"],
    ["Customer asked if we ship internationally.", "FAQ"],
    ["I saw an interesting trend with the 'get ready with me' audio", "TREND"],
    ["Need Independence Day content.", "CAMPAIGN"],
    ["book photo shoot for the bucket hat", "TASK"],
  ])("mock sorts %j as %s (PRD §18 examples)", (text, category) => {
    expect(mockCategorize(text).category).toBe(category);
  });

  it("defaults unknown categories to IDEA and clips the reason", () => {
    const parsed = inboxCategorySchema.parse({
      category: "Opportunity",
      title: "x",
      reason: "y".repeat(500),
    });
    expect(parsed.category).toBe("IDEA");
    expect(parsed.reason).toHaveLength(200);
  });

  it("round-trips through the mock model", async () => {
    const res = await generateStructured(createMockLlm(), {
      system: INBOX_CATEGORIZE_SYSTEM,
      prompt: buildInboxPrompt("Ombra Fiore", "How long does shipping to Abuja take?"),
      schema: inboxCategorySchema,
    });
    expect(res.data.category).toBe("FAQ");
  });
});

describe("idea generation", () => {
  it("puts brand memory, constraints and existing ideas in the prompt", () => {
    const prompt = buildIdeasPrompt(
      ctx,
      { prompt: "Promote the new pouch", platform: "TIKTOK", pillar: "Styling", count: 4 },
      { existingTitles: ["Why handmade costs more"], activeCampaigns: ["Pouch Launch"] },
    );
    expect(prompt).toContain("Content pillars: Craftsmanship, Styling");
    expect(prompt).toContain("Never say: cheap, 100% organic");
    expect(prompt).toContain("Platform: TIKTOK");
    expect(prompt).toContain("- Why handmade costs more");
    expect(prompt).toContain("Active campaigns: Pouch Launch");
    expect(prompt).toContain("Return exactly 4 ideas");
  });

  it("mock honours count and constraints", async () => {
    const res = await generateStructured(createMockLlm(), {
      system: IDEAS_SYSTEM,
      prompt: buildIdeasPrompt(
        ctx,
        { prompt: "Promote", platform: "TIKTOK", format: "REEL", product: "Mini handbag", count: 3 },
        { existingTitles: [], activeCampaigns: [] },
      ),
      schema: ideasSchema,
    });
    expect(res.data.ideas).toHaveLength(3);
    for (const idea of res.data.ideas) {
      expect(idea).toMatchObject({ platform: "TIKTOK", format: "REEL" });
      expect(idea.title.toLowerCase()).toContain("mini handbag");
      expect(["Craftsmanship", "Styling"]).toContain(idea.pillar);
    }
  });

  it("drops invalid enum values instead of failing", () => {
    const parsed = ideasSchema.parse({
      ideas: [
        {
          title: "Hello world",
          description: "x",
          angle: "Educational",
          format: "Podcast",
          platform: "Myspace",
        },
      ],
    });
    expect(parsed.ideas[0]).toMatchObject({ format: null, platform: null, pillar: null });
  });
});

describe("brief generation", () => {
  it("picks a structure per format", () => {
    expect(structureFor("CAROUSEL")).toMatch(/slides/);
    expect(structureFor("REEL")).toMatch(/beats/);
    expect(structureFor(null)).toMatch(/parts of the post/);
  });

  it("mock brief is schema-valid and uses brand CTAs", async () => {
    const res = await generateStructured(createMockLlm(), {
      system: BRIEF_SYSTEM,
      prompt: buildBriefPrompt(ctx, {
        title: "Why handmade costs more",
        format: "CAROUSEL",
        platform: "INSTAGRAM",
      }),
      schema: briefSchema,
    });
    expect(res.data.cta).toBe("Shop the pouch — link in bio");
    expect(res.data.sections[0]!.purpose).toBe("Hook");
    expect(res.data.targetAudience).toBe("Young fashion-conscious customers");
  });

  it("rejects briefs with too few sections", () => {
    expect(() => briefSchema.parse({ title: "abc", hook: "abc", sections: [{ purpose: "x" }] })).toThrow();
  });
});

describe("mock ideas across batches", () => {
  it("does not repeat titles already in the prompt", async () => {
    const llm = createMockLlm();
    const first = await generateStructured(llm, {
      system: IDEAS_SYSTEM,
      prompt: buildIdeasPrompt(ctx, { prompt: "", count: 3 }, { existingTitles: [], activeCampaigns: [] }),
      schema: ideasSchema,
    });
    const titles = first.data.ideas.map((i) => i.title);
    const second = await generateStructured(llm, {
      system: IDEAS_SYSTEM,
      prompt: buildIdeasPrompt(
        ctx,
        { prompt: "", count: 3 },
        { existingTitles: titles, activeCampaigns: [] },
      ),
      schema: ideasSchema,
    });
    for (const idea of second.data.ideas) expect(titles).not.toContain(idea.title);
    expect(first.data.ideas[0]!.description).toMatch(/^An educational/);
  });
});
