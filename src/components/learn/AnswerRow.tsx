"use client";

import { motion } from "framer-motion";
import { Check, X } from "lucide-react";
import { stamp } from "@/lib/motion";
import { Input } from "@/components/ui/inputs";

export type Verdict = "right" | "wrong" | null;

const SUFFIX = { mio: "Mio. €", eur: "€", pct: "%" } as const;

/**
 * One line of an exercise: what to work out, a field for the answer, and,
 * once checked, a tick or the right figure with the worked sum. Blank fields
 * are not marked wrong: "Prüfen" halfway through is how people check as they
 * go.
 */
export function AnswerRow({
  id,
  label,
  unit,
  value,
  onChange,
  verdict,
  solution,
  showSolution,
  signed,
  strong,
}: {
  id: string;
  label: string;
  unit: keyof typeof SUFFIX;
  value: string;
  onChange: (next: string) => void;
  verdict: Verdict;
  solution: React.ReactNode;
  showSolution: boolean;
  /** offers a ± key: the number pad on an iPhone has no minus */
  signed?: boolean;
  /** a result line of the schema */
  strong?: boolean;
}) {
  const flip = () => {
    const v = value.trim();
    onChange(/^[-−]/.test(v) ? v.replace(/^[-−]\s*/, "") : `−${v}`);
  };
  return (
    <div className={`py-3 ${strong ? "border-t border-white/[0.08]" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <label htmlFor={id} className={`min-w-0 flex-1 basis-36 text-sm ${strong ? "font-semibold" : "font-medium"}`}>
          {label}
        </label>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {signed && (
            <button
              type="button"
              onClick={flip}
              aria-label={`Vorzeichen bei ${label} umdrehen`}
              className="h-10 w-9 rounded-[11px] text-[15px] text-muted hover:bg-white/[0.06] hover:text-ink"
            >
              ±
            </button>
          )}
          {/* the width sits on the wrapper: Input itself is w-full */}
          <div className="relative w-32">
            <Input
              id={id}
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              aria-invalid={verdict === "wrong" || undefined}
              className={`num text-right ${unit === "mio" ? "pr-[3.6rem]" : "pr-8"}`}
            />
            <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-faint">
              {SUFFIX[unit]}
            </span>
          </div>
          <span className="flex w-5 justify-center" aria-live="polite">
            {verdict === "right" && (
              <motion.span key="right" {...stamp} className="text-success">
                <Check size={18} strokeWidth={2.4} aria-label="richtig" />
              </motion.span>
            )}
            {verdict === "wrong" && (
              <motion.span key="wrong" {...stamp} className="text-danger">
                <X size={18} strokeWidth={2.4} aria-label="falsch" />
              </motion.span>
            )}
          </span>
        </div>
      </div>
      {showSolution && <div className="mt-2 text-[13px] leading-relaxed text-muted">{solution}</div>}
    </div>
  );
}
