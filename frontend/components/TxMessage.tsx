import type { TxStatus } from "@/hooks/useTx";
import { explorerUrl } from "@/lib/wagmi";

export function TxMessage({ status }: { status: TxStatus }) {
  if (status.state === "idle") return null;

  const colors = {
    pending: "bg-amber-50 text-amber-900 border-amber-200",
    success: "bg-accent-soft text-accent border-accent/30",
    error: "bg-red-50 text-red-800 border-red-200",
  }[status.state];

  const link = status.hash ? explorerUrl(`tx/${status.hash}`) : undefined;

  return (
    <p className={`mt-3 rounded-lg border px-3 py-2 text-sm ${colors}`} role="status">
      {status.message}
      {link && (
        <a className="ml-2 underline" href={link} target="_blank" rel="noreferrer">
          voir la transaction
        </a>
      )}
    </p>
  );
}
