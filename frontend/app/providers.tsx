"use client";

import "@rainbow-me/rainbowkit/styles.css";
import { RainbowKitProvider, lightTheme } from "@rainbow-me/rainbowkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ZamaProvider } from "@zama-fhe/react-sdk";
import { cleartext, type RelayerConfig } from "@zama-fhe/sdk";
import { type FheChain, hardhat as hardhatFhe, sepolia as sepoliaFhe } from "@zama-fhe/sdk/chains";
import { createConfig as createZamaConfig } from "@zama-fhe/sdk/viem";
import { web } from "@zama-fhe/sdk/web";
import { useMemo } from "react";
import { createWalletClient, http, type PublicClient, type WalletClient } from "viem";
import { WagmiProvider, usePublicClient, useWalletClient } from "wagmi";
import { App } from "@/components/App";
import { isLocal, rpcUrl, targetChain, wagmiConfig } from "@/lib/wagmi";

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } });

// Réseau FHE : le relayer officiel de Zama sur Sepolia (pas besoin de clé sur le testnet),
// ou le mode "cleartext" (sans vrai chiffrement) avec le nœud Hardhat local
// NEXT_PUBLIC_LOCAL_FHE_CHAIN (optionnel, tests automatisés) : corrige les adresses du nœud local si besoin
const localOverrides = JSON.parse(process.env.NEXT_PUBLIC_LOCAL_FHE_CHAIN || "{}");
const fheChain: FheChain = isLocal
  ? { ...hardhatFhe, ...localOverrides }
  : { ...sepoliaFhe, ...(rpcUrl ? { network: rpcUrl } : {}) };
const relayers: Record<number, RelayerConfig> = { [fheChain.id]: isLocal ? cleartext() : web() };

// Le SDK Zama a besoin d'un client viem pour lire la blockchain et d'un wallet pour signer.
// On lui donne ceux de wagmi, et on recrée sa config quand l'utilisateur change de compte.
function ZamaBridge({ children }: { children: React.ReactNode }) {
  const publicClient = usePublicClient({ chainId: targetChain.id });
  const { data: walletClient } = useWalletClient({ chainId: targetChain.id });

  const config = useMemo(() => {
    // sans wallet connecté : un client sans compte (lecture seulement)
    const wallet = walletClient ?? createWalletClient({ chain: targetChain, transport: http(rpcUrl) });
    return createZamaConfig({
      chains: [fheChain],
      publicClient: publicClient as PublicClient,
      walletClient: wallet as WalletClient,
      relayers,
    });
  }, [publicClient, walletClient]);

  return (
    <ZamaProvider key={walletClient?.account.address ?? "invite"} config={config}>
      {children}
    </ZamaProvider>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider
          locale="fr-FR"
          theme={lightTheme({ accentColor: "#16233f", borderRadius: "medium", fontStack: "system" })}
        >
          <ZamaBridge>{children}</ZamaBridge>
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

export function ClientApp() {
  return (
    <Providers>
      <App />
    </Providers>
  );
}
