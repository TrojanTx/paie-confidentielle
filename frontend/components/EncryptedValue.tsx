"use client";

import { useDecryptValues } from "@zama-fhe/react-sdk";
import { useMemo } from "react";
import { ZERO_HANDLE } from "@/lib/contracts";
import { formatAmount } from "@/lib/format";
import { useDecryptState } from "./DecryptProvider";

type Props = {
  handle?: string; // la valeur chiffrée lue sur la blockchain
  contractAddress: `0x${string}`; // le contrat qui détient cette valeur
  currency: string;
  allowed?: boolean; // false : on sait déjà que l'utilisateur n'a pas le droit de lire cette valeur
};

// Affiche un montant chiffré : un cadenas tant qu'on n'a pas déchiffré, le montant ensuite
export function EncryptedValue({ handle, contractAddress, currency, allowed = true }: Props) {
  const { canDecrypt, reveal, isSigning } = useDecryptState();

  const inputs = useMemo(
    () =>
      handle && handle !== ZERO_HANDLE ? [{ encryptedValue: handle as `0x${string}`, contractAddress }] : [],
    [handle, contractAddress],
  );
  // pas de nouvelle tentative : si le déchiffrement est refusé, c'est que l'utilisateur n'a pas le droit
  const decrypted = useDecryptValues(inputs, { enabled: allowed && canDecrypt && inputs.length > 0, retry: false });

  if (!handle) return <span className="text-black/40">…</span>;
  if (handle === ZERO_HANDLE) return <span className="text-black/40">—</span>;

  const value = decrypted.data?.[handle as `0x${string}`];
  if (typeof value === "bigint") {
    return <span className="font-semibold tabular-nums">{formatAmount(value, currency)}</span>;
  }

  if (!allowed) {
    return (
      <span className="inline-flex items-center gap-2">
        <span className="rounded bg-lock-soft px-2 py-0.5 font-mono text-xs text-lock" title={`Valeur chiffrée : ${handle}`}>
          🔒 {handle.slice(0, 10)}…
        </span>
        <span className="text-xs text-black/50">accès réservé</span>
      </span>
    );
  }

  if (decrypted.error) {
    return (
      <span className="text-sm text-red-700" title={decrypted.error.message}>
        Pas autorisé à lire
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2">
      <span
        className="rounded bg-lock-soft px-2 py-0.5 font-mono text-xs text-lock"
        title={`Valeur chiffrée : ${handle}`}
      >
        🔒 {handle.slice(0, 10)}…
      </span>
      {!canDecrypt && (
        <button className="text-xs font-medium text-lock underline" onClick={reveal} disabled={isSigning}>
          déchiffrer
        </button>
      )}
      {decrypted.isFetching && <span className="text-xs text-black/50">déchiffrement…</span>}
    </span>
  );
}
