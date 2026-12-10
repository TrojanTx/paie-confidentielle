import type { PayrollData } from "@/hooks/usePayroll";
import { formatDate, formatDuration } from "@/lib/format";

// Le cours EUR/USD lu sur Chainlink et le calendrier de la paie : des infos publiques, en clair.
// Un seul bandeau, comme l'en-tête d'un bulletin de paie.
export function PriceCard({ data }: { data: PayrollData }) {
  const price = data.price !== undefined ? Number(data.price) / 1e8 : undefined;
  const isStale =
    data.priceUpdatedAt !== undefined &&
    data.maxPriceAge !== undefined &&
    Number(data.priceUpdatedAt + data.maxPriceAge) < Date.now() / 1000;

  return (
    <section className="grid overflow-hidden rounded-[10px] border border-rule bg-white sm:grid-cols-[1.3fr_1fr_1fr]">
      <div className="border-b border-rule p-5 sm:border-r sm:border-b-0">
        <p className="label">Cours EUR/USD, lu sur Chainlink</p>
        <p className="text-3xl font-extrabold tracking-[-0.02em]">
          {price !== undefined ? `1 € = ${price.toLocaleString("fr-FR", { maximumFractionDigits: 4 })} $` : "…"}
        </p>
        <p className={`mt-1 text-xs ${isStale ? "font-semibold text-red-700" : "text-ink/55"}`}>
          {isStale ? "Cours trop ancien : la paie est bloquée" : `mis à jour le ${formatDate(data.priceUpdatedAt)}`}
        </p>
      </div>
      <div className="border-b border-rule p-5 sm:border-r sm:border-b-0">
        <p className="label">Prochaine paie</p>
        <p className="text-xl font-bold">{formatDate(data.nextPayDate)}</p>
        <p className="mt-1 text-xs text-ink/55">une paie tous les {formatDuration(data.payPeriod)}</p>
      </div>
      <div className="p-5">
        <p className="label">Paies effectuées</p>
        <p className="text-xl font-bold tabular-nums">{data.payrollCount?.toString() ?? "…"}</p>
        <p className="mt-1 text-xs text-ink/55">{data.employees.length} employé(s) enregistré(s)</p>
      </div>
    </section>
  );
}
