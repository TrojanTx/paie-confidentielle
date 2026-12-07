"use client";

import { useState } from "react";
import { usePublicClient } from "wagmi";
import { errorMessage } from "@/lib/errors";

export type TxStatus = { state: "idle" | "pending" | "success" | "error"; message?: string; hash?: string };

type Step = { label: string; send: () => Promise<`0x${string}`> };

// Envoie une ou plusieurs transactions à la suite et suit leur état
export function useTx(onSuccess?: () => void) {
  const publicClient = usePublicClient();
  const [status, setStatus] = useState<TxStatus>({ state: "idle" });

  async function run(steps: Step[], successMessage: string) {
    try {
      for (let i = 0; i < steps.length; i++) {
        const prefix = steps.length > 1 ? `${i + 1}/${steps.length} · ` : "";
        setStatus({ state: "pending", message: `${prefix}${steps[i].label} (confirme dans le wallet)` });
        const hash = await steps[i].send();
        setStatus({ state: "pending", message: `${prefix}${steps[i].label} : en attente du bloc…`, hash });
        const receipt = await publicClient!.waitForTransactionReceipt({ hash });
        if (receipt.status !== "success") throw new Error("La transaction a échoué");
      }
      setStatus({ state: "success", message: successMessage });
      onSuccess?.();
      return true;
    } catch (e) {
      // détail complet (avec les causes) dans la console du navigateur
      let detail: unknown = e;
      while (detail) {
        console.error(detail instanceof Error ? detail.message : detail);
        detail = (detail as { cause?: unknown }).cause;
      }
      setStatus({ state: "error", message: errorMessage(e) });
      return false;
    }
  }

  return { status, run, isPending: status.state === "pending", setStatus };
}
