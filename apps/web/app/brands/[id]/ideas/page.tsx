"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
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
  type ContentFormat,
  type GuardrailWarning,
  type Idea,
  type IdeaStatus,
  type Platform,
} from "@/lib/types";
import { useBrand } from "@/lib/use-brand";

const VIEWS = [
  { key: "active", label: "All ideas" },
  { key: "selected", label: "☆ Shortlist" },
  { key: "briefed", label: "Briefed" },
  { key: "discarded", label: "Discarded" },
] as const;
type View = (typeof VIEWS)[number]["key"];

interface GenerateForm {
  prompt: string;
  goal: string;
  platform: Platform | "";
  pillar: string;
  product: string;
  format: ContentFormat | "";
  count: number;
}

function Select<T extends string>({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: T | "";
  onChange: (v: T | "") => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <select
        id={id}
        className="input !py-2.5"
        value={value}
        onChange={(e) => onChange(e.target.value as T | "")}
      >
        <option value="">Any</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function IdeasView() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const { brand, dna, error: brandError } = useBrand(id);
  const [view, setView] = useState<View>("active");
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [counts, setCounts] = useState<Partial<Record<IdeaStatus, number>>>({});
  const [form, setForm] = useState<GenerateForm>({
    prompt: params.get("prompt") ?? "",
    goal: "",
    platform: "",
    pillar: "",
    product: "",
    format: "",
    count: 6,
  });
  const [showOptions, setShowOptions] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [warnings, setWarnings] = useState<GuardrailWarning[]>([]);
  const [manualTitle, setManualTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api<{ ideas: Idea[]; counts: Partial<Record<IdeaStatus, number>> }>(
      `/api/brands/${id}/ideas?view=${view}`,
    );
    setIdeas(res.ideas);
    setCounts(res.counts);
  }, [id, view]);

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, [load]);

  const set = <K extends keyof GenerateForm>(key: K, value: GenerateForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);
    setError(null);
    try {
      const res = await api<{ ideas: Idea[]; guardrailWarnings: GuardrailWarning[] }>(
        `/api/brands/${id}/ideas/generate`,
        {
          method: "POST",
          body: {
            prompt: form.prompt,
            goal: form.goal || null,
            platform: form.platform || null,
            pillar: form.pillar || null,
            product: form.product || null,
            format: form.format || null,
            count: form.count,
          },
        },
      );
      setFresh(new Set(res.ideas.map((i) => i.id)));
      setWarnings(res.guardrailWarnings);
      if (view !== "active") setView("active");
      else await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate ideas");
    } finally {
      setGenerating(false);
    }
  }

  async function setStatus(idea: Idea, status: IdeaStatus) {
    setError(null);
    try {
      await api(`/api/brands/${id}/ideas/${idea.id}`, { method: "PATCH", body: { status } });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update");
    }
  }

  async function addManual(e: React.FormEvent) {
    e.preventDefault();
    if (!manualTitle.trim()) return;
    try {
      const { idea } = await api<{ idea: Idea }>(`/api/brands/${id}/ideas`, {
        method: "POST",
        body: { title: manualTitle },
      });
      setManualTitle("");
      setFresh(new Set([idea.id]));
      if (view === "active") await load();
      else setView("active");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add idea");
    }
  }

  const activeCount = (counts.NEW ?? 0) + (counts.SELECTED ?? 0) + (counts.BRIEFED ?? 0);
  const viewCount: Record<View, number> = {
    active: activeCount,
    selected: counts.SELECTED ?? 0,
    briefed: counts.BRIEFED ?? 0,
    discarded: counts.DISCARDED ?? 0,
  };

  return (
    <AppShell wide>
      {brand ? (
        <BrandHeader
          brandId={id}
          name={brand.name}
          industry={brand.industry}
          dnaVersion={dna?.version}
          badges={{ ideas: activeCount || undefined }}
        />
      ) : (
        <Spinner label={brandError ?? "Loading…"} />
      )}
      <Flash error={error} />

      <form onSubmit={generate} className="card mt-6 space-y-4">
        <div>
          <label htmlFor="prompt" className="label">
            What do you want content for?
          </label>
          <textarea
            id="prompt"
            className="input min-h-[80px]"
            placeholder={`e.g. I want to promote my new ${brand?.products[0]?.toLowerCase() ?? "product"}`}
            value={form.prompt}
            maxLength={1000}
            onChange={(e) => set("prompt", e.target.value)}
          />
        </div>
        {!dna && brand ? (
          <p className="rounded-xl bg-[#FFF8EB] px-4 py-3 text-[13px] text-[#8a5a00]">
            Ideas are sharper with a Brand DNA.{" "}
            <Link className="font-semibold underline" href={`/onboarding?brand=${id}`}>
              Set it up →
            </Link>
          </p>
        ) : null}
        {showOptions ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="label" htmlFor="goal">
                Goal
              </label>
              <input
                id="goal"
                className="input !py-2.5"
                list="goal-options"
                placeholder="e.g. Drive pre-orders"
                value={form.goal}
                onChange={(e) => set("goal", e.target.value)}
              />
              <datalist id="goal-options">
                {brand?.goals.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>
            <Select
              id="platform"
              label="Platform"
              value={form.platform}
              onChange={(v) => set("platform", v)}
              options={(brand?.platforms.length ? brand.platforms : [...PLATFORMS]).map((p) => ({
                value: p,
                label: PLATFORM_LABELS[p],
              }))}
            />
            <Select
              id="format"
              label="Format"
              value={form.format}
              onChange={(v) => set("format", v)}
              options={CONTENT_FORMATS.map((f) => ({ value: f, label: FORMAT_LABELS[f] }))}
            />
            <Select
              id="pillar"
              label="Content pillar"
              value={form.pillar}
              onChange={(v) => set("pillar", v)}
              options={(dna?.pillars ?? []).map((p) => ({ value: p, label: p }))}
            />
            <Select
              id="product"
              label="Product"
              value={form.product}
              onChange={(v) => set("product", v)}
              options={(brand?.products ?? []).map((p) => ({ value: p, label: p }))}
            />
            <div>
              <label className="label" htmlFor="count">
                How many
              </label>
              <select
                id="count"
                className="input !py-2.5"
                value={form.count}
                onChange={(e) => set("count", Number(e.target.value))}
              >
                {[3, 6, 10].map((n) => (
                  <option key={n} value={n}>
                    {n} ideas
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            className="text-[13px] font-medium text-stone hover:text-ink"
            onClick={() => setShowOptions((s) => !s)}
          >
            {showOptions ? "− Fewer options" : "+ Goal, platform, format, pillar, product"}
          </button>
          <button className="btn-accent" disabled={generating}>
            {generating ? "Thinking…" : "✨ Generate ideas"}
          </button>
        </div>
      </form>

      {warnings.length ? (
        <div className="mt-4">
          <GuardrailBanner warnings={warnings} />
        </div>
      ) : null}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 overflow-x-auto" role="group" aria-label="Filter ideas">
          {VIEWS.map((v) => (
            <button
              key={v.key}
              aria-pressed={view === v.key}
              onClick={() => setView(v.key)}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-medium transition ${
                view === v.key ? "bg-ink text-cream" : "text-stone hover:bg-white hover:text-ink"
              }`}
            >
              {v.label}
              {viewCount[v.key] ? <span className="ml-1.5 opacity-60">{viewCount[v.key]}</span> : null}
            </button>
          ))}
        </div>
        <form onSubmit={addManual} className="flex w-full gap-2 sm:w-auto">
          <input
            aria-label="New idea title"
            className="input !py-2 sm:w-64"
            placeholder="Add your own idea…"
            value={manualTitle}
            onChange={(e) => setManualTitle(e.target.value)}
          />
          <button className="btn-ghost !py-2" disabled={!manualTitle.trim()}>
            Add
          </button>
        </form>
      </div>

      {generating ? (
        <div className="card mt-4 py-8 text-center">
          <Spinner label="Brainstorming with your Brand DNA…" />
        </div>
      ) : null}

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {ideas === null ? (
          <Spinner label="Loading ideas…" />
        ) : ideas.length === 0 && !generating ? (
          <p className="card py-10 text-center text-stone md:col-span-2 xl:col-span-3">
            {view === "active"
              ? "No ideas yet — describe what you want content for and generate some."
              : "Nothing here yet."}
          </p>
        ) : (
          ideas.map((idea) => {
            const briefs = idea._count?.briefs ?? 0;
            return (
              <article
                key={idea.id}
                className={`card flex flex-col gap-3 transition ${fresh.has(idea.id) ? "ring-2 ring-plum-soft" : ""} ${idea.status === "DISCARDED" ? "opacity-70" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <IdeaChips idea={idea} />
                  {idea.status !== "DISCARDED" ? (
                    <button
                      aria-label={idea.status === "SELECTED" ? "Remove from shortlist" : "Add to shortlist"}
                      aria-pressed={idea.status === "SELECTED"}
                      disabled={idea.status === "BRIEFED"}
                      title={idea.status === "BRIEFED" ? "Briefed" : "Shortlist"}
                      onClick={() => void setStatus(idea, idea.status === "SELECTED" ? "NEW" : "SELECTED")}
                      className={`shrink-0 rounded-full px-2 text-lg leading-none ${idea.status === "SELECTED" || idea.status === "BRIEFED" ? "text-gold" : "text-line hover:text-gold"}`}
                    >
                      ★
                    </button>
                  ) : null}
                </div>
                <h2 className="font-display text-xl leading-snug">
                  <Link href={`/brands/${id}/ideas/${idea.id}`} className="hover:underline">
                    {idea.title}
                  </Link>
                </h2>
                {idea.description ? <p className="text-[14px] text-[#4c4744]">{idea.description}</p> : null}
                {idea.goal ? <p className="text-[13px] text-stone">Goal: {idea.goal}</p> : null}
                {idea.rationale ? (
                  <details className="text-[13px] text-stone">
                    <summary className="cursor-pointer font-medium text-plum">Why this idea?</summary>
                    <p className="mt-1.5">{idea.rationale}</p>
                  </details>
                ) : null}
                <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-3">
                  {idea.status === "DISCARDED" ? (
                    <button className="btn-ghost !px-4 !py-2" onClick={() => void setStatus(idea, "NEW")}>
                      Restore
                    </button>
                  ) : (
                    <>
                      <Link
                        href={`/brands/${id}/ideas/${idea.id}${briefs ? "" : "?generate=1"}`}
                        className={`${briefs ? "btn-ghost" : "btn-primary"} !px-4 !py-2`}
                      >
                        {briefs ? "Open brief →" : "Write brief →"}
                      </Link>
                      <button
                        className="ml-auto rounded-full px-3 py-2 text-[13px] text-stone hover:bg-cream"
                        onClick={() => void setStatus(idea, "DISCARDED")}
                      >
                        Discard
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </AppShell>
  );
}

export default function IdeasPage() {
  return (
    <Suspense>
      <IdeasView />
    </Suspense>
  );
}
