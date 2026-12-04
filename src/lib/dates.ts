import { format, isToday, isTomorrow, isYesterday, parseISO } from "date-fns";
import { de as deLocale } from "date-fns/locale";

export const dayKey = (d: Date) => format(d, "yyyy-MM-dd");
export const todayKey = () => dayKey(new Date());

export function completionDayKey(timestamp?: string): string | undefined {
  if (!timestamp) return undefined;
  const date = new Date(timestamp);
  return Number.isFinite(date.getTime()) ? dayKey(date) : undefined;
}

export function minutesToLabel(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

/** date-fns locale for a language code — use with format() */
export const dfLocale = (lang: string) => (lang === "de" ? deLocale : undefined);

export function friendlyDay(key: string, lang: "en" | "de" = "en"): string {
  const d = parseISO(key);
  const de = lang === "de";
  if (isToday(d)) return de ? "Heute" : "Today";
  if (isTomorrow(d)) return de ? "Morgen" : "Tomorrow";
  if (isYesterday(d)) return de ? "Gestern" : "Yesterday";
  return format(d, de ? "EEE, d. MMM" : "EEE, MMM d", { locale: dfLocale(lang) });
}

export function greeting(name: string): string {
  const h = new Date().getHours();
  const part = h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  return `${part}, ${name}`;
}


/** does a (possibly recurring) event occur on the given day? */
export function occursOn(ev: { date: string; recurrence: string }, key: string): boolean {
  if (ev.date === key) return true;
  if (ev.recurrence === "none") return false;
  const first = parseISO(ev.date);
  const day = parseISO(key);
  if (day < first) return false;
  if (ev.recurrence === "daily") return true;
  return first.getDay() === day.getDay(); // weekly
}
