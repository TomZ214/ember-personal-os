"use client";

/** a quiet line drawing of a sitting cat while the room loads (or instead of it) */
export function Placeholder({ still = false }: { still?: boolean }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center" aria-hidden>
      <svg
        viewBox="0 0 120 120"
        className={`h-[38%] max-h-40 text-faint ${still ? "" : "animate-pulse"}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M38 52 L34 26 L50 40 Q60 37 70 40 L86 26 L82 52" />
        <path d="M38 52 Q34 70 46 78 Q60 86 74 78 Q86 70 82 52" />
        <path d="M46 78 Q36 92 40 108 L80 108 Q86 92 74 78" />
        <path d="M80 104 Q100 104 98 88" />
        <circle cx="51" cy="58" r="2.6" fill="currentColor" stroke="none" />
        <circle cx="69" cy="58" r="2.6" fill="currentColor" stroke="none" />
        <path d="M57 66 Q60 69 63 66" strokeWidth="2.4" />
      </svg>
    </div>
  );
}
