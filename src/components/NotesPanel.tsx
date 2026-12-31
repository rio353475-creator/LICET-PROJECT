import { useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { api } from "../lib/api";
import { RichText } from "./RichText";
import type { NoteItem } from "../types";

type NotesPanelProps = {
  dept: string | null;
  onRefreshHome: () => void;
};

export function NotesPanel({ dept, onRefreshHome }: NotesPanelProps) {
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Composer / Transformer state
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState(dept || "General Study");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [transforming, setTransforming] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function loadNotes() {
    setLoading(true);
    try {
      const list = await api<NoteItem[]>("/notes");
      setNotes(list);
      if (list.length > 0 && selectedId === null) {
        setSelectedId(list[0].id);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadNotes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSaveNote(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setStatus("");
    setSaving(true);
    try {
      const created = await api<NoteItem>("/notes", {
        body: { title, subject, content, kind: "note" },
      });
      setNotes((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setTitle("");
      setContent("");
      setStatus("Saved to your notes library.");
      onRefreshHome();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save note.");
    } finally {
      setSaving(false);
    }
  }

  async function runTransform(action: "cheat_sheet" | "formulas" | "flashcards") {
    if (!content.trim()) {
      setError("Paste or write some lecture notes first.");
      return;
    }
    setError("");
    setStatus("");
    setTransforming(action);
    try {
      const res = await api<{ result: string }>("/ai/notes/transform", {
        body: { content, subject, action },
      });
      const label =
        action === "cheat_sheet"
          ? "Cheat Sheet"
          : action === "formulas"
            ? "Key Formulas & Terms"
            : "Q&A Flashcards";
      setTitle((prev) => prev.trim() || `${subject}: ${label}`);
      setContent(res.result);
      setStatus(`Converted into ${label}. Click Save note to keep it.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not transform notes.");
    } finally {
      setTransforming(null);
    }
  }

  async function deleteNote(id: number) {
    await api(`/notes/${id}`, { method: "DELETE" });
    setNotes((prev) => prev.filter((n) => n.id !== id));
    if (selectedId === id) setSelectedId(null);
    setConfirmDeleteId(null);
    onRefreshHome();
  }

  const activeNote = notes.find((n) => n.id === selectedId) || null;

  return (
    <div className="space-y-6">
      {/* Smart Notes Studio */}
      <section className="app-surface rounded-xl p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold">Smart Notes & Cheat Sheet Studio</h2>
          <p className="text-xs app-muted mt-0.5">
            Paste rough lecture notes, then convert them into a concise cheat sheet, formula sheet,
            or Q&A flashcards before saving.
          </p>
        </div>

        <form onSubmit={handleSaveNote} className="space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              className="app-input w-full px-3.5 py-2 text-sm rounded-lg"
              placeholder="Note title (e.g. Unit 3 OS Deadlocks)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <input
              className="app-input w-full px-3.5 py-2 text-sm rounded-lg"
              placeholder="Subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>

          <textarea
            rows={5}
            className="app-input w-full px-3.5 py-2.5 text-sm rounded-lg leading-relaxed"
            placeholder="Paste lecture notes, textbook excerpts, or key topics here..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
          />

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["cheat_sheet", "Summarize cheat sheet"],
                  ["formulas", "Extract key formulas"],
                  ["flashcards", "Make flashcards"],
                ] as const
              ).map(([action, label]) => (
                <button
                  key={action}
                  type="button"
                  disabled={transforming !== null}
                  onClick={() => void runTransform(action)}
                  className="app-btn-secondary px-3 py-2 sm:py-1.5 text-xs font-medium rounded-lg inline-flex items-center gap-1.5"
                >
                  {transforming === action && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {label}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="app-btn-primary w-full sm:w-auto px-4 py-2.5 sm:py-2 text-xs font-semibold rounded-lg"
            >
              {saving ? "Saving..." : "Save note"}
            </button>
          </div>
        </form>

        {error && (
          <p role="alert" className="text-xs text-[var(--danger)] font-medium">
            {error}
          </p>
        )}
        {status && <p className="text-xs text-[var(--success)] font-medium">{status}</p>}
      </section>

      {/* Saved library */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 app-surface rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b app-divider text-xs font-semibold app-muted">
            Saved library ({notes.length})
          </div>
          {loading ? (
            <p className="p-4 text-xs app-muted">Loading notes...</p>
          ) : notes.length === 0 ? (
            <p className="p-4 text-xs app-muted">
              Your saved AI answers, model keys, and cheat sheets will appear here.
            </p>
          ) : (
            <ul className="divide-y app-divider max-h-[420px] overflow-y-auto">
              {notes.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(n.id);
                      setConfirmDeleteId(null);
                    }}
                    className={`w-full text-left px-4 py-3 transition-colors ${
                      selectedId === n.id
                        ? "bg-[var(--accent-soft)]"
                        : "hover:bg-[var(--surface-subtle)]"
                    }`}
                  >
                    <div className="text-sm font-medium truncate">{n.title}</div>
                    <div className="text-xs app-muted mt-0.5 truncate">
                      {n.subject} · {new Date(n.created_at).toLocaleDateString()}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-8 app-surface rounded-xl p-4 sm:p-5 min-h-[240px]">
          {!activeNote ? (
            <div className="h-full flex items-center justify-center text-sm app-muted">
              Select a saved note to read and revise.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b app-divider">
                <div className="min-w-0">
                  <h3 className="text-base font-semibold">{activeNote.title}</h3>
                  <p className="text-xs app-muted mt-0.5">
                    {activeNote.subject} · Saved{" "}
                    {new Date(activeNote.created_at).toLocaleString([], {
                      day: "numeric",
                      month: "short",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </p>
                </div>

                {confirmDeleteId === activeNote.id ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => deleteNote(activeNote.id)}
                      className="px-3 py-2 sm:py-1 text-xs font-semibold rounded-md bg-[var(--danger)] text-white"
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="app-btn-secondary px-3 py-2 sm:px-2.5 sm:py-1 text-xs rounded-md"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(activeNote.id)}
                    className="app-btn-secondary px-3 py-2 sm:px-2.5 sm:py-1.5 text-xs rounded-md inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                )}
              </div>

              <RichText text={activeNote.content} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
