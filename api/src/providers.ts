// dapp-connector-api v4 types. The package ships a proper ESM build so we can
// import from it directly without inlining the declarations.
import type { ConnectedAPI, InitialAPI } from "@midnight-ntwrk/dapp-connector-api";
import {
  Binding,
  type FinalizedTransaction,
  Proof,
  SignatureEnabled,
  Transaction,
  type TransactionId,
} from "@midnight-ntwrk/ledger-v8";
import { FetchZkConfigProvider } from "@midnight-ntwrk/midnight-js-fetch-zk-config-provider";
import { httpClientProofProvider } from "@midnight-ntwrk/midnight-js-http-client-proof-provider";
import { createProofProvider } from "@midnight-ntwrk/midnight-js-types";
import { indexerPublicDataProvider } from "@midnight-ntwrk/midnight-js-indexer-public-data-provider";
import { fromHex, toHex } from "@midnight-ntwrk/compact-runtime";
import { setNetworkId } from "@midnight-ntwrk/midnight-js-network-id";
import { inMemoryPrivateStateProvider } from "./in-memory-private-state-provider.js";
import type { UnboundTransaction } from "@midnight-ntwrk/midnight-js-types";

import {
  NotebookPrivateStateId,
  type NotebookCircuitKeys,
  type NotebookProviders,
} from "./common-types.js";

export type { ConnectedAPI, InitialAPI };

export type InjectedWallet = {
  uuid: string;
  name: string;
  icon: string;
  apiVersion: string;
  api: InitialAPI;
};

export type ConnectedWallet = {
  readonly connectedApi: ConnectedAPI;
};

// Discover all compliant Midnight wallets from window.midnight (multi-wallet
// discovery pattern, UUID keyed, compatible with 1AM, Lace, and any v4 wallet).
export const listInjectedWallets = (): InjectedWallet[] => {
  if (typeof window === "undefined") return [];
  const root = (window as unknown as { midnight?: Record<string, unknown> }).midnight;
  if (!root || typeof root !== "object") return [];

  const wallets: InjectedWallet[] = [];
  for (const [uuid, entry] of Object.entries(root)) {
    const w = entry as Partial<InitialAPI> & { uuid?: string };
    if (!w || typeof w !== "object" || !w.name) continue;
    wallets.push({
      uuid,
      name: w.name,
      icon: w.icon ?? "",
      apiVersion: w.apiVersion ?? "",
      api: w as InitialAPI,
    });
  }
  return wallets;
};

// Connect to the chosen wallet using the v4 connect(networkId) API.
export const connectWallet = async (
  wallet: InjectedWallet,
  networkId = "testnet",
): Promise<ConnectedWallet> => {
  const connectedApi = await wallet.api.connect(networkId);
  return { connectedApi };
};

// Build the full MidnightProviders set for a browser dApp using the v4 API.
export const createBrowserProviders = async (
  connected: ConnectedWallet,
): Promise<NotebookProviders> => {
  const { connectedApi } = connected;

  const config = await connectedApi.getConfiguration();
  // Register the network ID globally so midnight-js SDK internals can read it.
  setNetworkId(config.networkId);
  const shieldedAddresses = await connectedApi.getShieldedAddresses();

  const keyMaterialProvider = new FetchZkConfigProvider<NotebookCircuitKeys>(
    window.location.origin,
    fetch.bind(window),
  );

  return {
    privateStateProvider: inMemoryPrivateStateProvider(),
    publicDataProvider: indexerPublicDataProvider(
      config.indexerUri,
      config.indexerWsUri,
    ),
    zkConfigProvider: keyMaterialProvider,
    // Prefer the wallet's built-in proving provider (e.g. 1AM Proof Station).
    // Fall back to an HTTP proof server if the wallet config includes one.
    // Throw if neither is available so the error is explicit rather than silent.
    proofProvider: await (async () => {
      if (typeof connectedApi.getProvingProvider === "function") {
        // getProvingProvider returns a ProvingProvider (circuit-level check/prove).
        // The SDK's proofProvider slot expects a ProofProvider (proveTx). Wrap it.
        const provingProvider = await connectedApi.getProvingProvider(keyMaterialProvider);
        return createProofProvider(provingProvider as Parameters<typeof createProofProvider>[0]);
      }
      if (config.proverServerUri) {
        return httpClientProofProvider(config.proverServerUri, keyMaterialProvider);
      }
      throw new Error(
        "No proof provider available: the wallet does not expose a proving service " +
          "and no proverServerUri was found in the wallet configuration. " +
          "Run a local Midnight proof server on http://localhost:6300 and ensure " +
          "your wallet's configuration includes its address.",
      );
    })(),
    walletProvider: {
      getCoinPublicKey(): string {
        return shieldedAddresses.shieldedCoinPublicKey;
      },
      getEncryptionPublicKey(): string {
        return shieldedAddresses.shieldedEncryptionPublicKey;
      },
      balanceTx: async (
        tx: UnboundTransaction,
        _ttl?: Date,
      ): Promise<FinalizedTransaction> => {
        const serializedTx = toHex(tx.serialize());
        const received = await connectedApi.balanceUnsealedTransaction(serializedTx);
        return Transaction.deserialize<SignatureEnabled, Proof, Binding>(
          "signature",
          "proof",
          "binding",
          fromHex(received.tx),
        );
      },
    },
    midnightProvider: {
      submitTx: async (tx: FinalizedTransaction): Promise<TransactionId> => {
        await connectedApi.submitTransaction(toHex(tx.serialize()));
        const ids = tx.identifiers();
        return ids[0];
      },
    },
  } satisfies NotebookProviders;
};
