import { connectorsForWallets } from "@rainbow-me/rainbowkit";
import { injectedWallet, metaMaskWallet, rainbowWallet, walletConnectWallet } from "@rainbow-me/rainbowkit/wallets";
import { http, createConfig } from "wagmi";
import { hardhat, sepolia } from "wagmi/chains";

// sepolia par défaut, hardhat pour tester avec un nœud local (npx hardhat node)
export const isLocal = process.env.NEXT_PUBLIC_CHAIN === "hardhat";
export const targetChain = isLocal ? hardhat : sepolia;

// RPC : le nœud local, ou l'URL Infura si elle est donnée (sinon le RPC public par défaut)
export const rpcUrl = isLocal ? "http://127.0.0.1:8545" : process.env.NEXT_PUBLIC_RPC_URL || undefined;

const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "00000000000000000000000000000000";

const connectors = connectorsForWallets(
  [{ groupName: "Wallets", wallets: [metaMaskWallet, injectedWallet, rainbowWallet, walletConnectWallet] }],
  { appName: "Paie confidentielle", projectId },
);

export const wagmiConfig = isLocal
  ? createConfig({ chains: [hardhat], connectors, transports: { [hardhat.id]: http(rpcUrl) } })
  : createConfig({ chains: [sepolia], connectors, transports: { [sepolia.id]: http(rpcUrl) } });

export const explorerUrl = (path: string) => (isLocal ? undefined : `https://sepolia.etherscan.io/${path}`);
