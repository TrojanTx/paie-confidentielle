"use client";

import { useAccount, useReadContract, useReadContracts } from "wagmi";
import { cusdContract, payrollContract, usdcContract } from "@/lib/contracts";
import { targetChain } from "@/lib/wagmi";

const REFRESH = 15_000; // relit la blockchain toutes les 15 secondes

const sameAddress = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

// Toutes les infos publiques du contrat de paie + le rôle de l'utilisateur connecté
export function usePayroll() {
  const { address } = useAccount();
  const chainId = targetChain.id;

  const general = useReadContracts({
    allowFailure: false,
    contracts: [
      { ...payrollContract, chainId, functionName: "owner" },
      { ...payrollContract, chainId, functionName: "auditor" },
      { ...payrollContract, chainId, functionName: "getEmployees" },
      { ...payrollContract, chainId, functionName: "getEurUsdPrice" },
      { ...payrollContract, chainId, functionName: "payPeriod" },
      { ...payrollContract, chainId, functionName: "nextPayDate" },
      { ...payrollContract, chainId, functionName: "payrollCount" },
      { ...payrollContract, chainId, functionName: "maxPriceAge" },
      { ...cusdContract, chainId, functionName: "confidentialBalanceOf", args: [payrollContract.address] },
    ],
    query: { refetchInterval: REFRESH },
  });

  const [owner, auditor, employees, priceData, payPeriod, nextPayDate, payrollCount, maxPriceAge, treasuryHandle] =
    general.data ?? [];

  // pour chaque employé : son salaire chiffré et son dernier paiement chiffré
  const list = (employees ?? []) as readonly `0x${string}`[];
  const details = useReadContracts({
    allowFailure: false,
    contracts: list.flatMap((employee) => [
      { ...payrollContract, chainId, functionName: "getSalary", args: [employee] } as const,
      { ...payrollContract, chainId, functionName: "getLastPayment", args: [employee] } as const,
    ]),
    query: { enabled: list.length > 0, refetchInterval: REFRESH },
  });

  const employeeRows = list.map((employee, i) => {
    const salary = details.data?.[i * 2] as string | undefined;
    const last = details.data?.[i * 2 + 1] as readonly [string, bigint] | undefined;
    return { address: employee, salaryHandle: salary, lastPaymentHandle: last?.[0], lastPaidAt: last?.[1] };
  });

  // solde public en USDC de l'utilisateur connecté
  const usdcBalance = useReadContract({
    ...usdcContract,
    chainId,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address, refetchInterval: REFRESH },
  });

  const refresh = () => {
    general.refetch();
    details.refetch();
    usdcBalance.refetch();
  };

  return {
    isLoading: general.isLoading,
    error: general.error,
    owner,
    auditor,
    employees: employeeRows,
    price: priceData?.[0],
    priceUpdatedAt: priceData?.[1],
    payPeriod,
    nextPayDate,
    payrollCount,
    maxPriceAge,
    treasuryHandle: treasuryHandle as string | undefined,
    usdcBalance: usdcBalance.data,
    isOwner: sameAddress(address, owner),
    isAuditor: sameAddress(address, auditor),
    isEmployee: list.some((e) => sameAddress(e, address)),
    refresh,
  };
}

export type PayrollData = ReturnType<typeof usePayroll>;
