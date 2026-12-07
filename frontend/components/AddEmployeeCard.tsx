"use client";

import { useEncrypt } from "@zama-fhe/react-sdk";
import { useState } from "react";
import { isAddress } from "viem";
import { useAccount, useWriteContract } from "wagmi";
import type { PayrollData } from "@/hooks/usePayroll";
import { useTx } from "@/hooks/useTx";
import { PAYROLL_ADDRESS, payrollContract } from "@/lib/contracts";
import { isValidAmount, toUnits } from "@/lib/format";
import { TxMessage } from "./TxMessage";

// L'employeur ajoute un employé : le salaire est chiffré dans le navigateur AVANT d'être envoyé.
// Sur la blockchain on ne voit passer qu'une valeur chiffrée et une preuve.
export function AddEmployeeCard({ data }: { data: PayrollData }) {
  const { address } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const encrypt = useEncrypt();
  const { status, run, isPending, setStatus } = useTx(data.refresh);
  const [employee, setEmployee] = useState("");
  const [salary, setSalary] = useState("");

  async function addEmployee() {
    if (!address) return;
    if (!isAddress(employee)) {
      setStatus({ state: "error", message: "Adresse invalide." });
      return;
    }
    if (data.employees.some((e) => e.address.toLowerCase() === employee.toLowerCase())) {
      setStatus({ state: "error", message: "Cette adresse est déjà un employé." });
      return;
    }

    const ok = await run(
      [
        {
          label: "Chiffrement du salaire et envoi",
          send: async () => {
            const { encryptedValues, inputProof } = await encrypt.mutateAsync({
              values: [{ type: "euint64", value: toUnits(salary) }],
              contractAddress: PAYROLL_ADDRESS,
              userAddress: address,
            });
            return writeContractAsync({
              ...payrollContract,
              functionName: "addEmployee",
              args: [employee, encryptedValues[0], inputProof],
            });
          },
        },
      ],
      "Employé ajouté. Son salaire est enregistré chiffré.",
    );
    if (ok) {
      setEmployee("");
      setSalary("");
    }
  }

  return (
    <section className="card">
      <h2 className="card-title">Ajouter un employé</h2>
      <p className="card-hint">Le salaire est chiffré dans ton navigateur avant l'envoi. Maximum 10 employés, 50 000 € par mois.</p>
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr_auto]">
        <div>
          <label className="label" htmlFor="employee">
            Adresse de l'employé
          </label>
          <input id="employee" className="input font-mono" placeholder="0x…" value={employee} onChange={(e) => setEmployee(e.target.value.trim())} />
        </div>
        <div>
          <label className="label" htmlFor="salary">
            Salaire mensuel (€)
          </label>
          <input id="salary" className="input" placeholder="3000" value={salary} onChange={(e) => setSalary(e.target.value)} />
        </div>
        <div className="flex items-end">
          <button className="btn w-full" disabled={!employee || !isValidAmount(salary) || isPending} onClick={addEmployee}>
            Ajouter
          </button>
        </div>
      </div>
      <TxMessage status={status} />
    </section>
  );
}
