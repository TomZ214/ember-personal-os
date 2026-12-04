"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SHAKE, SPRING, tile, withFade } from "@/lib/motion";
import {
  Copy, CreditCard, Eye, EyeOff, KeyRound, Lock, LockOpen, Plus, ShieldCheck, StickyNote, Trash2,
} from "lucide-react";
import { decryptVault, deriveMediaKey, encryptVault, readVaultBlob, saveVaultBlob, VaultChangedError, type VaultBlob } from "@/lib/crypto";
import { mergeVaultConflicts, pruneVaultTombstones, visibleVaultEntries } from "@/lib/vaultConflicts";
import { useT } from "@/lib/i18n";
import type { VaultEntry, VaultRecord } from "@/lib/types";
import { MediaGallery } from "@/components/vault/MediaGallery";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Input, Label, Select } from "@/components/ui/inputs";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { toast } from "@/components/ui/toast";

const CATS = [
  { id: "logins", label: "Logins", icon: KeyRound },
  { id: "cards", label: "Cards", icon: CreditCard },
  { id: "notes", label: "Secure notes", icon: StickyNote },
] as const;

export default function VaultPage() {
  const t = useT();
  const [entries, setEntries] = useState<VaultRecord[] | null>(null); // null = locked
  const [passphrase, setPassphrase] = useState<string | null>(null);
  const [openedBlob, setOpenedBlob] = useState<string | null>(null);
  const [mediaKey, setMediaKey] = useState<CryptoKey | null>(null);
  const [cat, setCat] = useState<VaultEntry["category"] | "all" | "media">("all");
  const [adding, setAdding] = useState(false);

  const lock = () => {
    setEntries(null);
    setPassphrase(null);
    setOpenedBlob(null);
    setMediaKey(null);
    setAdding(false);
    setCat("all");
    toast(t("vault.locked"), "info");
  };

  const persist = async (next: VaultRecord[], pass: string) => {
    try {
      if (readVaultBlob() !== openedBlob) throw new VaultChangedError();
      const records = pruneVaultTombstones(next);
      const blob = await encryptVault(pass, JSON.stringify(records));
      setOpenedBlob(saveVaultBlob(blob, openedBlob));
      setEntries(records);
      return true;
    } catch (error) {
      if (error instanceof VaultChangedError) {
        // another device changed the vault: unlock again to see its version
        lock();
        toast(t("vault.changedElsewhere"), "error");
      } else toast(t("vault.saveFailed"), "error");
      return false;
    }
  };

  const visibleEntries = visibleVaultEntries(entries ?? []);

  return (
    <div>
      <PageHeader
        title={t("vault.title")}
        sub={t("vault.sub")}
        actions={
          entries !== null ? (
            <>
              <Button onClick={lock}><Lock size={15} /> {t("vault.lock")}</Button>
              {cat !== "media" && (
                <Button variant="primary" onClick={() => setAdding(true)}><Plus size={16} /> {t("vault.addEntry")}</Button>
              )}
            </>
          ) : undefined
        }
      />

      {entries === null ? (
        <Gate onUnlock={(list, pass, mkey, raw) => { setEntries(list); setPassphrase(pass); setMediaKey(mkey); setOpenedBlob(raw); }} />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            <CatChip label={t("vault.all")} active={cat === "all"} onClick={() => setCat("all")} />
            {CATS.map((c) => (
              <CatChip key={c.id} label={t(`vault.cat.${c.id}`)} active={cat === c.id} onClick={() => setCat(c.id)} />
            ))}
            <CatChip label={t("vault.photosVideos")} active={cat === "media"} onClick={() => setCat("media")} />
          </div>

          {cat === "media" ? (
            mediaKey && <MediaGallery mediaKey={mediaKey} />
          ) : visibleEntries.length === 0 ? (
            <div className="panel">
              <EmptyState
                icon={<ShieldCheck size={20} />}
                title={t("vault.empty")}
                hint={t("vault.emptyHint")}
                action={<Button onClick={() => setAdding(true)}>{t("vault.addFirst")}</Button>}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              <AnimatePresence initial={false}>
                {visibleEntries
                  .filter((e) => cat === "all" || e.category === cat)
                  .map((e) => (
                    <EntryCard
                      key={e.id}
                      entry={e}
                      onDelete={() => passphrase && persist(entries.map((record) =>
                        record.id === e.id ? { id: e.id, deletedAt: new Date().toISOString() } : record,
                      ), passphrase)}
                    />
                  ))}
              </AnimatePresence>
            </div>
          )}

          <AddEntry
            open={adding}
            onClose={() => setAdding(false)}
            onAdd={async (entry) => !!passphrase && persist([entry, ...entries], passphrase)}
          />
        </>
      )}
    </div>
  );
}

function CatChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-pressed={active}
      className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
        active ? "bg-accent/15 text-accent" : "bg-white/[0.05] text-muted hover:bg-white/[0.08] hover:text-ink"
      }`}>
      {label}
    </button>
  );
}

/* ---------- gate: create or unlock ---------- */

function Gate({ onUnlock }: { onUnlock: (entries: VaultRecord[], pass: string, mediaKey: CryptoKey, raw: string) => void }) {
  const t = useT();
  const [exists, setExists] = useState(() => typeof window !== "undefined" && !!readVaultBlob());
  const [pass, setPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const raw = readVaultBlob();
      if (exists !== (raw !== null)) {
        setExists(raw !== null);
        return;
      }
      if (pass.length < 6) return setError(t("vault.min6"));
      if (raw !== null) {
        const plain = await decryptVault(pass, JSON.parse(raw) as VaultBlob);
        const key = await deriveMediaKey(pass);
        const result = await mergeVaultConflicts(pass, JSON.parse(plain) as VaultRecord[], raw);
        if (readVaultBlob() !== result.raw) throw new VaultChangedError();
        onUnlock(result.entries, pass, key, result.raw);
        toast(t(`vault.${result.status}`), result.status === "saveFailed" ? "error" : "success");
      } else {
        if (pass !== confirm) return setError(t("vault.passNoMatch"));
        const key = await deriveMediaKey(pass);
        const saved = saveVaultBlob(await encryptVault(pass, "[]"), null);
        onUnlock([], pass, key, saved);
        toast(t("vault.createdRemember"));
      }
    } catch (error) {
      if (error instanceof VaultChangedError) setExists(readVaultBlob() !== null);
      setError(t(exists && !(error instanceof VaultChangedError) ? "vault.wrongPass" : "vault.saveFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex justify-center pt-8">
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={withFade(SPRING.gentle)}
        className="glass glass-edge relative w-full max-w-sm rounded-3xl p-7 text-center"
      >
        <motion.div
          animate={error ? SHAKE.animate : {}}
          transition={SHAKE.transition}
          className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/12 text-primary-bright"
        >
          {exists ? <Lock size={22} /> : <LockOpen size={22} />}
        </motion.div>
        <h2 className="text-lg font-semibold tracking-tight">{exists ? t("vault.lockedTitle") : t("vault.createTitle")}</h2>
        <p className="mx-auto mt-1.5 max-w-[30ch] text-[13px] leading-relaxed text-muted">
          {exists ? t("vault.enterPass") : t("vault.createDesc")}
        </p>
        <div className="mt-5 flex flex-col gap-3 text-left">
          <Input
            type="password"
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (exists || confirm) && submit()}
            placeholder={t("vault.masterPass")}
            aria-label={t("vault.masterPass")}
            autoFocus
          />
          {!exists && (
            <Input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              placeholder={t("vault.repeatPass")}
              aria-label={t("vault.repeatPass")}
            />
          )}
          {error && <p className="text-[13px] text-danger">{error}</p>}
          <Button variant="primary" onClick={submit} disabled={busy || !pass} className="mt-1 w-full">
            {busy ? t("vault.deriving") : exists ? t("vault.unlock") : t("vault.createVault")}
          </Button>
        </div>
      </motion.div>
    </div>
  );
}

/* ---------- entry card ---------- */

function EntryCard({ entry, onDelete }: { entry: VaultEntry; onDelete: () => void }) {
  const t = useT();
  const [revealed, setRevealed] = useState(false);
  const Icon = CATS.find((c) => c.id === entry.category)?.icon ?? KeyRound;

  const copy = async () => {
    await navigator.clipboard.writeText(entry.secret);
    toast(t("vault.copied"), "info");
  };

  return (
    <motion.div
      layout
      {...tile}
      transition={{ layout: SPRING.smooth }}
      className="panel panel-hover group p-4"
    >
      <div className="flex items-start gap-3">
        <span className="icon-tile flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-muted">
          <Icon size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{entry.title}</p>
          {entry.username && <p className="truncate text-[13px] text-muted">{entry.username}</p>}
          {entry.url && <p className="truncate text-xs text-faint">{entry.url}</p>}
        </div>
        <button onClick={onDelete} aria-label={t("vault.deleteEntry")}
          className="rounded-lg p-1.5 text-faint opacity-0 transition-all hover:text-danger group-hover:opacity-100">
          <Trash2 size={14} />
        </button>
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-xl bg-(--well-bg) px-3 py-2">
        <code className="num min-w-0 flex-1 truncate font-mono text-[13px] tracking-wide">
          {revealed ? entry.secret : "••••••••••••"}
        </code>
        <button onClick={() => setRevealed(!revealed)} aria-label={revealed ? t("vault.hide") : t("vault.reveal")}
          className="rounded p-1 text-faint transition-colors hover:text-ink">
          {revealed ? <EyeOff size={14} /> : <Eye size={14} />}
        </button>
        <button onClick={copy} aria-label={t("vault.copySecret")} className="rounded p-1 text-faint transition-colors hover:text-accent">
          <Copy size={14} />
        </button>
      </div>
    </motion.div>
  );
}

/* ---------- add entry ---------- */

function AddEntry({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (e: VaultEntry) => Promise<boolean> }) {
  const t = useT();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<VaultEntry["category"]>("logins");
  const [username, setUsername] = useState("");
  const [secret, setSecret] = useState("");
  const [url, setUrl] = useState("");

  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (saving || !title.trim() || !secret) return;
    setSaving(true);
    try {
      const saved = await onAdd({
        id: crypto.randomUUID(),
        title: title.trim(),
        category,
        username: username.trim(),
        secret,
        url: url.trim() || undefined,
        updatedAt: new Date().toISOString(),
      });
      if (!saved) return;
      toast(t("vault.entrySaved"));
      setTitle(""); setUsername(""); setSecret(""); setUrl("");
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const generate = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*";
    const arr = crypto.getRandomValues(new Uint32Array(20));
    setSecret(Array.from(arr, (n) => chars[n % chars.length]).join(""));
  };

  return (
    <Modal open={open} onClose={onClose} title={t("vault.newEntry")}>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <label>
            <Label>{t("vault.entryTitle")}</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("vault.titlePh")} autoFocus />
          </label>
          <label>
            <Label>{t("vault.category")}</Label>
            <Select value={category} onChange={(e) => setCategory(e.target.value as VaultEntry["category"])}>
              {CATS.map((c) => <option key={c.id} value={c.id}>{t(`vault.cat.${c.id}`)}</option>)}
            </Select>
          </label>
        </div>
        <label>
          <Label>{t("vault.usernameDetail")}</Label>
          <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder={t("vault.optional")} />
        </label>
        <label>
          <Label>{t("vault.secret")}</Label>
          <div className="flex gap-2">
            <Input value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={t("vault.secretPh")} className="font-mono" />
            <Button size="sm" onClick={generate} className="h-10 shrink-0">{t("vault.generate")}</Button>
          </div>
        </label>
        <label>
          <Label>{t("vault.url")}</Label>
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder={t("vault.optional")} />
        </label>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>{t("action.cancel")}</Button>
          <Button variant="primary" onClick={save} disabled={saving || !title.trim() || !secret}>{t("vault.encryptSave")}</Button>
        </div>
      </div>
    </Modal>
  );
}
