import type { ContractAddress } from "@midnight-ntwrk/compact-runtime";
import type { MidnightProviders } from "@midnight-ntwrk/midnight-js-types";
import type { FoundContract } from "@midnight-ntwrk/midnight-js-contracts";
import type { Contract, Witnesses, Ledger } from "@notebook/contract";
import type { NotebookPrivateState } from "@notebook/contract";
import type { Observable } from "rxjs";

export const NotebookPrivateStateId = "notebookPrivateState";
export type NotebookPrivateStateIdType = typeof NotebookPrivateStateId;

export type NotebookContractType = Contract<NotebookPrivateState, Witnesses<NotebookPrivateState>>;

// Circuit keys are the string keys of the provableCircuits map on the contract.
export type NotebookCircuitKeys = Exclude<
  keyof NotebookContractType["impureCircuits"],
  number | symbol
>;

export type NotebookProviders = MidnightProviders<
  NotebookCircuitKeys,
  NotebookPrivateStateIdType,
  NotebookPrivateState
>;

export type DeployedOrFoundNotebook = FoundContract<NotebookContractType>;

export type NotebookDerivedState = {
  readonly ownerCommitment: Uint8Array;
  readonly notes: ReadonlyMap<string, string>;
  readonly noteCount: bigint;
};

export type NotebookAPI = {
  readonly deployedContractAddress: ContractAddress;
  readonly state$: Observable<NotebookDerivedState>;
  postNote: (contentHash: Uint8Array) => Promise<Uint8Array>;
  deleteNote: (noteId: Uint8Array) => Promise<void>;
};

export type { Ledger, NotebookPrivateState };
