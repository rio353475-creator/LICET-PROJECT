import React, { useEffect, useState } from "react";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { Ic } from "./Ic";
import { ui } from "../assets/ui";
import { api } from "../lib/api";
import { SkeletonRows } from "./SystemLoader";
import type { GpaCourseItem, HomePayload, MarkItem, StudentTab } from "../types";

export function QuestsPanel({
  home,
  onNavigate,
  compact = false,
}: {
  home: HomePayload;
  onNavigate?: (t: StudentTab) => void;
  compact?: boolean;
}) {
  const { me, study, water, ready } = home;
  const quests: Array<{
    title: string;
    now: number;
    max: number;
    unit: string;
    reward: string;
    tab: StudentTab;
    action: string;
  }> = [
    {
      title: `Study ${me.goal} hours today`,
      now: Math.floor(study.todaySeconds / 360) / 10,
      max: me.goal,
      unit: "hrs",
      reward: "+60 XP/hr",
      tab: "dashboard",
      action: "Open timer",
    },
    {
      title: "Complete a 25-minute focus block",
      now: study.focusMinutesToday,
      max: 25,
      unit: "min",
      reward: "+25 XP",
      tab: "dashboard",
      action: "Start focus",
    },
    {
      title: "Drink 6 glasses of water",
      now: water.n,
      max: 6,
      unit: "glasses",
      reward: "+20 XP",
      tab: "dashboard",
      action: "Log water",
    },
    {
      title: "Master top repeated questions",
      now: ready.done,
      max: Math.max(1, ready.total),
      unit: "ready",
      reward: "+5 XP each",
      tab: "practice",
      action: "Practice",
    },
  ];

  const visible = compact ? quests.slice(0, 3) : quests;

  return (
    <div className="space-y-2.5">
      {!compact && <h1 className="page-title mb-4">Quests</h1>}
      {visible.map((q) => {
        const done = q.now >= q.max;
        const pct = Math.min(100, (q.now / q.max) * 100);
        return (
          <div
            key={q.title}
            className={`app-surface rounded-lg flex ${compact ? "items-start sm:items-center gap-2.5 sm:gap-3.5 p-3 sm:p-3.5" : "items-center gap-3.5 p-3.5"}`}
          >
            <div className="shrink-0 mt-0.5 sm:mt-0">
              <Ic n="quests" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap sm:flex-nowrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[13px] sm:text-sm">
                <span className={`font-medium leading-snug ${compact ? "sm:truncate" : "truncate"} ${done ? "text-[var(--success)]" : ""}`}>
                  {q.title}
                </span>
                <span className="text-[11px] sm:text-xs font-mono-tabular app-muted shrink-0">
                  {done ? "Complete" : `${q.now} / ${q.max} ${q.unit}`}
                </span>
              </div>
              <div className={`xp-track ${done ? "hp-track" : ""}`}>
                <div style={{ width: `${pct}%` }} />
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] app-muted">
                <span>Reward: {q.reward}</span>
                {onNavigate && !done && (
                  <button
                    type="button"
                    onClick={() => onNavigate(q.tab)}
                    className="text-[var(--accent)] font-semibold hover:underline whitespace-nowrap shrink-0"
                  >
                    {q.action} →
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const GRADE_POINTS: Record<string, number> = {
  O: 10,
  "A+": 9,
  A: 8,
  "B+": 7,
  B: 6,
  C: 5,
  U: 0,
};
const GRADES = ["O", "A+", "A", "B+", "B", "C", "U"] as const;

export function MarksPanel({ home }: { home?: HomePayload }) {
  const [subTab, setSubTab] = useState<"gpa" | "official">("gpa");
  const [courses, setCourses] = useState<GpaCourseItem[]>([]);
  const [officialMarks, setOfficialMarks] = useState<MarkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Add course form
  const [sem, setSem] = useState<number>(home?.me.sem || 1);
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [credits, setCredits] = useState(3);
  const [grade, setGrade] = useState<(typeof GRADES)[number]>("A");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api<GpaCourseItem[]>("/gpa"),
      api<MarkItem[]>("/marks"),
    ])
      .then(([g, m]) => {
        setCourses(g);
        setOfficialMarks(m);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load academic records."))
      .finally(() => setLoading(false));
  }, []);

  async function addCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setError("");
    setBusy(true);
    try {
      const created = await api<GpaCourseItem>("/gpa", {
        body: { sem, code, title, credits, grade },
      });
      setCourses((prev) => [...prev, created]);
      setCode("");
      setTitle("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add course.");
    } finally {
      setBusy(false);
    }
  }

  async function seedSemester() {
    setError("");
    setBusy(true);
    try {
      const updated = await api<GpaCourseItem[]>("/gpa/seed-semester", {
        body: { sem },
      });
      setCourses(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import semester courses.");
    } finally {
      setBusy(false);
    }
  }

  async function updateGrade(id: number, nextGrade: (typeof GRADES)[number]) {
    const updated = await api<GpaCourseItem>(`/gpa/${id}`, {
      method: "PATCH",
      body: { grade: nextGrade },
    });
    setCourses((prev) => prev.map((c) => (c.id === id ? updated : c)));
  }

  async function removeCourse(id: number) {
    await api(`/gpa/${id}`, { method: "DELETE" });
    setCourses((prev) => prev.filter((c) => c.id !== id));
  }

  // Compute CGPA & Semester GPAs (excluding U from passed credits display)
  const totalCredits = courses.reduce((s, c) => s + c.credits, 0);
  const totalPoints = courses.reduce((s, c) => s + c.credits * (GRADE_POINTS[c.grade] ?? 0), 0);
  const cgpa = totalCredits > 0 ? totalPoints / totalCredits : null;

  const bySem = new Map<number, GpaCourseItem[]>();
  for (const c of courses) {
    const arr = bySem.get(c.sem) || [];
    arr.push(c);
    bySem.set(c.sem, arr);
  }
  const semList = [...bySem.entries()].sort((a, b) => a[0] - b[0]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Marksheet & GPA</h1>
        <div className="w-full sm:w-auto grid grid-cols-2 sm:flex gap-1 p-1 rounded-lg app-subtle">
          <button
            type="button"
            onClick={() => setSubTab("gpa")}
            className={`px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap text-center ${
              subTab === "gpa"
                ? "bg-[var(--surface)] text-[var(--ink)] shadow-sm"
                : "app-muted hover:text-[var(--ink)]"
            }`}
          >
            GPA / CGPA Calculator
          </button>
          <button
            type="button"
            onClick={() => setSubTab("official")}
            className={`px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap text-center ${
              subTab === "official"
                ? "bg-[var(--surface)] text-[var(--ink)] shadow-sm"
                : "app-muted hover:text-[var(--ink)]"
            }`}
          >
            College Marks ({officialMarks.length})
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs text-[var(--danger)] font-medium">
          {error}
        </p>
      )}

      {subTab === "gpa" ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div className="app-surface gold rounded-lg p-4">
              <p className="text-xs app-muted">Cumulative CGPA</p>
              <p className="big text-[var(--gold)] mt-1">
                {cgpa === null ? "—" : cgpa.toFixed(2)}
              </p>
              <p className="text-[11px] app-muted mt-1">Regulation 2024 · 10-point scale</p>
            </div>
            <div className="app-surface rounded-lg p-4">
              <p className="text-xs app-muted">Total Credits Tracked</p>
              <p className="big mt-1">{totalCredits}</p>
              <p className="text-[11px] app-muted mt-1">{courses.length} courses saved</p>
            </div>
            <div className="app-surface rounded-lg p-4">
              <p className="text-xs app-muted">Academic Standing</p>
              <p className="big text-[var(--accent)] mt-1">
                {cgpa === null
                  ? "—"
                  : cgpa >= 8.5
                    ? "Distinction"
                    : cgpa >= 7.0
                      ? "First Class"
                      : cgpa >= 5.0
                        ? "Second Class"
                        : "Review"}
              </p>
              <p className="text-[11px] app-muted mt-1">Updates live as you edit grades</p>
            </div>
          </div>

          <form onSubmit={addCourse} className="app-surface rounded-lg p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Add course or import semester from Syllabus</h2>
              <button
                type="button"
                disabled={busy}
                onClick={() => void seedSemester()}
                className="app-btn-secondary px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Load Sem {sem} subjects
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 sm:gap-3">
              <select
                aria-label="Semester"
                className="sm:col-span-2 app-input px-3 py-2 text-sm rounded-lg"
                value={sem}
                onChange={(e) => setSem(Number(e.target.value))}
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>
                    Sem {n}
                  </option>
                ))}
              </select>
              <input
                className="sm:col-span-2 app-input px-3 py-2 text-sm rounded-lg"
                placeholder="Code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              <input
                className="col-span-2 sm:col-span-4 app-input px-3 py-2 text-sm rounded-lg"
                placeholder="Course title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
              <select
                aria-label="Credits"
                className="sm:col-span-1 app-input px-2 py-2 text-sm rounded-lg"
                value={credits}
                onChange={(e) => setCredits(Number(e.target.value))}
              >
                {[1, 2, 3, 4, 5, 6].map((cr) => (
                  <option key={cr} value={cr}>
                    {cr}c
                  </option>
                ))}
              </select>
              <select
                aria-label="Grade"
                className="sm:col-span-1 app-input px-2 py-2 text-sm rounded-lg"
                value={grade}
                onChange={(e) => setGrade(e.target.value as (typeof GRADES)[number])}
              >
                {GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busy}
                className="col-span-2 sm:col-span-2 app-btn-primary px-3 py-2.5 sm:py-2 text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
          </form>

          {loading ? (
            <SkeletonRows count={3} />
          ) : semList.length === 0 ? (
            <div className="app-surface rounded-lg p-8 text-center space-y-2">
              <Ic n="marks" lg />
              <p className="font-semibold">No courses tracked yet</p>
              <p className="text-xs app-muted">
                Click &ldquo;Load Sem {sem} subjects&rdquo; to auto-fill your department&apos;s Regulation 2024 courses.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {semList.map(([sNum, list]) => {
                const sCr = list.reduce((a, b) => a + b.credits, 0);
                const sPts = list.reduce((a, b) => a + b.credits * (GRADE_POINTS[b.grade] ?? 0), 0);
                const sgpa = sCr > 0 ? (sPts / sCr).toFixed(2) : "—";
                return (
                  <section key={sNum} className="app-surface rounded-lg overflow-hidden">
                    <div className="px-4 sm:px-5 py-3 border-b app-divider flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">Semester {sNum}</h3>
                      <span className="text-xs font-mono-tabular">
                        SGPA: <b className="text-[var(--gold)]">{sgpa}</b> · {sCr} credits
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="text-xs app-muted border-b app-divider">
                          <tr>
                            <th className="text-left px-4 py-2.5 font-medium">Code</th>
                            <th className="text-left px-4 py-2.5 font-medium">Course</th>
                            <th className="text-right px-4 py-2.5 font-medium">Credits</th>
                            <th className="text-right px-4 py-2.5 font-medium">Grade</th>
                            <th className="text-right px-4 py-2.5 font-medium w-12" />
                          </tr>
                        </thead>
                        <tbody className="divide-y app-divider">
                          {list.map((c) => (
                            <tr key={c.id} className="hover:bg-[var(--surface-subtle)]/50">
                              <td className="px-4 py-2.5 font-mono-tabular text-xs app-muted">
                                {c.code || "—"}
                              </td>
                              <td className="px-4 py-2.5 font-medium">{c.title}</td>
                              <td className="px-4 py-2.5 text-right font-mono-tabular">{c.credits}</td>
                              <td className="px-4 py-2.5 text-right">
                                <select
                                  aria-label={`Grade for ${c.title}`}
                                  className="app-input px-2 py-1 text-xs rounded font-mono-tabular"
                                  value={c.grade}
                                  onChange={(e) =>
                                    void updateGrade(c.id, e.target.value as (typeof GRADES)[number])
                                  }
                                >
                                  {GRADES.map((g) => (
                                    <option key={g} value={g}>
                                      {g} ({GRADE_POINTS[g]})
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-3 py-2 text-right">
                                <button
                                  type="button"
                                  aria-label={`Remove ${c.title}`}
                                  onClick={() => void removeCourse(c.id)}
                                  className="w-9 h-9 grid place-items-center ml-auto rounded-lg app-muted hover:text-[var(--danger)]"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </>
      ) : officialMarks.length === 0 ? (
        <div className="app-surface rounded-lg p-8 text-center space-y-2">
          <Ic n="marks" lg />
          <p className="font-semibold">No college marks published yet</p>
          <p className="app-muted text-sm">
            Once your class admin publishes marks for register number{" "}
            <span className="font-mono-tabular">{home?.me.reg}</span>, they will appear here.
          </p>
        </div>
      ) : (
        <section className="app-surface rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs app-muted border-b app-divider">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Sem</th>
                  <th className="text-left px-4 py-3 font-medium">Subject</th>
                  <th className="text-right px-4 py-3 font-medium">Internal</th>
                  <th className="text-right px-4 py-3 font-medium">Exam</th>
                  <th className="text-right px-4 py-3 font-medium">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y app-divider">
                {officialMarks.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-mono-tabular">Sem {m.sem}</td>
                    <td className="px-4 py-3 font-medium">
                      {m.code && <span className="font-mono-tabular text-xs app-muted mr-2">{m.code}</span>}
                      {m.subject}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular">{m.internalMarks}</td>
                    <td className="px-4 py-3 text-right font-mono-tabular">{m.examMarks}</td>
                    <td className="px-4 py-3 text-right font-mono-tabular font-bold text-[var(--gold)]">
                      {m.grade}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

export const AboutPanel = ({ contact }: { contact: { team: string; email: string; phone: string } }) => (
  <div className="app-surface rounded-xl p-4 sm:p-6 space-y-4 max-w-2xl">
    <img src={ui.seal} alt="LICET seal" className="w-16 h-16 sm:w-20 sm:h-20" />
    <h2 className="text-2xl font-display font-bold">LICET X LEARN</h2>
    <p className="text-sm leading-relaxed">
      An all-in-one academic study companion built for students of Loyola-ICAM College of
      Engineering and Technology (Regulation 2024). Combine previous-year question paper analysis,
      smart notes, spaced-repetition flashcards, an AI study tutor, attendance simulation, CGPA
      calculation, and Solo Leveling-style daily quests in one focused workspace.
    </p>
    <p className="text-xs app-muted pt-3 border-t app-divider">
      {[contact.team, contact.email, contact.phone].filter(Boolean).join(" · ")}
    </p>
  </div>
);
