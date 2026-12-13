"use client";

import { useEffect, useState } from "react";
import { CloudUpload, GitMerge, RotateCcw } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { keepLocalData, mergeLocalData, startFresh, useCloudStatus } from "@/hooks/useCloudSync";
import { useT } from "@/lib/i18n";

/** asks the account question again after "Later" (Settings, Connections) */
export const ACCOUNT_CHOICE_EVENT = "ember:account-choice";
export function reopenAccountChoice() {
  window.dispatchEvent(new Event(ACCOUNT_CHOICE_EVENT));
}

/**
 * Asked when someone signs in and this device holds data that belongs to a
 * different account (or to no account yet). Sync waits until it is answered,
 * so nothing from one account ends up in another by accident.
 */
export function AccountChoice() {
  const t = useT();
  const choice = useCloudStatus((s) => s.accountChoice);
  const [busy, setBusy] = useState(false);
  const signedIn = useCloudStatus((s) => s.signedIn);
  // "Later" hides it for this account until it is reopened from Settings,
  // the account signs out, or the page reloads
  const [later, setLater] = useState<string | null>(null);

  useEffect(() => {
    const reopen = () => setLater(null);
    window.addEventListener(ACCOUNT_CHOICE_EVENT, reopen);
    return () => window.removeEventListener(ACCOUNT_CHOICE_EVENT, reopen);
  }, []);

  // signing out forgets "Later": the next sign-in asks again
  const [wasSignedIn, setWasSignedIn] = useState(signedIn);
  if (signedIn !== wasSignedIn) {
    setWasSignedIn(signedIn);
    if (!signedIn) setLater(null);
  }

  if (!choice || later === choice.accountId) return null;
  const fromAccount = choice.previousAccountId !== null;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={() => !busy && setLater(choice.accountId)} title={t("acct.title")}>
      <div className="space-y-4">
        <p className="text-[14px] leading-relaxed text-muted">
          {t(choice.canMerge ? "acct.unbound" : fromAccount ? "acct.otherAccount" : "acct.noAccount")}{" "}
          {t(choice.hasCloudData ? "acct.cloudHasData" : "acct.cloudEmpty")}
        </p>

        <div className="space-y-2">
          {choice.canMerge && (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(mergeLocalData)}
              className="flex w-full items-start gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-left transition [--press-scale:0.985] hover:bg-white/[0.06] disabled:opacity-50"
            >
              <GitMerge className="mt-0.5 h-5 w-5 shrink-0 text-primary-bright" aria-hidden />
              <span>
                <span className="block text-[14px] font-medium">{t("acct.merge")}</span>
                <span className="block text-[13px] text-muted">{t("acct.mergeSub")}</span>
              </span>
            </button>
          )}
          {!choice.hasCloudData && (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(keepLocalData)}
              className="flex w-full items-start gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-left transition [--press-scale:0.985] hover:bg-white/[0.06] disabled:opacity-50"
            >
              <CloudUpload className="mt-0.5 h-5 w-5 shrink-0 text-primary-bright" aria-hidden />
              <span>
                <span className="block text-[14px] font-medium">{t("acct.keep")}</span>
                <span className="block text-[13px] text-muted">{t("acct.keepSub")}</span>
              </span>
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => run(startFresh)}
            className="flex w-full items-start gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-left transition [--press-scale:0.985] hover:bg-white/[0.06] disabled:opacity-50"
          >
            <RotateCcw className="mt-0.5 h-5 w-5 shrink-0 text-primary-bright" aria-hidden />
            <span>
              <span className="block text-[14px] font-medium">{t(choice.hasCloudData ? "acct.load" : "acct.fresh")}</span>
              <span className="block text-[13px] text-muted">
                {t(choice.hasCloudData ? "acct.loadSub" : "acct.freshSub")}
              </span>
            </span>
          </button>
        </div>

        <div className="flex justify-end">
          <Button variant="ghost" disabled={busy} onClick={() => setLater(choice.accountId)}>
            {t("acct.later")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
