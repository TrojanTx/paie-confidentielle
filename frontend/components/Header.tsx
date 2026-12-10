"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount } from "wagmi";
import { targetChain } from "@/lib/wagmi";
import { useDecryptState } from "./DecryptProvider";

export function Header() {
  const { isConnected } = useAccount();
  const { revealed, reveal, hide, isSigning, error } = useDecryptState();

  return (
    <header className="border-b border-rule bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="flex items-center gap-3">
          {/* le logo : un carré du motif de sécurité, comme l'intérieur d'une enveloppe de paie */}
          <span className="sealed h-9 w-9 rounded-md border border-tint/30" aria-hidden="true" />
          <div>
            <h1 className="text-lg leading-tight font-extrabold tracking-[-0.02em]">Paie confidentielle</h1>
            <p className="text-[0.8rem] text-ink/60">Zama FHE et Chainlink, sur {targetChain.name}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isConnected &&
            (revealed ? (
              <button className="btn-secondary" onClick={hide}>
                Masquer les montants
              </button>
            ) : (
              <button className="btn-secondary" onClick={reveal} disabled={isSigning}>
                {isSigning ? "Signature…" : "Déchiffrer mes montants"}
              </button>
            ))}
          <ConnectButton showBalance={false} />
        </div>
      </div>
      {error && <p className="mx-auto max-w-5xl px-5 pb-3 text-sm text-red-700">{error}</p>}
    </header>
  );
}
