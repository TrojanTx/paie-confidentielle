import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Paie confidentielle",
  description: "Salaires chiffrés on-chain avec Zama FHE et Chainlink",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
