import { FORMAT_LABELS, PLATFORM_LABELS, type Idea } from "@/lib/types";

export function IdeaChips({ idea }: { idea: Pick<Idea, "angle" | "format" | "platform" | "pillar"> }) {
  const chips = [
    idea.angle && { text: idea.angle, tone: "bg-plum-soft text-plum" },
    idea.format && { text: FORMAT_LABELS[idea.format], tone: "bg-cream text-ink" },
    idea.platform && { text: PLATFORM_LABELS[idea.platform], tone: "bg-cream text-ink" },
    // Skip the pillar when it just repeats the angle (e.g. both "Behind the scenes").
    idea.pillar &&
      idea.pillar.toLowerCase() !== idea.angle?.toLowerCase() && {
        text: idea.pillar,
        tone: "border border-line text-stone",
      },
  ].filter(Boolean) as { text: string; tone: string }[];
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {chips.map((c, i) => (
        <span
          key={`${i}-${c.text}`}
          className={`rounded-full px-2.5 py-0.5 text-[12px] font-medium ${c.tone}`}
        >
          {c.text}
        </span>
      ))}
    </div>
  );
}
