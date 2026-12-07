"use client";

import { useState } from "react";
import { isAddress, zeroAddress } from "viem";
import { useWriteContract } from "wagmi";
import type { PayrollData } from "@/hooks/usePayroll";
import { useTx } from "@/hooks/useTx";
import { payrollContract } from "@/lib/contracts";
import { formatDuration, shortAddress } from "@/lib/format";
import { TxMessage } from "./TxMessage";

// Lancer la paie à la main, et les réglages : période de paie automatique et auditeur
export function PayrollCard({ data }: { data: PayrollData }) {
  const { writeContractAsync } = useWriteContract();
  const { status, run, isPending, setStatus } = useTx(data.refresh);
  const [minutes, setMinutes] = useState("");
  const [auditor, setAuditor] = useState("");

  const price = data.price !== undefined ? Number(data.price) / 1e8 : undefined;

  function runPayroll() {
    run(
      [{ label: "Paie de tous les employés", send: () => writeContractAsync({ ...payrollContract, functionName: "runPayroll" }) }],
      "Paie effectuée : chaque employé a reçu son salaire en cUSD, sans qu'aucun montant soit visible.",
    );
  }

  function changePeriod() {
    const seconds = BigInt(Math.round(Number(minutes) * 60));
    run(
      [{ label: "Nouvelle période de paie", send: () => writeContractAsync({ ...payrollContract, functionName: "setPayPeriod", args: [seconds] }) }],
      `Paie automatique tous les ${formatDuration(seconds)}.`,
    );
  }

  function changeAuditor(address: string) {
    if (address !== zeroAddress && !isAddress(address)) {
      setStatus({ state: "error", message: "Adresse invalide." });
      return;
    }
    run(
      [{ label: "Changement d'auditeur", send: () => writeContractAsync({ ...payrollContract, functionName: "setAuditor", args: [address as `0x${string}`] }) }],
      address === zeroAddress ? "Auditeur retiré." : "Auditeur enregistré : il peut lire les salaires.",
    );
  }

  return (
    <section className="card">
      <h2 className="card-title">Lancer la paie</h2>
      <p className="card-hint">
        Le contrat lit le cours EUR/USD sur Chainlink
        {price !== undefined && ` (1 € = ${price.toLocaleString("fr-FR", { maximumFractionDigits: 4 })} $)`}, convertit
        chaque salaire en dollars sur les valeurs chiffrées, puis paie en cUSD. Si la trésorerie ne suffit pas, l'employé
        reçoit 0 : vérifie le solde avant.
      </p>
      <button className="btn" onClick={runPayroll} disabled={isPending || data.employees.length === 0}>
        Payer les {data.employees.length} employé(s)
      </button>

      <div className="mt-6 grid gap-4 border-t border-black/10 pt-5 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="period">
            Paie automatique (Chainlink Automation) tous les…
          </label>
          <div className="flex gap-2">
            <input id="period" className="input" placeholder="minutes, ex : 5" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            <button className="btn-secondary whitespace-nowrap" disabled={!(Number(minutes) > 0) || isPending} onClick={changePeriod}>
              Valider
            </button>
          </div>
          <p className="mt-1 text-xs text-black/50">Actuellement : {formatDuration(data.payPeriod)}.</p>
        </div>
        <div>
          <label className="label" htmlFor="auditor">
            Auditeur (peut lire tous les salaires)
          </label>
          <div className="flex gap-2">
            <input id="auditor" className="input font-mono" placeholder="0x…" value={auditor} onChange={(e) => setAuditor(e.target.value.trim())} />
            <button className="btn-secondary" disabled={!auditor || isPending} onClick={() => changeAuditor(auditor)}>
              Valider
            </button>
          </div>
          <p className="mt-1 text-xs text-black/50">
            {data.auditor && data.auditor !== zeroAddress ? (
              <>
                Actuel : <span className="font-mono">{shortAddress(data.auditor)}</span>{" "}
                <button className="underline" disabled={isPending} onClick={() => changeAuditor(zeroAddress)}>
                  retirer
                </button>
              </>
            ) : (
              "Aucun auditeur."
            )}
          </p>
        </div>
      </div>
      <TxMessage status={status} />
    </section>
  );
}
