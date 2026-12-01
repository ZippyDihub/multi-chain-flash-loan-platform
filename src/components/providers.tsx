"use client";

import { RainbowKitProvider, darkTheme } from "@rainbow-me/rainbowkit";
import "@rainbow-me/rainbowkit/styles.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { useState } from "react";
import { Toaster } from "sonner";
import { WagmiProvider } from "wagmi";
import { TooltipProvider } from "@/components/ui/tooltip";
import { wagmiConfig } from "@/lib/web3/wagmi-config";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 15_000, refetchOnWindowFocus: false, retry: 1 },
        },
      }),
  );
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider
          modalSize="compact"
          theme={darkTheme({ accentColor: "var(--ff-primary)", accentColorForeground: "#0b0a10", borderRadius: "large", fontStack: "system", overlayBlur: "small" })}
          appInfo={{ appName: "FlashForge", disclaimer: () => null }}
        >
          <MotionConfig reducedMotion="user">
            <TooltipProvider delayDuration={250}>{children}</TooltipProvider>
          </MotionConfig>
          <Toaster position="top-right" theme="dark" richColors closeButton toastOptions={{ style: { fontFamily: "var(--font-sans)", background: "var(--ff-surface)", border: "1px solid var(--ff-border-strong)" } }} />
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
