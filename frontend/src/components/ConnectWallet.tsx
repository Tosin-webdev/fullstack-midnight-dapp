import React from "react";
import { useWallet } from "../contexts/WalletContext.js";

// Only allow safe image sources from wallet metadata to prevent javascript: URIs.
const isSafeIconUrl = (url: string): boolean =>
  url.startsWith("https://") || url.startsWith("data:image/");

export const ConnectWallet: React.FC = () => {
  const { available, connected, coinPublicKey, status, error, connect, refresh } =
    useWallet();

  if (connected) {
    return (
      <div className="card">
        <h3>Wallet connected</h3>
        <p className="muted">Coin public key:</p>
        <p className="mono">{coinPublicKey}</p>
      </div>
    );
  }

  return (
    <div className="card">
      <h3>Connect a Midnight wallet</h3>
      {available.length === 0 ? (
        <>
          <p className="muted">
            No injected wallet detected. Install the 1AM wallet (or any compliant
            Midnight connector such as Lace) and reload this page.
          </p>
          <button className="secondary" onClick={refresh}>
            Scan again
          </button>
        </>
      ) : (
        <div>
          {available.map((w) => (
            <div key={w.uuid} className="wallet-row">
              {w.icon && isSafeIconUrl(w.icon) ? <img src={w.icon} alt="" /> : null}
              <div style={{ flex: 1 }}>
                <div>
                  <strong>{w.name}</strong>
                  <span className="muted"> v{w.apiVersion}</span>
                </div>
              </div>
              <button
                onClick={() => connect(w)}
                disabled={status === "connecting"}
              >
                {status === "connecting" ? "Connecting..." : "Connect"}
              </button>
            </div>
          ))}
        </div>
      )}
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
};
