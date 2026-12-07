"use client";

import { useEncrypt } from "@zama-fhe/react-sdk";
import { useState } from "react";
import { useAccount, useWriteContract } from "wagmi";
import type { PayrollData } from "@/hooks/usePayroll";
import { useTx } from "@/hooks/useTx";
import { CUSD_ADDRESS, PAYROLL_ADDRESS, cusdContract, payrollContract, usdcContract } from "@/lib/contracts";
import { formatAmount, isValidAmount, toUnits } from "@/lib/format";
import { EncryptedValue } from "./EncryptedValue";
import { TxMessage } from "./TxMessage";

const FAUCET_AMOUNT = toUnits("10000");

// Trésorerie de la paie : les cUSD détenus par le contrat de paie.
// L'employeur dépose des USDC (publics) qui deviennent des cUSD (chiffrés) avec wrap.
export function TreasuryCard({ data }: { data: PayrollData }) {
  const { address } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const encrypt = useEncrypt();
  const { status, run, isPending } = useTx(data.refresh);
  const [deposit, setDeposit] = useState("");
  const [withdraw, setWithdraw] = useState("");

  function mintUsdc() {
    if (!address) return;
    run(
      [{ label: "Création de 10 000 USDC de test", send: () => writeContractAsync({ ...usdcContract, functionName: "mint", args: [address, FAUCET_AMOUNT] }) }],
      "10 000 USDC de test reçus.",
    );
  }

  async function depositToTreasury() {
    const amount = toUnits(deposit);
    const ok = await run(
      [
        { label: "Autorisation des USDC", send: () => writeContractAsync({ ...usdcContract, functionName: "approve", args: [CUSD_ADDRESS, amount] }) },
        { label: "Dépôt (wrap) en cUSD dans la trésorerie", send: () => writeContractAsync({ ...cusdContract, functionName: "wrap", args: [PAYROLL_ADDRESS, amount] }) },
        // le solde de la trésorerie a changé : l'employeur doit avoir le droit de lire le nouveau
        { label: "Droit de lecture du nouveau solde", send: () => writeContractAsync({ ...payrollContract, functionName: "shareTreasuryBalance" }) },
      ],
      `${formatAmount(amount, "cUSD")} déposés dans la trésorerie.`,
    );
    if (ok) setDeposit("");
  }

  async function withdrawFromTreasury() {
    if (!address) return;
    const ok = await run(
      [
        {
          label: "Chiffrement du montant et retrait",
          send: async () => {
            const { encryptedValues, inputProof } = await encrypt.mutateAsync({
              values: [{ type: "euint64", value: toUnits(withdraw) }],
              contractAddress: PAYROLL_ADDRESS,
              userAddress: address,
            });
            return writeContractAsync({ ...payrollContract, functionName: "withdrawTreasury", args: [encryptedValues[0], inputProof] });
          },
        },
      ],
      "Retrait effectué : les cUSD sont sur ton wallet.",
    );
    if (ok) setWithdraw("");
  }

  return (
    <section className="card">
      <h2 className="card-title">Trésorerie de la paie</h2>
      <p className="card-hint">
        Les USDC sont publics. Une fois déposés, ils deviennent des cUSD au solde chiffré : personne ne sait combien
        l'entreprise a mis de côté pour les salaires.
      </p>

      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="label">Solde de la trésorerie (chiffré)</p>
          <EncryptedValue handle={data.treasuryHandle} contractAddress={CUSD_ADDRESS} currency="cUSD" />
        </div>
        <div>
          <p className="label">Tes USDC (publics)</p>
          <p className="flex items-center gap-3">
            <span className="font-semibold tabular-nums">{formatAmount(data.usdcBalance, "USDC")}</span>
            <button className="btn-secondary px-3 py-1.5" onClick={mintUsdc} disabled={isPending}>
              + 10 000 USDC de test
            </button>
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="deposit">
            Déposer dans la trésorerie (USDC → cUSD)
          </label>
          <div className="flex gap-2">
            <input id="deposit" className="input" placeholder="10000" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
            <button className="btn whitespace-nowrap" disabled={!isValidAmount(deposit) || isPending} onClick={depositToTreasury}>
              Déposer
            </button>
          </div>
          <p className="mt-1 text-xs text-black/50">3 transactions : autorisation, dépôt, droit de lecture.</p>
        </div>
        <div>
          <label className="label" htmlFor="withdraw">
            Récupérer des cUSD de la trésorerie
          </label>
          <div className="flex gap-2">
            <input id="withdraw" className="input" placeholder="1000" value={withdraw} onChange={(e) => setWithdraw(e.target.value)} />
            <button className="btn-secondary whitespace-nowrap" disabled={!isValidAmount(withdraw) || isPending} onClick={withdrawFromTreasury}>
              Retirer
            </button>
          </div>
          <p className="mt-1 text-xs text-black/50">Le montant est chiffré avant d'être envoyé.</p>
        </div>
      </div>
      <TxMessage status={status} />
    </section>
  );
}
