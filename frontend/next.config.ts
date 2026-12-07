import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  webpack: (config) => {
    // modules optionnels de WalletConnect / MetaMask SDK dont on n'a pas besoin dans le navigateur
    config.externals.push("pino-pretty", "lokijs", "encoding");
    config.resolve.alias = { ...config.resolve.alias, "@react-native-async-storage/async-storage": false };
    return config;
  },
};

export default nextConfig;
