import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MockLlmClient, createMockLlm, type LlmClient } from "@contentos/ai";
import { LocalStorage } from "@contentos/storage";
import { createApp } from "../src/app";

/** Integration tests for Phase 2 (inbox → ideas → briefs) against a real Postgres. */
const hasDb = Boolean(process.env.DATABASE_URL);
const { prisma } = hasDb ? await import("@contentos/db") : { prisma: undefined as never };

const run = randomUUID().slice(0, 8);
const owner = { id: `test_owner_${run}`, email: `owner_${run}@test.local`, name: "Owner" };
const other = { id: `test_other_${run}`, email: `other_${run}@test.local`, name: "Other" };

function makeApp(llm: LlmClient = createMockLlm()) {
  return createApp({
    flags: { publisher: false, analytics: false, imageGen: false, billing: false },
    storage: new LocalStorage({
      rootDir: "/tmp",
      bucket: "t",
      publicBaseUrl: "http://x",
      signingSecret: "s".repeat(32),
    }),
    signingSecret: "s".repeat(32),
    appUrl: "http://localhost:3000",
    authHandler: (_req, res) => res.sendStatus(204),
    getSessionUser: async (req) => {
      const id = req.headers["x-test-user"];
      return id === owner.id ? owner : id === other.id ? other : null;
    },
    userOwnsBrand: async () => false,
    pingDb: async () => {},
    brands: { db: prisma, llm },
  });
}

describe.skipIf(!hasDb)("inbox → ideas → briefs (integration)", () => {
  const app = makeApp();
  const as = (u: { id: string }) => ({ "x-test-user": u.id });
  let brandId = "";
  let base = "";

  beforeAll(async () => {
    await prisma.user.createMany({ data: [owner, other] });
    const brand = await prisma.brand.create({
      data: {
        ownerId: owner.id,
        slug: "ombra",
        name: "Ombra Fiore",
        industry: "Crochet fashion",
        products: ["Crochet phone pouch"],
        audience: "Young fashion-conscious customers",
        platforms: ["INSTAGRAM"],
        goals: ["Launch the pouch"],
      },
    });
    await prisma.brandDna.create({
      data: {
        brandId: brand.id,
        version: 1,
        voice: ["Warm"],
        pillars: ["Craftsmanship", "Styling"],
        ctas: ["Shop the pouch — link in bio"],
        usePhrases: [],
        avoidPhrases: ["cheap"],
      },
    });
    await prisma.asset.create({
      data: { brandId: brand.id, kind: "FAQ", name: "Yarn", text: "Our yarn is certified organic cotton." },
    });
    brandId = brand.id;
    base = `/api/brands/${brandId}`;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [owner.id, other.id] } } });
    await prisma.$disconnect();
  });

  // ── Inbox ──

  let itemId = "";

  it("captures, categorises and lists inbox notes", async () => {
    const created = await request(app)
      .post(`${base}/inbox`)
      .set(as(owner))
      .send({ rawText: "Customer asked if we ship internationally." });
    expect(created.status).toBe(201);
    expect(created.body.item).toMatchObject({ category: "UNSORTED", status: "NEW" });
    itemId = created.body.item.id;

    const sorted = await request(app).post(`${base}/inbox/${itemId}/categorize`).set(as(owner));
    expect(sorted.status).toBe(200);
    expect(sorted.body.item).toMatchObject({ category: "FAQ", status: "TRIAGED" });
    expect(sorted.body.promptVersion).toBe("inbox-categorize@1");

    await request(app)
      .post(`${base}/inbox`)
      .set(as(owner))
      .send({ rawText: "Need Independence Day content" });
    const list = await request(app).get(`${base}/inbox`).set(as(owner));
    expect(list.body.items).toHaveLength(2);
    expect(list.body.counts).toMatchObject({ FAQ: 1, UNSORTED: 1 });

    const faqs = await request(app).get(`${base}/inbox?category=FAQ`).set(as(owner));
    expect(faqs.body.items.map((i: { id: string }) => i.id)).toEqual([itemId]);
  });

  it("rejects empty notes and bad filters", async () => {
    expect((await request(app).post(`${base}/inbox`).set(as(owner)).send({ rawText: "   " })).status).toBe(
      400,
    );
    expect((await request(app).get(`${base}/inbox?view=nope`).set(as(owner))).status).toBe(400);
    expect((await request(app).get(`${base}/inbox?category=NOPE`).set(as(owner))).status).toBe(400);
  });

  it("treats a manual category change as triage", async () => {
    const note = await request(app).post(`${base}/inbox`).set(as(owner)).send({ rawText: "Restock yarn" });
    const res = await request(app)
      .patch(`${base}/inbox/${note.body.item.id}`)
      .set(as(owner))
      .send({ category: "TASK" });
    expect(res.body.item).toMatchObject({ category: "TASK", status: "TRIAGED", rawText: "Restock yarn" });
  });

  it("keeps other users out of the inbox", async () => {
    expect((await request(app).get(`${base}/inbox`).set(as(other))).status).toBe(404);
    expect((await request(app).post(`${base}/inbox/${itemId}/categorize`).set(as(other))).status).toBe(404);
    expect((await request(app).get(`${base}/inbox`)).status).toBe(401);
  });

  let convertedIdeaId = "";

  it("converts a note into an idea once and archives it", async () => {
    const res = await request(app).post(`${base}/inbox/${itemId}/convert`).set(as(owner));
    expect(res.status).toBe(201);
    expect(res.body.item).toMatchObject({ status: "ARCHIVED", convertedIdeaId: res.body.idea.id });
    expect(res.body.idea.description).toBe("Customer asked if we ship internationally.");
    convertedIdeaId = res.body.idea.id;

    const again = await request(app).post(`${base}/inbox/${itemId}/convert`).set(as(owner));
    expect(again.status).toBe(409);

    const active = await request(app).get(`${base}/inbox`).set(as(owner));
    expect(active.body.items.some((i: { id: string }) => i.id === itemId)).toBe(false);
    const archived = await request(app).get(`${base}/inbox?view=archived`).set(as(owner));
    expect(archived.body.items[0].convertedIdea.id).toBe(convertedIdeaId);
  });

  // ── Ideas ──

  let ideaId = "";

  it("generates and saves ideas, honouring the user's choices", async () => {
    const res = await request(app)
      .post(`${base}/ideas/generate`)
      .set(as(owner))
      .send({ prompt: "Promote my new crochet phone pouch", platform: "TIKTOK", format: "REEL", count: 4 });
    expect(res.status).toBe(201);
    expect(res.body.ideas).toHaveLength(4);
    for (const idea of res.body.ideas) {
      expect(idea).toMatchObject({
        platform: "TIKTOK",
        format: "REEL",
        status: "NEW",
        aiJobId: res.body.aiJobId,
      });
      expect(["Craftsmanship", "Styling"]).toContain(idea.pillar);
    }
    expect(res.body.promptVersion).toBe("ideas-generate@1");
    ideaId = res.body.ideas[0].id;

    const job = await prisma.aiJob.findUniqueOrThrow({ where: { id: res.body.aiJobId } });
    expect(job.status).toBe("SUCCEEDED");
  });

  it("sends existing ideas to the model so it doesn't repeat them", async () => {
    let seenPrompt = "";
    const spy = new MockLlmClient((messages, call) => {
      seenPrompt = messages[1]!.content;
      return call ? JSON.stringify({ ideas: [{ title: "Fresh idea", description: "d" }] }) : "{}";
    });
    await request(makeApp(spy))
      .post(`${base}/ideas/generate`)
      .set(as(owner))
      .send({ prompt: "more", count: 1 });
    expect(seenPrompt).toContain("do NOT repeat");
    expect(seenPrompt).toContain("Customer asked if we ship internationally");
    expect(seenPrompt).toContain("Content pillars: Craftsmanship, Styling");
  });

  it("clamps extra ideas from the model to the requested count", async () => {
    const chatty = new MockLlmClient(() =>
      JSON.stringify({
        ideas: Array.from({ length: 5 }, (_, i) => ({ title: `Idea number ${i}`, description: "" })),
      }),
    );
    const res = await request(makeApp(chatty))
      .post(`${base}/ideas/generate`)
      .set(as(owner))
      .send({ count: 2 });
    expect(res.body.ideas).toHaveLength(2);
  });

  it("validates generate input", async () => {
    const res = await request(app)
      .post(`${base}/ideas/generate`)
      .set(as(owner))
      .send({ count: 50, platform: "MYSPACE" });
    expect(res.status).toBe(400);
  });

  it("filters ideas by status and supports select/discard", async () => {
    await request(app).patch(`${base}/ideas/${ideaId}`).set(as(owner)).send({ status: "SELECTED" });
    const selected = await request(app).get(`${base}/ideas?view=selected`).set(as(owner));
    expect(selected.body.ideas.map((i: { id: string }) => i.id)).toEqual([ideaId]);

    const lastId = (await request(app).get(`${base}/ideas?view=new`).set(as(owner))).body.ideas[0].id;
    await request(app).patch(`${base}/ideas/${lastId}`).set(as(owner)).send({ status: "DISCARDED" });
    const active = await request(app).get(`${base}/ideas`).set(as(owner));
    expect(active.body.ideas.some((i: { id: string }) => i.id === lastId)).toBe(false);
    expect(active.body.counts.DISCARDED).toBe(1);
  });

  it("creates ideas manually and keeps omitted fields on PATCH", async () => {
    const created = await request(app)
      .post(`${base}/ideas`)
      .set(as(owner))
      .send({ title: "Packaging ASMR", pillar: "Craftsmanship", format: "REEL" });
    expect(created.status).toBe(201);
    const patched = await request(app)
      .patch(`${base}/ideas/${created.body.idea.id}`)
      .set(as(owner))
      .send({ title: "Packaging ASMR 2" });
    expect(patched.body.idea).toMatchObject({
      title: "Packaging ASMR 2",
      pillar: "Craftsmanship",
      format: "REEL",
    });
  });

  // ── Briefs ──

  let briefId = "";

  it("generates a brief from an idea and marks the idea briefed", async () => {
    const res = await request(app).post(`${base}/ideas/${ideaId}/briefs/generate`).set(as(owner));
    expect(res.status).toBe(201);
    expect(res.body.brief).toMatchObject({
      ideaId,
      format: "REEL",
      platform: "TIKTOK",
      cta: "Shop the pouch — link in bio",
    });
    expect(res.body.brief.sections[0]).toMatchObject({ slide: 1, purpose: "Hook" });
    expect(res.body.brief.slidesJson).toBeUndefined();
    briefId = res.body.brief.id;

    const detail = await request(app).get(`${base}/ideas/${ideaId}`).set(as(owner));
    expect(detail.body.idea.status).toBe("BRIEFED");
    expect(detail.body.briefs).toHaveLength(1);
  });

  it("re-checks claims on every brief save, allowing ones backed by brand FAQs", async () => {
    const res = await request(app)
      .patch(`${base}/briefs/${briefId}`)
      .set(as(owner))
      .send({
        hook: "The best pouch you'll ever own",
        sections: [
          { purpose: "Hook", copy: "Made from certified organic cotton", visual: "close-up" },
          { purpose: "CTA", copy: "Guaranteed to last forever", visual: "" },
        ],
      });
    expect(res.status).toBe(200);
    expect(res.body.brief.sections.map((s: { slide: number }) => s.slide)).toEqual([1, 2]);
    const claims = res.body.brief.guardrailWarnings.map((w: { claim: string }) => w.claim);
    expect(claims).toEqual(expect.arrayContaining(["best", "Guaranteed"]));
    expect(claims).not.toContain("certified");
    expect(res.body.brief.cta).toBe("Shop the pouch — link in bio");

    const fixed = await request(app)
      .patch(`${base}/briefs/${briefId}`)
      .set(as(owner))
      .send({
        hook: "A pouch made to last",
        sections: [{ purpose: "Hook", copy: "Stitch by stitch", visual: "" }],
      });
    expect(fixed.body.brief.guardrailWarnings).toEqual([]);
  });

  it("starts a blank brief by hand", async () => {
    const res = await request(app).post(`${base}/ideas/${convertedIdeaId}/briefs`).set(as(owner));
    expect(res.status).toBe(201);
    expect(res.body.brief.sections.map((s: { purpose: string }) => s.purpose)).toEqual(["Hook", "", "CTA"]);
  });

  it("returns a failed brief generation as 502 without changing the idea", async () => {
    const before = await prisma.idea.findUniqueOrThrow({ where: { id: convertedIdeaId } });
    const res = await request(makeApp(new MockLlmClient(() => "{}")))
      .post(`${base}/ideas/${convertedIdeaId}/briefs/generate`)
      .set(as(owner));
    expect(res.status).toBe(502);
    expect((await prisma.idea.findUniqueOrThrow({ where: { id: convertedIdeaId } })).status).toBe(
      before.status,
    );
  });

  it("puts an idea back to SELECTED when its last brief is deleted", async () => {
    expect((await request(app).delete(`${base}/briefs/${briefId}`).set(as(owner))).status).toBe(204);
    const idea = await prisma.idea.findUniqueOrThrow({ where: { id: ideaId } });
    expect(idea.status).toBe("SELECTED");
  });

  it("keeps other users away from ideas and briefs", async () => {
    expect((await request(app).get(`${base}/ideas/${ideaId}`).set(as(other))).status).toBe(404);
    expect((await request(app).post(`${base}/ideas/generate`).set(as(other)).send({})).status).toBe(404);
    const brief = await prisma.brief.findFirstOrThrow({ where: { brandId } });
    expect(
      (await request(app).patch(`${base}/briefs/${brief.id}`).set(as(other)).send({ hook: "x" })).status,
    ).toBe(404);
  });
});
