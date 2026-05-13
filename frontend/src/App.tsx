import React from "react";
import { ConnectWallet } from "./components/ConnectWallet.js";
import { DeployJoin } from "./components/DeployJoin.js";
import { NoteList } from "./components/NoteList.js";

export const App: React.FC = () => {
  return (
    <main>
      <h1>Private Notebook on Midnight</h1>
      <p className="muted">
        Post notes whose bodies live off-chain while only commitment hashes and
        the owner's derived public key live on the ledger.
      </p>
      <ConnectWallet />
      <DeployJoin />
      <NoteList />
    </main>
  );
};
