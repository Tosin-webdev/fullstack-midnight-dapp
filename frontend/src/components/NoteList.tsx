import React, { useEffect, useState } from "react";
import { useNotebook } from "../contexts/NotebookContext.js";
import { backendClient } from "../lib/backend-client.js";

type NoteView = {
  noteId: string;
  commitment: string;
  body: string | null;
  matches: boolean | null;
  createdAt: number | null;
};

export const NoteList: React.FC = () => {
  const { api, derived, status, error, postNote, deleteNote } = useNotebook();
  const [draft, setDraft] = useState("");
  const [notes, setNotes] = useState<NoteView[]>([]);

  // Every time on-chain state refreshes, fetch any missing bodies from the
  // backend. The commitment comparison below proves the body we got back is
  // the one that was committed on-chain.
  useEffect(() => {
    if (!api || !derived) {
      setNotes([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const entries = Array.from(derived.notes.entries());
      const views = await Promise.all(
        entries.map(async ([noteId, commitment]) => {
          try {
            const row = await backendClient.getNote(
              api.deployedContractAddress,
              commitment,
            );
            if (!row) {
              return { noteId, commitment, body: null, matches: null, createdAt: null };
            }
            // Recompute the digest locally to confirm the backend returned the
            // same bytes that are committed on chain.
            const digest = await sha256Hex(row.ciphertext);
            return {
              noteId,
              commitment,
              body: row.ciphertext,
              matches: digest === commitment,
              createdAt: row.createdAt,
            };
          } catch {
            return { noteId, commitment, body: null, matches: null, createdAt: null };
          }
        }),
      );
      // Newest first: notes with no backend row (just locally patched) sort to
      // the top since they were just created.
      views.sort((a, b) => {
        if (a.createdAt === null && b.createdAt === null) return 0;
        if (a.createdAt === null) return -1;
        if (b.createdAt === null) return 1;
        return b.createdAt - a.createdAt;
      });
      if (!cancelled) setNotes(views);
    })();
    return () => {
      cancelled = true;
    };
  }, [api, derived]);

  if (!api || !derived) return null;

  return (
    <div className="card">
      <h3>Notes ({String(derived.noteCount)})</h3>

      <div style={{ margin: "1rem 0" }}>
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Write a private note. Its body stays off-chain; only a commitment hash gets posted."
        />
        <div style={{ marginTop: "0.5rem" }}>
          <button
            disabled={status === "busy" || draft.length === 0}
            onClick={async () => {
              await postNote(draft);
              setDraft("");
            }}
          >
            {status === "busy" ? "Posting..." : "Post note"}
          </button>
        </div>
      </div>

      {notes.length === 0 ? (
        <p className="muted">No notes yet. Post your first one above.</p>
      ) : (
        notes.map((n) => (
          <div className="note" key={n.noteId}>
            <div style={{ flex: 1 }}>
              <div>{n.body ?? <span className="muted">(body not in backend)</span>}</div>
              <div className="muted mono">note_id {n.noteId.slice(0, 16)}...</div>
              <div className="muted mono">commitment {n.commitment.slice(0, 16)}...</div>
              {n.matches === true ? (
                <div className="success">verified: body matches on-chain commitment</div>
              ) : n.matches === false ? (
                <div className="error">mismatch: body does not match on-chain commitment</div>
              ) : null}
            </div>
            <button
              className="danger"
              disabled={status === "busy"}
              onClick={() => deleteNote(n.noteId)}
            >
              Delete
            </button>
          </div>
        ))
      )}

      {error ? <p className="error">{error}</p> : null}
    </div>
  );
};

const sha256Hex = async (s: string): Promise<string> => {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
};
