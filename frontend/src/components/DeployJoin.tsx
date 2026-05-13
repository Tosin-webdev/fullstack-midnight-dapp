import React, { useState } from "react";
import { useNotebook } from "../contexts/NotebookContext.js";
import { useWallet } from "../contexts/WalletContext.js";

export const DeployJoin: React.FC = () => {
  const { connected } = useWallet();
  const { api, status, error, deploy, join, disconnect } = useNotebook();
  const [address, setAddress] = useState("");

  if (!connected) return null;

  if (api) {
    return (
      <div className="card">
        <h3>Notebook ready</h3>
        <p className="muted">Contract address:</p>
        <p className="mono">{api.deployedContractAddress}</p>
        <button className="secondary" onClick={disconnect}>
          Switch notebook
        </button>
      </div>
    );
  }

  return (
    <div className="card">
      <h3>Deploy or join a notebook</h3>
      <p className="muted">
        Deploy a brand new notebook owned by this browser, or paste an existing
        contract address to rejoin one you deployed earlier.
      </p>

      <div style={{ margin: "1rem 0" }}>
        <button onClick={deploy} disabled={status === "busy"}>
          {status === "busy" ? "Deploying..." : "Deploy new notebook"}
        </button>
      </div>

      <div>
        <label htmlFor="addr" className="muted">
          Existing contract address
        </label>
        <input
          id="addr"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="0x..."
        />
        <div style={{ marginTop: "0.5rem" }}>
          <button
            className="secondary"
            disabled={status === "busy" || address.length === 0}
            onClick={() => join(address.trim())}
          >
            Join
          </button>
        </div>
      </div>

      {error ? <p className="error">{error}</p> : null}
    </div>
  );
};
