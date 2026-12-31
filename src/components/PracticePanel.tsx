import { useEffect, useState } from "react";
import { Loader2, Play, RotateCw } from "lucide-react";
import { api, formatClock } from "../lib/api";
import { parseSemesterSubjects } from "../shared/syllabus";
import type { HomePayload, QuizAttempt, QuizQuestion, RepeatedQuestion } from "../types";

type PracticePanelProps = {
  home: HomePayload;
  initialQuizSubject?: string;
  onExplainWithAi: (prompt: string) => void;
  onRefreshHome: () => void;
};

type GuessState = {
  empty?: boolean;
  key?: string;
  q?: string;
  subject?: string;
  sem?: number;
  maxOption?: number;
};

export function PracticePanel({
  home,
  initialQuizSubject = "",
  onExplainWithAi,
  onRefreshHome,
}: PracticePanelProps) {
  const [counts, setCounts] = useState<RepeatedQuestion[]>([]);
  const [guess, setGuess] = useState<GuessState | null>(null);
  const [guessMsg, setGuessMsg] = useState("");
  const [guessAnswered, setGuessAnswered] = useState(false);

  const [flip, setFlip] = useState<RepeatedQuestion | null>(null);
  const [flipped, setFlipped] = useState(false);

  // Boss Battle state
  const [bossActive, setBossActive] = useState(false);
  const [bossList, setBossList] = useState<RepeatedQuestion[]>([]);
  const [bossIndex, setBossIndex] = useState(0);
  const [bossScore, setBossScore] = useState(0);
  const [bossLeft, setBossLeft] = useState(0);
  const [bossResult, setBossResult] = useState("");

  // AI Quiz Generator state
  const defaultSubjects =
    home.me.dept && home.me.sem
      ? parseSemesterSubjects(home.me.dept, home.me.sem)
          .filter((s) => !s.title.toLowerCase().includes("laboratory"))
          .map((s) => s.title)
      : ["Programming in C", "Data Structures", "Operating Systems", "Database Management Systems"];

  const [quizSubject, setQuizSubject] = useState(initialQuizSubject || defaultSubjects[0] || "Programming in C");
  const [quizTopic, setQuizTopic] = useState("");
  const [quizDifficulty, setQuizDifficulty] = useState("Exam Standard");
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState("");
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizXpNote, setQuizXpNote] = useState("");
  const [history, setHistory] = useState<QuizAttempt[]>([]);

  useEffect(() => {
    if (initialQuizSubject) setQuizSubject(initialQuizSubject);
  }, [initialQuizSubject]);

  useEffect(() => {
    api<RepeatedQuestion[]>("/practice/counts").then((list) => {
      setCounts(list);
      if (list.length) setFlip(list[Math.floor(Math.random() * list.length)]);
    });
    loadGuess();
    api<QuizAttempt[]>("/quizzes").then(setHistory).catch(() => {});
  }, []);

  useEffect(() => {
    if (!bossActive) return;
    const id = window.setInterval(() => {
      setBossLeft((prev) => {
        if (prev <= 1) {
          setBossActive(false);
          setBossResult(`Battle ended. You mastered ${bossScore} of ${bossList.length} questions.`);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [bossActive, bossScore, bossList.length]);

  async function loadGuess() {
    setGuessMsg("");
    setGuessAnswered(false);
    const data = await api<GuessState>("/practice/guess").catch(() => ({ empty: true }));
    setGuess(data);
  }

  async function submitGuess(n: number) {
    if (!guess?.key || guessAnswered) return;
    setGuessAnswered(true);
    const res = await api<{ correct: boolean; answer: number; xp: number }>("/practice/guess", {
      body: { key: guess.key, n },
    });
    setGuessMsg(
      res.correct
        ? `Correct.${res.xp ? ` +${res.xp} XP earned.` : " Already counted today."}`
        : `Not quite. Asked in ${res.answer} paper${res.answer === 1 ? "" : "s"}.`
    );
    onRefreshHome();
  }

  function nextFlipCard() {
    if (!counts.length) return;
    setFlipped(false);
    setFlip(counts[Math.floor(Math.random() * counts.length)]);
  }

  function startBoss() {
    if (!counts.length) return;
    setBossList(counts.slice(0, 10));
    setBossIndex(0);
    setBossScore(0);
    setBossLeft(15 * 60);
    setBossResult("");
    setBossActive(true);
  }

  async function answerBoss(knew: boolean) {
    const current = bossList[bossIndex];
    if (knew && current) {
      setBossScore((s) => s + 1);
      api("/practice/boss", { body: { key: current.key } })
        .then(onRefreshHome)
        .catch(() => {});
    }
    const nextIdx = bossIndex + 1;
    if (nextIdx >= bossList.length) {
      setBossActive(false);
      setBossResult(
        `Battle complete. You answered ${knew ? bossScore + 1 : bossScore} of ${bossList.length} questions.`
      );
    } else {
      setBossIndex(nextIdx);
    }
  }

  async function generateNewQuiz(e: React.FormEvent) {
    e.preventDefault();
    setQuizError("");
    setQuizSubmitted(false);
    setQuizAnswers({});
    setQuizXpNote("");
    setQuizLoading(true);
    try {
      const res = await api<{ questions: QuizQuestion[] }>("/ai/quiz", {
        body: { subject: quizSubject, topic: quizTopic, difficulty: quizDifficulty },
      });
      setQuizQuestions(res.questions);
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : "Could not generate quiz.");
    } finally {
      setQuizLoading(false);
    }
  }

  async function submitQuiz() {
    let score = 0;
    const missedTopics: string[] = [];
    quizQuestions.forEach((q, idx) => {
      if (quizAnswers[idx] === q.correctIndex) score++;
      else missedTopics.push(q.topic);
    });
    setQuizSubmitted(true);
    const res = await api<{ xpEarned: number }>("/ai/quiz/submit", {
      body: {
        subject: quizSubject,
        difficulty: quizDifficulty,
        score,
        total: quizQuestions.length,
        weakTopic: missedTopics[0] || "",
      },
    });
    setQuizXpNote(`Score: ${score}/${quizQuestions.length} · +${res.xpEarned} XP earned`);
    api<QuizAttempt[]>("/quizzes").then(setHistory).catch(() => {});
    onRefreshHome();
  }

  return (
    <div className="space-y-6">
      {/* AI Quiz Generator (Added Feature) */}
      <section className="app-surface rounded-xl p-4 sm:p-5 space-y-5">
        <div>
          <h2 className="text-base font-semibold">AI Quiz Generator</h2>
          <p className="text-xs app-muted mt-0.5">
            Generate a fresh 5-question multiple-choice quiz with explanations and track weak topics.
          </p>
        </div>

        <form onSubmit={generateNewQuiz} className="grid sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium mb-1" htmlFor="quiz-subj">
              Subject
            </label>
            <input
              id="quiz-subj"
              list="quiz-subjects-list"
              className="app-input w-full px-3 py-2 text-sm rounded-lg"
              value={quizSubject}
              onChange={(e) => setQuizSubject(e.target.value)}
              required
            />
            <datalist id="quiz-subjects-list">
              {defaultSubjects.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium mb-1" htmlFor="quiz-topic">
              Topic (optional)
            </label>
            <input
              id="quiz-topic"
              className="app-input w-full px-3 py-2 text-sm rounded-lg"
              placeholder="e.g. Pointers, BCNF"
              value={quizTopic}
              onChange={(e) => setQuizTopic(e.target.value)}
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium mb-1" htmlFor="quiz-diff">
              Difficulty
            </label>
            <select
              id="quiz-diff"
              className="app-input w-full px-3 py-2 text-sm rounded-lg"
              value={quizDifficulty}
              onChange={(e) => setQuizDifficulty(e.target.value)}
            >
              <option>Foundations</option>
              <option>Exam Standard</option>
              <option>Challenge</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={quizLoading}
            className="sm:col-span-2 app-btn-primary py-2 px-4 text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            {quizLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Generate"}
          </button>
        </form>

        {quizError && (
          <p role="alert" className="text-xs text-[var(--danger)] font-medium">
            {quizError}
          </p>
        )}

        {quizQuestions.length > 0 && (
          <div className="space-y-5 pt-4 border-t app-divider">
            {quizQuestions.map((q, qIdx) => {
              const selected = quizAnswers[qIdx];
              const isCorrect = selected === q.correctIndex;
              return (
                <div key={qIdx} className="space-y-2.5 pb-4 border-b app-divider last:border-b-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium leading-snug">
                      <span className="font-mono-tabular app-muted mr-2">{qIdx + 1}.</span>
                      {q.question}
                    </p>
                    <span className="text-[11px] app-muted shrink-0">{q.topic}</span>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {q.options.map((opt, oIdx) => {
                      const picked = selected === oIdx;
                      const showRight = quizSubmitted && oIdx === q.correctIndex;
                      const showWrong = quizSubmitted && picked && !isCorrect;
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          disabled={quizSubmitted}
                          onClick={() =>
                            setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                          }
                          className={`text-left px-3.5 py-2.5 text-xs sm:text-sm rounded-lg border transition-colors ${
                            showRight
                              ? "border-[var(--success)] bg-[var(--success)]/10 font-semibold"
                              : showWrong
                                ? "border-[var(--danger)] bg-[var(--danger)]/10"
                                : picked
                                  ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold"
                                  : "app-divider hover:bg-[var(--surface-subtle)]"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {quizSubmitted && (
                    <p className="text-xs app-muted pt-1 leading-relaxed">
                      <span
                        className={`font-semibold mr-1 ${
                          isCorrect ? "text-[var(--success)]" : "text-[var(--danger)]"
                        }`}
                      >
                        {isCorrect ? "Correct." : "Review:"}
                      </span>
                      {q.explanation}
                    </p>
                  )}
                </div>
              );
            })}

            <div className="flex flex-wrap items-center justify-between gap-3">
              {!quizSubmitted ? (
                <button
                  type="button"
                  disabled={Object.keys(quizAnswers).length < quizQuestions.length}
                  onClick={submitQuiz}
                  className="app-btn-primary px-5 py-2 text-sm font-semibold rounded-lg"
                >
                  Check answers
                </button>
              ) : (
                <span className="text-sm font-semibold text-[var(--success)]">{quizXpNote}</span>
              )}
            </div>
          </div>
        )}

        {history.length > 0 && (
          <div className="pt-4 border-t app-divider space-y-2">
            <h3 className="text-xs font-semibold app-muted">Recent quizzes</h3>
            <div className="divide-y app-divider text-xs">
              {history.slice(0, 4).map((h) => (
                <div key={h.id} className="py-2 flex items-center justify-between gap-3">
                  <div>
                    <span className="font-medium">{h.subject}</span>
                    <span className="app-muted"> · {h.difficulty}</span>
                    {h.weak_topic && (
                      <span className="app-muted"> · Focus next: {h.weak_topic}</span>
                    )}
                  </div>
                  <span className="font-mono-tabular font-semibold shrink-0">
                    {h.score}/{h.total}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Original Vault Games */}
      <div className="grid md:grid-cols-2 gap-4 sm:gap-5">
        <div className="app-surface rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Guess before you peek</h3>
            {guess?.empty ? (
              <p className="text-sm app-muted">No repeated questions available yet.</p>
            ) : (
              <>
                <p className="text-sm leading-relaxed">
                  &ldquo;{guess?.q}&rdquo; How many papers asked this question?
                </p>
                {!guessAnswered && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {Array.from({ length: guess?.maxOption || 3 }, (_, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => submitGuess(i + 1)}
                        className="app-btn-secondary w-11 h-11 text-sm font-mono-tabular font-semibold rounded-lg"
                      >
                        {i + 1}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
            {guessMsg && <p className="text-xs font-medium pt-1">{guessMsg}</p>}
          </div>
          <button
            type="button"
            onClick={loadGuess}
            className="app-btn-secondary w-full sm:w-auto sm:self-start px-3.5 py-2.5 sm:py-2 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Next question
          </button>
        </div>

        <div className="app-surface rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Active-recall flip card</h3>
            <div className="p-4 rounded-lg app-subtle min-h-[104px] flex flex-col justify-center gap-2">
              <p className="text-sm leading-relaxed">
                {flip ? flip.q : "No questions yet."}
              </p>
              {flipped && flip && (
                <p className="text-xs font-medium pt-2 border-t app-divider app-muted">
                  {flip.subject} · Semester {flip.sem} · Asked in {flip.n}{" "}
                  {flip.n === 1 ? "paper" : "papers"}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              className="app-btn-primary flex-1 sm:flex-none px-3.5 py-2.5 sm:py-2 text-xs font-semibold rounded-lg"
            >
              {flipped ? "Hide hint" : "Flip card"}
            </button>
            <button
              type="button"
              disabled={!flip}
              onClick={() => flip && onExplainWithAi(`Explain clearly how to answer: ${flip.q}`)}
              className="app-btn-secondary flex-1 sm:flex-none px-3.5 py-2.5 sm:py-2 text-xs font-semibold rounded-lg"
            >
              Explain with AI
            </button>
            <button
              type="button"
              onClick={nextFlipCard}
              className="app-btn-secondary w-full sm:w-auto px-3.5 py-2.5 sm:py-2 text-xs font-semibold rounded-lg"
            >
              Next card
            </button>
          </div>
        </div>
      </div>

      {/* Boss Battle */}
      <section className="app-surface rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">Boss Battle</h3>
            <p className="text-xs app-muted">
              Up to 10 of the most repeated questions in 15 minutes. +5 XP per mastered question.
            </p>
          </div>
          {bossActive && (
            <span className="text-xl font-semibold font-mono-tabular">
              {formatClock(bossLeft)}
            </span>
          )}
        </div>

        {bossActive ? (
          <div className="space-y-4 pt-2 border-t app-divider">
            <p className="text-xs app-muted font-mono-tabular">
              Question {bossIndex + 1} of {bossList.length} · Score: {bossScore}
            </p>
            <p className="text-base font-medium leading-relaxed">{bossList[bossIndex]?.q}</p>
            <div className="flex flex-col sm:flex-row flex-wrap gap-2">
              <button
                type="button"
                onClick={() => answerBoss(true)}
                className="app-btn-primary w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm font-semibold rounded-lg"
              >
                I can answer this
              </button>
              <button
                type="button"
                onClick={() => answerBoss(false)}
                className="app-btn-secondary w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm font-semibold rounded-lg"
              >
                Not yet
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={startBoss}
              disabled={!counts.length}
              className="app-btn-primary w-full sm:w-auto px-4 py-2.5 text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4" />
              Start battle
            </button>
            {bossResult && <p className="text-sm font-medium">{bossResult}</p>}
          </div>
        )}
      </section>
    </div>
  );
}
