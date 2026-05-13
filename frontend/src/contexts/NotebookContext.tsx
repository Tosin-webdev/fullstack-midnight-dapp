import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  deployNotebook,
  joinNotebook,
  type NotebookAPI,
  type NotebookDerivedState,
} from "@notebook/api";
import { useWallet } from "./WalletContext.js";
import {
  fromHex,
  loadOrCreateSecretKey,
  sha256Bytes,
  toHex,
} from "../lib/crypto.js";
import { backendClient } from "../lib/backend-client.js";

type Status = "idle" | "busy" | "ready" | "error";

type NotebookContextValue = {
  api: NotebookAPI | null;
  derived: NotebookDerivedState | null;
  status: Status;
  error: string | null;
  deploy: () => Promise<void>;
  join: (address: string) => Promise<void>;
  postNote: (body: string) => Promise<void>;
  deleteNote: (noteId: string) => Promise<void>;
  disconnect: () => void;
};

const NotebookContext = createContext<NotebookContextValue | null>(null);

const LAST_ADDRESS_KEY = "notebook.lastContractAddress";

export const NotebookProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { providers, status: walletStatus } = useWallet();
  const [api, setApi] = useState<NotebookAPI | null>(null);
  const [derived, setDerived] = useState<NotebookDerivedState | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const subscriptionRef = useRef<{ unsubscribe: () => void } | null>(null);

  // Teardown the state subscription when the API is replaced or on unmount.
  useEffect(() => {
    subscriptionRef.current?.unsubscribe();
    subscriptionRef.current = null;
    if (!api) {
      setDerived(null);
      return;
    }
    const sub = api.state$.subscribe({
      next: (s) => setDerived(s),
      error: (e) => setError(e instanceof Error ? e.message : String(e)),
    });
    subscriptionRef.current = sub;
    return () => sub.unsubscribe();
  }, [api]);

  const deploy = useCallback(async () => {
    if (!providers) {
      setError("Connect a wallet first");
      return;
    }
    setStatus("busy");
    setError(null);
    try {
      const secretKey = loadOrCreateSecretKey();
      const { api: fresh } = await deployNotebook(providers, secretKey);
      localStorage.setItem(LAST_ADDRESS_KEY, fresh.deployedContractAddress);
      setApi(fresh);
      setStatus("ready");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [providers]);

  const join = useCallback(
    async (address: string) => {
      if (!providers) {
        setError("Connect a wallet first");
        return;
      }
      setStatus("busy");
      setError(null);
      try {
        const secretKey = loadOrCreateSecretKey();
        const fresh = await joinNotebook(providers, address, secretKey);
        localStorage.setItem(LAST_ADDRESS_KEY, address);
        setApi(fresh);
        setStatus("ready");
      } catch (err) {
        setStatus("error");
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [providers],
  );

  // When the wallet becomes ready, try to auto-rejoin the most recently used
  // notebook. This is optional convenience, not a requirement.
  useEffect(() => {
    if (walletStatus !== "connected" || !providers || api) return;
    const saved = localStorage.getItem(LAST_ADDRESS_KEY);
    if (!saved) return;
    void join(saved).catch(() => {
      // Silent: the saved address may belong to a different network or have been
      // removed. The user can still deploy a fresh notebook from the UI.
    });
  }, [walletStatus, providers, api, join]);

  const postNote = useCallback(
    async (body: string) => {
      if (!api) throw new Error("No notebook ready");
      setStatus("busy");
      setError(null);
      try {
        const commitment = await sha256Bytes(body);
        const commitmentHex = toHex(commitment);
        // Store the body off-chain first. If the on-chain call later fails the
        // body is already safe in the backend (no orphaned on-chain note without
        // a retrievable body). The reverse order risks losing the body if the
        // circuit call times out or is rejected after the tx lands.
        await backendClient.putNote(api.deployedContractAddress, commitmentHex, body);
        const noteId = await api.postNote(commitment);
        const noteIdHex = toHex(noteId);
        // Patch local state so the note appears without waiting for the next
        // WebSocket emission. Guard against double-counting: if the indexer
        // pushed the update before this line ran, the note is already present.
        setDerived((prev) => {
          if (!prev || prev.notes.has(noteIdHex)) return prev;
          const notes = new Map(prev.notes);
          notes.set(noteIdHex, commitmentHex);
          return { ...prev, notes, noteCount: prev.noteCount + 1n };
        });
        setStatus("ready");
      } catch (err) {
        setStatus("error");
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [api],
  );

  const deleteNote = useCallback(
    async (noteIdHex: string) => {
      if (!api || !derived) throw new Error("No notebook ready");
      setStatus("busy");
      setError(null);
      try {
        const commitmentHex = derived.notes.get(noteIdHex);
        await api.deleteNote(fromHex(noteIdHex));
        // Patch local state so the note disappears without waiting for the next
        // WebSocket emission. Guard: if the indexer already removed it, skip.
        setDerived((prev) => {
          if (!prev || !prev.notes.has(noteIdHex)) return prev;
          const notes = new Map(prev.notes);
          notes.delete(noteIdHex);
          return { ...prev, notes, noteCount: prev.noteCount - 1n };
        });
        if (commitmentHex) {
          await backendClient.deleteNote(api.deployedContractAddress, commitmentHex);
        }
        setStatus("ready");
      } catch (err) {
        setStatus("error");
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [api, derived],
  );

  const disconnect = useCallback(() => {
    localStorage.removeItem(LAST_ADDRESS_KEY);
    setApi(null);
    setDerived(null);
    setStatus("idle");
    setError(null);
  }, []);

  const value = useMemo<NotebookContextValue>(
    () => ({
      api,
      derived,
      status,
      error,
      deploy,
      join,
      postNote,
      deleteNote,
      disconnect,
    }),
    [api, derived, status, error, deploy, join, postNote, deleteNote, disconnect],
  );

  return (
    <NotebookContext.Provider value={value}>{children}</NotebookContext.Provider>
  );
};

export const useNotebook = (): NotebookContextValue => {
  const ctx = useContext(NotebookContext);
  if (!ctx) throw new Error("useNotebook must be used inside <NotebookProvider>");
  return ctx;
};
