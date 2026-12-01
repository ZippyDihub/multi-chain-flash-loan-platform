"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { isSupportedChainId, type SupportedChainId } from "@/config/chains";

const STORAGE_KEY = "ff:network";

interface NetworkCtx {
  chainId: SupportedChainId;
  setChainId: (id: SupportedChainId) => void;
}

const Ctx = createContext<NetworkCtx | null>(null);

/**
 * App-level selected network (one of the four supported chains). Persisted
 * per browser as a convenience; the server re-validates every chain id.
 */
export function NetworkProvider({ initialChainId, children }: { initialChainId: SupportedChainId; children: React.ReactNode }) {
  const [chainId, setState] = useState<SupportedChainId>(initialChainId);

  useEffect(() => {
    try {
      const stored = Number(window.localStorage.getItem(STORAGE_KEY));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from browser storage
      if (isSupportedChainId(stored)) setState(stored);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const setChainId = useCallback((id: SupportedChainId) => {
    if (!isSupportedChainId(id)) return;
    setState(id);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(id));
    } catch {
      /* storage unavailable */
    }
  }, []);

  const value = useMemo(() => ({ chainId, setChainId }), [chainId, setChainId]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useNetwork(): NetworkCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useNetwork must be used inside NetworkProvider");
  return v;
}
