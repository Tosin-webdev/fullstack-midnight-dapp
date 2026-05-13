# Private Notebook: Full-Stack Midnight dApp

A complete, privacy-preserving dApp built on Midnight. Users post timestamped notes whose contents live in an off-chain Express + SQLite backend, while the on-chain Compact contract keeps only commitment hashes and owner proofs. The browser frontend connects through the Midnight dApp Connector API, so any compliant wallet (for example, 1AM) can deploy and interact with the contract.

Read the full walkthrough in [dev.to](https://dev.to/tosinwebdev/build-a-privacy-preserving-notebook-dapp-on-midnight-10dd).

## Workspaces

- `contract/` Compact source, witnesses, and compiled ZK artifacts.
- `api/` TypeScript wrapper exposing `deployNotebook`, `joinNotebook`, `postNote`, and `deleteNote`.
- `backend/` Express + better-sqlite3 server for off-chain note bodies.
- `frontend/` React + Vite app with 1AM wallet connector integration.

## Quick start

```bash
npm install
npm run compile:contract
npm run build -w contract
npm run build -w api
npm run dev:backend   # terminal 1
npm run dev:frontend  # terminal 2
```
