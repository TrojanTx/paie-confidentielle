"use client";

import dynamic from "next/dynamic";

// Le SDK Zama a besoin du navigateur (WebAssembly, wallet) : on ne rend pas la page côté serveur
// (providers.tsx contient wagmi, RainbowKit et le SDK Zama)
const App = dynamic(() => import("./providers").then((m) => m.ClientApp), {
  ssr: false,
  loading: () => <p className="p-8 text-sm text-black/50">Chargement…</p>,
});

export default function Home() {
  return <App />;
}
