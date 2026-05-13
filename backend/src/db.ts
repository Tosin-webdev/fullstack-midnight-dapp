import Database, { type Database as DatabaseInstance } from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

// Single SQLite file shared by all routes. Keyed by (contractAddress, commitment)
// so one backend instance can serve multiple deployed notebooks without collisions.
const DB_PATH = process.env.NOTEBOOK_DB_PATH ?? "./data/notebook.sqlite";

mkdirSync(dirname(DB_PATH), { recursive: true });

export const db: DatabaseInstance = new Database(DB_PATH);
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS notes (
    contract_address TEXT NOT NULL,
    commitment TEXT NOT NULL,
    ciphertext TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (contract_address, commitment)
  );
`);

export type NoteRow = {
  contract_address: string;
  commitment: string;
  ciphertext: string;
  created_at: number;
};
