import { useCallback, useEffect, useState } from "react";
import { BookmarkPlus, ChevronDown, ChevronRight, Download, FileText, Loader2, Search, Sparkles, X } from "lucide-react";
import { api, downloadAuthorizedPdf } from "../lib/api";
import { PdfViewerModal } from "./PdfViewerModal";
import { RichText } from "./RichText";
import type { Paper, RepeatedQuestion } from "../types";

type PapersPanelProps = {
  dept?: string | null;
  defaultSem: number | null;
  onRefreshHome: () => void;
  onSavedNote: () => void;
};

export function PapersPanel({ dept, defaultSem, onRefreshHome, onSavedNote }: PapersPanelProps) {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [topItems, setTopItems] = useState<RepeatedQuestion[]>([]);
  const [topDone, setTopDone] = useState(0);
  const [search, setSearch] = useState("");
  const [sem, setSem] = useState(defaultSem ? String(defaultSem) : "");
  const [type, setType] = useState("");
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const [analysisIds, setAnalysisIds] = useState<Record<number, boolean>>({});
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  // AI Model Answer drawer state
  const [answerModal, setAnswerModal] = useState<{
    question: string;
    subject: string;
    marks: "2" | "8" | "16";
    text: string;
    loading: boolean;
    error: string;
    saved: boolean;
  } | null>(null);

  // PDF viewer modal state
  const [pdfView, setPdfView] = useState<Paper | null>(null);
  const [pdfError, setPdfError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [paperList, topData] = await Promise.all([
        api<Paper[]>("/papers"),
        api<{ items: RepeatedQuestion[]; done: number }>(
          `/practice/top${sem ? `?sem=${sem}` : ""}`
        ),
      ]);
      setPapers(paperList);
      setTopItems(topData.items);
      setTopDone(topData.done);
    } finally {
      setLoading(false);
    }
  }, [sem]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function toggleReady(key: string, done: boolean) {
    await api("/practice/ready", { body: { key, done } });
    const topData = await api<{ items: RepeatedQuestion[]; done: number }>(
      `/practice/top${sem ? `?sem=${sem}` : ""}`
    );
    setTopItems(topData.items);
    setTopDone(topData.done);
    onRefreshHome();
  }

  async function requestAiAnswer(question: string, subject: string, marks: "2" | "8" | "16") {
    setAnswerModal({ question, subject, marks, text: "", loading: true, error: "", saved: false });
    try {
      const res = await api<{ answer: string }>("/ai/answer", {
        body: { question, subject, marks },
      });
      setAnswerModal((prev) =>
        prev ? { ...prev, text: res.answer, loading: false } : null
      );
    } catch (err) {
      setAnswerModal((prev) =>
        prev
          ? {
              ...prev,
              loading: false,
              error: err instanceof Error ? err.message : "Could not generate answer.",
            }
          : null
      );
    }
  }

  async function saveAnswerToNotes() {
    if (!answerModal || !answerModal.text) return;
    await api("/notes", {
      body: {
        title: `${answerModal.marks}-Mark: ${answerModal.question.slice(0, 70)}`,
        subject: answerModal.subject,
        content: `**Question:** ${answerModal.question}\n\n${answerModal.text}`,
        kind: "exam_answer",
      },
    });
    setAnswerModal((prev) => (prev ? { ...prev, saved: true } : null));
    onSavedNote();
  }

  function openPdf(paper: Paper) {
    setPdfError("");
    setPdfView(paper);
  }

  async function handleDownloadPdf(paper: Paper) {
    setPdfError("");
    setDownloadingId(paper.id);
    try {
      const safeName = `${paper.subject.replace(/[^a-z0-9]+/gi, "_")}_${paper.year}.pdf`;
      await downloadAuthorizedPdf(paper.id, safeName);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Could not download PDF.");
    } finally {
      setDownloadingId(null);
    }
  }

  function closePdf() {
    setPdfView(null);
  }

  const filtered = papers
    .filter((p) => {
      if (sem && String(p.sem) !== sem) return false;
      if (type && p.type !== type) return false;
      if (search.trim()) {
        const needle = search.toLowerCase();
        return `${p.subject} ${p.questions.join(" ")}`.toLowerCase().includes(needle);
      }
      return true;
    })
    .sort((a, b) => b.year - a.year);

  return (
    <div className="space-y-6">
      {/* Department vault header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="page-title">Question Paper Vault</h1>
          <p className="text-xs app-muted mt-0.5">
            {dept ? `${dept} + Common University Papers` : "Department Question Papers"} · Pre-scanned by AI with direct PDF download
          </p>
        </div>
        {sem && (
          <button
            type="button"
            onClick={() => setSem("")}
            className="app-btn-secondary px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap"
          >
            Show all semesters
          </button>
        )}
      </div>

      {/* Search & filters */}
      <div className="grid sm:grid-cols-12 gap-3">
        <div className="sm:col-span-6 relative">
          <Search className="w-4 h-4 app-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Search papers"
            placeholder="Search subject or question..."
            className="app-input w-full pl-9 pr-3 py-2.5 text-sm rounded-lg"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          aria-label="Filter by semester"
          className="sm:col-span-3 app-input px-3 py-2.5 text-sm rounded-lg"
          value={sem}
          onChange={(e) => setSem(e.target.value)}
        >
          <option value="">All semesters</option>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <option key={n} value={n}>
              Semester {n}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by exam type"
          className="sm:col-span-3 app-input px-3 py-2.5 text-sm rounded-lg"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <option value="">All exam types</option>
          {["Internal", "Semester", "Full year"].map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      {pdfError && (
        <p role="alert" className="text-xs text-[var(--danger)] font-medium">
          {pdfError}
        </p>
      )}

      {/* Study these first */}
      <section className="app-surface rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Study these first</h2>
            <p className="text-xs app-muted mt-0.5">
              Most repeated questions across uploaded papers. You have prepared {topDone} of{" "}
              {topItems.length}.
            </p>
          </div>
          <span className="text-xs font-mono-tabular app-muted">
            {topItems.length ? Math.round((topDone / topItems.length) * 100) : 0}% ready
          </span>
        </div>

        <div className="h-2 rounded-full app-subtle overflow-hidden">
          <div
            className="h-full bg-[var(--accent)] transition-all duration-300"
            style={{ width: `${topItems.length ? (topDone / topItems.length) * 100 : 0}%` }}
          />
        </div>

        {topItems.length === 0 ? (
          <p className="text-sm app-muted">No repeated questions for this filter yet.</p>
        ) : (
          <ul className="divide-y app-divider">
            {topItems.map((item) => (
              <li key={item.key} className="py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                <label className="flex items-start gap-3 flex-1 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-1 shrink-0"
                    checked={Boolean(item.done)}
                    onChange={(e) => toggleReady(item.key, e.target.checked)}
                  />
                  <div className="min-w-0">
                    <div
                      className={`text-sm leading-snug ${
                        item.done ? "line-through app-muted" : ""
                      }`}
                    >
                      {item.q}
                    </div>
                    <div className="text-xs app-muted mt-0.5">
                      {item.subject} · Asked in {item.n} {item.n === 1 ? "paper" : "papers"}
                    </div>
                  </div>
                </label>
                <div className="flex items-center gap-1.5 sm:pl-0 shrink-0">
                  <button
                    type="button"
                    onClick={() => requestAiAnswer(item.q, item.subject, "16")}
                    className="app-btn-secondary w-full sm:w-auto px-3 py-2 sm:py-1.5 text-xs font-medium rounded-lg whitespace-nowrap"
                  >
                    Build AI answer
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Papers list */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold app-muted">
          Question papers ({filtered.length})
        </h2>

        {loading ? (
          <div className="app-surface rounded-xl p-8 text-center text-sm app-muted">
            Loading question papers...
          </div>
        ) : filtered.length === 0 ? (
          <div className="app-surface rounded-xl p-8 text-center text-sm app-muted">
            No papers match your search. Try clearing the filters.
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((paper) => {
              const isOpen = Boolean(expandedIds[paper.id]);
              const showAnalysis = Boolean(analysisIds[paper.id]);
              const hasAi = Boolean(paper.aiAnalysis && paper.aiAnalysis.summary);
              return (
                <article key={paper.id} className="app-surface rounded-xl overflow-hidden">
                  <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedIds((prev) => ({ ...prev, [paper.id]: !prev[paper.id] }))
                      }
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                    >
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 app-muted shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 app-muted shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold truncate">{paper.subject}</h3>
                          {hasAi && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--gold)] bg-[var(--gold-soft)] px-2 py-0.5 rounded-md border border-[var(--gold)]/35 shrink-0">
                              <Sparkles className="w-3 h-3" />
                              AI Scanned
                            </span>
                          )}
                        </div>
                        <p className="text-xs app-muted mt-0.5 tabular-nums">
                          {paper.year} · Semester {paper.sem} · {paper.type} ·{" "}
                          {paper.questions.length} questions ·{" "}
                          {paper.dept ? paper.dept : "College-Wide Common"}
                          {paper.assignedBy ? ` · Assigned by ${paper.assignedBy}` : ""}
                        </p>
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {hasAi && (
                        <button
                          type="button"
                          onClick={() =>
                            setAnalysisIds((prev) => ({ ...prev, [paper.id]: !prev[paper.id] }))
                          }
                          className="app-btn-secondary px-3 py-1.5 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[var(--gold)]" />
                          {showAnalysis ? "Hide AI Scan" : "AI Scan"}
                        </button>
                      )}
                      {paper.hasPdf && (
                        <>
                          <button
                            type="button"
                            disabled={downloadingId === paper.id}
                            onClick={() => void handleDownloadPdf(paper)}
                            className="app-btn-primary px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            {downloadingId === paper.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            Download PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => openPdf(paper)}
                            className="app-btn-secondary px-3 py-1.5 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            View
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {showAnalysis && paper.aiAnalysis && (
                    <div className="px-4 sm:px-5 py-4 border-t app-divider app-subtle space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[var(--gold)] flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          Pre-Scanned AI Exam Analysis
                        </p>
                        <span className="text-[11px] app-muted">
                          Scanned {new Date(paper.aiAnalysis.analyzedAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm leading-relaxed">
                        {paper.aiAnalysis.summary}
                      </p>
                      {paper.aiAnalysis.keyTopics.length > 0 && (
                        <div>
                          <p className="text-[11px] font-semibold app-muted uppercase tracking-wider mb-1">
                            Key Topics Tested
                          </p>
                          <p className="text-xs leading-relaxed">
                            {paper.aiAnalysis.keyTopics.join(" · ")}
                          </p>
                        </div>
                      )}
                      {paper.aiAnalysis.repeatedPatterns.length > 0 && (
                        <div>
                          <p className="text-[11px] font-semibold app-muted uppercase tracking-wider mb-1">
                            High-Yield Exam Patterns
                          </p>
                          <ul className="list-disc pl-4 space-y-1 text-xs app-muted">
                            {paper.aiAnalysis.repeatedPatterns.map((pattern, pIdx) => (
                              <li key={pIdx}>{pattern}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {isOpen && (
                    <ol className="px-4 sm:px-5 pb-4 sm:pb-5 border-t app-divider divide-y app-divider">
                      {paper.questions.map((q, idx) => (
                        <li
                          key={idx}
                          className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                        >
                          <div className="text-sm leading-relaxed">
                            <span className="font-mono-tabular app-muted mr-2">{idx + 1}.</span>
                            {q}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {(["2", "8", "16"] as const).map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => requestAiAnswer(q, paper.subject, m)}
                                className="app-btn-secondary px-3 py-2 sm:px-2.5 sm:py-1 text-xs font-medium rounded-md whitespace-nowrap"
                              >
                                {m}m answer
                              </button>
                            ))}
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* AI Answer Modal */}
      {answerModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2.5 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setAnswerModal(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90dvh] app-surface rounded-xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b app-divider flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs app-muted">
                  {answerModal.subject} · {answerModal.marks}-mark model answer
                </p>
                <h3 className="text-sm font-semibold mt-0.5 leading-snug">
                  {answerModal.question}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAnswerModal(null)}
                aria-label="Close model answer"
                className="w-9 h-9 grid place-items-center rounded-lg hover:bg-[var(--surface-subtle)] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 sm:px-5 py-2.5 border-b app-divider flex flex-wrap items-center justify-between gap-2 app-subtle">
              <div className="flex flex-wrap items-center gap-1.5">
                {(["2", "8", "16"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={answerModal.loading}
                    onClick={() =>
                      requestAiAnswer(answerModal.question, answerModal.subject, m)
                    }
                    className={`px-3 py-1.5 sm:py-1 text-xs font-semibold rounded-md ${
                      answerModal.marks === m ? "app-btn-primary" : "app-btn-secondary"
                    }`}
                  >
                    {m} Marks
                  </button>
                ))}
              </div>
              {answerModal.text && (
                <button
                  type="button"
                  disabled={answerModal.saved}
                  onClick={saveAnswerToNotes}
                  className="app-btn-secondary px-3 py-1.5 sm:py-1 text-xs font-medium rounded-md inline-flex items-center gap-1.5"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  {answerModal.saved ? "Saved to Notes" : "Save to Notes"}
                </button>
              )}
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto flex-1">
              {answerModal.loading ? (
                <div className="py-12 flex flex-col items-center gap-2 text-sm app-muted">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Drafting structured exam answer...
                </div>
              ) : answerModal.error ? (
                <p role="alert" className="text-sm text-[var(--danger)]">
                  {answerModal.error}
                </p>
              ) : (
                <RichText text={answerModal.text} />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Inline PDF Canvas Viewer Modal */}
      {pdfView && (
        <PdfViewerModal
          paperId={pdfView.id}
          title={`${pdfView.subject} (${pdfView.year})`}
          subtitle={`Semester ${pdfView.sem} · ${pdfView.type}`}
          downloading={downloadingId === pdfView.id}
          onDownload={() => void handleDownloadPdf(pdfView)}
          onClose={closePdf}
        />
      )}
    </div>
  );
}
