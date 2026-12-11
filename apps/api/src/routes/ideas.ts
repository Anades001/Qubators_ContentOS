import { Router, type Request } from "express";
import { z } from "zod";
import {
  BRIEF_PROMPT_VERSION,
  BRIEF_SYSTEM,
  IDEAS_PROMPT_VERSION,
  IDEAS_SYSTEM,
  briefSchema,
  buildBriefPrompt,
  buildIdeasPrompt,
  ideasSchema,
  scanClaims,
  type LlmClient,
} from "@contentos/ai";
import { ContentType, IdeaStatus, Platform, type Brief, type Prisma, type PrismaClient } from "@contentos/db";
import { HttpError, parseBody, route, type RequireUser } from "../http";
import {
  loadBrandContext,
  one,
  onlySent,
  optionalText,
  ownedBrand,
  runAiJob,
  text,
  verifiedTexts,
  type Param,
} from "./shared";

interface Deps {
  db: PrismaClient;
  llm: LlmClient;
}

// ─── Schemas ─────────────────────────────────────────────────────

const format = z.enum(ContentType).nullish();
const platform = z.enum(Platform).nullish();

const generateSchema = z.object({
  prompt: text(1000).default(""),
  goal: optionalText(140),
  platform,
  pillar: optionalText(80),
  product: optionalText(120),
  format,
  count: z.coerce.number().int().min(1).max(10).default(6),
  campaignId: z.string().max(40).nullish(),
});

const ideaFields = z.object({
  title: text(140).min(1, "Give the idea a title"),
  description: optionalText(1000),
  goal: optionalText(140),
  pillar: optionalText(80),
  product: optionalText(120),
  angle: optionalText(40),
  format,
  platform,
  rationale: optionalText(400),
  status: z.enum(IdeaStatus),
});
const ideaCreateSchema = ideaFields.omit({ status: true });

const sectionSchema = z.object({
  purpose: text(80).default(""),
  copy: text(1000).default(""),
  visual: text(500).default(""),
});
const briefPatchSchema = z.object({
  title: text(140).min(1),
  hook: text(300),
  objective: optionalText(500),
  targetAudience: optionalText(500),
  format,
  platform,
  sections: z.array(sectionSchema).max(20),
  cta: optionalText(300),
});

const IDEA_VIEWS: Record<string, IdeaStatus[]> = {
  active: [IdeaStatus.NEW, IdeaStatus.SELECTED, IdeaStatus.BRIEFED],
  new: [IdeaStatus.NEW],
  selected: [IdeaStatus.SELECTED],
  briefed: [IdeaStatus.BRIEFED],
  discarded: [IdeaStatus.DISCARDED],
};

// ─── Brief serialisation ─────────────────────────────────────────

export interface BriefSection {
  slide: number;
  purpose: string;
  copy: string;
  visual: string;
}

const toSlides = (sections: { purpose: string; copy: string; visual: string }[]): BriefSection[] =>
  sections.map((s, i) => ({ slide: i + 1, purpose: s.purpose, copy: s.copy, visual: s.visual }));

/** API shape: `slidesJson` is exposed as `sections`. */
export function briefOut(brief: Brief) {
  const { slidesJson, ...rest } = brief;
  const sections = Array.isArray(slidesJson) ? (slidesJson as unknown as BriefSection[]) : [];
  return { ...rest, sections, guardrailWarnings: brief.guardrailWarnings ?? [] };
}

async function scanBrief(
  db: PrismaClient,
  brandId: string,
  b: {
    title: string;
    hook: string;
    objective?: string | null;
    cta?: string | null;
    sections: { copy: string }[];
  },
) {
  return scanClaims(
    [b.title, b.hook, b.objective ?? "", b.cta ?? "", ...b.sections.map((s) => s.copy)],
    await verifiedTexts(db, brandId),
  );
}

// ─── Ideas (PRD §10) + briefs (PRD §11) ──────────────────────────

export function ideasRouter({ db, llm }: Deps, requireUser: RequireUser) {
  const router = Router({ mergeParams: true });

  async function brandFor(req: Request) {
    const user = await requireUser(req);
    return ownedBrand(db, user.id, req.params.brandId);
  }

  async function ideaFor(req: Request, rawId: Param) {
    const brand = await brandFor(req);
    const id = one(rawId);
    const idea = id ? await db.idea.findFirst({ where: { id, brandId: brand.id } }) : null;
    if (!idea) throw new HttpError(404, "Idea not found");
    return { brand, idea };
  }

  router.get(
    "/",
    route(async (req, res) => {
      const brand = await brandFor(req);
      const view = one(req.query.view as Param) ?? "active";
      const statuses = view === "all" ? undefined : IDEA_VIEWS[view];
      if (view !== "all" && !statuses)
        throw new HttpError(400, `view must be one of all, ${Object.keys(IDEA_VIEWS).join(", ")}`);
      const ideas = await db.idea.findMany({
        where: { brandId: brand.id, ...(statuses ? { status: { in: statuses } } : {}) },
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { briefs: true } }, campaign: { select: { id: true, name: true } } },
        take: 300,
      });
      const counts = await db.idea.groupBy({ by: ["status"], where: { brandId: brand.id }, _count: true });
      res.json({ ideas, counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) });
    }),
  );

  /** Generates ideas and saves them all as NEW, so nothing the AI suggested gets lost. */
  router.post(
    "/generate",
    route(async (req, res) => {
      const brand = await brandFor(req);
      const input = parseBody(generateSchema, req.body);
      if (input.campaignId) {
        const campaign = await db.campaign.findFirst({ where: { id: input.campaignId, brandId: brand.id } });
        if (!campaign) throw new HttpError(400, "Campaign not found for this brand");
      }
      const [ctx, existing, campaigns] = await Promise.all([
        loadBrandContext(db, brand),
        db.idea.findMany({
          where: { brandId: brand.id, status: { not: IdeaStatus.DISCARDED } },
          orderBy: { createdAt: "desc" },
          select: { title: true },
          take: 25,
        }),
        db.campaign.findMany({
          where: { brandId: brand.id, status: { in: ["PLANNING", "ACTIVE"] } },
          select: { name: true },
        }),
      ]);

      const result = await runAiJob(db, llm, {
        brandId: brand.id,
        kind: "ideas-generate",
        promptVersion: IDEAS_PROMPT_VERSION,
        input: input as Prisma.InputJsonValue,
        system: IDEAS_SYSTEM,
        prompt: buildIdeasPrompt(ctx, input, {
          existingTitles: existing.map((i) => i.title),
          activeCampaigns: campaigns.map((c) => c.name),
        }),
        schema: ideasSchema,
        temperature: 0.8,
        failMessage: "The AI could not come up with valid ideas. Try again or rephrase your request.",
      });

      const drafts = result.data.ideas.slice(0, input.count);
      const ideas = await db.$transaction(
        drafts.map((d) =>
          db.idea.create({
            data: {
              brandId: brand.id,
              campaignId: input.campaignId ?? null,
              title: d.title,
              description: d.description || null,
              angle: d.angle,
              // The user's explicit choices win over whatever the model returned.
              format: input.format ?? d.format,
              platform: input.platform ?? d.platform,
              pillar: input.pillar ?? d.pillar,
              goal: input.goal ?? d.goal,
              product: input.product ?? null,
              rationale: d.rationale,
              aiJobId: result.aiJobId,
            },
            include: { _count: { select: { briefs: true } }, campaign: { select: { id: true, name: true } } },
          }),
        ),
      );

      res.status(201).json({
        ideas,
        aiJobId: result.aiJobId,
        resultJson: result.data,
        model: result.model,
        promptVersion: result.promptVersion,
        evalMs: result.evalMs,
        guardrailWarnings: scanClaims(
          drafts.flatMap((d) => [d.title, d.description]),
          await verifiedTexts(db, brand.id),
        ),
      });
    }),
  );

  router.post(
    "/",
    route(async (req, res) => {
      const brand = await brandFor(req);
      const data = parseBody(ideaCreateSchema, req.body);
      const idea = await db.idea.create({
        data: { ...data, brandId: brand.id },
        include: { _count: { select: { briefs: true } }, campaign: { select: { id: true, name: true } } },
      });
      res.status(201).json({ idea });
    }),
  );

  router.get(
    "/:ideaId",
    route(async (req, res) => {
      const { idea } = await ideaFor(req, req.params.ideaId);
      const [briefs, sources] = await Promise.all([
        db.brief.findMany({ where: { ideaId: idea.id }, orderBy: { createdAt: "desc" } }),
        db.inboxItem.findMany({
          where: { convertedIdeaId: idea.id },
          select: { id: true, rawText: true, category: true },
        }),
      ]);
      res.json({ idea, briefs: briefs.map(briefOut), sources });
    }),
  );

  router.patch(
    "/:ideaId",
    route(async (req, res) => {
      const { idea } = await ideaFor(req, req.params.ideaId);
      const data = onlySent(parseBody(ideaFields.partial(), req.body), req.body);
      const updated = await db.idea.update({ where: { id: idea.id }, data });
      res.json({ idea: updated });
    }),
  );

  router.delete(
    "/:ideaId",
    route(async (req, res) => {
      const { idea } = await ideaFor(req, req.params.ideaId);
      await db.idea.delete({ where: { id: idea.id } });
      res.sendStatus(204);
    }),
  );

  /** Each generation adds a new brief; earlier drafts stay available. */
  router.post(
    "/:ideaId/briefs/generate",
    route(async (req, res) => {
      const { brand, idea } = await ideaFor(req, req.params.ideaId);
      const ctx = await loadBrandContext(db, brand);
      const ideaInput = {
        title: idea.title,
        description: idea.description,
        goal: idea.goal,
        pillar: idea.pillar,
        product: idea.product,
        angle: idea.angle,
        format: idea.format,
        platform: idea.platform,
      };
      const result = await runAiJob(db, llm, {
        brandId: brand.id,
        kind: "brief-generate",
        promptVersion: BRIEF_PROMPT_VERSION,
        input: { ideaId: idea.id, ...ideaInput },
        system: BRIEF_SYSTEM,
        prompt: buildBriefPrompt(ctx, ideaInput),
        schema: briefSchema,
        failMessage: "The AI could not write a valid brief. Try again or start one yourself.",
      });
      const draft = result.data;
      const guardrailWarnings = await scanBrief(db, brand.id, draft);
      const brief = await db.$transaction(async (tx) => {
        const created = await tx.brief.create({
          data: {
            brandId: brand.id,
            ideaId: idea.id,
            title: draft.title,
            hook: draft.hook,
            objective: draft.objective || null,
            targetAudience: draft.targetAudience || null,
            format: idea.format,
            platform: idea.platform,
            slidesJson: toSlides(draft.sections) as unknown as Prisma.InputJsonValue,
            cta: draft.cta || null,
            guardrailWarnings: guardrailWarnings as unknown as Prisma.InputJsonValue,
            aiJobId: result.aiJobId,
          },
        });
        await tx.idea.update({ where: { id: idea.id }, data: { status: IdeaStatus.BRIEFED } });
        return created;
      });
      res.status(201).json({
        brief: briefOut(brief),
        aiJobId: result.aiJobId,
        resultJson: draft,
        model: result.model,
        promptVersion: result.promptVersion,
        evalMs: result.evalMs,
        guardrailWarnings,
      });
    }),
  );

  /** "I'll write it myself": a blank brief pre-filled from the idea. */
  router.post(
    "/:ideaId/briefs",
    route(async (req, res) => {
      const { brand, idea } = await ideaFor(req, req.params.ideaId);
      const brief = await db.$transaction(async (tx) => {
        const created = await tx.brief.create({
          data: {
            brandId: brand.id,
            ideaId: idea.id,
            title: idea.title,
            hook: "",
            objective: idea.goal,
            format: idea.format,
            platform: idea.platform,
            slidesJson: toSlides([
              { purpose: "Hook", copy: "", visual: "" },
              { purpose: "", copy: "", visual: "" },
              { purpose: "CTA", copy: "", visual: "" },
            ]) as unknown as Prisma.InputJsonValue,
          },
        });
        await tx.idea.update({ where: { id: idea.id }, data: { status: IdeaStatus.BRIEFED } });
        return created;
      });
      res.status(201).json({ brief: briefOut(brief) });
    }),
  );

  return router;
}

export function briefsRouter({ db }: Pick<Deps, "db">, requireUser: RequireUser) {
  const router = Router({ mergeParams: true });

  async function briefFor(req: Request) {
    const user = await requireUser(req);
    const brand = await ownedBrand(db, user.id, req.params.brandId);
    const id = one(req.params.briefId);
    const brief = id ? await db.brief.findFirst({ where: { id, brandId: brand.id } }) : null;
    if (!brief) throw new HttpError(404, "Brief not found");
    return { brand, brief };
  }

  router.get(
    "/:briefId",
    route(async (req, res) => {
      const { brief } = await briefFor(req);
      res.json({ brief: briefOut(brief) });
    }),
  );

  /** Saves edits and re-runs the claim check on the new copy. */
  router.patch(
    "/:briefId",
    route(async (req, res) => {
      const { brand, brief } = await briefFor(req);
      const { sections, ...rest } = onlySent(parseBody(briefPatchSchema.partial(), req.body), req.body);
      const current = briefOut(brief);
      const merged = {
        title: rest.title ?? current.title,
        hook: rest.hook ?? current.hook,
        objective: rest.objective !== undefined ? rest.objective : current.objective,
        cta: rest.cta !== undefined ? rest.cta : current.cta,
        sections: sections ?? current.sections,
      };
      const guardrailWarnings = await scanBrief(db, brand.id, merged);
      const updated = await db.brief.update({
        where: { id: brief.id },
        data: {
          ...rest,
          ...(sections ? { slidesJson: toSlides(sections) as unknown as Prisma.InputJsonValue } : {}),
          guardrailWarnings: guardrailWarnings as unknown as Prisma.InputJsonValue,
        },
      });
      res.json({ brief: briefOut(updated) });
    }),
  );

  router.delete(
    "/:briefId",
    route(async (req, res) => {
      const { brief } = await briefFor(req);
      await db.brief.delete({ where: { id: brief.id } });
      // An idea with no briefs left goes back to being a plain idea.
      if ((await db.brief.count({ where: { ideaId: brief.ideaId } })) === 0) {
        await db.idea.updateMany({
          where: { id: brief.ideaId, status: IdeaStatus.BRIEFED },
          data: { status: IdeaStatus.SELECTED },
        });
      }
      res.sendStatus(204);
    }),
  );

  return router;
}
