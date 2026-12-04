"use client";

import { useState } from "react";
import { CloudUpload, RotateCcw } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { keepLocalData, startFresh, useCloudStatus } from "@/hooks/useCloudSync";
import { useT } from "@/lib/i18n";

/**
 * Asked when someone signs in and this device holds data that belongs to a
 * different account (or to no account yet). Sync waits until it is answered,
 * so nothing from one account ends up in another by accident.
 */
export function AccountChoice() {
  const t = useT();
  const choice = useCloudStatus((s) => s.accountChoice);
  const [busy, setBusy] = useState(false);
  // "later" hides it for this account until the next sign-in or reload
  const [later, setLater] = useState<string | null>(null);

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
          {t(fromAccount ? "acct.otherAccount" : "acct.noAccount")}{" "}
          {t(choice.hasCloudData ? "acct.cloudHasData" : "acct.cloudEmpty")}
        </p>

        <div className="space-y-2">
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
