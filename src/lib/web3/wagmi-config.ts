"use client";

import { connectorsForWallets, getDefaultConfig } from "@rainbow-me/rainbowkit";
import { coinbaseWallet, injectedWallet, metaMaskWallet, rabbyWallet, walletConnectWallet } from "@rainbow-me/rainbowkit/wallets";
import { createConfig, fallback, http, unstable_connector } from "wagmi";
import { injected } from "wagmi/connectors";
import { arbitrum, bsc, mainnet, polygon } from "wagmi/chains";
import { publicEnv } from "@/lib/env";

/**
 * Client wallet configuration — restricted to exactly the four supported chains.
 *
 * Browser reads go through the connected wallet's provider first, then the
 * chain's default public endpoint. Authoritative data (quotes, liquidity,
 * receipts) is always fetched server-side through the operator's RPC.
 */
const chains = [mainnet, polygon, bsc, arbitrum] as const;
const transports = {
  [mainnet.id]: fallback([unstable_connector(injected), http()]),
  [polygon.id]: fallback([unstable_connector(injected), http()]),
  [bsc.id]: fallback([unstable_connector(injected), http()]),
  [arbitrum.id]: fallback([unstable_connector(injected), http()]),
};

const appName = "FlashForge";
const projectId = publicEnv.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;

export const wagmiConfig = projectId
  ? getDefaultConfig({
      appName,
      projectId,
      chains,
      transports,
      ssr: true,
      wallets: [{ groupName: "Recommended", wallets: [metaMaskWallet, rabbyWallet, coinbaseWallet, walletConnectWallet, injectedWallet] }],
    })
  : createConfig({
      chains,
      transports,
      ssr: true,
      // Without a WalletConnect project id only browser-extension wallets are offered.
      // The id is never used by the injected connector, so no placeholder value is needed.
      connectors: connectorsForWallets([{ groupName: "Browser wallets", wallets: [injectedWallet] }], { appName, projectId: "" }),
    });
