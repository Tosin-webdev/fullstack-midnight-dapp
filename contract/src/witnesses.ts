import type { WitnessContext } from "@midnight-ntwrk/compact-runtime";
import type { Ledger } from "./managed/notebook/contract/index.js";

export type NotebookPrivateState = {
  readonly secretKey: Uint8Array;
};

export const createNotebookPrivateState = (secretKey: Uint8Array): NotebookPrivateState => {
  if (secretKey.length !== 32) {
    throw new Error(`secretKey must be 32 bytes, got ${secretKey.length}`);
  }
  return { secretKey };
};

export const generateRandomSecretKey = (): Uint8Array => {
  const buf = new Uint8Array(32);
  crypto.getRandomValues(buf);
  return buf;
};

export const witnesses = {
  local_secret_key: (
    { privateState }: WitnessContext<Ledger, NotebookPrivateState>,
  ): [NotebookPrivateState, Uint8Array] => [privateState, privateState.secretKey],

  fresh_nonce: (
    { privateState }: WitnessContext<Ledger, NotebookPrivateState>,
  ): [NotebookPrivateState, Uint8Array] => {
    const nonce = new Uint8Array(32);
    crypto.getRandomValues(nonce);
    return [privateState, nonce];
  },
};
