"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { AppShell, Spinner } from "@/components/AppShell";
import { BrandHeader, Flash } from "@/components/BrandHeader";
import { GuardrailBanner } from "@/components/DnaEditor";
import { IdeaChips } from "@/components/IdeaChips";
import { api } from "@/lib/api-client";
import {
  CONTENT_FORMATS,
  FORMAT_LABELS,
  PLATFORMS,
  PLATFORM_LABELS,
  sectionUnit,
  timeAgo,
  type Brief,
  type BriefSection,
  type ContentFormat,
  type Idea,
  type Platform,
} from "@/lib/types";
import { useBrand } from "@/lib/use-brand";

interface IdeaDetail {
  idea: Idea;
  briefs: Brief[];
  sources: { id: string; rawText: string; category: string }[];
}

type BriefDraft = Pick<
  Brief,
  "title" | "hook" | "objective" | "targetAudience" | "format" | "platform" | "cta"
> & {
  sections: BriefSection[];
};

const toDraft = (b: Brief): BriefDraft => ({
  title: b.title,
  hook: b.hook,
  objective: b.objective ?? "",
  targetAudience: b.targetAudience ?? "",
  format: b.format,
  platform: b.platform,
  cta: b.cta ?? "",
  sections: b.sections.map(({ purpose, copy, visual }) => ({ purpose, copy, visual })),
});

const same = (a: BriefDraft, b: BriefDraft) => JSON.stringify(a) === JSON.stringify(b);

/** Plain-text export for pasting into Notes, Docs or a designer's chat. */
function briefAsText(d: BriefDraft): string {
  const unit = sectionUnit(d.format);
  return [
    d.title,
    "",
    `Hook: ${d.hook}`,
    d.objective ? `Objective: ${d.objective}` : "",
    d.targetAudience ? `Audience: ${d.targetAudience}` : "",
    [d.format && FORMAT_LABELS[d.format], d.platform && PLATFORM_LABELS[d.platform]]
      .filter(Boolean)
      .join(" · "),
    "",
    ...d.sections.flatMap((s, i) => [
      `${unit} ${i + 1}${s.purpose ? ` — ${s.purpose}` : ""}`,
      s.copy ? `  Copy: ${s.copy}` : "",
      s.visual ? `  Visual: ${s.visual}` : "",
    ]),
    "",
    d.cta ? `CTA: ${d.cta}` : "",
  ]
    .filter((l, i, all) => l !== "" || (all[i - 1] !== "" && i > 0))
    .join("\n");
}

function IdeaEditor({
  idea,
  pillars,
  products,
  onSave,
  onCancel,
}: {
  idea: Idea;
  pillars: string[];
  products: string[];
  onSave: (patch: Partial<Idea>) => Promise<void>;
  onCancel: () => void;
}) {
  const [d, setD] = useState({
    title: idea.title,
    description: idea.description ?? "",
    goal: idea.goal ?? "",
    pillar: idea.pillar ?? "",
    product: idea.product ?? "",
    angle: idea.angle ?? "",
    format: idea.format ?? "",
    platform: idea.platform ?? "",
  });
  const set = (k: keyof typeof d, v: string) => setD((x) => ({ ...x, [k]: v }));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void onSave({
          ...d,
          description: d.description || null,
          goal: d.goal || null,
          pillar: d.pillar || null,
          product: d.product || null,
          angle: d.angle || null,
          format: (d.format || null) as ContentFormat | null,
          platform: (d.platform || null) as Platform | null,
        });
      }}
    >
      <div>
        <label className="label" htmlFor="idea-title">
          Title
        </label>
        <input
          id="idea-title"
          className="input !py-2.5"
          value={d.title}
          onChange={(e) => set("title", e.target.value)}
          required
        />
      </div>
      <div>
        <label className="label" htmlFor="idea-desc">
          Description
        </label>
        <textarea
          id="idea-desc"
          className="input min-h-[80px] !py-2.5"
          value={d.description}
          onChange={(e) => set("description", e.target.value)}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="idea-format">
            Format
          </label>
          <select
            id="idea-format"
            className="input !py-2.5"
            value={d.format}
            onChange={(e) => set("format", e.target.value)}
          >
            <option value="">—</option>
            {CONTENT_FORMATS.map((f) => (
              <option key={f} value={f}>
                {FORMAT_LABELS[f]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="idea-platform">
            Platform
          </label>
          <select
            id="idea-platform"
            className="input !py-2.5"
            value={d.platform}
            onChange={(e) => set("platform", e.target.value)}
          >
            <option value="">—</option>
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {PLATFORM_LABELS[p]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="idea-pillar">
            Pillar
          </label>
          <input
            id="idea-pillar"
            className="input !py-2.5"
            list="pillars"
            value={d.pillar}
            onChange={(e) => set("pillar", e.target.value)}
          />
          <datalist id="pillars">
            {pillars.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="label" htmlFor="idea-product">
            Product
          </label>
          <input
            id="idea-product"
            className="input !py-2.5"
            list="products"
            value={d.product}
            onChange={(e) => set("product", e.target.value)}
          />
          <datalist id="products">
            {products.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="label" htmlFor="idea-angle">
            Angle
          </label>
          <input
            id="idea-angle"
            className="input !py-2.5"
            placeholder="e.g. Educational"
            value={d.angle}
            onChange={(e) => set("angle", e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="idea-goal">
            Goal
          </label>
          <input
            id="idea-goal"
            className="input !py-2.5"
            value={d.goal}
            onChange={(e) => set("goal", e.target.value)}
          />
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" className="btn-ghost !py-2" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn-primary !py-2">Save idea</button>
      </div>
    </form>
  );
}

function SectionRow({
  index,
  unit,
  section,
  last,
  onChange,
  onMove,
  onRemove,
}: {
  index: number;
  unit: string;
  section: BriefSection;
  last: boolean;
  onChange: (s: BriefSection) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  const id = `s${index}`;
  return (
    <li className="grid gap-3 border-b border-line py-4 last:border-0 md:grid-cols-[72px_160px_1fr_1fr_auto] md:items-start">
      <div className="text-[13px] font-semibold text-plum md:pt-3">
        {unit} {index + 1}
      </div>
      <div>
        <label className="label md:sr-only" htmlFor={`${id}-purpose`}>
          Purpose
        </label>
        <input
          id={`${id}-purpose`}
          className="input !py-2.5"
          placeholder="Purpose"
          value={section.purpose}
          onChange={(e) => onChange({ ...section, purpose: e.target.value })}
        />
      </div>
      <div>
        <label className="label md:sr-only" htmlFor={`${id}-copy`}>
          Copy
        </label>
        <textarea
          id={`${id}-copy`}
          className="input min-h-[84px] !py-2.5"
          placeholder="Copy"
          value={section.copy}
          onChange={(e) => onChange({ ...section, copy: e.target.value })}
        />
      </div>
      <div>
        <label className="label md:sr-only" htmlFor={`${id}-visual`}>
          Visual
        </label>
        <textarea
          id={`${id}-visual`}
          className="input min-h-[84px] !py-2.5"
          placeholder="Visual direction"
          value={section.visual}
          onChange={(e) => onChange({ ...section, visual: e.target.value })}
        />
      </div>
      <div className="flex gap-1 md:flex-col md:pt-1.5">
        <button
          type="button"
          aria-label={`Move ${unit} ${index + 1} up`}
          disabled={index === 0}
          className="rounded-full px-2 py-1 text-stone hover:bg-cream disabled:opacity-30"
          onClick={() => onMove(-1)}
        >
          ↑
        </button>
        <button
          type="button"
          aria-label={`Move ${unit} ${index + 1} down`}
          disabled={last}
          className="rounded-full px-2 py-1 text-stone hover:bg-cream disabled:opacity-30"
          onClick={() => onMove(1)}
        >
          ↓
        </button>
        <button
          type="button"
          aria-label={`Remove ${unit} ${index + 1}`}
          className="rounded-full px-2 py-1 text-stone hover:bg-[#FDECEC] hover:text-danger"
          onClick={onRemove}
        >
          ✕
        </button>
      </div>
    </li>
  );
}

function IdeaDetailView() {
  const { id, ideaId } = useParams<{ id: string; ideaId: string }>();
  const router = useRouter();
  const params = useSearchParams();
  const { brand, dna, error: brandError } = useBrand(id);
  const [data, setData] = useState<IdeaDetail | null>(null);
  const [briefIndex, setBriefIndex] = useState(0);
  const [draft, setDraft] = useState<BriefDraft | null>(null);
  const [editingIdea, setEditingIdea] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const autoStarted = useRef(false);

  const brief = data?.briefs[briefIndex] ?? null;
  const dirty = Boolean(brief && draft && !same(draft, toDraft(brief)));

  const load = useCallback(async () => {
    const res = await api<IdeaDetail>(`/api/brands/${id}/ideas/${ideaId}`);
    setData(res);
    return res;
  }, [id, ideaId]);

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, [load]);

  useEffect(() => {
    setDraft(brief ? toDraft(brief) : null);
  }, [brief]);

  // Warn before leaving with unsaved brief edits.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const generate = useCallback(async () => {
    setGenerating(true);
    setError(null);
    try {
      await api(`/api/brands/${id}/ideas/${ideaId}/briefs/generate`, { method: "POST" });
      await load();
      setBriefIndex(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not write the brief");
    } finally {
      setGenerating(false);
    }
  }, [id, ideaId, load]);

  // "Write brief →" from the ideas list lands here with ?generate=1.
  useEffect(() => {
    if (!data || autoStarted.current || params.get("generate") !== "1") return;
    autoStarted.current = true;
    router.replace(`/brands/${id}/ideas/${ideaId}`);
    if (data.briefs.length === 0) void generate();
  }, [data, params, generate, router, id, ideaId]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const startBlank = () =>
    run(async () => {
      await api(`/api/brands/${id}/ideas/${ideaId}/briefs`, { method: "POST" });
      await load();
      setBriefIndex(0);
    });

  const save = () =>
    run(async () => {
      if (!brief || !draft) return;
      const { brief: saved } = await api<{ brief: Brief }>(`/api/brands/${id}/briefs/${brief.id}`, {
        method: "PATCH",
        body: {
          ...draft,
          objective: draft.objective || null,
          targetAudience: draft.targetAudience || null,
          cta: draft.cta || null,
        },
      });
      setData((d) => (d ? { ...d, briefs: d.briefs.map((b) => (b.id === saved.id ? saved : b)) } : d));
      flash(saved.guardrailWarnings.length ? "Saved — check the flagged claims" : "Brief saved");
    });

  const regenerate = () => {
    if (
      dirty &&
      !window.confirm(
        "You have unsaved edits. Write a new draft anyway? (Your current draft stays in the list.)",
      )
    )
      return;
    void generate();
  };

  const deleteBrief = () => {
    if (!brief || !window.confirm("Delete this brief draft?")) return;
    void run(async () => {
      await api(`/api/brands/${id}/briefs/${brief.id}`, { method: "DELETE" });
      await load();
      setBriefIndex(0);
    });
  };

  const saveIdea = (patch: Partial<Idea>) =>
    run(async () => {
      const { idea } = await api<{ idea: Idea }>(`/api/brands/${id}/ideas/${ideaId}`, {
        method: "PATCH",
        body: patch,
      });
      setData((d) => (d ? { ...d, idea } : d));
      setEditingIdea(false);
      flash("Idea updated");
    });

  const copy = async () => {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(briefAsText(draft));
      flash("Brief copied as text");
    } catch {
      setError("Could not copy — your browser blocked clipboard access");
    }
  };

  const setSection = (i: number, s: BriefSection) =>
    setDraft((d) => (d ? { ...d, sections: d.sections.map((x, j) => (j === i ? s : x)) } : d));
  const moveSection = (i: number, dir: -1 | 1) =>
    setDraft((d) => {
      if (!d) return d;
      const next = [...d.sections];
      const [s] = next.splice(i, 1);
      next.splice(i + dir, 0, s!);
      return { ...d, sections: next };
    });

  const idea = data?.idea;
  const unit = sectionUnit(draft?.format ?? idea?.format);

  return (
    <AppShell wide>
      {brand ? (
        <BrandHeader brandId={id} name={brand.name} industry={brand.industry} dnaVersion={dna?.version} />
      ) : (
        <Spinner label={brandError ?? "Loading…"} />
      )}
      <Flash notice={notice} error={error} />

      <Link
        href={`/brands/${id}/ideas`}
        className="mt-6 inline-block text-[13px] font-medium text-stone hover:text-ink"
      >
        ← All ideas
      </Link>

      {!idea ? (
        <div className="mt-6">
          <Spinner label="Loading idea…" />
        </div>
      ) : (
        <div className="mt-3 grid gap-6 lg:grid-cols-[340px_1fr]">
          <aside className="card h-fit space-y-4" aria-labelledby="idea-heading">
            <div className="flex items-center justify-between">
              <h2 id="idea-heading" className="text-[15px] uppercase tracking-[.08em] text-stone">
                Idea
              </h2>
              {!editingIdea ? (
                <button className="text-[13px] font-medium text-plum" onClick={() => setEditingIdea(true)}>
                  Edit
                </button>
              ) : null}
            </div>
            {editingIdea ? (
              <IdeaEditor
                idea={idea}
                pillars={dna?.pillars ?? []}
                products={brand?.products ?? []}
                onSave={saveIdea}
                onCancel={() => setEditingIdea(false)}
              />
            ) : (
              <>
                <h3 className="font-display text-2xl leading-snug">{idea.title}</h3>
                <IdeaChips idea={idea} />
                {idea.description ? <p className="text-[14px] text-[#4c4744]">{idea.description}</p> : null}
                <dl className="space-y-1 text-[13px]">
                  {idea.goal ? (
                    <div>
                      <dt className="inline text-stone">Goal: </dt>
                      <dd className="inline">{idea.goal}</dd>
                    </div>
                  ) : null}
                  {idea.product ? (
                    <div>
                      <dt className="inline text-stone">Product: </dt>
                      <dd className="inline">{idea.product}</dd>
                    </div>
                  ) : null}
                </dl>
                {idea.rationale ? (
                  <div className="rounded-xl bg-plum-soft px-4 py-3 text-[13px] text-plum">
                    <p className="font-semibold">Why this idea?</p>
                    <p className="mt-1">{idea.rationale}</p>
                  </div>
                ) : null}
                {data.sources.length ? (
                  <div className="text-[13px] text-stone">
                    <p className="font-medium">From your inbox</p>
                    {data.sources.map((s) => (
                      <p key={s.id} className="mt-1 italic">
                        “{s.rawText}”
                      </p>
                    ))}
                  </div>
                ) : null}
              </>
            )}
          </aside>

          <section className="card" aria-labelledby="brief-heading">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 id="brief-heading" className="text-[15px] uppercase tracking-[.08em] text-stone">
                Content brief
              </h2>
              {data.briefs.length > 1 ? (
                <select
                  aria-label="Brief draft"
                  className="rounded-full border border-line bg-white px-3 py-1.5 text-[13px]"
                  value={briefIndex}
                  onChange={(e) => {
                    if (dirty && !window.confirm("Discard unsaved edits?")) return;
                    setBriefIndex(Number(e.target.value));
                  }}
                >
                  {data.briefs.map((b, i) => (
                    <option key={b.id} value={i}>
                      Draft {data.briefs.length - i} · {timeAgo(b.createdAt)}
                      {i === 0 ? " (latest)" : ""}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>

            {generating ? (
              <div className="py-14 text-center">
                <Spinner label="Writing your brief — hook, structure, copy and visuals…" />
              </div>
            ) : !brief || !draft ? (
              <div className="py-10 text-center">
                <p className="text-stone">No brief yet. Turn this idea into a ready-to-make plan.</p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <button className="btn-accent" onClick={() => void generate()}>
                    ✨ Generate brief
                  </button>
                  <button className="btn-ghost" disabled={busy} onClick={() => void startBlank()}>
                    Write it myself
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <GuardrailBanner warnings={brief.guardrailWarnings} />
                <div>
                  <label className="label" htmlFor="b-title">
                    Title
                  </label>
                  <input
                    id="b-title"
                    className="input"
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="b-hook">
                    Hook
                  </label>
                  <textarea
                    id="b-hook"
                    className="input min-h-[64px] font-display text-lg"
                    value={draft.hook}
                    placeholder="The opening line that stops the scroll"
                    onChange={(e) => setDraft({ ...draft, hook: e.target.value })}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="b-objective">
                      Objective
                    </label>
                    <input
                      id="b-objective"
                      className="input"
                      value={draft.objective ?? ""}
                      onChange={(e) => setDraft({ ...draft, objective: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="b-audience">
                      Target audience
                    </label>
                    <input
                      id="b-audience"
                      className="input"
                      value={draft.targetAudience ?? ""}
                      onChange={(e) => setDraft({ ...draft, targetAudience: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="b-format">
                      Format
                    </label>
                    <select
                      id="b-format"
                      className="input"
                      value={draft.format ?? ""}
                      onChange={(e) =>
                        setDraft({ ...draft, format: (e.target.value || null) as ContentFormat | null })
                      }
                    >
                      <option value="">—</option>
                      {CONTENT_FORMATS.map((f) => (
                        <option key={f} value={f}>
                          {FORMAT_LABELS[f]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="b-platform">
                      Platform
                    </label>
                    <select
                      id="b-platform"
                      className="input"
                      value={draft.platform ?? ""}
                      onChange={(e) =>
                        setDraft({ ...draft, platform: (e.target.value || null) as Platform | null })
                      }
                    >
                      <option value="">—</option>
                      {PLATFORMS.map((p) => (
                        <option key={p} value={p}>
                          {PLATFORM_LABELS[p]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="hidden gap-3 border-b border-line pb-2 text-[12px] font-semibold uppercase tracking-[.06em] text-stone md:grid md:grid-cols-[72px_160px_1fr_1fr_auto]">
                    <span>{unit}</span>
                    <span>Purpose</span>
                    <span>Copy</span>
                    <span>Visual</span>
                    <span className="w-8" />
                  </div>
                  <ol>
                    {draft.sections.map((s, i) => (
                      <SectionRow
                        key={i}
                        index={i}
                        unit={unit}
                        section={s}
                        last={i === draft.sections.length - 1}
                        onChange={(next) => setSection(i, next)}
                        onMove={(dir) => moveSection(i, dir)}
                        onRemove={() =>
                          setDraft({ ...draft, sections: draft.sections.filter((_, j) => j !== i) })
                        }
                      />
                    ))}
                  </ol>
                  <button
                    type="button"
                    className="mt-2 text-[13px] font-medium text-plum"
                    disabled={draft.sections.length >= 20}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        sections: [...draft.sections, { purpose: "", copy: "", visual: "" }],
                      })
                    }
                  >
                    + Add {unit.toLowerCase()}
                  </button>
                </div>

                <div>
                  <label className="label" htmlFor="b-cta">
                    Call to action
                  </label>
                  <input
                    id="b-cta"
                    className="input"
                    value={draft.cta ?? ""}
                    onChange={(e) => setDraft({ ...draft, cta: e.target.value })}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
                  <button
                    className="btn-primary"
                    disabled={busy || !dirty || !draft.title.trim()}
                    onClick={() => void save()}
                  >
                    {busy ? "Saving…" : dirty ? "Save changes" : "Saved"}
                  </button>
                  <button className="btn-accent" disabled={busy} onClick={regenerate}>
                    ✨ New draft
                  </button>
                  <button className="btn-ghost" onClick={() => void copy()}>
                    Copy as text
                  </button>
                  <button
                    className="ml-auto rounded-full px-3 py-2 text-[13px] text-stone hover:bg-[#FDECEC] hover:text-danger"
                    onClick={deleteBrief}
                  >
                    Delete draft
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}

export default function IdeaPage() {
  return (
    <Suspense>
      <IdeaDetailView />
    </Suspense>
  );
}
