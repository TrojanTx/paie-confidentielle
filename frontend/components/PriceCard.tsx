import type { PayrollData } from "@/hooks/usePayroll";
import { formatDate, formatDuration } from "@/lib/format";

// Le cours EUR/USD lu sur Chainlink et le calendrier de la paie : des infos publiques
export function PriceCard({ data }: { data: PayrollData }) {
  const price = data.price !== undefined ? Number(data.price) / 1e8 : undefined;
  const isStale =
    data.priceUpdatedAt !== undefined &&
    data.maxPriceAge !== undefined &&
    Number(data.priceUpdatedAt + data.maxPriceAge) < Date.now() / 1000;

  return (
    <section className="grid gap-4 sm:grid-cols-3">
      <div className="card">
        <p className="label">Cours Chainlink EUR/USD</p>
        <p className="text-2xl font-bold tabular-nums">
          {price !== undefined ? `1 € = ${price.toLocaleString("fr-FR", { maximumFractionDigits: 4 })} $` : "…"}
        </p>
        <p className={`text-xs ${isStale ? "text-red-700" : "text-black/50"}`}>
          {isStale ? "Cours trop ancien : la paie est bloquée" : `mis à jour le ${formatDate(data.priceUpdatedAt)}`}
        </p>
      </div>
      <div className="card">
        <p className="label">Prochaine paie automatique</p>
        <p className="text-2xl font-bold">{formatDate(data.nextPayDate)}</p>
        <p className="text-xs text-black/50">une paie tous les {formatDuration(data.payPeriod)}</p>
      </div>
      <div className="card">
        <p className="label">Paies effectuées</p>
        <p className="text-2xl font-bold tabular-nums">{data.payrollCount?.toString() ?? "…"}</p>
        <p className="text-xs text-black/50">{data.employees.length} employé(s) enregistré(s)</p>
      </div>
    </section>
  );
}
