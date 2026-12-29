"use client";

import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { SPRING, card, row } from "@/lib/motion";
import { useTickHold } from "@/hooks/useTickHold";
import { CheckMark } from "@/components/ui/CheckMark";
import {
  AlarmClock, Check, CheckSquare, Columns3, GripVertical, List, Loader2, Plus, RefreshCw, Repeat,
  Tag, Trash2,
} from "lucide-react";
import { parseISO } from "date-fns";
import { cloudSyncNow, useCloudStatus } from "@/hooks/useCloudSync";
import { useEmber, useHydrated } from "@/lib/store";
import { friendlyDay, todayKey } from "@/lib/dates";
import { reminderKey, useLang, useT } from "@/lib/i18n";
import { defaultRule, nextOccurrence, repeatRuleComplete, repeats, repeatShort, ruleExhausted, ruleForTask, sanitizeRepeatRule } from "@/lib/recurrence";
import {
  PRIORITY_META, REMINDER_OPTIONS, type Priority, type RepeatRule, type Task, type TaskRecurrence,
  type TaskStatus,
} from "@/lib/types";
import { RepeatPicker } from "@/components/tasks/RepeatPicker";
import { useBoardDrag } from "@/components/tasks/useBoardDrag";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Input, Label, Select, Textarea } from "@/components/ui/inputs";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { celebrate } from "@/components/ui/celebrate";
import { toast } from "@/components/ui/toast";

const COLUMNS: { status: TaskStatus }[] = [
  { status: "backlog" }, { status: "todo" }, { status: "doing" }, { status: "done" },
];

export default function TasksPage() {
  const hydrated = useHydrated();
  const tasks = useEmber((s) => s.tasks);
  const cloud = useCloudStatus();
  const [view, setView] = useState<"board" | "list">("board");
  const [editing, setEditing] = useState<Task | null>(null);
  const [creating, setCreating] = useState(false);
  const openCount = tasks.filter((t) => t.status !== "done").length;
  const t = useT();

  const sync = async () => {
    await cloudSyncNow();
    const { error } = useCloudStatus.getState();
    toast(error ? `${t("tasks.syncFailed")}: ${error}` : t("tasks.synced"), error ? "error" : undefined);
  };

  if (!hydrated)
    return <div className="skeleton h-[70vh]" style={{ borderRadius: 18 }} />;

  return (
    <div>
      <PageHeader
        title={t("tasks.title")}
        sub={`${openCount} ${t("tasks.open")}`}
        actions={
          <>
            {cloud.signedIn && (
              <Button onClick={sync} disabled={cloud.syncing} aria-label={t("tasks.sync")}>
                {cloud.syncing ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                <span className="hidden sm:inline">{t("tasks.sync")}</span>
              </Button>
            )}
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus size={16} /> {t("tasks.new")}
            </Button>
          </>
        }
      />

      {/* toolbar row — mirrors the Calendar page's layout rhythm */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="segmented flex rounded-[11px] border border-white/[0.08] bg-white/[0.04] p-0.5">
          {(["board", "list"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              aria-pressed={view === v}
              className={`relative flex h-8 items-center gap-1.5 rounded-[9px] px-3.5 text-[13px] font-medium transition-colors ${
                view === v ? "text-ink" : "text-faint hover:text-muted"
              }`}
            >
              {view === v && (
                <motion.span
                  layoutId="task-view"
                  className="segmented-pill absolute inset-0 rounded-[9px] bg-white/[0.09]"
                  transition={SPRING.snappy}
                />
              )}
              <span className="relative flex items-center gap-1.5">
                {v === "board" ? <Columns3 size={14} /> : <List size={14} />}
                {t(`tasks.${v}`)}
              </span>
            </button>
          ))}
        </div>
        {view === "board" && (
          <>
            <span className="hidden text-xs text-faint pointer-fine:sm:block">{t("tasks.dragHint")}</span>
            {/* touch: the board swipes sideways, so a card lifts only after a rest */}
            <span className="hidden text-xs text-faint pointer-coarse:block">{t("tasks.dragHintTouch")}</span>
          </>
        )}
      </div>

      {/* keyed: the view that replaces the other settles into place (.view-turn) */}
      <div key={view} className="view-turn">
        {view === "board" ? <Board onEdit={setEditing} /> : <ListView onEdit={setEditing} />}
      </div>

      <TaskEditor open={creating} onClose={() => setCreating(false)} />
      <TaskEditor open={!!editing} task={editing ?? undefined} onClose={() => setEditing(null)} />
    </div>
  );
}

/* ---------------- board ---------------- */

function Board({ onEdit }: { onEdit: (t: Task) => void }) {
  const tasks = useEmber((s) => s.tasks);
  const moveTask = useEmber((s) => s.moveTask);
  const scroller = useRef<HTMLDivElement>(null);
  const t = useT();
  const { carried, target: over, clickBlocked } = useBoardDrag(scroller, (id, target, at) => {
    const all = useEmber.getState().tasks;
    const moved = all.find((x) => x.id === id);
    const status = target.column as TaskStatus;
    if (!moved) return;
    // set down where it was lifted: nothing changed, nothing to save or sync
    const column = all.filter((x) => x.status === status).sort((a, b) => a.order - b.order);
    const next = column[column.findIndex((x) => x.id === id) + 1];
    if (moved.status === status && next?.id === target.beforeId) return;
    moveTask(id, status, target.beforeId);
    // dropping into Done counts as completing it
    if (status === "done" && moved.status !== "done") celebrate(moved.title, at);
  });
  const dragId = carried?.id ?? null;
  const carriedTask = carried ? tasks.find((x) => x.id === carried.id) : undefined;

  return (
    <div
      ref={scroller}
      // While a card is carried the board must scroll freely under it; the
      // snap returns on drop and settles on the nearest column.
      className={`-mx-4 flex gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-4 ${
        dragId ? "snap-none" : "snap-x snap-mandatory"
      }`}
    >
      {COLUMNS.map((col) => {
        const items = tasks
          .filter((x) => x.status === col.status)
          .sort((a, b) => a.order - b.order);
        const isOver = !!dragId && over?.column === col.status;
        const colLabel = t(`tasks.col.${col.status}`);
        return (
          <section
            key={col.status}
            aria-label={colLabel}
            data-board-col={col.status}
            className={`flex w-[78vw] max-w-xs shrink-0 snap-center flex-col rounded-2xl border p-2 transition-colors duration-150 sm:w-auto sm:max-w-none ${
              isOver ? "border-accent/40 bg-white/[0.04]" : "border-white/[0.06] bg-white/[0.02]"
            }`}
          >
            <header className="flex items-baseline justify-between px-2 pb-2 pt-1.5">
              <h2 className="text-[13px] font-semibold">
                {colLabel} <span className="num ml-1 font-normal text-faint">{items.length}</span>
              </h2>
              <span className="text-[11px] text-faint">{t(`tasks.col.${col.status}Hint`)}</span>
            </header>
            <div className="flex min-h-24 flex-1 flex-col gap-2">
              <AnimatePresence initial={false}>
                {items.map((task, i) => (
                  <motion.div
                    key={task.id}
                    // A card joins by growing into place, never by fading in:
                    // this wrapper holds a glass card, and a fading wrapper
                    // strips its frosting. Dropped into another column it
                    // glides there (layout); the ones around it make room.
                    layout
                    initial={card.initial}
                    animate={{ ...card.animate, opacity: dragId === task.id ? 0.35 : 1 }}
                    exit={card.exit}
                    transition={{ layout: SPRING.smooth }}
                    className="relative"
                  >
                    {/* The landing line sits in the gap between two cards and
                        takes no room, so the cards hold still under the finger. */}
                    {isOver && over?.beforeId === task.id && <DropLine edge="top" />}
                    {isOver && !over?.beforeId && i === items.length - 1 && <DropLine edge="bottom" />}
                    <TaskCard task={task} onClick={() => !clickBlocked() && onEdit(task)} />
                  </motion.div>
                ))}
              </AnimatePresence>
              {items.length === 0 && (
                <div
                  className={`flex flex-1 items-center justify-center rounded-xl border border-dashed py-6 text-xs transition-colors duration-150 ${
                    isOver ? "border-accent/50 text-accent" : "border-white/[0.08] text-faint"
                  }`}
                >
                  {dragId ? t("tasks.dropHere") : t("tasks.empty")}
                </div>
              )}
            </div>
          </section>
        );
      })}
      {carried && carriedTask && createPortal(
        // The card in hand: a copy that follows the pointer above everything,
        // lifted a little. The original stays dimmed in its place meanwhile.
        <motion.div
          aria-hidden
          className="pointer-events-none fixed left-0 top-0 z-(--z-toast)"
          style={{ x: carried.x, y: carried.y, width: carried.width }}
        >
          <motion.div
            initial={{ scale: 1, rotate: 0 }}
            animate={{ scale: 1.04, rotate: -1.5 }}
            transition={SPRING.snappy}
            className="rounded-(--radius-card) bg-bg-deep shadow-[0_22px_48px_-14px_rgba(0,0,0,0.75)]"
          >
            <div className="panel p-3.5">
              <TaskCardContent task={carriedTask} />
            </div>
          </motion.div>
        </motion.div>,
        document.body,
      )}
    </div>
  );
}

function DropLine({ edge }: { edge: "top" | "bottom" }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-x-1 z-10 h-0.5 rounded-full bg-accent shadow-[0_0_8px_var(--accent)] ${
        edge === "top" ? "-top-[5px]" : "-bottom-[5px]"
      }`}
    />
  );
}

function TaskCard({ task, onClick }: { task: Task; onClick: () => void }) {
  return (
    <div
      data-board-card={task.id}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && onClick()}
      // No text selection or iOS callout: a resting finger lifts the card.
      className="panel panel-hover group cursor-grab select-none p-3.5 [-webkit-touch-callout:none] [-webkit-user-select:none] active:cursor-grabbing"
    >
      <TaskCardContent task={task} />
    </div>
  );
}

function TaskCardContent({ task }: { task: Task }) {
  const overdue = task.due && task.due < todayKey() && task.status !== "done";
  const doneSubs = task.subtasks.filter((s) => s.done).length;
  const rule = ruleForTask(task);
  const isRepeating = repeats(rule);
  const t = useT();
  const lang = useLang();
  return (
    <>
      <div className="flex items-start gap-2">
        <p className={`flex-1 text-sm font-medium leading-snug ${task.status === "done" ? "text-muted line-through decoration-white/25" : ""}`}>
          {task.title}
        </p>
        <GripVertical size={14} className="mt-0.5 shrink-0 text-faint opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
      {(task.due || task.tags.length > 0 || task.subtasks.length > 0 || isRepeating) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-faint">
          <span className="flex items-center gap-1" style={{ color: PRIORITY_META[task.priority].color }}>
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: PRIORITY_META[task.priority].color }} />
            {t(`priority.${task.priority}`)}
          </span>
          {task.due && (
            <span className={`flex items-center gap-1 ${overdue ? "font-medium text-danger" : ""}`}>
              <AlarmClock size={11} /> {friendlyDay(task.due, lang)}{task.time ? ` · ${task.time}` : ""}
            </span>
          )}
          {isRepeating && (
            <span className="flex items-center gap-1 text-accent">
              <Repeat size={11} /> {repeatShort(rule, lang)}
            </span>
          )}
          {task.subtasks.length > 0 && (
            <span className="num flex items-center gap-1">
              <Check size={11} /> {doneSubs}/{task.subtasks.length}
            </span>
          )}
          {task.tags.map((tag) => (
            <span key={tag} className="rounded-full bg-white/[0.06] px-2 py-0.5">
              {tag}
            </span>
          ))}
        </div>
      )}
    </>
  );
}

/* ---------------- list ---------------- */

function ListView({ onEdit }: { onEdit: (task: Task) => void }) {
  const tasks = useEmber((s) => s.tasks);
  const updateTask = useEmber((s) => s.updateTask);
  // a ticked task is held where it stands for the beat its tick takes to
  // draw; only then does it leave the open ones for the finished
  const { held: checking, tick } = useTickHold((id) => updateTask(id, { status: "done" }));
  const t = useT();
  const lang = useLang();
  const sorted = useMemo(
    () =>
      [...tasks].sort((a, b) => {
        if ((a.status === "done") !== (b.status === "done")) return a.status === "done" ? 1 : -1;
        return (a.due ?? "9999").localeCompare(b.due ?? "9999");
      }),
    [tasks],
  );

  if (sorted.length === 0)
    return (
      <div className="panel">
        <EmptyState icon={<CheckSquare size={20} />} title={t("tasks.noneYet")} hint={t("tasks.noneYetHint")} />
      </div>
    );

  return (
    <div className="panel divide-y divide-white/[0.05] overflow-hidden">
      <AnimatePresence initial={false}>
      {sorted.map((task) => {
        const done = task.status === "done";
        const ticked = done || checking.has(task.id);
        const overdue = task.due && task.due < todayKey() && !done;
        return (
          <motion.div
            // The list is sorted, open tasks first, so finishing one moves it.
            // Keyed by state as well: the row closes where it was and opens
            // among the finished ones. Travelling there instead drags it
            // across every row in between, text over text.
            key={`${task.id}:${done ? "done" : "open"}`}
            initial={row.initial}
            animate={row.animate}
            exit={row.exit}
            className="cursor-pointer overflow-hidden transition-colors hover:bg-white/[0.03]"
            onClick={() => onEdit(task)}
          >
          <div className="flex items-center gap-3 px-4 py-3">
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (done) {
                  updateTask(task.id, { status: "todo" });
                  return;
                }
                if (!tick(task.id)) return;
                // burst from the centre of the checkbox that was just ticked
                const r = e.currentTarget.getBoundingClientRect();
                celebrate(task.title, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
              }}
              aria-label={done ? t("tasks.reopen") : t("tasks.complete")}
              // the box is 18px; the hit area reaches ~34px around it
              className="group/check relative shrink-0 before:absolute before:-inset-2 before:content-['']"
            >
              <CheckMark checked={ticked} className={ticked ? "" : "group-hover/check:border-success group-hover/check:bg-success/15"} />
            </button>
            <span className={`min-w-0 flex-1 truncate text-sm transition-colors duration-200 ${ticked ? "text-faint line-through decoration-white/30" : ""}`}>{task.title}</span>
            {task.tags.slice(0, 2).map((tag) => (
              <span key={tag} className="hidden items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] text-faint sm:flex">
                <Tag size={10} /> {tag}
              </span>
            ))}
            {task.due && (
              <span className={`num shrink-0 text-xs ${overdue ? "font-medium text-danger" : "text-faint"}`}>
                {friendlyDay(task.due, lang)}{task.time ? ` · ${task.time}` : ""}
              </span>
            )}
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ background: PRIORITY_META[task.priority].color }}
              title={t(`priority.${task.priority}`)}
            />
          </div>
          </motion.div>
        );
      })}
      </AnimatePresence>
    </div>
  );
}

/* ---------------- editor ---------------- */

function TaskEditor({ open, task, onClose }: { open: boolean; task?: Task; onClose: () => void }) {
  const addTask = useEmber((s) => s.addTask);
  const updateTask = useEmber((s) => s.updateTask);
  const deleteTask = useEmber((s) => s.deleteTask);
  const t = useT();
  const lang = useLang();

  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<TaskStatus>("todo");
  const [priority, setPriority] = useState<Priority>("medium");
  const [due, setDue] = useState("");
  const [time, setTime] = useState("");
  const [tags, setTags] = useState("");
  const [repeat, setRepeat] = useState<RepeatRule>(defaultRule());
  const [reminder, setReminder] = useState<number | null>(null);
  const [subs, setSubs] = useState<Task["subtasks"]>([]);
  const [newSub, setNewSub] = useState("");
  const [inited, setInited] = useState<string | null>(null);

  // (re)initialize the form when a different task opens
  const initKey = open ? (task?.id ?? "new") : null;
  if (initKey !== inited) {
    setInited(initKey);
    if (initKey) {
      setTitle(task?.title ?? "");
      setNotes(task?.notes ?? "");
      setStatus(task?.status ?? "todo");
      setPriority(task?.priority ?? "medium");
      setDue(task?.due ?? "");
      setTime(task?.time ?? "");
      setTags(task?.tags.join(", ") ?? "");
      setRepeat(task ? ruleForTask(task) : defaultRule());
      setReminder(task?.reminder ?? null);
      setSubs(task?.subtasks ?? []);
      setNewSub("");
    }
  }

  const dueWeekday = due ? parseISO(due).getDay() : undefined;

  const repeatReady = repeatRuleComplete(repeat);
  const preview = !task?.successorCreated && due && repeats(repeat) && repeatReady
    ? nextOccurrence(repeat, due, time || undefined)
    : null;

  const save = () => {
    if (!title.trim() || !repeatReady) return;
    // never drop a repeat silently: if the rule can't be stored, say so and keep the editor open
    const rule = repeat.freq === "none" ? undefined : sanitizeRepeatRule(repeat);
    if (repeat.freq !== "none" && !rule) {
      toast(t("tasks.repeatInvalid"), "error");
      return;
    }
    const patch = {
      title: title.trim(),
      notes: notes.trim() || undefined,
      status,
      priority,
      due: due || undefined,
      time: due && time ? time : undefined, // a time only makes sense with a date
      tags: tags.split(",").map((x) => x.trim()).filter(Boolean),
      repeat: rule,
      recurrence: "none" as TaskRecurrence, // superseded by `repeat`
      reminder: due ? reminder : null, // reminders need a due date
      subtasks: subs,
    };
    const justCompleted = status === "done" && task?.status !== "done";
    if (task) {
      updateTask(task.id, patch);
      if (!justCompleted) toast(t("tasks.updated"));
    } else {
      addTask(patch);
      if (!justCompleted) toast(t("tasks.added"));
    }
    // the celebration replaces the plain toast when something gets finished
    if (justCompleted) celebrate(title.trim());
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={task ? t("tasks.edit") : t("tasks.new")}>
      <div className="flex flex-col gap-4">
        <label>
          <Label>{t("tasks.fTitle")}</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("tasks.fTitlePh")} autoFocus />
        </label>
        <label>
          <Label>{t("tasks.fNotes")}</Label>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder={t("tasks.fNotesPh")} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <Label>{t("tasks.fStatus")}</Label>
            <Select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {COLUMNS.map((c) => (
                <option key={c.status} value={c.status}>{t(`tasks.col.${c.status}`)}</option>
              ))}
            </Select>
          </label>
          <label>
            <Label>{t("tasks.fPriority")}</Label>
            <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {Object.keys(PRIORITY_META).map((k) => (
                <option key={k} value={k}>{t(`priority.${k}`)}</option>
              ))}
            </Select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <Label>{t("tasks.fDue")}</Label>
            <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
          <label>
            <Label>{t("tasks.fTime")}</Label>
            <Input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              disabled={!due}
              aria-label={t("tasks.fTime")}
            />
          </label>
        </div>

        <label>
          <Label>{t("tasks.fReminder")}</Label>
          <Select
            value={reminder === null || reminder === undefined ? "none" : String(reminder)}
            onChange={(e) => setReminder(e.target.value === "none" ? null : Number(e.target.value))}
            disabled={!due}
          >
            <option value="none">{t("reminder.none")}</option>
            {REMINDER_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>{t(reminderKey(r.value))}</option>
            ))}
          </Select>
          {!due && <p className="mt-1 text-xs text-faint">{t("tasks.reminderNeedsDue")}</p>}
        </label>

        <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
          {task?.successorCreated ? (
            <p className="text-sm text-muted">{t("tasks.repeatCreated")}</p>
          ) : (
            <>
              <RepeatPicker value={repeat} onChange={setRepeat} dueWeekday={dueWeekday} lang={lang} />
              {repeats(repeat) && repeatReady && (
                <p role="status" className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                  <Repeat size={12} className="shrink-0 text-accent" />
                  {preview ? (
                    <span>
                      {t("tasks.repeatNext")}{" "}
                      <time className="inline-block font-medium text-ink" dateTime={preview.date + (preview.time ? "T" + preview.time : "")}>
                        {parseISO(preview.date).toLocaleDateString(lang, {
                          weekday: "short", day: "numeric", month: "short", year: "numeric",
                        })}
                        {preview.time && " · " + preview.time}
                      </time>
                    </span>
                  ) : t(due || ruleExhausted(repeat) ? "tasks.repeatLast" : "tasks.repeatHint")}
                </p>
              )}
            </>
          )}
        </div>

        <label>
          <Label>{t("tasks.fTags")}</Label>
          <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder={t("tasks.fTagsPh")} />
        </label>

        <div>
          <Label>{t("tasks.fSubtasks")}</Label>
          <div className="flex flex-col gap-1.5">
            {subs.map((s) => (
              <div key={s.id} className="flex items-center gap-2.5 rounded-lg tile px-3 py-2">
                <button
                  onClick={() => setSubs(subs.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))}
                  aria-label={t("tasks.complete")}
                  className={`flex h-4 w-4 items-center justify-center rounded border transition-colors ${
                    s.done ? "border-success bg-success/20 text-success" : "border-white/25 text-transparent"
                  }`}
                >
                  <Check size={10} strokeWidth={3} />
                </button>
                <span className={`flex-1 text-sm ${s.done ? "text-faint line-through" : ""}`}>{s.title}</span>
                <button
                  onClick={() => setSubs(subs.filter((x) => x.id !== s.id))}
                  aria-label={t("action.delete")}
                  className="text-faint transition-colors hover:text-danger"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
            <div className="flex items-center gap-2">
              <Input
                value={newSub}
                onChange={(e) => setNewSub(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newSub.trim()) {
                    setSubs([...subs, { id: crypto.randomUUID(), title: newSub.trim(), done: false }]);
                    setNewSub("");
                  }
                }}
                placeholder={t("tasks.fSubtaskPh")}
                className="h-9"
              />
            </div>
          </div>
        </div>

        <div className="mt-1 flex items-center justify-between gap-2">
          {task ? (
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                deleteTask(task.id);
                toast(t("tasks.deleted"), "info");
                onClose();
              }}
            >
              <Trash2 size={14} /> {t("action.delete")}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>{t("action.cancel")}</Button>
            <Button variant="primary" onClick={save} disabled={!title.trim() || !repeatReady}>
              {task ? t("tasks.save") : t("tasks.new")}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
