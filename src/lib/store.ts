"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { completionDayKey, dayKey, todayKey } from "./dates";
import { advanceEnd, nextOccurrence as ruleNext, ruleForTask } from "./recurrence";
import { dedupeImportedTxns } from "./finance/dedupe";
import { purgeSeedData } from "./migrations";
import { cleanProfile, emptyNutrition, type FoodEntry, type Food, type Meal, type NutritionProfile, type NutritionState } from "./nutrition";
import { actOnPet, COATS, habitRewardKey, newPet, rewardPet, taskRewardKey, withPetDefaults, type PetAction, type PetState } from "./pet";
import { cleanProgress, emptyProgress, withActivity, withCardReview, withQuizAnswer, withTest, withoutPack } from "./learn/progress";
import type { Grade, LearnProgress } from "./learn/types";
import type {
  Alarm, Briefing, EventItem, FileMeta, Folder, Goal, Habit, Mail, Note, Settings, Subscription, Task, Txn,
} from "./types";

const uid = () => crypto.randomUUID();

/**
 * How long a completed task sticks around before it's cleaned up automatically.
 * Long enough that "what did I finish yesterday?" still works, short enough that
 * Done never becomes a graveyard. The daily tally in `completionLog` outlives
 * the tasks themselves, so the activity chart keeps its history.
 */
export const COMPLETED_TASK_TTL_HOURS = 36;

/**
 * Completing a recurring task doesn't consume it — it schedules the next one.
 * The finished copy stays in Done as a record; a fresh open task is created
 * with its due date/time rolled forward per the (possibly advanced) rule.
 */
function nextTaskOccurrence(task: Task, order: number): Task | null {
  let rule = ruleForTask(task);
  if (rule.freq === "none") return null;
  const from = task.due ?? todayKey();
  if (rule.freq === "monthly" && rule.monthly?.mode !== "weekday" && rule.monthly?.day === undefined) {
    const day = Number(from.slice(8, 10));
    if (day >= 1 && day <= 31) rule = { ...rule, monthly: { mode: "day", day } };
  }
  const next = ruleNext(rule, from, task.time);
  if (!next) return null;
  return {
    ...task,
    id: uid(),
    status: "todo",
    completedAt: undefined,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    due: next.date,
    time: next.time ?? task.time,
    repeat: advanceEnd(rule),
    recurrence: undefined, // migrated onto `repeat`
    // The submission refers to the completed occurrence, not its successor.
    sharedId: undefined,
    // a fresh run starts with its checklist cleared
    subtasks: task.subtasks.map((s) => ({ ...s, done: false })),
    order,
  };
}

/** Only called on a fresh task object, never mutate an existing store record. */
function finishTask(task: Task, order: number): Task | null {
  task.completedAt = new Date().toISOString();
  if (task.successorCreated) return null;
  const successor = nextTaskOccurrence(task, order);
  if (successor) task.successorCreated = true;
  return successor;
}

/** the slices that sync to the cloud (and nothing else — no tokens, no UI state) */
export interface CloudData {
  tasks: Task[];
  events: EventItem[];
  folders: Folder[];
  notes: Note[];
  habits: Habit[];
  goals: Goal[];
  txns: Txn[];
  subs: Subscription[];
  mails: Mail[];
  alarms?: Alarm[];
  /** calorie tracker: entries, own foods, water, weight, profile */
  nutrition?: NutritionState;
  /** the cat: its values, name, coat and the treats it has earned */
  pet?: PetState;
  /** Lernen: card plans, quiz answers, activity, goal, exam dates, Probearbeiten */
  learn?: LearnProgress;
  settings: Settings;
  /** yyyy-MM-dd → how many completed tasks were auto-purged that day, so the
   *  activity chart keeps its history after the tasks themselves are gone */
  completionLog?: Record<string, number>;
  /** the vault's encrypted blob travels as-is — it is already AES-256 ciphertext */
  vaultBlob?: string | null;
}

interface EmberState {
  seeded: boolean;
  hydrated: boolean;
  importedInboxIds: Record<string, true>;

  tasks: Task[];
  events: EventItem[];
  folders: Folder[];
  notes: Note[];
  habits: Habit[];
  goals: Goal[];
  txns: Txn[];
  subs: Subscription[];
  mails: Mail[];
  files: FileMeta[];
  alarms: Alarm[];
  nutrition: NutritionState;
  pet: PetState;
  learn: LearnProgress;

  briefing: Briefing | null;
  settings: Settings;
  /** yyyy-MM-dd → count of completed tasks auto-purged that day */
  completionLog: Record<string, number>;

  /** focus timer — persisted so a session survives reloads */
  focus: { running: boolean; mode: "focus" | "break"; endsAt: number | null; sessionsToday: number; sessionsDate: string };

  // ephemeral UI
  paletteOpen: boolean;
  setPaletteOpen: (v: boolean) => void;
  setHydrated: () => void;

  /** privacy screen: blurs all money amounts (persisted per device, never synced) */
  privacy: boolean;
  togglePrivacy: () => void;

  /** replace the syncable slices with a cloud snapshot (realtime sync) */
  applyCloudState: (data: Partial<CloudData>) => void;

  addTask: (t: Partial<Task> & { title: string }) => void;
  updateTask: (id: string, patch: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  /** drop completed tasks older than the retention window; returns how many went */
  purgeCompletedTasks: () => number;
  moveTask: (id: string, status: Task["status"], beforeId?: string) => void;

  addEvent: (e: Omit<EventItem, "id">) => void;
  updateEvent: (id: string, patch: Partial<EventItem>) => void;
  deleteEvent: (id: string) => void;

  addNote: (folderId: string) => string;
  updateNote: (id: string, patch: Partial<Note>) => void;
  deleteNote: (id: string) => void;
  addFolder: (name: string) => void;

  addHabit: (h: Omit<Habit, "id" | "log" | "createdAt">) => void;
  toggleHabit: (id: string, day: string) => void;
  deleteHabit: (id: string) => void;

  addGoal: (g: Omit<Goal, "id">) => void;
  updateGoal: (id: string, patch: Partial<Goal>) => void;
  toggleMilestone: (goalId: string, msId: string) => void;
  deleteGoal: (id: string) => void;

  addTxn: (t: Omit<Txn, "id">) => void;
  deleteTxn: (id: string) => void;
  /** add imported rows, skipping any whose importKey is already present; returns how many were added */
  importTxns: (rows: Omit<Txn, "id">[]) => number;
  /** undo one import */
  deleteTxnBatch: (batch: string) => number;
  addSub: (s: Omit<Subscription, "id">) => void;
  deleteSub: (id: string) => void;

  updateMail: (id: string, patch: Partial<Mail>) => void;
  markAllMailsRead: () => void;
  sendMail: (m: { to: string; subject: string; body: string; draft?: boolean }) => void;
  deleteMail: (id: string) => void;

  addFile: (f: FileMeta) => void;
  deleteFile: (id: string) => void;

  addAlarm: (a: Omit<Alarm, "id">) => void;
  updateAlarm: (id: string, patch: Partial<Alarm>) => void;
  deleteAlarm: (id: string) => void;

  addFoodEntries: (entries: Omit<FoodEntry, "id" | "createdAt">[]) => void;
  updateFoodEntry: (id: string, patch: Partial<Omit<FoodEntry, "id">>) => void;
  deleteFoodEntry: (id: string) => void;
  /** put back an entry removed by mistake (undo) */
  restoreFoodEntry: (entry: FoodEntry) => void;
  /** copy every entry of one meal from one day to another */
  copyMeal: (from: string, to: string, meal: Meal) => number;
  saveFood: (food: Omit<Food, "id" | "source"> & { id?: string }) => Food;
  deleteFood: (id: string) => void;
  setWater: (day: string, ml: number) => void;
  logWeight: (day: string, kg: number) => void;
  deleteWeight: (day: string) => void;
  updateNutritionProfile: (patch: Partial<NutritionProfile>) => void;

  /** something happened to the cat (fed, stroked, played with…) */
  petAct: (action: PetAction) => void;
  /** name and coat */
  updatePet: (patch: Partial<Pick<PetState, "name" | "coat">>) => void;
  /** someone looked in on the cat; returns when they last did before */
  seePet: () => number;

  /** one flashcard answer; `exam` is the pack's Arbeit, so the card comes back before it */
  reviewLearnCard: (packId: string, cardId: string, grade: Grade, exam?: string) => void;
  answerLearnQuiz: (packId: string, questionId: string, right: boolean) => void;
  /** an answer in Zuordnen or Rechnen: counts towards the day */
  noteLearnAnswer: (right: boolean) => void;
  /** a finished Probearbeit */
  finishLearnTest: (packId: string, answers: { id: string; right: boolean }[], grade: number) => void;
  setLearnGoal: (goal: number) => void;
  /** "" clears a date that came with the pack */
  setLearnExam: (packId: string, day: string) => void;
  resetLearnPack: (packId: string) => void;

  setBriefing: (b: Briefing | null) => void;

  updateSettings: (patch: Partial<Settings>) => void;

  startFocus: (mode: "focus" | "break") => void;
  stopFocus: (completed: boolean) => void;
}

const IMPORTED_INBOX_LIMIT = 500;

// Inbox IDs are UUIDs, so object keys retain their insertion order after JSON round trips.
function boundedInboxIds(ids: string[]): Record<string, true> {
  return Object.fromEntries([...new Set(ids)].slice(-IMPORTED_INBOX_LIMIT).map((id) => [id, true]));
}

export const useEmber = create<EmberState>()(
  persist(
    (set, get) => ({
      seeded: false,
      hydrated: false,
      importedInboxIds: {},

      tasks: [],
      events: [],
      folders: [],
      notes: [],
      habits: [],
      goals: [],
      txns: [],
      subs: [],
      mails: [],
      files: [],
      alarms: [],
      nutrition: emptyNutrition(),
      pet: newPet(),
      learn: emptyProgress(),

      briefing: null,
      completionLog: {},
      settings: {
        userName: "Tom",
        focusMinutes: 25,
        breakMinutes: 5,
        latitude: 52.52,
        longitude: 13.405,
        place: "Berlin",
        language: "en",
        theme: "sunset",
        sound: true,
        soundVolume: 0.5,
      },
      focus: { running: false, mode: "focus", endsAt: null, sessionsToday: 0, sessionsDate: todayKey() },

      paletteOpen: false,
      setPaletteOpen: (v) => set({ paletteOpen: v }),
      setHydrated: () => set({ hydrated: true }),

      privacy: false,
      togglePrivacy: () => set((s) => ({ privacy: !s.privacy })),

      applyCloudState: (data) => {
        const slices = Object.fromEntries(
          Object.entries(data).filter(([k]) => k !== "vaultBlob"),
        );
        // a snapshot from a device on an older version may carry a partial
        // nutrition slice; fill in whatever it lacks instead of crashing on it
        if (data.nutrition) slices.nutrition = withNutritionDefaults(data.nutrition);
        if (data.pet) slices.pet = withPetDefaults(data.pet);
        if (data.learn) slices.learn = cleanProgress(data.learn);
        set(slices);
      },

      addTask: (t) =>
        set((s) => {
          const importedInboxIds = t.sharedId
            ? boundedInboxIds([...Object.keys(s.importedInboxIds), t.sharedId])
            : s.importedInboxIds;
          if (t.sharedId && (s.importedInboxIds[t.sharedId] === true || s.tasks.some((task) => task.sharedId === t.sharedId))) {
            return { importedInboxIds };
          }
          const now = new Date().toISOString();
          const task: Task = {
            id: t.sharedId ?? uid(), title: t.title, notes: t.notes, status: t.status ?? "todo",
            priority: t.priority ?? "medium", due: t.due, time: t.time, tags: t.tags ?? [],
            subtasks: t.subtasks ?? [], createdAt: now, updatedAt: now,
            recurrence: t.recurrence ?? "none", repeat: t.repeat, reminder: t.reminder ?? null,
            sharedId: t.sharedId,
            order: Math.min(0, ...s.tasks.map((x) => x.order)) - 1,
          };
          const finished = task.status === "done";
          const successor = finished ? finishTask(task, task.order - 1) : null;
          return {
            importedInboxIds,
            tasks: [...(successor ? [successor] : []), task, ...s.tasks],
            ...(finished ? { pet: rewardPet(s.pet, taskRewardKey(task.id)) } : {}),
          };
        }),
      updateTask: (id, patch) =>
        set((s) => {
          const spawned: Task[] = [];
          let pet = s.pet;
          const tasks = s.tasks.map((t) => {
            if (t.id !== id) return t;
            const next = { ...t, ...patch, updatedAt: new Date().toISOString() };
            if (patch.status === "done" && t.status !== "done") {
              const repeat = finishTask(next, Math.min(0, ...s.tasks.map((x) => x.order)) - 1);
              if (repeat) spawned.push(repeat);
              // something done: the cat gets a treat (once per task, ever)
              pet = rewardPet(pet, taskRewardKey(t.id));
            }
            if (patch.status && patch.status !== "done") next.completedAt = undefined;
            return next;
          });
          return pet === s.pet ? { tasks: [...spawned, ...tasks] } : { tasks: [...spawned, ...tasks], pet };
        }),
      deleteTask: (id) => set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) })),
      purgeCompletedTasks: () => {
        let removed = 0;
        set((s) => {
          const cutoff = Date.now() - COMPLETED_TASK_TTL_HOURS * 3_600_000;
          const log = { ...s.completionLog };

          const kept = s.tasks.filter((t) => {
            // Deliberately conservative: anything that isn't a done task with a
            // real, parseable, old-enough timestamp is kept. A task completed
            // before `completedAt` existed must never silently vanish.
            if (t.status !== "done" || !t.completedAt) return true;
            const at = Date.parse(t.completedAt);
            if (!Number.isFinite(at) || at > cutoff) return true;

            // remember the completion before dropping the task, so the
            // two-week activity chart keeps its shape
            const day = completionDayKey(t.completedAt);
            if (!day) return true;
            log[day] = (log[day] ?? 0) + 1;
            removed++;
            return false;
          });

          if (removed === 0) return s;
          // keep the log bounded — the chart only ever looks back 14 days
          const floor = dayKey(new Date(Date.now() - 30 * 86_400_000));
          const trimmed = Object.fromEntries(
            Object.entries(log).filter(([day]) => day >= floor),
          );
          return { tasks: kept, completionLog: trimmed };
        });
        return removed;
      },
      moveTask: (id, status, beforeId) =>
        set((s) => {
          const moving = s.tasks.find((t) => t.id === id);
          if (!moving) return s;
          const rest = s.tasks.filter((t) => t.id !== id);
          const col = rest.filter((t) => t.status === status).sort((a, b) => a.order - b.order);
          const idx = beforeId ? col.findIndex((t) => t.id === beforeId) : col.length;
          const dropped: Task = {
            ...moving, status, updatedAt: new Date().toISOString(),
            completedAt: status === "done" ? moving.completedAt : undefined,
          };
          const finished = status === "done" && moving.status !== "done";
          const repeat = finished
            ? finishTask(dropped, Math.min(0, ...s.tasks.map((x) => x.order)) - 1)
            : null;
          col.splice(idx === -1 ? col.length : idx, 0, dropped);
          const reordered = col.map((t, i) => ({ ...t, order: i }));
          return {
            tasks: [
              ...(repeat ? [repeat] : []),
              ...rest.filter((t) => t.status !== status),
              ...reordered,
            ],
            ...(finished ? { pet: rewardPet(s.pet, taskRewardKey(moving.id)) } : {}),
          };
        }),

      addEvent: (e) => set((s) => ({ events: [...s.events, { ...e, id: uid() }] })),
      updateEvent: (id, patch) =>
        set((s) => ({ events: s.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) })),
      deleteEvent: (id) => set((s) => ({ events: s.events.filter((e) => e.id !== id) })),

      addNote: (folderId) => {
        const id = uid();
        set((s) => ({
          notes: [
            { id, title: "Untitled", body: "", folderId, pinned: false, updatedAt: new Date().toISOString() },
            ...s.notes,
          ],
        }));
        return id;
      },
      updateNote: (id, patch) =>
        set((s) => ({
          notes: s.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n)),
        })),
      deleteNote: (id) => set((s) => ({ notes: s.notes.filter((n) => n.id !== id) })),
      addFolder: (name) => set((s) => ({ folders: [...s.folders, { id: uid(), name }] })),

      addHabit: (h) =>
        set((s) => ({
          habits: [...s.habits, { ...h, id: uid(), log: {}, createdAt: new Date().toISOString() }],
        })),
      toggleHabit: (id, day) =>
        set((s) => {
          let kept = false;
          const habits = s.habits.map((h) => {
            if (h.id !== id) return h;
            const log = { ...h.log };
            if (log[day]) delete log[day];
            else {
              log[day] = true;
              kept = true;
            }
            return { ...h, log };
          });
          // a habit kept today earns a treat; back-filling old days does not,
          // and unticking never takes one away
          return kept && day === todayKey() ? { habits, pet: rewardPet(s.pet, habitRewardKey(id, day)) } : { habits };
        }),
      deleteHabit: (id) => set((s) => ({ habits: s.habits.filter((h) => h.id !== id) })),

      addGoal: (g) => set((s) => ({ goals: [...s.goals, { ...g, id: uid() }] })),
      updateGoal: (id, patch) =>
        set((s) => ({ goals: s.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) })),
      toggleMilestone: (goalId, msId) =>
        set((s) => ({
          goals: s.goals.map((g) =>
            g.id === goalId
              ? { ...g, milestones: g.milestones.map((m) => (m.id === msId ? { ...m, done: !m.done } : m)) }
              : g,
          ),
        })),
      deleteGoal: (id) => set((s) => ({ goals: s.goals.filter((g) => g.id !== id) })),

      addTxn: (t) => set((s) => ({ txns: [{ ...t, id: uid() }, ...s.txns] })),
      deleteTxn: (id) => set((s) => ({ txns: s.txns.filter((t) => t.id !== id) })),
      importTxns: (rows) => {
        let added = 0;
        set((s) => {
          const known = new Set(s.txns.map((t) => t.importKey).filter(Boolean));
          const fresh: Txn[] = [];
          for (const r of rows) {
            if (r.importKey && known.has(r.importKey)) continue;
            if (r.importKey) known.add(r.importKey);
            fresh.push({ ...r, id: uid() });
          }
          added = fresh.length;
          return added ? { txns: [...fresh, ...s.txns] } : s;
        });
        return added;
      },
      deleteTxnBatch: (batch) => {
        let removed = 0;
        set((s) => {
          const kept = s.txns.filter((t) => t.importBatch !== batch);
          removed = s.txns.length - kept.length;
          return removed ? { txns: kept } : s;
        });
        return removed;
      },
      addSub: (sub) => set((s) => ({ subs: [...s.subs, { ...sub, id: uid() }] })),
      deleteSub: (id) => set((s) => ({ subs: s.subs.filter((x) => x.id !== id) })),

      updateMail: (id, patch) =>
        set((s) => ({ mails: s.mails.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
      markAllMailsRead: () =>
        set((s) => ({ mails: s.mails.map((m) => (m.read ? m : { ...m, read: true })) })),
      sendMail: ({ to, subject, body, draft }) =>
        set((s) => ({
          mails: [
            {
              id: uid(), from: "Me", fromEmail: `to: ${to}`, subject: subject || "(no subject)",
              body, date: new Date().toISOString(), read: true, starred: false,
              label: "personal" as const, folder: draft ? ("drafts" as const) : ("sent" as const),
            },
            ...s.mails,
          ],
        })),
      deleteMail: (id) => set((s) => ({ mails: s.mails.filter((m) => m.id !== id) })),

      addFile: (f) => set((s) => ({ files: [f, ...s.files] })),
      deleteFile: (id) => set((s) => ({ files: s.files.filter((f) => f.id !== id) })),

      addAlarm: (a) =>
        set((s) => ({ alarms: [...s.alarms, { ...a, id: uid() }].sort((x, y) => x.time.localeCompare(y.time)) })),
      updateAlarm: (id, patch) =>
        set((s) => ({
          alarms: s.alarms
            .map((a) => (a.id === id ? { ...a, ...patch } : a))
            .sort((x, y) => x.time.localeCompare(y.time)),
        })),
      deleteAlarm: (id) => set((s) => ({ alarms: s.alarms.filter((a) => a.id !== id) })),

      addFoodEntries: (entries) =>
        set((s) => {
          const now = new Date().toISOString();
          const added = entries.map((e) => ({ ...e, id: uid(), createdAt: now }));
          return { nutrition: { ...s.nutrition, entries: [...s.nutrition.entries, ...added] } };
        }),
      updateFoodEntry: (id, patch) =>
        set((s) => ({
          nutrition: { ...s.nutrition, entries: s.nutrition.entries.map((e) => (e.id === id ? { ...e, ...patch } : e)) },
        })),
      deleteFoodEntry: (id) =>
        set((s) => ({ nutrition: { ...s.nutrition, entries: s.nutrition.entries.filter((e) => e.id !== id) } })),
      restoreFoodEntry: (entry) =>
        set((s) =>
          s.nutrition.entries.some((e) => e.id === entry.id)
            ? s
            : { nutrition: { ...s.nutrition, entries: [...s.nutrition.entries, entry] } },
        ),
      copyMeal: (from, to, meal) => {
        const source = get().nutrition.entries.filter((e) => e.date === from && e.meal === meal);
        if (!source.length) return 0;
        const now = new Date().toISOString();
        set((s) => ({
          nutrition: {
            ...s.nutrition,
            entries: [...s.nutrition.entries, ...source.map((e) => ({ ...e, id: uid(), date: to, createdAt: now }))],
          },
        }));
        return source.length;
      },
      saveFood: (food) => {
        const saved: Food = { ...food, id: food.id ?? uid(), source: "custom" };
        set((s) => ({
          nutrition: {
            ...s.nutrition,
            foods: [saved, ...s.nutrition.foods.filter((f) => f.id !== saved.id)],
          },
        }));
        return saved;
      },
      deleteFood: (id) =>
        set((s) => ({ nutrition: { ...s.nutrition, foods: s.nutrition.foods.filter((f) => f.id !== id) } })),
      setWater: (day, ml) =>
        set((s) => {
          const water = { ...s.nutrition.water };
          const value = Math.round(Math.min(10_000, Math.max(0, ml)));
          if (value) water[day] = value;
          else delete water[day];
          return { nutrition: { ...s.nutrition, water } };
        }),
      logWeight: (day, kg) =>
        set((s) => {
          const weights = [...s.nutrition.weights.filter((w) => w.date !== day), { date: day, kg }].sort((a, b) =>
            a.date.localeCompare(b.date),
          );
          // the newest weigh-in drives the calorie target
          const latest = weights[weights.length - 1];
          return { nutrition: { ...s.nutrition, weights, profile: { ...s.nutrition.profile, weightKg: latest.kg } } };
        }),
      deleteWeight: (day) =>
        set((s) => ({ nutrition: { ...s.nutrition, weights: s.nutrition.weights.filter((w) => w.date !== day) } })),
      updateNutritionProfile: (patch) =>
        set((s) => ({ nutrition: { ...s.nutrition, profile: cleanProfile({ ...s.nutrition.profile, ...patch }) } })),

      petAct: (action) =>
        set((s) => {
          const pet = actOnPet(s.pet, action);
          return pet === s.pet ? s : { pet };
        }),
      updatePet: (patch) =>
        set((s) => {
          // a blank name or an unknown coat keeps what the cat already has
          const name = patch.name?.trim() ? patch.name : s.pet.name;
          const coat = patch.coat && COATS.includes(patch.coat) ? patch.coat : s.pet.coat;
          return { pet: withPetDefaults({ ...s.pet, name, coat }) };
        }),
      seePet: () => {
        const before = get().pet.lastSeen;
        const now = Date.now();
        // a glance is not news: only write (and sync) when it has been a while
        if (now - before > 5 * 60_000) set((s) => ({ pet: { ...s.pet, lastSeen: now } }));
        return before;
      },

      reviewLearnCard: (packId, cardId, grade, exam) =>
        set((s) => ({ learn: withCardReview(s.learn, `${packId}:${cardId}`, grade, todayKey(), exam) })),
      answerLearnQuiz: (packId, questionId, right) =>
        set((s) => ({ learn: withQuizAnswer(s.learn, `${packId}:${questionId}`, right, todayKey()) })),
      noteLearnAnswer: (right) => set((s) => ({ learn: withActivity(s.learn, right, todayKey()) })),
      finishLearnTest: (packId, answers, grade) => set((s) => ({ learn: withTest(s.learn, packId, answers, grade, todayKey()) })),
      setLearnGoal: (goal) => set((s) => ({ learn: { ...s.learn, goal: Math.min(300, Math.max(5, Math.round(goal))) } })),
      setLearnExam: (packId, day) => set((s) => ({ learn: { ...s.learn, exams: { ...s.learn.exams, [packId]: day } } })),
      resetLearnPack: (packId) => set((s) => ({ learn: withoutPack(s.learn, packId) })),

      setBriefing: (b) => set({ briefing: b }),

      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

      startFocus: (mode) => {
        const { settings, focus } = get();
        const mins = mode === "focus" ? settings.focusMinutes : settings.breakMinutes;
        set({ focus: { ...focus, running: true, mode, endsAt: Date.now() + mins * 60_000 } });
      },
      stopFocus: (completed) => {
        const { focus } = get();
        const today = todayKey();
        const sessions =
          (focus.sessionsDate === today ? focus.sessionsToday : 0) +
          (completed && focus.mode === "focus" ? 1 : 0);
        set({
          focus: { running: false, mode: "focus", endsAt: null, sessionsToday: sessions, sessionsDate: today },
        });
      },
    }),
    {
      name: "ember-os",
      version: 3,
      migrate: (persisted, version) => {
        // v2: retire the demo seed flag without removing unverifiable records
        let s = version < 2 ? (purgeSeedData(persisted as EmberState) as EmberState) : (persisted as EmberState);
        // v3: the contacts page was removed; drop its leftovers rather than
        // carrying an orphaned array around forever
        if (version < 3 && s && "contacts" in s) {
          const rest = { ...(s as EmberState & { contacts?: unknown }) };
          delete rest.contacts;
          s = rest as EmberState;
        }
        return s;
      },
      partialize: (s) =>
        Object.fromEntries(
          Object.entries(s).filter(([k]) => k !== "paletteOpen" && k !== "hydrated"),
        ) as EmberState,
      // shallow merge would drop new nutrition fields for anyone who saved an
      // older shape; deep-fill that one slice
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<EmberState>;
        return {
          ...current, ...p,
          txns: Array.isArray(p.txns) ? dedupeImportedTxns(p.txns) : current.txns,
          importedInboxIds: boundedInboxIds(Array.isArray(p.importedInboxIds)
            ? p.importedInboxIds.filter((id): id is string => typeof id === "string")
            : Object.keys(p.importedInboxIds ?? {})),
          nutrition: withNutritionDefaults(p.nutrition),
          pet: withPetDefaults(p.pet),
          learn: cleanProgress(p.learn),
        };
      },
      onRehydrateStorage: () => (state) => {
        state?.setHydrated();
      },
    },
  ),
);

/** a nutrition slice with every field present and the profile in range */
function withNutritionDefaults(raw: Partial<NutritionState> | undefined): NutritionState {
  const base = emptyNutrition();
  if (!raw || typeof raw !== "object") return base;
  return {
    profile: cleanProfile(raw.profile),
    entries: Array.isArray(raw.entries) ? raw.entries : base.entries,
    foods: Array.isArray(raw.foods) ? raw.foods : base.foods,
    water: raw.water && typeof raw.water === "object" ? raw.water : base.water,
    weights: Array.isArray(raw.weights) ? raw.weights : base.weights,
  };
}

/** true once the persisted state has been loaded on the client */
export function useHydrated() {
  return useEmber((s) => s.hydrated);
}
