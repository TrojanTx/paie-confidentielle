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

  if (!handle) return <span className="text-ink/40">…</span>;
  if (handle === ZERO_HANDLE) return <span className="text-ink/40">—</span>;

  const value = decrypted.data?.[handle as `0x${string}`];
  if (typeof value === "bigint") {
    return <span className="unsealed font-bold">{formatAmount(value, currency)}</span>;
  }

  // le montant reste caché sous le motif de sécurité ; le handle (l'identifiant du chiffré) est au survol
  const seal = (
    <span className="inline-flex items-center gap-2" title={`Valeur chiffrée : ${handle}`}>
      <span className="sealed h-[1.15rem] w-[5.5rem] align-middle" aria-hidden="true" />
      <span className="font-mono text-[0.7rem] text-tint">{handle.slice(0, 8)}…</span>
    </span>
  );

  if (!allowed) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        {seal}
        <span className="sr-only">montant chiffré,</span>
        <span className="text-xs text-ink/50">accès réservé</span>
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
    <span className="inline-flex flex-wrap items-center gap-2">
      {seal}
      <span className="sr-only">montant chiffré</span>
      {!canDecrypt && (
        <button className="text-xs font-semibold text-tint underline underline-offset-2" onClick={reveal} disabled={isSigning}>
          déchiffrer
        </button>
      )}
      {decrypted.isFetching && <span className="text-xs text-ink/50">déchiffrement…</span>}
    </span>
  );
}
