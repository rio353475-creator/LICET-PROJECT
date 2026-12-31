import React, { useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Loader2, Plus, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { api } from "../lib/api";
import { parseSemesterSubjects } from "../shared/syllabus";
import { SkeletonRows } from "./SystemLoader";
import type { FlashcardItem, HomePayload } from "../types";

export function FlashcardsPanel({
  home,
  onXpToast,
  onRefreshHome,
}: {
  home: HomePayload;
  onXpToast: (msg: string) => void;
  onRefreshHome: () => void;
}) {
  const [cards, setCards] = useState<FlashcardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyAi, setBusyAi] = useState(false);

  const deptSubjects =
    home.me.dept && home.me.sem
      ? parseSemesterSubjects(home.me.dept, home.me.sem).map((s) => s.title)
      : [];

  // Study mode state
  const [subjectFilter, setSubjectFilter] = useState("ALL");
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Create form
  const [subject, setSubject] = useState(deptSubjects[0] || "Data Structures");
  const [topic, setTopic] = useState("");
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");

  useEffect(() => {
    setLoading(true);
    api<FlashcardItem[]>("/flashcards")
      .then(setCards)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load flashcards."))
      .finally(() => setLoading(false));
  }, []);

  const subjects = [...new Set(cards.map((c) => c.subject))];
  const filtered =
    subjectFilter === "ALL" ? cards : cards.filter((c) => c.subject === subjectFilter);
  const activeCard = filtered[index % Math.max(1, filtered.length)];

  async function addCard(e: React.FormEvent) {
    e.preventDefault();
    if (!front.trim() || !back.trim()) return;
    setError("");
    try {
      const created = await api<FlashcardItem>("/flashcards", {
        body: { subject, front, back },
      });
      setCards((prev) => [created, ...prev]);
      setFront("");
      setBack("");
      setIndex(0);
      setFlipped(false);
      onRefreshHome();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save flashcard.");
    }
  }

  async function generateDeck() {
    if (!subject.trim()) return;
    setError("");
    setBusyAi(true);
    try {
      const res = await api<{ cards: FlashcardItem[] }>("/ai/flashcards/generate", {
        body: { subject, topic, count: 5 },
      });
      setCards((prev) => [...res.cards, ...prev]);
      setSubjectFilter("ALL");
      setIndex(0);
      setFlipped(false);
      onXpToast(`Generated ${res.cards.length} AI flashcards`);
      onRefreshHome();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate flashcards.");
    } finally {
      setBusyAi(false);
    }
  }

  async function toggleMastered(card: FlashcardItem) {
    const res = await api<{ card: FlashcardItem; xpEarned: number }>(
      `/flashcards/${card.id}`,
      { method: "PATCH", body: { mastered: !card.mastered } }
    );
    setCards((prev) => prev.map((c) => (c.id === card.id ? res.card : c)));
    if (res.xpEarned > 0) onXpToast(`Flashcard mastered: +${res.xpEarned} XP`);
    onRefreshHome();
  }

  async function removeCard(id: number) {
    await api(`/flashcards/${id}`, { method: "DELETE" });
    setCards((prev) => prev.filter((c) => c.id !== id));
    setIndex(0);
    setFlipped(false);
    onRefreshHome();
  }

  const masteredCount = cards.filter((c) => c.mastered).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Flashcard Vault</h1>
          <p className="text-xs app-muted mt-1">
            {cards.length} total cards · {masteredCount} mastered · Active recall (+5 XP per card mastered)
          </p>
        </div>
        {subjects.length > 0 && (
          <select
            aria-label="Filter flashcards by subject"
            className="app-input w-full sm:w-auto px-3 py-2 text-xs rounded-lg"
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value);
              setIndex(0);
              setFlipped(false);
            }}
          >
            <option value="ALL">All subjects ({cards.length})</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <p role="alert" className="text-xs text-[var(--danger)] font-medium">
          {error}
        </p>
      )}

      {/* Active Flip Stage */}
      {loading ? (
        <SkeletonRows count={2} />
      ) : activeCard ? (
        <section className="space-y-3 max-w-2xl mx-auto">
          <div className="flex items-center justify-between text-xs app-muted font-mono-tabular">
            <span>{activeCard.subject}</span>
            <span>
              Card {(index % filtered.length) + 1} / {filtered.length}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="flashcard-stage w-full text-left cursor-pointer focus-visible:outline-none"
            aria-label="Flip flashcard"
          >
            <div className={`flashcard-inner ${flipped ? "flipped" : ""}`}>
              <div className="flashcard-face app-surface gold rounded-xl p-4 sm:p-6">
                <div className="text-xs app-muted flex justify-between gap-2">
                  <span>Question</span>
                  <span>{activeCard.mastered ? "Mastered" : "Tap to reveal answer"}</span>
                </div>
                <p className="text-base sm:text-lg font-semibold leading-relaxed text-center py-4 sm:py-6">
                  {activeCard.front}
                </p>
                <div className="text-xs app-muted text-center flex items-center justify-center gap-1">
                  <RotateCcw className="w-3.5 h-3.5" /> Tap card to flip
                </div>
              </div>

              <div className="flashcard-face flashcard-back app-surface rounded-xl p-4 sm:p-6">
                <div className="text-xs text-[var(--accent)] font-semibold">Answer</div>
                <p className="text-sm leading-relaxed text-center py-4 sm:py-6 whitespace-pre-wrap">
                  {activeCard.back}
                </p>
                <div className="text-xs app-muted text-center">Tap card to return</div>
              </div>
            </div>
          </button>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setIndex((i) => (i - 1 + filtered.length) % filtered.length);
                  setFlipped(false);
                }}
                className="app-btn-secondary flex-1 sm:flex-none justify-center px-3 py-2.5 sm:py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" /> Prev
              </button>
              <button
                type="button"
                onClick={() => {
                  setIndex((i) => (i + 1) % filtered.length);
                  setFlipped(false);
                }}
                className="app-btn-secondary flex-1 sm:flex-none justify-center px-3 py-2.5 sm:py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void toggleMastered(activeCard)}
                className={`${activeCard.mastered ? "app-btn-secondary" : "app-btn-primary"} flex-1 sm:flex-none justify-center px-3.5 py-2.5 sm:py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5`}
              >
                <Check className="w-3.5 h-3.5" />
                {activeCard.mastered ? "Mark needs review" : "Mark mastered"}
              </button>
              <button
                type="button"
                aria-label="Delete current card"
                onClick={() => void removeCard(activeCard.id)}
                className="app-btn-secondary w-11 h-11 sm:w-auto sm:h-auto sm:p-2 grid place-items-center shrink-0 rounded-lg hover:text-[var(--danger)]"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div className="app-surface rounded-lg p-8 text-center">
          <p className="font-semibold">No flashcards yet</p>
          <p className="text-xs app-muted mt-1">
            Generate a 5-card deck with AI or add your own Q&amp;A cards below.
          </p>
        </div>
      )}

      {/* AI Generator + Manual Creation */}
      <div className="grid lg:grid-cols-2 gap-4 sm:gap-5">
        <section className="app-surface rounded-lg p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-semibold">Generate 5 flashcards with AI</h2>
          <input
            className="app-input w-full px-3 py-2 text-sm rounded-lg"
            list="fc-subjects"
            placeholder="Subject (e.g. Operating Systems)"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
          <datalist id="fc-subjects">
            {deptSubjects.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <input
            className="app-input w-full px-3 py-2 text-sm rounded-lg"
            placeholder="Topic focus (e.g. Deadlocks & Banker's Algorithm)"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
          <button
            type="button"
            disabled={busyAi}
            onClick={() => void generateDeck()}
            className="app-btn-primary w-full py-2.5 px-4 text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2"
          >
            {busyAi ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {busyAi ? "Generating deck..." : "Generate deck"}
          </button>
        </section>

        <form onSubmit={addCard} className="app-surface rounded-lg p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-semibold">Create a card manually</h2>
          <input
            className="app-input w-full px-3 py-2 text-sm rounded-lg"
            placeholder="Front (question or term)"
            value={front}
            onChange={(e) => setFront(e.target.value)}
            required
          />
          <textarea
            className="app-input w-full px-3 py-2 text-sm rounded-lg"
            rows={2}
            placeholder="Back (concise answer)"
            value={back}
            onChange={(e) => setBack(e.target.value)}
            required
          />
          <button
            type="submit"
            className="app-btn-secondary w-full py-2.5 sm:py-2 px-4 text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add card
          </button>
        </form>
      </div>
    </div>
  );
}
