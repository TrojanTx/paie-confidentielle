import { CUSD_ABI, PAYROLL_ABI, USDC_ABI } from "./abi";

// Adresses des contrats, à remplir dans .env.local après le déploiement
export const USDC_ADDRESS = process.env.NEXT_PUBLIC_USDC_ADDRESS as `0x${string}`;
export const CUSD_ADDRESS = process.env.NEXT_PUBLIC_CUSD_ADDRESS as `0x${string}`;
export const PAYROLL_ADDRESS = process.env.NEXT_PUBLIC_PAYROLL_ADDRESS as `0x${string}`;

export const payrollContract = { address: PAYROLL_ADDRESS, abi: PAYROLL_ABI } as const;
export const cusdContract = { address: CUSD_ADDRESS, abi: CUSD_ABI } as const;
export const usdcContract = { address: USDC_ADDRESS, abi: USDC_ABI } as const;

// un montant chiffré jamais initialisé vaut 0x000...000
export const ZERO_HANDLE = "0x0000000000000000000000000000000000000000000000000000000000000000";

// les contrats dont l'utilisateur doit autoriser le déchiffrement (une seule signature pour les deux)
export const DECRYPT_CONTRACTS = [PAYROLL_ADDRESS, CUSD_ADDRESS].filter(Boolean);
