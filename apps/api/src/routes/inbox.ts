import { Router, type Request } from "express";
import { z } from "zod";
import {
  INBOX_CATEGORIZE_PROMPT_VERSION,
  INBOX_CATEGORIZE_SYSTEM,
  buildInboxPrompt,
  inboxCategorySchema,
  type LlmClient,
} from "@contentos/ai";
import { InboxCategory, InboxStatus, type Prisma, type PrismaClient } from "@contentos/db";
import { HttpError, parseBody, route, type RequireUser } from "../http";
import { one, onlySent, ownedBrand, runAiJob, text, type Param } from "./shared";

const createSchema = z.object({ rawText: text(1000).min(1, "Write something first") });
const patchSchema = z.object({
  rawText: text(1000).min(1),
  title: text(80).nullable(),
  category: z.enum(InboxCategory),
  status: z.enum(InboxStatus),
});

const VIEWS = {
  active: [InboxStatus.NEW, InboxStatus.TRIAGED],
  archived: [InboxStatus.ARCHIVED],
} as const;

const include = { convertedIdea: { select: { id: true, title: true } } } satisfies Prisma.InboxItemInclude;

/** Content Inbox (PRD §18): capture now, let AI sort it, turn the good ones into ideas. */
export function inboxRouter({ db, llm }: { db: PrismaClient; llm: LlmClient }, requireUser: RequireUser) {
  const router = Router({ mergeParams: true });

  async function context(req: Request, itemId?: Param) {
    const user = await requireUser(req);
    const brand = await ownedBrand(db, user.id, req.params.brandId);
    if (itemId === undefined) return { brand, item: null };
    const id = one(itemId);
    const item = id ? await db.inboxItem.findFirst({ where: { id, brandId: brand.id } }) : null;
    if (!item) throw new HttpError(404, "Inbox item not found");
    return { brand, item };
  }

  router.get(
    "/",
    route(async (req, res) => {
      const { brand } = await context(req);
      const view = (one(req.query.view as Param) ?? "active") as keyof typeof VIEWS | "all";
      const category = one(req.query.category as Param);
      if (view !== "all" && !(view in VIEWS))
        throw new HttpError(400, "view must be active, archived or all");
      if (category && !(category in InboxCategory)) throw new HttpError(400, "Unknown category");
      const items = await db.inboxItem.findMany({
        where: {
          brandId: brand.id,
          ...(view === "all" ? {} : { status: { in: [...VIEWS[view]] } }),
          ...(category ? { category: category as InboxCategory } : {}),
        },
        orderBy: { createdAt: "desc" },
        include,
        take: 200,
      });
      const counts = await db.inboxItem.groupBy({
        by: ["category"],
        where: { brandId: brand.id, status: { in: [...VIEWS.active] } },
        _count: true,
      });
      res.json({ items, counts: Object.fromEntries(counts.map((c) => [c.category, c._count])) });
    }),
  );

  router.post(
    "/",
    route(async (req, res) => {
      const { brand } = await context(req);
      const { rawText } = parseBody(createSchema, req.body);
      const item = await db.inboxItem.create({ data: { brandId: brand.id, rawText }, include });
      res.status(201).json({ item });
    }),
  );

  router.post(
    "/:itemId/categorize",
    route(async (req, res) => {
      const { brand, item } = await context(req, req.params.itemId);
      const result = await runAiJob(db, llm, {
        brandId: brand.id,
        kind: "inbox-categorize",
        promptVersion: INBOX_CATEGORIZE_PROMPT_VERSION,
        input: { rawText: item!.rawText },
        system: INBOX_CATEGORIZE_SYSTEM,
        prompt: buildInboxPrompt(brand.name, item!.rawText),
        schema: inboxCategorySchema,
        temperature: 0.1,
        failMessage: "The AI could not sort this note. Pick a category yourself.",
      });
      const updated = await db.inboxItem.update({
        where: { id: item!.id },
        data: {
          category: result.data.category,
          title: result.data.title,
          status: item!.status === InboxStatus.NEW ? InboxStatus.TRIAGED : item!.status,
          aiJobId: result.aiJobId,
        },
        include,
      });
      res.json({
        item: updated,
        aiJobId: result.aiJobId,
        resultJson: result.data,
        model: result.model,
        promptVersion: result.promptVersion,
        evalMs: result.evalMs,
        guardrailWarnings: [],
      });
    }),
  );

  router.patch(
    "/:itemId",
    route(async (req, res) => {
      const { item } = await context(req, req.params.itemId);
      const data = onlySent(parseBody(patchSchema.partial(), req.body), req.body);
      // Choosing a category by hand counts as triage.
      if (data.category && data.category !== "UNSORTED" && !data.status && item!.status === InboxStatus.NEW) {
        data.status = InboxStatus.TRIAGED;
      }
      const updated = await db.inboxItem.update({ where: { id: item!.id }, data, include });
      res.json({ item: updated });
    }),
  );

  router.delete(
    "/:itemId",
    route(async (req, res) => {
      const { item } = await context(req, req.params.itemId);
      await db.inboxItem.delete({ where: { id: item!.id } });
      res.sendStatus(204);
    }),
  );

  /** Turns a note into a saved idea and archives the note. */
  router.post(
    "/:itemId/convert",
    route(async (req, res) => {
      const { brand, item } = await context(req, req.params.itemId);
      if (item!.convertedIdeaId) {
        throw new HttpError(409, "This note is already an idea", { ideaId: item!.convertedIdeaId });
      }
      const title = (item!.title ?? item!.rawText).replace(/\s+/g, " ").trim().slice(0, 140);
      const [idea, updated] = await db.$transaction(async (tx) => {
        const idea = await tx.idea.create({
          data: { brandId: brand.id, title, description: item!.rawText === title ? null : item!.rawText },
        });
        const updated = await tx.inboxItem.update({
          where: { id: item!.id },
          data: { status: InboxStatus.ARCHIVED, convertedIdeaId: idea.id },
          include,
        });
        return [idea, updated] as const;
      });
      res.status(201).json({ idea, item: updated });
    }),
  );

  return router;
}
