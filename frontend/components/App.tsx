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
      <main className="mx-auto max-w-5xl space-y-4 px-5 py-10">
        <h1 className="text-2xl font-extrabold tracking-[-0.02em]">Paie confidentielle</h1>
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
      <main className="mx-auto max-w-5xl space-y-6 px-5 py-8">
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
    return <p className="text-sm text-ink/55">Lecture du contrat de paie sur {targetChain.name}…</p>;
  }

  const role = data.isOwner ? "employeur" : data.isAuditor ? "auditeur" : data.isEmployee ? "employé" : undefined;

  return (
    <>
      {!isConnected && <Intro price={data.price} />}

      <PriceCard data={data} />

      {isConnected && chainId !== targetChain.id && (
        <p className="card border-amber-300 bg-amber-50 text-sm">Ton wallet n'est pas sur {targetChain.name} : change de réseau.</p>
      )}

      {isConnected && !role && (
        <p className="card text-sm">
          Ce wallet n'est ni l'employeur, ni un employé, ni l'auditeur. Tu vois la même chose que n'importe qui sur la
          blockchain : la liste des employés et des montants chiffrés, impossibles à lire.
        </p>
      )}

      {isConnected && role && (
        <p className="flex items-center gap-2 text-sm text-ink/65">
          Connecté en tant que
          <span className="rounded-full border border-ink/15 bg-white px-3 py-0.5 font-semibold text-ink">
            {role}
            {data.isOwner && data.isEmployee && " et employé"}
          </span>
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

// La présentation pour un visiteur : la formule de la paie, avec les montants cachés sous le motif de sécurité
function Intro({ price }: { price?: bigint }) {
  const rate = price !== undefined ? (Number(price) / 1e8).toLocaleString("fr-FR", { maximumFractionDigits: 4 }) : "…";
  return (
    <section className="space-y-8 pt-4 pb-2">
      <div>
        <h2 className="text-[2.1rem] leading-[1.04] font-extrabold tracking-[-0.035em] sm:text-[3.1rem]">
          <span className="block">Les salaires sont payés on-chain.</span>
          <span className="block">Personne ne les voit.</span>
        </h2>
        <p className="mt-4 max-w-[60ch] leading-relaxed text-ink/70">
          L'employeur chiffre chaque salaire dans son navigateur. Le contrat le convertit en dollars et le paie sans jamais
          le lire. Seul l'employé peut ouvrir le sien.
        </p>
      </div>

      <div className="card flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:gap-x-5 sm:gap-y-6" aria-label="Le calcul de la paie">
        <Term caption="Salaire en euros, chiffré">
          <span className="sealed h-10 w-36" aria-hidden="true" />
          <span className="text-2xl font-bold">€</span>
        </Term>
        <span className="text-3xl leading-none font-light text-ink/40 sm:pb-6">×</span>
        <Term caption="Cours Chainlink, en direct">
          <span className="text-[2rem] leading-10 font-extrabold tracking-[-0.02em]">{rate} $</span>
        </Term>
        <span className="text-3xl leading-none font-light text-ink/40 sm:pb-6">=</span>
        <Term caption="Paie en cUSD, chiffrée">
          <span className="sealed h-10 w-40" aria-hidden="true" />
          <span className="text-2xl font-bold">cUSD</span>
        </Term>
      </div>

      <section>
        <h2 className="card-title">Comment ça marche</h2>
        <ol className="mt-4 grid gap-6 text-sm sm:grid-cols-3">
          <li className="border-t-2 border-ink pt-3">
            <p className="font-bold">1. L'employeur fixe les salaires</p>
            <p className="mt-1 leading-relaxed text-ink/65">
              En euros, chiffrés dans le navigateur avec le FHE de Zama avant d'être envoyés.
            </p>
          </li>
          <li className="border-t-2 border-ink pt-3">
            <p className="font-bold">2. Le contrat paie</p>
            <p className="mt-1 leading-relaxed text-ink/65">
              Il lit le cours EUR/USD sur Chainlink et convertit chaque salaire sans jamais le déchiffrer.
            </p>
          </li>
          <li className="border-t-2 border-ink pt-3">
            <p className="font-bold">3. Chacun lit son salaire</p>
            <p className="mt-1 leading-relaxed text-ink/65">
              L'employé déchiffre son salaire et son solde. Les autres ne voient que le motif.
            </p>
          </li>
        </ol>
        <p className="mt-5 text-sm text-ink/65">Connecte ton wallet pour voir ton espace.</p>
      </section>
    </section>
  );
}

function Term({ caption, children }: { caption: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-2">{children}</div>
      <p className="mt-2 text-xs text-ink/55">{caption}</p>
    </div>
  );
}

function Footer() {
  const links = [
    { name: "ConfidentialPayroll", address: PAYROLL_ADDRESS },
    { name: "cUSD (ERC-7984)", address: CUSD_ADDRESS },
    { name: "MockUSDC", address: USDC_ADDRESS },
  ];
  return (
    <footer className="mx-auto mt-4 max-w-5xl border-t border-rule px-5 pt-6 pb-10 text-xs text-ink/55">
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
      <p className="mt-3">Projet de certification Alyra, par Florent PENA</p>
    </footer>
  );
}
