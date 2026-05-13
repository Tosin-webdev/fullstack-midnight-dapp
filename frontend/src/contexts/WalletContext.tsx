import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import semver from "semver";
import {
  listInjectedWallets,
  connectWallet,
  createBrowserProviders,
  type ConnectedWallet,
  type InjectedWallet,
  type NotebookProviders,
} from "@notebook/api";

// Only wallets that implement the v4 connector API are supported.
const COMPATIBLE_VERSION = "4.x";

// Read from VITE_NETWORK_ID env var. 1AM supports "preprod", "preview", "mainnet".
// Lace supports "testnet". Set VITE_NETWORK_ID in frontend/.env to match your wallet.
const NETWORK_ID: string = (import.meta.env.VITE_NETWORK_ID as string | undefined) ?? "preprod";

type WalletState = {
  available: InjectedWallet[];
  connected: ConnectedWallet | null;
  providers: NotebookProviders | null;
  coinPublicKey: string | null;
  status: "idle" | "connecting" | "connected" | "error";
  error: string | null;
};

type WalletContextValue = WalletState & {
  refresh: () => void;
  connect: (wallet: InjectedWallet) => Promise<void>;
};

const WalletContext = createContext<WalletContextValue | null>(null);

export const WalletProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, setState] = useState<WalletState>({
    available: [],
    connected: null,
    providers: null,
    coinPublicKey: null,
    status: "idle",
    error: null,
  });

  // Filter injected wallets to only show v4-compatible ones.
  const getCompatible = (): InjectedWallet[] =>
    listInjectedWallets().filter(
      (w) => w.apiVersion && semver.satisfies(w.apiVersion, COMPATIBLE_VERSION),
    );

  const refresh = useCallback(() => {
    setState((prev) => ({ ...prev, available: getCompatible() }));
  }, []);

  // Wallet extensions inject window.midnight asynchronously. Poll until a
  // compatible wallet appears or until 20 attempts have elapsed.
  useEffect(() => {
    let attempts = 0;
    const timer = setInterval(() => {
      const wallets = getCompatible();
      setState((prev) => ({ ...prev, available: wallets }));
      attempts += 1;
      if (wallets.length > 0 || attempts > 20) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, []);

  const connect = useCallback(async (wallet: InjectedWallet) => {
    setState((prev) => ({ ...prev, status: "connecting", error: null }));
    try {
      const connected = await connectWallet(wallet, NETWORK_ID);
      const providers = await createBrowserProviders(connected);
      const shieldedAddresses = await connected.connectedApi.getShieldedAddresses();
      setState({
        available: getCompatible(),
        connected,
        providers,
        coinPublicKey: shieldedAddresses.shieldedCoinPublicKey,
        status: "connected",
        error: null,
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      const isShutdown =
        raw.includes("shutdown") ||
        raw.includes("Could not establish connection") ||
        raw.includes("Receiving end does not exist");
      setState((prev) => ({
        ...prev,
        status: "error",
        error: isShutdown
          ? "Wallet extension became unresponsive. Open the wallet popup to wake it, then click Connect again."
          : raw,
      }));
    }
  }, []);

  const value = useMemo<WalletContextValue>(
    () => ({ ...state, refresh, connect }),
    [state, refresh, connect],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
};

export const useWallet = (): WalletContextValue => {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used inside <WalletProvider>");
  return ctx;
};
