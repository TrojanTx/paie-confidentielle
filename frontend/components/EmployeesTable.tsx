"use client";

import { useEncrypt } from "@zama-fhe/react-sdk";
import { useState } from "react";
import { useAccount, useWriteContract } from "wagmi";
import type { PayrollData } from "@/hooks/usePayroll";
import { useTx } from "@/hooks/useTx";
import { PAYROLL_ADDRESS, payrollContract } from "@/lib/contracts";
import { formatDate, isValidAmount, shortAddress, toUnits } from "@/lib/format";
import { explorerUrl } from "@/lib/wagmi";
import { EncryptedValue } from "./EncryptedValue";
import { TxMessage } from "./TxMessage";

type Props = {
  data: PayrollData;
  canManage?: boolean; // true pour l'employeur : boutons modifier / retirer
  title: string;
  hint: string;
};

// Liste des employés avec leur salaire et leur dernier paiement, chiffrés.
// Tout le monde voit la liste, mais seuls les ayants droit peuvent déchiffrer les montants.
export function EmployeesTable({ data, canManage = false, title, hint }: Props) {
  const { address } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const encrypt = useEncrypt();
  const { status, run, isPending } = useTx(data.refresh);

  const [editing, setEditing] = useState<string>();
  const [newSalary, setNewSalary] = useState("");

  async function updateSalary(employee: `0x${string}`) {
    if (!isValidAmount(newSalary) || !address) return;
    const ok = await run(
      [
        {
          label: "Chiffrement du nouveau salaire et envoi",
          send: async () => {
            const { encryptedValues, inputProof } = await encrypt.mutateAsync({
              values: [{ type: "euint64", value: toUnits(newSalary) }],
              contractAddress: PAYROLL_ADDRESS,
              userAddress: address,
            });
            return writeContractAsync({
              ...payrollContract,
              functionName: "updateSalary",
              args: [employee, encryptedValues[0], inputProof],
            });
          },
        },
      ],
      "Salaire modifié (toujours chiffré).",
    );
    if (ok) {
      setEditing(undefined);
      setNewSalary("");
    }
  }

  function removeEmployee(employee: `0x${string}`) {
    run(
      [{ label: "Retrait de l'employé", send: () => writeContractAsync({ ...payrollContract, functionName: "removeEmployee", args: [employee] }) }],
      "Employé retiré : il ne sera plus payé.",
    );
  }

  return (
    <section className="card">
      <h2 className="card-title">{title}</h2>
      <p className="card-hint">{hint}</p>

      {data.employees.length === 0 ? (
        <p className="text-sm text-black/50">Aucun employé pour l'instant.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/10 text-xs uppercase tracking-wide text-black/50">
                <th className="py-2 pr-4 font-medium">Employé</th>
                <th className="py-2 pr-4 font-medium">Salaire mensuel</th>
                <th className="py-2 pr-4 font-medium">Dernier paiement</th>
                <th className="py-2 pr-4 font-medium">Payé le</th>
                {canManage && <th className="py-2 font-medium" />}
              </tr>
            </thead>
            <tbody>
              {data.employees.map((employee) => {
                const link = explorerUrl(`address/${employee.address}`);
                const isMe = address?.toLowerCase() === employee.address.toLowerCase();
                // l'employeur et l'auditeur lisent tout, un employé seulement sa ligne
                const allowed = data.isOwner || data.isAuditor || isMe;
                return (
                  <tr key={employee.address} className="border-b border-black/5 align-middle last:border-0">
                    <td className="py-3 pr-4 font-mono text-xs">
                      {link ? (
                        <a href={link} target="_blank" rel="noreferrer" className="hover:underline">
                          {shortAddress(employee.address)}
                        </a>
                      ) : (
                        shortAddress(employee.address)
                      )}
                      {isMe && <span className="ml-2 rounded bg-accent-soft px-1.5 py-0.5 font-sans text-accent">vous</span>}
                    </td>
                    <td className="py-3 pr-4">
                      {editing === employee.address ? (
                        <span className="flex items-center gap-2">
                          <input
                            className="input w-28"
                            placeholder="3000"
                            value={newSalary}
                            onChange={(e) => setNewSalary(e.target.value)}
                            aria-label="Nouveau salaire en euros"
                          />
                          <button
                            className="btn"
                            disabled={!isValidAmount(newSalary) || isPending}
                            onClick={() => updateSalary(employee.address)}
                          >
                            OK
                          </button>
                          <button className="text-xs underline" onClick={() => setEditing(undefined)}>
                            annuler
                          </button>
                        </span>
                      ) : (
                        <EncryptedValue
                          handle={employee.salaryHandle}
                          contractAddress={PAYROLL_ADDRESS}
                          currency="€"
                          allowed={allowed}
                        />
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <EncryptedValue
                        handle={employee.lastPaymentHandle}
                        contractAddress={PAYROLL_ADDRESS}
                        currency="cUSD"
                        allowed={allowed}
                      />
                    </td>
                    <td className="py-3 pr-4 text-black/60">{formatDate(employee.lastPaidAt)}</td>
                    {canManage && (
                      <td className="py-3 text-right whitespace-nowrap">
                        <button
                          className="btn-secondary mr-2 px-3 py-1.5"
                          disabled={isPending}
                          onClick={() => {
                            setEditing(employee.address);
                            setNewSalary("");
                          }}
                        >
                          Modifier
                        </button>
                        <button
                          className="btn-danger"
                          disabled={isPending}
                          onClick={() => removeEmployee(employee.address)}
                        >
                          Retirer
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <TxMessage status={status} />
    </section>
  );
}
