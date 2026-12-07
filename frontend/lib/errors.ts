// Traduit les erreurs du contrat et du wallet en messages compréhensibles
const MESSAGES: Record<string, string> = {
  OwnableUnauthorizedAccount: "Seul l'employeur peut faire cette action.",
  InvalidAddress: "Adresse invalide.",
  InvalidValue: "La valeur doit être supérieure à 0.",
  AlreadyEmployee: "Cette adresse est déjà un employé.",
  NotEmployee: "Cette adresse n'est pas un employé.",
  TooManyEmployees: "Maximum 10 employés.",
  NoEmployees: "Il n'y a aucun employé à payer.",
  InvalidPrice: "Le cours Chainlink est invalide.",
  StalePrice: "Le cours Chainlink est trop ancien (le marché des devises est fermé le week-end).",
  PayDateNotReached: "La date de la prochaine paie n'est pas encore passée.",
  MintTooBig: "1 000 000 USDC maximum par demande.",
  ERC20InsufficientBalance: "Solde USDC insuffisant.",
  ERC20InsufficientAllowance: "Autorisation USDC insuffisante.",
};

export function errorMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  if (/user rejected|user denied|rejected the request/i.test(text)) return "Transaction refusée dans le wallet.";
  for (const [name, message] of Object.entries(MESSAGES)) {
    if (text.includes(name)) return message;
  }
  return text.split("\n")[0].slice(0, 200);
}
