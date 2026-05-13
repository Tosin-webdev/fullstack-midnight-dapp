import { createHash } from "node:crypto";
import { Router, type Request, type Response, type RequestHandler } from "express";
import { db, type NoteRow } from "../db.js";

export const notesRouter: Router = Router();

// Basic hex validation. Commitments and ids are 32 byte values encoded as 64
// lowercase hex characters. Contract addresses are opaque strings so we only
// cap their length.
const HEX32 = /^[0-9a-f]{64}$/;
const MAX_ADDR_LEN = 128;
const MAX_CIPHERTEXT_BYTES = 128 * 1024; // 128 KB per note body is plenty.

const isHex32 = (s: unknown): s is string => typeof s === "string" && HEX32.test(s);
const isAddress = (s: unknown): s is string =>
  typeof s === "string" && s.length > 0 && s.length <= MAX_ADDR_LEN;

// Compute SHA-256 of the raw ciphertext bytes and return lowercase hex. This
// lets clients supply any deterministic commitment scheme they want; we just
// echo what we stored so the UI can confirm the round trip.
const sha256Hex = (input: string): string =>
  createHash("sha256").update(input, "utf8").digest("hex");

// POST /api/notes
// body: { contractAddress, commitment, ciphertext }
const postNote: RequestHandler = (req: Request, res: Response) => {
  const { contractAddress, commitment, ciphertext } = req.body ?? {};

  if (!isAddress(contractAddress)) {
    res.status(400).json({ error: "contractAddress must be a non-empty string" });
    return;
  }
  if (!isHex32(commitment)) {
    res.status(400).json({ error: "commitment must be 64 lowercase hex chars" });
    return;
  }
  if (typeof ciphertext !== "string" || ciphertext.length === 0) {
    res.status(400).json({ error: "ciphertext must be a non-empty string" });
    return;
  }
  if (Buffer.byteLength(ciphertext, "utf8") > MAX_CIPHERTEXT_BYTES) {
    res.status(413).json({ error: "ciphertext too large" });
    return;
  }

  const serverDigest = sha256Hex(ciphertext);

  if (serverDigest !== commitment) {
    res.status(400).json({
      error: "commitment does not match SHA-256 of ciphertext",
    });
    return;
  }

  // Content-addressed storage: if the same (contractAddress, commitment) key
  // already exists the ciphertext is identical by construction (same hash), so
  // we skip the write rather than replacing the existing row.
  const info = db.prepare(
    `INSERT OR IGNORE INTO notes (contract_address, commitment, ciphertext, created_at)
     VALUES (?, ?, ?, ?)`,
  ).run(contractAddress, commitment, ciphertext, Date.now());

  res.status(info.changes === 0 ? 200 : 201).json({
    contractAddress,
    commitment,
    serverDigest,
    digestMatches: true,
  });
};

// GET /api/notes/:contractAddress/:commitment
const getNote: RequestHandler = (req: Request, res: Response) => {
  const { contractAddress, commitment } = req.params;
  if (!isAddress(contractAddress) || !isHex32(commitment)) {
    res.status(400).json({ error: "invalid params" });
    return;
  }

  const row = db
    .prepare(
      `SELECT contract_address, commitment, ciphertext, created_at
       FROM notes WHERE contract_address = ? AND commitment = ?`,
    )
    .get(contractAddress, commitment) as NoteRow | undefined;

  if (!row) {
    res.status(404).json({ error: "not found" });
    return;
  }

  res.json({
    contractAddress: row.contract_address,
    commitment: row.commitment,
    ciphertext: row.ciphertext,
    createdAt: row.created_at,
  });
};

// DELETE /api/notes/:contractAddress/:commitment
const deleteNote: RequestHandler = (req: Request, res: Response) => {
  const { contractAddress, commitment } = req.params;
  if (!isAddress(contractAddress) || !isHex32(commitment)) {
    res.status(400).json({ error: "invalid params" });
    return;
  }

  const info = db
    .prepare(
      `DELETE FROM notes WHERE contract_address = ? AND commitment = ?`,
    )
    .run(contractAddress, commitment);

  if (info.changes === 0) {
    res.status(404).json({ error: "not found" });
    return;
  }
  res.status(204).end();
};

notesRouter.post("/", postNote);
notesRouter.get("/:contractAddress/:commitment", getNote);
notesRouter.delete("/:contractAddress/:commitment", deleteNote);
