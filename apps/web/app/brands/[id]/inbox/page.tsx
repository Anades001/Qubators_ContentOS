"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppShell, Spinner } from "@/components/AppShell";
import { BrandHeader, Flash } from "@/components/BrandHeader";
import { api } from "@/lib/api-client";
import { INBOX_CATEGORIES, INBOX_LABELS, timeAgo, type InboxCategory, type InboxItem } from "@/lib/types";
import { useBrand } from "@/lib/use-brand";

const EXAMPLES = [
  "Make a post about packaging",
  "Customer asked if we ship internationally",
  "Saw a trend: 'what I ordered vs what I got'",
  "Need Independence Day content",
  "Book a photo shoot for the new colours",
];

type Filter = InboxCategory | "ALL";

export default function InboxPage() {
  const { id } = useParams<{ id: string }>();
  const { brand, dna, error: brandError } = useBrand(id);
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [counts, setCounts] = useState<Partial<Record<InboxCategory, number>>>({});
  const [filter, setFilter] = useState<Filter>("ALL");
  const [archived, setArchived] = useState(false);
  const [draft, setDraft] = useState("");
  const [sorting, setSorting] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [placeholder] = useState(() => EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)]);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const q = new URLSearchParams({ view: archived ? "archived" : "active" });
    if (filter !== "ALL") q.set("category", filter);
    const res = await api<{ items: InboxItem[]; counts: Partial<Record<InboxCategory, number>> }>(
      `/api/brands/${id}/inbox?${q}`,
    );
    setItems(res.items);
    setCounts(res.counts);
  }, [id, filter, archived]);

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, [load]);

  const replace = (item: InboxItem) =>
    setItems((list) => list?.map((i) => (i.id === item.id ? item : i)) ?? null);
  const remove = (itemId: string) => setItems((list) => list?.filter((i) => i.id !== itemId) ?? null);
  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };
  const bump = (from: InboxCategory | null, to: InboxCategory | null) =>
    setCounts((c) => {
      const next = { ...c };
      if (from) next[from] = Math.max(0, (next[from] ?? 0) - 1);
      if (to) next[to] = (next[to] ?? 0) + 1;
      return next;
    });

  async function categorize(item: InboxItem) {
    setSorting((s) => new Set(s).add(item.id));
    try {
      const res = await api<{ item: InboxItem }>(`/api/brands/${id}/inbox/${item.id}/categorize`, {
        method: "POST",
      });
      replace(res.item);
      bump(item.category, res.item.category);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sort that note");
    } finally {
      setSorting((s) => {
        const next = new Set(s);
        next.delete(item.id);
        return next;
      });
    }
  }

  async function capture(e: React.FormEvent) {
    e.preventDefault();
    const rawText = draft.trim();
    if (!rawText) return;
    setError(null);
    try {
      const { item } = await api<{ item: InboxItem }>(`/api/brands/${id}/inbox`, {
        method: "POST",
        body: { rawText },
      });
      setDraft("");
      inputRef.current?.focus();
      if (!archived && (filter === "ALL" || filter === "UNSORTED"))
        setItems((list) => [item, ...(list ?? [])]);
      bump(null, "UNSORTED");
      void categorize(item);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    }
  }

  async function update(item: InboxItem, body: Partial<Pick<InboxItem, "category" | "status">>) {
    setError(null);
    try {
      const res = await api<{ item: InboxItem }>(`/api/brands/${id}/inbox/${item.id}`, {
        method: "PATCH",
        body,
      });
      if (body.status) {
        remove(item.id);
        bump(item.category, null);
        flash(body.status === "ARCHIVED" ? "Archived" : "Moved back to the inbox");
      } else {
        replace(res.item);
        bump(item.category, res.item.category);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update");
    }
  }

  async function convert(item: InboxItem) {
    setError(null);
    try {
      const res = await api<{ item: InboxItem; idea: { id: string; title: string } }>(
        `/api/brands/${id}/inbox/${item.id}/convert`,
        { method: "POST" },
      );
      remove(item.id);
      bump(item.category, null);
      setNotice(null);
      setNotice(`Saved as an idea: “${res.idea.title}”`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not convert");
    }
  }

  async function destroy(item: InboxItem) {
    if (!window.confirm("Delete this note for good?")) return;
    try {
      await api(`/api/brands/${id}/inbox/${item.id}`, { method: "DELETE" });
      remove(item.id);
      if (!archived) bump(item.category, null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete");
    }
  }

  async function sortAll() {
    for (const item of (items ?? []).filter((i) => i.category === "UNSORTED")) await categorize(item);
  }

  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
  const unsorted = (items ?? []).filter((i) => i.category === "UNSORTED" && !sorting.has(i.id)).length;

  return (
    <AppShell wide>
      {brand ? (
        <BrandHeader
          brandId={id}
          name={brand.name}
          industry={brand.industry}
          dnaVersion={dna?.version}
          badges={{ inbox: total || undefined }}
        />
      ) : (
        <Spinner label={brandError ?? "Loading…"} />
      )}
      <Flash notice={notice} error={error} />

      <form onSubmit={capture} className="card mt-6">
        <label htmlFor="capture" className="label">
          Capture a thought
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="capture"
            ref={inputRef}
            className="input"
            placeholder={`e.g. ${placeholder}`}
            value={draft}
            maxLength={1000}
            onChange={(e) => setDraft(e.target.value)}
            autoComplete="off"
          />
          <button className="btn-primary shrink-0" disabled={!draft.trim()}>
            Add to inbox
          </button>
        </div>
        <p className="mt-2 text-xs text-stone">
          Press Enter to save. AI sorts it into ideas, trends, tasks, FAQs or campaigns.
        </p>
      </form>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
          {(["ALL", ...INBOX_CATEGORIES] as Filter[]).map((f) => {
            const n = f === "ALL" ? total : (counts[f] ?? 0);
            if (f !== "ALL" && f !== filter && !n && !archived) return null;
            const active = filter === f;
            return (
              <button
                key={f}
                aria-pressed={active}
                onClick={() => setFilter(f)}
                className={`rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition ${
                  active ? "border-ink bg-ink text-cream" : "border-line bg-white hover:border-stone"
                }`}
              >
                {f === "ALL" ? "All" : `${INBOX_LABELS[f].icon} ${INBOX_LABELS[f].label}`}
                {!archived && n ? <span className="ml-1.5 opacity-60">{n}</span> : null}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-3">
          {unsorted > 1 && !archived ? (
            <button className="btn-accent !px-4 !py-2" onClick={() => void sortAll()}>
              ✨ Sort {unsorted} notes
            </button>
          ) : null}
          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-stone">
            <input
              type="checkbox"
              checked={archived}
              onChange={(e) => setArchived(e.target.checked)}
              className="accent-plum"
            />
            Show archived
          </label>
        </div>
      </div>

      <ul className="mt-4 space-y-3">
        {items === null ? (
          <li>
            <Spinner label="Loading inbox…" />
          </li>
        ) : items.length === 0 ? (
          <li className="card py-10 text-center text-stone">
            {archived
              ? "Nothing archived yet."
              : "Inbox zero. Capture the next thought above — before it gets lost."}
          </li>
        ) : (
          items.map((item) => {
            const meta = INBOX_LABELS[item.category];
            const busy = sorting.has(item.id);
            return (
              <li key={item.id} className="card flex flex-col gap-3 !p-4 sm:flex-row sm:items-start">
                <div className="shrink-0">
                  {busy ? (
                    <span className="inline-flex h-8 items-center">
                      <Spinner label="Sorting…" />
                    </span>
                  ) : (
                    <select
                      aria-label="Category"
                      value={item.category}
                      onChange={(e) => void update(item, { category: e.target.value as InboxCategory })}
                      className={`cursor-pointer appearance-none rounded-full border-0 px-3 py-1.5 text-[12px] font-semibold outline-none focus:ring-4 focus:ring-plum-soft ${meta.tone}`}
                    >
                      {INBOX_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {INBOX_LABELS[c].icon} {INBOX_LABELS[c].label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  {item.title && item.title !== item.rawText ? (
                    <p className="font-semibold">{item.title}</p>
                  ) : null}
                  <p
                    className={`break-words text-[15px] ${item.title && item.title !== item.rawText ? "text-stone" : ""}`}
                  >
                    {item.rawText}
                  </p>
                  <p className="mt-1 text-xs text-stone">
                    {timeAgo(item.createdAt)}
                    {item.convertedIdea ? (
                      <>
                        {" · "}
                        <Link
                          className="font-medium text-plum"
                          href={`/brands/${id}/ideas/${item.convertedIdea.id}`}
                        >
                          Became idea: {item.convertedIdea.title} →
                        </Link>
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-1.5 text-[13px]">
                  {!archived ? (
                    <>
                      {item.category === "UNSORTED" && !busy ? (
                        <button
                          className="rounded-full px-3 py-1.5 font-medium text-plum hover:bg-plum-soft"
                          onClick={() => void categorize(item)}
                        >
                          ✨ Sort
                        </button>
                      ) : null}
                      {item.category !== "TASK" ? (
                        <>
                          <button
                            className="rounded-full px-3 py-1.5 font-medium hover:bg-cream"
                            onClick={() => void convert(item)}
                          >
                            → Make it an idea
                          </button>
                          <Link
                            className="rounded-full px-3 py-1.5 font-medium text-plum hover:bg-plum-soft"
                            href={`/brands/${id}/ideas?prompt=${encodeURIComponent(item.rawText)}`}
                          >
                            ✨ Ideas from this
                          </Link>
                        </>
                      ) : null}
                      <button
                        className="rounded-full px-3 py-1.5 text-stone hover:bg-cream"
                        onClick={() => void update(item, { status: "ARCHIVED" })}
                      >
                        {item.category === "TASK" ? "Done" : "Archive"}
                      </button>
                    </>
                  ) : !item.convertedIdea ? (
                    <button
                      className="rounded-full px-3 py-1.5 font-medium hover:bg-cream"
                      onClick={() => void update(item, { status: "TRIAGED" })}
                    >
                      Restore
                    </button>
                  ) : null}
                  <button
                    aria-label="Delete note"
                    className="rounded-full px-2.5 py-1.5 text-stone hover:bg-[#FDECEC] hover:text-danger"
                    onClick={() => void destroy(item)}
                  >
                    ✕
                  </button>
                </div>
              </li>
            );
          })
        )}
      </ul>
    </AppShell>
  );
}
