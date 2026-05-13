// Thin wrapper around the off-chain backend. Note bodies live here; the chain
// only ever sees the commitment hash.

export type StoredNote = {
  contractAddress: string;
  commitment: string;
  ciphertext: string;
  createdAt: number;
};

const BASE = "/api/notes";

export const backendClient = {
  async putNote(contractAddress: string, commitment: string, ciphertext: string) {
    const res = await fetch(BASE, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ contractAddress, commitment, ciphertext }),
    });
    if (!res.ok) throw new Error(`backend putNote failed: ${res.status}`);
    return (await res.json()) as {
      contractAddress: string;
      commitment: string;
      serverDigest: string;
      digestMatches: boolean;
    };
  },

  async getNote(contractAddress: string, commitment: string): Promise<StoredNote | null> {
    const res = await fetch(
      `${BASE}/${encodeURIComponent(contractAddress)}/${encodeURIComponent(commitment)}`,
    );
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`backend getNote failed: ${res.status}`);
    return (await res.json()) as StoredNote;
  },

  async deleteNote(contractAddress: string, commitment: string) {
    const res = await fetch(
      `${BASE}/${encodeURIComponent(contractAddress)}/${encodeURIComponent(commitment)}`,
      { method: "DELETE" },
    );
    if (res.status !== 204 && res.status !== 404) {
      throw new Error(`backend deleteNote failed: ${res.status}`);
    }
  },
};
