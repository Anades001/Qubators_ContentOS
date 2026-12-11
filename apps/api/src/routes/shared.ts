import { z } from "zod";
import { StructuredOutputError, generateStructured, type BrandContext, type LlmClient } from "@contentos/ai";
import { Prisma, type Brand, type BrandDna, type PrismaClient } from "@contentos/db";
import { HttpError } from "../http";

// ─── Params ──────────────────────────────────────────────────────

export type Param = string | string[] | undefined;
export const one = (p: Param) => (Array.isArray(p) ? p[0] : p);

// ─── Input helpers ───────────────────────────────────────────────

export const text = (max: number) => z.string().trim().max(max);
export const optionalText = (max: number) =>
  text(max)
    .nullish()
    .transform((v) => (v ? v : null));
export const stringList = (maxItems: number, maxLen = 120) =>
  z
    .array(text(maxLen))
    .max(maxItems)
    .default([])
    .transform((items) => [...new Set(items.filter(Boolean))]);

export const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";

/**
 * zod applies defaults even to keys a PATCH omitted; keep only what the client actually sent.
 */
export function onlySent<T extends Record<string, unknown>>(parsed: T, body: unknown): Partial<T> {
  const sent = new Set(Object.keys((body ?? {}) as object));
  return Object.fromEntries(Object.entries(parsed).filter(([k]) => sent.has(k))) as Partial<T>;
}

// ─── Lookups ─────────────────────────────────────────────────────

export async function ownedBrand(db: PrismaClient, userId: string, rawId: Param): Promise<Brand> {
  const brandId = one(rawId);
  const brand = brandId ? await db.brand.findFirst({ where: { id: brandId, ownerId: userId } }) : null;
  if (!brand) throw new HttpError(404, "Brand not found");
  return brand;
}

export const currentDna = (db: PrismaClient, brandId: string): Promise<BrandDna | null> =>
  db.brandDna.findFirst({ where: { brandId }, orderBy: { version: "desc" } });

/** Brand-supplied text (FAQs, testimonials, guidelines) that counts as evidence for claims. */
export async function verifiedTexts(db: PrismaClient, brandId: string): Promise<string[]> {
  const assets = await db.asset.findMany({ where: { brandId, text: { not: null } }, select: { text: true } });
  return assets.map((a) => a.text ?? "");
}

// ─── AI jobs ─────────────────────────────────────────────────────

export interface AiRunResult<T> {
  aiJobId: string;
  data: T;
  evalMs: number;
  model: string;
  promptVersion: string;
}

/**
 * Runs one structured generation and records it in ai_jobs (PRD §3: every AI route reports
 * model, promptVersion and evalMs). Failures are logged, then surfaced as a 502.
 */
export async function runAiJob<S extends z.ZodType>(
  db: PrismaClient,
  llm: LlmClient,
  job: {
    brandId: string;
    kind: string;
    promptVersion: string;
    input: Prisma.InputJsonValue;
    system: string;
    prompt: string;
    schema: S;
    /** Shown to the user when the model answers but never produces valid output. */
    failMessage: string;
    temperature?: number;
  },
): Promise<AiRunResult<z.output<S>>> {
  const row = await db.aiJob.create({
    data: {
      brandId: job.brandId,
      kind: job.kind,
      model: llm.model,
      promptVersion: job.promptVersion,
      status: "RUNNING",
      input: job.input,
    },
  });

  try {
    const result = await generateStructured(llm, {
      system: job.system,
      prompt: job.prompt,
      schema: job.schema,
      temperature: job.temperature,
    });
    await db.aiJob.update({
      where: { id: row.id },
      data: {
        status: "SUCCEEDED",
        resultJson: result.data as Prisma.InputJsonValue,
        attempts: result.attempts,
        evalMs: result.evalMs,
        completedAt: new Date(),
      },
    });
    return {
      aiJobId: row.id,
      data: result.data,
      evalMs: result.evalMs,
      model: llm.model,
      promptVersion: job.promptVersion,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db.aiJob.update({
      where: { id: row.id },
      data: {
        status: "FAILED",
        error: message.slice(0, 2000),
        attempts: err instanceof StructuredOutputError ? err.attempts : 1,
        completedAt: new Date(),
      },
    });
    const unreachable = /fetch failed|ECONNREFUSED|ENOTFOUND/i.test(message);
    throw new HttpError(
      502,
      unreachable
        ? "The AI model is not reachable. Is Ollama running? (or set AI_DRIVER=mock)"
        : job.failMessage,
    );
  }
}

// ─── Brand memory for prompts ────────────────────────────────────

/** Profile + current DNA in the shape every generation prompt takes. */
export async function loadBrandContext(db: PrismaClient, brand: Brand): Promise<BrandContext> {
  const dna = await currentDna(db, brand.id);
  return {
    profile: {
      name: brand.name,
      industry: brand.industry,
      products: brand.products,
      audience: brand.audience,
      platforms: brand.platforms,
      personality: brand.personality,
      tone: brand.tone,
      goals: brand.goals,
      visualStyle: brand.visualStyle,
    },
    dna: dna
      ? {
          voice: dna.voice,
          pillars: dna.pillars,
          ctas: dna.ctas,
          usePhrases: dna.usePhrases,
          avoidPhrases: dna.avoidPhrases,
          guidelines: dna.guidelines,
        }
      : null,
  };
}
