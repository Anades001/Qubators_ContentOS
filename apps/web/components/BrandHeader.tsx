"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface Props {
  brandId: string;
  name: string;
  industry?: string | null;
  dnaVersion?: number | null;
  /** Small counters next to tab labels, e.g. unsorted inbox notes. */
  badges?: Partial<Record<"inbox" | "ideas", number>>;
}

export function BrandHeader({ brandId, name, industry, dnaVersion, badges = {} }: Props) {
  const pathname = usePathname();
  const base = `/brands/${brandId}`;
  const tabs = [
    { href: base, label: "Brand DNA", key: null },
    { href: `${base}/inbox`, label: "Inbox", key: "inbox" as const },
    { href: `${base}/ideas`, label: "Ideas", key: "ideas" as const },
  ];
  return (
    <div>
      <Link href="/brands" className="eyebrow">
        ← All brands
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-4xl">{name}</h1>
        {dnaVersion ? (
          <span className="rounded-full bg-plum-soft px-3 py-1 text-[12px] font-semibold text-plum">
            DNA v{dnaVersion}
          </span>
        ) : null}
      </div>
      {industry ? <p className="mt-1 text-[15px] text-stone">{industry}</p> : null}
      <nav aria-label="Brand sections" className="mt-6 flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((t) => {
          const active = t.href === base ? pathname === base : pathname.startsWith(t.href);
          const badge = t.key ? badges[t.key] : undefined;
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-[14px] font-medium transition ${
                active ? "border-plum text-plum" : "border-transparent text-stone hover:text-ink"
              }`}
            >
              {t.label}
              {badge ? (
                <span className="ml-1.5 rounded-full bg-plum-soft px-1.5 py-0.5 text-[11px] font-semibold text-plum">
                  {badge}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

/** Success / error strip used across brand pages. */
export function Flash({ notice, error }: { notice?: string | null; error?: string | null }) {
  return (
    <>
      {notice ? (
        <p role="status" className="mt-4 rounded-xl bg-[#ECFDF3] px-4 py-3 text-[14px] text-[#067647]">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-4 rounded-xl bg-[#FDECEC] px-4 py-3 text-[14px] text-danger">
          {error}
        </p>
      ) : null}
    </>
  );
}
