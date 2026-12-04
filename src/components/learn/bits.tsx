"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Badge } from "@/components/ui/misc";
import { renderMarkdown } from "@/lib/markdown";
import { daysBetween, lastDays, type Stage } from "@/lib/learn/srs";
import type { DayStat } from "@/lib/learn/types";

/** "Arbeit morgen", "Arbeit in 5 Tagen"; null when there is none or it is past */
export function examText(exam: string | undefined, today: string): string | null {
  if (!exam) return null;
  const n = daysBetween(today, exam);
  if (n < 0) return null;
  if (n === 0) return "Arbeit heute";
  if (n === 1) return "Arbeit morgen";
  return `Arbeit in ${n} Tagen`;
}

export function ExamBadge({ exam, today, className = "" }: { exam?: string; today: string; className?: string }) {
  const text = examText(exam, today);
  if (!text || !exam) return null;
  const n = daysBetween(today, exam);
  return <Badge color={n <= 1 ? "rose" : n <= 7 ? "amber" : "sky"} className={className}>{text}</Badge>;
}

export const STAGE_STYLE: Record<Stage, { label: string; color: string }> = {
  neu: { label: "Neu", color: "color-mix(in oklab, currentColor 20%, transparent)" },
  lernen: { label: "Lernen", color: "var(--warning)" },
  gefestigt: { label: "Gefestigt", color: "var(--info)" },
  sitzt: { label: "Sitzt", color: "var(--success)" },
};

/** a pack's cards by stage, as one bar */
export function StageBar({ stages, total, legend = false }: { stages: Record<Stage, number>; total: number; legend?: boolean }) {
  const order: Stage[] = ["sitzt", "gefestigt", "lernen", "neu"];
  return (
    <div>
      <div className="flex h-2 overflow-hidden rounded-full bg-white/[0.06]" role="img"
        aria-label={order.map((s) => `${STAGE_STYLE[s].label} ${stages[s]}`).join(", ")}>
        {total > 0 && order.map((s) => stages[s] > 0 && (
          <span key={s} className="grow-x h-full" style={{ width: `${(stages[s] / total) * 100}%`, background: STAGE_STYLE[s].color }} />
        ))}
      </div>
      {legend && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
          {order.map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: STAGE_STYLE[s].color }} />
              <span className="num">{stages[s]}</span> {STAGE_STYLE[s].label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

const WEEKDAY = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

/** answers per day for the last two weeks; the goal is the dashed line */
export function ActivityBars({ days, today, goal }: { days: Record<string, DayStat>; today: string; goal: number }) {
  const list = lastDays(days, today, 14);
  const top = Math.max(goal, ...list.map((d) => d.answers), 1);
  return (
    <div>
      <div className="relative flex h-28 items-end gap-1.5">
        <span className="pointer-events-none absolute inset-x-0 border-t border-dashed border-white/[0.18]" style={{ bottom: `${(goal / top) * 100}%` }} aria-hidden />
        {list.map((d) => (
          <div key={d.day} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${d.day}: ${d.answers} Antworten`}>
            <div className="grow-y w-full rounded-t-[5px]"
              style={{
                height: `${(d.answers / top) * 100}%`,
                minHeight: d.answers ? 3 : 0,
                background: d.answers >= goal ? "var(--accent)" : "color-mix(in oklab, var(--accent) 45%, transparent)",
              }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5 text-[11px] text-faint">
        {list.map((d) => {
          const wd = new Date(`${d.day}T12:00:00Z`).getUTCDay();
          return <span key={d.day} className={`min-w-0 flex-1 text-center ${d.day === today ? "font-semibold text-ink" : ""}`}>{WEEKDAY[wd][0]}</span>;
        })}
      </div>
    </div>
  );
}

export function Back({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="mb-2 inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
      <ChevronLeft size={15} /> {label}
    </Link>
  );
}

/** a Spickzettel from a pack; renderMarkdown escapes everything first */
export function Markdown({ md }: { md: string }) {
  return <div className="prose-ember text-[15px]" dangerouslySetInnerHTML={{ __html: renderMarkdown(md) }} />;
}
