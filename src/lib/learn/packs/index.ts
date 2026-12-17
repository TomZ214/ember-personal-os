import type { LearnPack } from "../types";
import { controlling } from "./controlling";
import { kapitalertraege } from "./kapitalertraege";
import { wirtschaftsordnung } from "./wirtschaftsordnung";

/**
 * Every Lernpaket in the app. A new topic is one file next to this one and
 * one line here; docs/LERNEN.md says how. Order here is the fallback order
 * on the Lernen page (topics with an Arbeit coming up go first).
 */
export const PACKS: LearnPack[] = [wirtschaftsordnung, controlling, kapitalertraege];

export const packById = (id: string) => PACKS.find((p) => p.id === id);
