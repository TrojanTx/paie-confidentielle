"use client";

import { useAccount } from "wagmi";
import { usePayroll } from "@/hooks/usePayroll";
import { CUSD_ADDRESS, PAYROLL_ADDRESS, USDC_ADDRESS } from "@/lib/contracts";
import { explorerUrl, targetChain } from "@/lib/wagmi";
import { AddEmployeeCard } from "./AddEmployeeCard";
import { DecryptProvider } from "./DecryptProvider";
import { EmployeePanel } from "./EmployeePanel";
import { EmployeesTable } from "./EmployeesTable";
import { Header } from "./Header";
import { PayrollCard } from "./PayrollCard";
import { PriceCard } from "./PriceCard";
import { TreasuryCard } from "./TreasuryCard";

const configured = !!PAYROLL_ADDRESS && !!CUSD_ADDRESS && !!USDC_ADDRESS;

export function App() {
  // sans les adresses des contrats, on ne peut rien lire : on explique quoi faire
  if (!configured) {
    return (
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-8">
        <h1 className="text-xl font-bold">Paie confidentielle</h1>
        <p className="card text-sm">
          Les adresses des contrats ne sont pas configurées. Copie <code>.env.example</code> en <code>.env.local</code> et
          remplis-le avec les adresses affichées par le déploiement (ou ajoute les variables NEXT_PUBLIC_… sur Netlify).
        </p>
      </main>
    );
  }

  return (
    <DecryptProvider>
      <Header />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        <Dashboard />
      </main>
      <Footer />
    </DecryptProvider>
  );
}

function Dashboard() {
  const { isConnected, chainId } = useAccount();
  const data = usePayroll();

  if (data.error) {
    return (
      <p className="card text-sm text-red-700">
        Impossible de lire le contrat de paie sur {targetChain.name}. Vérifie les adresses dans .env.local et le réseau.
      </p>
    );
  }

  if (data.isLoading) {
    return <p className="text-sm text-black/50">Lecture du contrat de paie sur {targetChain.name}…</p>;
  }

  const role = data.isOwner ? "employeur" : data.isAuditor ? "auditeur" : data.isEmployee ? "employé" : undefined;

  return (
    <>
      <PriceCard data={data} />

      {isConnected && chainId !== targetChain.id && (
        <p className="card border-amber-300 bg-amber-50 text-sm">Ton wallet n'est pas sur {targetChain.name} : change de réseau.</p>
      )}

      {!isConnected && <Intro />}

      {isConnected && !role && (
        <p className="card text-sm">
          Ce wallet n'est ni l'employeur, ni un employé, ni l'auditeur. Tu vois la même chose que n'importe qui sur la
          blockchain : la liste des employés et des montants chiffrés, impossibles à lire.
        </p>
      )}

      {isConnected && role && (
        <p className="text-sm text-black/60">
          Connecté en tant que <span className="font-semibold text-ink">{role}</span>
          {data.isOwner && data.isEmployee && " (et employé)"}.
        </p>
      )}

      {data.isOwner && (
        <>
          <TreasuryCard data={data} />
          <AddEmployeeCard data={data} />
          <EmployeesTable
            data={data}
            canManage
            title="Employés"
            hint="Les salaires sont stockés chiffrés. En tant qu'employeur, tu peux les déchiffrer."
          />
          <PayrollCard data={data} />
        </>
      )}

      {data.isEmployee && <EmployeePanel data={data} />}

      {!data.isOwner && (
        <EmployeesTable
          data={data}
          title={data.isAuditor ? "Contrôle des salaires" : "Registre public de la paie"}
          hint={
            data.isAuditor
              ? "En tant qu'auditeur, tu peux déchiffrer tous les salaires et les paiements."
              : "Ce que tout le monde voit sur la blockchain : des adresses et des valeurs chiffrées. Seuls les ayants droit peuvent les déchiffrer."
          }
        />
      )}
    </>
  );
}

function Intro() {
  return (
    <section className="card">
      <h2 className="card-title">Comment ça marche</h2>
      <ol className="mt-3 grid gap-4 text-sm sm:grid-cols-3">
        <li>
          <p className="font-semibold">1. L'employeur fixe les salaires</p>
          <p className="text-black/60">En euros, chiffrés dans le navigateur avec le FHE de Zama avant d'être envoyés.</p>
        </li>
        <li>
          <p className="font-semibold">2. Le contrat paie</p>
          <p className="text-black/60">
            Il lit le cours EUR/USD sur Chainlink et convertit chaque salaire sans jamais le déchiffrer.
          </p>
        </li>
        <li>
          <p className="font-semibold">3. Chacun lit son salaire</p>
          <p className="text-black/60">L'employé déchiffre son salaire et son solde. Les autres ne voient rien.</p>
        </li>
      </ol>
      <p className="mt-4 text-sm text-black/60">Connecte ton wallet pour voir ton espace.</p>
    </section>
  );
}

function Footer() {
  const links = [
    { name: "ConfidentialPayroll", address: PAYROLL_ADDRESS },
    { name: "cUSD (ERC-7984)", address: CUSD_ADDRESS },
    { name: "MockUSDC", address: USDC_ADDRESS },
  ];
  return (
    <footer className="mx-auto max-w-5xl px-4 pb-10 text-xs text-black/50">
      <p className="mb-1">Contrats sur {targetChain.name} :</p>
      <ul className="flex flex-wrap gap-x-6 gap-y-1">
        {links.map((link) => {
          const url = link.address ? explorerUrl(`address/${link.address}`) : undefined;
          return (
            <li key={link.name}>
              {link.name} :{" "}
              {url ? (
                <a className="font-mono underline" href={url} target="_blank" rel="noreferrer">
                  {link.address}
                </a>
              ) : (
                <span className="font-mono">{link.address ?? "non configuré"}</span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-3">Projet de certification Alyra · Florent PENA</p>
    </footer>
  );
}
