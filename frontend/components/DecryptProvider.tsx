"use client";

import { useGrantPermit, useHasPermit } from "@zama-fhe/react-sdk";
import { createContext, useContext, useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { DECRYPT_CONTRACTS } from "@/lib/contracts";
import { errorMessage } from "@/lib/errors";

// Déchiffrer demande une signature (EIP-712) dans le wallet : c'est un "permit" Zama.
// Une seule signature suffit pour tous les montants des deux contrats (paie + cUSD).
type DecryptState = {
  revealed: boolean; // l'utilisateur a demandé à voir ses montants
  canDecrypt: boolean; // revealed + permit signé
  isSigning: boolean;
  error?: string;
  reveal: () => Promise<void>;
  hide: () => void;
};

const DecryptContext = createContext<DecryptState | null>(null);

export function DecryptProvider({ children }: { children: React.ReactNode }) {
  const { address } = useAccount();
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState<string>();
  const { data: hasPermit, refetch } = useHasPermit({ contractAddresses: DECRYPT_CONTRACTS });
  const grant = useGrantPermit();

  // on cache tout quand on change de compte
  useEffect(() => setRevealed(false), [address]);

  async function reveal() {
    setError(undefined);
    try {
      if (!hasPermit) {
        await grant.mutateAsync(DECRYPT_CONTRACTS);
        await refetch();
      }
      setRevealed(true);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const value: DecryptState = {
    revealed,
    canDecrypt: revealed && !!hasPermit,
    isSigning: grant.isPending,
    error,
    reveal,
    hide: () => setRevealed(false),
  };

  return <DecryptContext.Provider value={value}>{children}</DecryptContext.Provider>;
}

export function useDecryptState() {
  const state = useContext(DecryptContext);
  if (!state) throw new Error("DecryptProvider manquant");
  return state;
}
