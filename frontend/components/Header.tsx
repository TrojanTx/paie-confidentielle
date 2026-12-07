"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount } from "wagmi";
import { useDecryptState } from "./DecryptProvider";

export function Header() {
  const { isConnected } = useAccount();
  const { revealed, reveal, hide, isSigning, error } = useDecryptState();

  return (
    <header className="border-b border-black/10 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4">
        <div>
          <h1 className="text-xl font-bold">Paie confidentielle</h1>
          <p className="text-sm text-black/60">Salaires chiffrés on-chain · Zama FHE · Chainlink</p>
        </div>
        <div className="flex items-center gap-3">
          {isConnected &&
            (revealed ? (
              <button className="btn-secondary" onClick={hide}>
                🔒 Masquer les montants
              </button>
            ) : (
              <button className="btn-secondary" onClick={reveal} disabled={isSigning}>
                {isSigning ? "Signature…" : "🔓 Déchiffrer mes montants"}
              </button>
            ))}
          <ConnectButton showBalance={false} />
        </div>
      </div>
      {error && <p className="mx-auto max-w-5xl px-4 pb-3 text-sm text-red-700">{error}</p>}
    </header>
  );
}
