import {
  addDays, addHours, addMonths, addYears, format, getDaysInMonth, isValid, parse,
} from "date-fns";
import type { RepeatFreq, RepeatRule, Task, TaskRecurrence } from "./types";

/**
 * The scheduling engine. Pure and dependency-light so it runs identically in
 * the browser (spawning the next task on completion) and on the server (the
 * push cron working out what is due). date-fns is server-safe.
 *
 * A due datetime is (yyyy-MM-dd date, optional HH:mm time). All math is done in
 * floating local time — the cron compares against the user's timezone clock.
 */

const WEEKDAY_LABEL = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ORDINAL = ["", "first", "second", "third", "fourth"];

export const REPEAT_FREQ_LABEL: Record<RepeatFreq, string> = {
  none: "Never",
  hourly: "Hourly",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
  weekdays: "Every weekday",
  weekends: "Every weekend",
};

export function defaultRule(): RepeatRule {
  return { freq: "none", interval: 1, end: { kind: "forever" } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function integerIn(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

/** The repeat picker accepts whole numbers 1..999 for "every N" and "after N times". */
export const REPEAT_MAX = 999;

/** What the picker stores for a typed number: a whole number in 1..REPEAT_MAX. */
export function clampRepeatNumber(input: unknown): number {
  const n = Math.floor(Number(input));
  return Number.isFinite(n) ? Math.min(REPEAT_MAX, Math.max(1, n)) : 1;
}

/** A rule the picker may save: "until" needs a chosen date. */
export function repeatRuleComplete(rule: RepeatRule): boolean {
  return rule.freq === "none" || rule.end?.kind !== "until" || !!rule.end.date;
}

/** Keep only known fields from untrusted inbox or persisted data. */
export function sanitizeRepeatRule(value: unknown): RepeatRule | undefined {
  if (!isRecord(value)) return;
  const { freq, interval, weekdays, monthly, end } = value;
  // A missing interval has always meant "every 1". Older builds of the picker
  // stored any typed number >= 1 (e.g. 1500 or 1.5), so a positive number is
  // rounded down and capped like the picker does now instead of being dropped.
  const every = interval ?? 1;
  if (typeof freq !== "string" || !Object.hasOwn(REPEAT_FREQ_LABEL, freq)) return;
  if (typeof every !== "number" || !Number.isFinite(every) || every < 1) return;
  const rule: RepeatRule = { freq: freq as RepeatFreq, interval: clampRepeatNumber(every) };

  if (weekdays !== undefined) {
    if (!Array.isArray(weekdays) || weekdays.length > 7) return;
    for (const day of weekdays) if (!integerIn(day, 0, 6)) return;
    rule.weekdays = [...weekdays];
  }
  if (monthly !== undefined) {
    if (!isRecord(monthly)) return;
    const { mode, day, nth, weekday } = monthly;
    if (mode === "day") {
      if (day !== undefined && !integerIn(day, 1, 31)) return;
      rule.monthly = day === undefined ? { mode } : { mode, day };
    } else if (mode === "weekday") {
      if ((nth !== -1 && !integerIn(nth, 1, 4)) || !integerIn(weekday, 0, 6)) return;
      rule.monthly = { mode, nth, weekday };
    } else return;
  }
  if (end !== undefined) {
    if (!isRecord(end)) return;
    const { kind, count, date } = end;
    if (kind === "forever") rule.end = { kind };
    else if (kind === "count" && typeof count === "number" && Number.isFinite(count) && count >= 1) {
      rule.end = { kind, count: Math.min(Number.MAX_SAFE_INTEGER, Math.floor(count)) };
    }
    else if (kind === "until" && typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
      && isValid(parse(date, "yyyy-MM-dd", new Date()))) {
      rule.end = { kind, date };
    } else return;
  }
  return rule;
}

/** normalize a task's repeat config: prefer the rich rule, fall back to legacy */
export function ruleForTask(task: Pick<Task, "repeat" | "recurrence" | "due">): RepeatRule {
  if (task.repeat != null) {
    const rule = sanitizeRepeatRule(task.repeat);
    if (!rule) return defaultRule();
    if (rule.freq !== "none") return withDefaults(rule);
  }
  const legacy = task.recurrence;
  if (legacy && legacy !== "none") return { freq: legacy, interval: 1, end: { kind: "forever" } };
  return defaultRule();
}

function withDefaults(rule: RepeatRule): RepeatRule {
  return { end: { kind: "forever" }, ...rule, interval: Math.max(1, rule.interval || 1) };
}

export function repeats(rule: RepeatRule | undefined): boolean {
  return !!rule && rule.freq !== "none";
}

function parseDate(dateStr: string, time?: string): Date {
  const d = parse(`${dateStr} ${time ?? "00:00"}`, "yyyy-MM-dd HH:mm", new Date());
  return isValid(d) ? d : new Date();
}

/** nth weekday (1..4) or last (-1) of the month containing `ref` */
function nthWeekdayOfMonth(ref: Date, nth: number, weekday: number): Date {
  const year = ref.getFullYear();
  const month = ref.getMonth();
  if (nth === -1) {
    const last = getDaysInMonth(ref);
    const offset = (new Date(year, month, last).getDay() - weekday + 7) % 7;
    return new Date(year, month, last - offset);
  }
  const first = new Date(year, month, 1).getDay();
  const day = 1 + (weekday - first + 7) % 7 + (nth - 1) * 7;
  return new Date(year, month, day);
}

/**
 * The next due datetime strictly after `from`, honoring the rule's cadence.
 * Returns null when the rule has run out (count exhausted / past until date).
 */
export function nextOccurrence(rule: RepeatRule, fromDate: string, fromTime?: string): { date: string; time?: string } | null {
  const r = sanitizeRepeatRule(rule);
  if (!r || r.freq === "none") return null;

  const from = parseDate(fromDate, fromTime);
  let next: Date;

  switch (r.freq) {
    case "hourly":
      next = addHours(from, r.interval);
      break;

    case "daily":
      next = addDays(from, r.interval);
      break;

    case "weekdays":
      next = addDays(from, 1);
      while (next.getDay() === 0 || next.getDay() === 6) next = addDays(next, 1);
      break;

    case "weekends":
      next = addDays(from, 1);
      while (next.getDay() !== 0 && next.getDay() !== 6) next = addDays(next, 1);
      break;

    case "weekly": {
      const days = (r.weekdays && r.weekdays.length ? r.weekdays : [from.getDay()]).slice().sort((a, b) => a - b);
      // try later this week first
      let cursor = addDays(from, 1);
      const startWeekday = from.getDay();
      const laterThisWeek = days.find((d) => d > startWeekday);
      if (laterThisWeek !== undefined) {
        next = addDays(from, laterThisWeek - startWeekday);
      } else {
        // jump interval weeks ahead, then to the first selected weekday
        cursor = addDays(from, 7 * r.interval - startWeekday); // start of that week (Sunday)
        next = addDays(cursor, days[0]);
      }
      break;
    }

    case "monthly": {
      const m = r.monthly ?? { mode: "day" as const };
      if (m.mode === "weekday") {
        const target = addMonths(from, r.interval);
        next = nthWeekdayOfMonth(target, m.nth, m.weekday);
      } else {
        const target = addMonths(from, r.interval);
        const dom = Math.min(m.day ?? from.getDate(), getDaysInMonth(target));
        next = new Date(target.getFullYear(), target.getMonth(), dom);
      }
      break;
    }

    case "yearly":
      next = addYears(from, r.interval);
      break;

    default:
      return null;
  }

  // preserve the time of day (except hourly, which already advanced it)
  if (fromTime && r.freq !== "hourly") {
    const [h, mi] = fromTime.split(":").map(Number);
    next.setHours(h, mi, 0, 0);
  }

  // end conditions
  if (r.end?.kind === "until") {
    const untilEnd = parseDate(r.end.date, "23:59");
    if (next > untilEnd) return null;
  }

  return {
    date: format(next, "yyyy-MM-dd"),
    time: fromTime && r.freq !== "hourly" ? fromTime : r.freq === "hourly" ? format(next, "HH:mm") : undefined,
  };
}

/** step the end condition forward as one occurrence is consumed */
export function advanceEnd(rule: RepeatRule): RepeatRule {
  if (rule.end?.kind === "count") {
    const left = rule.end.count - 1;
    return { ...rule, end: { kind: "count", count: left } };
  }
  return rule;
}

/** has the rule reached its limit and should not spawn again? */
export function ruleExhausted(rule: RepeatRule): boolean {
  return rule.end?.kind === "count" && rule.end.count <= 1;
}

/** short label for a task card badge */
export function repeatShort(rule: RepeatRule, lang: "en" | "de" = "en"): string {
  const r = withDefaults(rule);
  const n = r.interval;
  const de = lang === "de";
  switch (r.freq) {
    case "none": return de ? "Einmalig" : "Once";
    case "hourly": return n === 1 ? (de ? "Stündlich" : "Hourly") : `${de ? "Alle" : "Every"} ${n}h`;
    case "daily": return n === 1 ? (de ? "Täglich" : "Daily") : `${de ? "Alle" : "Every"} ${n}${de ? "T" : "d"}`;
    case "weekdays": return de ? "Wochentags" : "Weekdays";
    case "weekends": return de ? "Wochenende" : "Weekends";
    case "weekly": return n === 1 ? (de ? "Wöchentlich" : "Weekly") : `${de ? "Alle" : "Every"} ${n}${de ? "W" : "w"}`;
    case "monthly": return n === 1 ? (de ? "Monatlich" : "Monthly") : `${de ? "Alle" : "Every"} ${n}${de ? "M" : "mo"}`;
    case "yearly": return n === 1 ? (de ? "Jährlich" : "Yearly") : `${de ? "Alle" : "Every"} ${n}${de ? "J" : "y"}`;
  }
}

const WEEKDAY_LABEL_DE = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const WEEKDAY_LONG_DE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const ORDINAL_DE = ["", "ersten", "zweiten", "dritten", "vierten"];

export type Lang = "en" | "de";

/** full human sentence for the editor and details view */
export function describeRepeat(rule: RepeatRule, lang: Lang = "en"): string {
  const r = withDefaults(rule);
  const n = r.interval;
  const de = lang === "de";
  const wl = de ? WEEKDAY_LABEL_DE : WEEKDAY_LABEL;
  const wLong = de ? WEEKDAY_LONG_DE : WEEKDAY_LONG;
  const ord = de ? ORDINAL_DE : ORDINAL;
  let base: string;

  switch (r.freq) {
    case "none": return de ? "Wiederholt sich nicht" : "Does not repeat";
    case "hourly": base = de ? (n === 1 ? "Jede Stunde" : `Alle ${n} Stunden`) : (n === 1 ? "Every hour" : `Every ${n} hours`); break;
    case "daily": base = de ? (n === 1 ? "Jeden Tag" : `Alle ${n} Tage`) : (n === 1 ? "Every day" : `Every ${n} days`); break;
    case "weekdays": base = de ? "Jeden Wochentag (Mo–Fr)" : "Every weekday (Mon–Fri)"; break;
    case "weekends": base = de ? "Jedes Wochenende (Sa & So)" : "Every weekend (Sat & Sun)"; break;
    case "weekly": {
      const days = r.weekdays && r.weekdays.length
        ? r.weekdays.slice().sort((a, b) => a - b).map((d) => wl[d]).join(", ")
        : "";
      const every = de ? (n === 1 ? "Jede Woche" : `Alle ${n} Wochen`) : (n === 1 ? "Every week" : `Every ${n} weeks`);
      base = every + (days ? (de ? ` am ${days}` : ` on ${days}`) : "");
      break;
    }
    case "monthly": {
      const m = r.monthly ?? { mode: "day" as const };
      const every = de ? (n === 1 ? "Jeden Monat" : `Alle ${n} Monate`) : (n === 1 ? "Every month" : `Every ${n} months`);
      if (m.mode === "weekday") {
        const which = m.nth === -1 ? (de ? "letzten" : "last") : ord[m.nth];
        base = de ? `${every} am ${which} ${wLong[m.weekday]}` : `${every} on the ${which} ${wLong[m.weekday]}`;
      } else base = every;
      break;
    }
    case "yearly": base = de ? (n === 1 ? "Jedes Jahr" : `Alle ${n} Jahre`) : (n === 1 ? "Every year" : `Every ${n} years`); break;
  }
  if (r.end?.kind === "until") base += de ? `, bis ${r.end.date}` : `, until ${r.end.date}`;
  if (r.end?.kind === "count") base += de ? `, ${r.end.count} Mal` : `, ${r.end.count} times`;
  return base;
}

/** re-express a legacy string as a rule (for migrating old data) */
export function ruleFromLegacy(legacy: TaskRecurrence | undefined): RepeatRule {
  if (!legacy || legacy === "none") return defaultRule();
  return { freq: legacy, interval: 1, end: { kind: "forever" } };
}
