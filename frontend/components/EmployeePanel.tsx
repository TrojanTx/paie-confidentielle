"use client";

import { useUnshield } from "@zama-fhe/react-sdk";
import { useState } from "react";
import { useAccount, useReadContract } from "wagmi";
import type { PayrollData } from "@/hooks/usePayroll";
import { CUSD_ADDRESS, PAYROLL_ADDRESS, cusdContract } from "@/lib/contracts";
import { errorMessage } from "@/lib/errors";
import { formatAmount, formatDate, isValidAmount, toUnits } from "@/lib/format";
import { targetChain } from "@/lib/wagmi";
import { EncryptedValue } from "./EncryptedValue";
import { TxMessage } from "./TxMessage";
import type { TxStatus } from "@/hooks/useTx";

// Espace employé : son salaire, son dernier paiement, son solde cUSD, et le retrait en USDC
export function EmployeePanel({ data }: { data: PayrollData }) {
  const { address } = useAccount();
  const me = data.employees.find((e) => e.address.toLowerCase() === address?.toLowerCase());

  // solde cUSD chiffré de l'employé
  const balance = useReadContract({
    ...cusdContract,
    chainId: targetChain.id,
    functionName: "confidentialBalanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address, refetchInterval: 15_000 },
  });

  // retrait cUSD -> USDC : unwrap, déchiffrement public du montant par Zama, puis finalizeUnwrap
  const unshield = useUnshield(CUSD_ADDRESS);
  const [amount, setAmount] = useState("");
  const [status, setStatus] = useState<TxStatus>({ state: "idle" });

  async function withdraw() {
    const value = toUnits(amount);
    setStatus({ state: "pending", message: "Retrait en 2 transactions : demande, puis finalisation après déchiffrement…" });
    try {
      await unshield.mutateAsync({ amount: value });
      setStatus({ state: "success", message: `${formatAmount(value, "USDC")} retirés sur ton wallet.` });
      setAmount("");
      balance.refetch();
      data.refresh();
    } catch (e) {
      setStatus({ state: "error", message: errorMessage(e) });
    }
  }

  return (
    <section className="card">
      <h2 className="card-title">Mon espace employé</h2>
      <p className="card-hint">
        Toi seul (avec ton employeur) peux déchiffrer ces montants. Clique sur « déchiffrer » puis signe le message dans ton
        wallet : ça ne coûte pas de gas.
      </p>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-rule bg-paper/60 p-4">
          <p className="label">Mon salaire mensuel</p>
          <EncryptedValue handle={me?.salaryHandle} contractAddress={PAYROLL_ADDRESS} currency="€" />
        </div>
        <div className="rounded-lg border border-rule bg-paper/60 p-4">
          <p className="label">Ma dernière paie</p>
          <EncryptedValue handle={me?.lastPaymentHandle} contractAddress={PAYROLL_ADDRESS} currency="cUSD" />
          <p className="mt-1 text-xs text-ink/50">{me?.lastPaidAt ? `le ${formatDate(me.lastPaidAt)}` : "pas encore payé"}</p>
        </div>
        <div className="rounded-lg border border-rule bg-paper/60 p-4">
          <p className="label">Mon solde cUSD</p>
          <EncryptedValue handle={balance.data as string | undefined} contractAddress={CUSD_ADDRESS} currency="cUSD" />
        </div>
      </div>

      <div className="mt-5 border-t border-rule pt-5">
        <label className="label" htmlFor="unshield">
          Retirer mes cUSD en USDC
        </label>
        <div className="flex max-w-md gap-2">
          <input id="unshield" className="input" placeholder="500" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <button className="btn whitespace-nowrap" disabled={!isValidAmount(amount) || unshield.isPending} onClick={withdraw}>
            Retirer
          </button>
        </div>
        <p className="mt-1 text-xs text-ink/50">
          Attention : une fois retirés, les USDC sont publics. Tes USDC : {formatAmount(data.usdcBalance, "USDC")}.
        </p>
        <TxMessage status={status} />
      </div>
    </section>
  );
}
