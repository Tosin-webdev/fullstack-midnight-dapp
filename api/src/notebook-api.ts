import type { ContractAddress } from "@midnight-ntwrk/compact-runtime";
import {
  deployContract,
  findDeployedContract,
} from "@midnight-ntwrk/midnight-js-contracts";
import {
  CompiledNotebookContract,
  notebookLedger,
  createNotebookPrivateState,
  generateRandomSecretKey,
} from "@notebook/contract";
import type { NotebookPrivateState } from "@notebook/contract";
import { type Observable, map } from "rxjs";

import {
  NotebookPrivateStateId,
  type DeployedOrFoundNotebook,
  type NotebookAPI,
  type NotebookDerivedState,
  type NotebookProviders,
} from "./common-types.js";

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

const fromHex = (hex: string): Uint8Array => {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  if (clean.length !== 64) {
    throw new Error(`Expected 32 byte hex string, got ${clean.length / 2} bytes`);
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
};

const buildDerivedState = (ledgerState: {
  owner_commitment: Uint8Array;
  notes: { [Symbol.iterator](): IterableIterator<[Uint8Array, Uint8Array]> };
  note_count: bigint;
}): NotebookDerivedState => {
  const notes = new Map<string, string>();
  for (const [id, commitment] of ledgerState.notes) {
    notes.set(toHex(id), toHex(commitment));
  }
  return {
    ownerCommitment: ledgerState.owner_commitment,
    notes,
    noteCount: ledgerState.note_count,
  };
};

export const deployNotebook = async (
  providers: NotebookProviders,
  secretKey: Uint8Array = generateRandomSecretKey(),
): Promise<{ api: NotebookAPI; secretKey: Uint8Array }> => {
  const deployed: DeployedOrFoundNotebook = await deployContract(providers, {
    compiledContract: CompiledNotebookContract,
    privateStateId: NotebookPrivateStateId,
    initialPrivateState: createNotebookPrivateState(secretKey),
  });
  const api = buildAPI(deployed, providers);
  return { api, secretKey };
};

export const joinNotebook = async (
  providers: NotebookProviders,
  contractAddress: ContractAddress,
  secretKey: Uint8Array,
): Promise<NotebookAPI> => {
  const found: DeployedOrFoundNotebook = await findDeployedContract(providers, {
    contractAddress,
    compiledContract: CompiledNotebookContract,
    privateStateId: NotebookPrivateStateId,
    initialPrivateState: createNotebookPrivateState(secretKey),
  });
  return buildAPI(found, providers);
};

const buildAPI = (
  deployed: DeployedOrFoundNotebook,
  providers: NotebookProviders,
): NotebookAPI => {
  const deployedContractAddress = deployed.deployTxData.public.contractAddress;

  const state$: Observable<NotebookDerivedState> = providers.publicDataProvider
    .contractStateObservable(deployedContractAddress, { type: "latest" })
    .pipe(
      map((contractState) => {
        const ledgerState = notebookLedger(contractState.data) as any;
        return buildDerivedState(ledgerState);
      }),
    );

  const postNote = async (contentHash: Uint8Array): Promise<Uint8Array> => {
    const txData = await (deployed as any).callTx.post_note(contentHash);
    return txData.private.result as Uint8Array;
  };

  const deleteNote = async (noteId: Uint8Array): Promise<void> => {
    await (deployed as any).callTx.delete_note(noteId);
  };

  return {
    deployedContractAddress,
    state$,
    postNote,
    deleteNote,
  };
};

export { toHex, fromHex };
