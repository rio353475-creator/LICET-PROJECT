import { useEffect, useState } from "react";
import { CalendarDays, Loader2 } from "lucide-react";
import { api } from "../lib/api";
import type { HomePayload, StudyPlan } from "../types";

type PlannerPanelProps = {
  home: HomePayload;
  onRefreshHome: () => void;
};

const KIND_LABELS: Record<string, string> = {
  concept: "Concept",
  practice: "Practice",
  revision: "Revision",
  mock: "Mock check",
};

export function PlannerPanel({ home, onRefreshHome }: PlannerPanelProps) {
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  const [sem, setSem] = useState(home.me.sem || 2);
  const [examDate, setExamDate] = useState(
    home.me.exam || new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10)
  );
  const [dailyHours, setDailyHours] = useState(home.me.goal || 2);
  const [customSubjects, setCustomSubjects] = useState("");

  useEffect(() => {
    api<{ plan: StudyPlan | null }>("/planner")
      .then((res) => setPlan(res.plan))
      .finally(() => setLoading(false));
  }, []);

  async function generatePlan(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setGenerating(true);
    try {
      const res = await api<{ plan: StudyPlan }>("/planner/generate", {
        body: { sem, examDate, dailyHours, subjects: customSubjects },
      });
      setPlan(res.plan);
      onRefreshHome();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate study plan.");
    } finally {
      setGenerating(false);
    }
  }

  async function toggleTask(taskId: string, done: boolean) {
    const res = await api<{ plan: StudyPlan }>("/planner/tasks", {
      method: "PATCH",
      body: { taskId, done },
    });
    setPlan(res.plan);
    onRefreshHome();
  }

  const allTasks = plan ? plan.days.flatMap((d) => d.tasks) : [];
  const doneCount = allTasks.filter((t) => t.done).length;
  const pct = allTasks.length ? Math.round((doneCount / allTasks.length) * 100) : 0;

  return (
    <div className="space-y-5 sm:space-y-6">
      <section className="app-surface rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold inline-flex items-center gap-2">
              <CalendarDays className="w-4 h-4 app-muted" />
              AI Exam Study Planner
            </h2>
            <p className="text-xs app-muted mt-0.5">
              Builds a realistic day-by-day schedule around your exam date, daily goal, and
              unmastered repeated questions.
            </p>
          </div>
        </div>

        <form onSubmit={generatePlan} className="grid sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1" htmlFor="plan-sem">
              Semester
            </label>
            <select
              id="plan-sem"
              className="app-input w-full px-3 py-2 text-sm rounded-lg"
              value={sem}
              onChange={(e) => setSem(Number(e.target.value))}
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  Sem {n}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium mb-1" htmlFor="plan-date">
              Exam date
            </label>
            <input
              id="plan-date"
              type="date"
              className="app-input w-full px-3 py-2 text-sm rounded-lg"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              required
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1" htmlFor="plan-hours">
              Hours / day
            </label>
            <select
              id="plan-hours"
              className="app-input w-full px-3 py-2 text-sm rounded-lg"
              value={dailyHours}
              onChange={(e) => setDailyHours(Number(e.target.value))}
            >
              {[1, 2, 3, 4, 5, 6].map((h) => (
                <option key={h} value={h}>
                  {h}h
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium mb-1" htmlFor="plan-subjects">
              Focus subjects (optional)
            </label>
            <input
              id="plan-subjects"
              className="app-input w-full px-3 py-2 text-sm rounded-lg"
              placeholder="Comma-separated"
              value={customSubjects}
              onChange={(e) => setCustomSubjects(e.target.value)}
            />
          </div>
          <button
            type="submit"
            disabled={generating}
            className="sm:col-span-2 app-btn-primary py-2.5 sm:py-2 px-4 text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            {generating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : plan ? (
              "Rebuild"
            ) : (
              "Build plan"
            )}
          </button>
        </form>

        {error && (
          <p role="alert" className="text-xs text-[var(--danger)] font-medium">
            {error}
          </p>
        )}
      </section>

      {loading ? (
        <div className="app-surface rounded-xl p-8 text-center text-sm app-muted">
          Loading your study plan...
        </div>
      ) : !plan ? (
        <div className="app-surface rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-medium">No roadmap created yet</p>
          <p className="text-xs app-muted">
            Pick your exam date above and click Build plan to generate a personalized schedule.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="app-surface rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold">{plan.title}</h3>
                <p className="text-xs app-muted mt-0.5 tabular-nums">
                  Target date: {plan.examDate} · {doneCount} of {allTasks.length} tasks done (+8 XP
                  each)
                </p>
              </div>
              <span className="text-sm font-semibold font-mono-tabular">{pct}%</span>
            </div>
            <div className="h-2 rounded-full app-subtle overflow-hidden">
              <div
                className="h-full bg-[var(--accent)] transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {plan.days.map((day) => {
              const dayDone = day.tasks.filter((t) => t.done).length;
              return (
                <article key={day.dayNumber} className="app-surface rounded-xl p-4 sm:p-5 space-y-3">
                  <div className="flex items-baseline justify-between gap-2 border-b app-divider pb-2.5">
                    <div>
                      <h4 className="text-sm font-semibold">{day.label}</h4>
                      <p className="text-xs app-muted">{day.focus}</p>
                    </div>
                    <span className="text-xs font-mono-tabular app-muted shrink-0">
                      {dayDone}/{day.tasks.length}
                    </span>
                  </div>

                  <ul className="space-y-2">
                    {day.tasks.map((task) => (
                      <li key={task.id}>
                        <label className="flex items-start gap-3 py-1 cursor-pointer text-sm">
                          <input
                            type="checkbox"
                            className="w-4 h-4 mt-1 shrink-0"
                            checked={task.done}
                            onChange={(e) => toggleTask(task.id, e.target.checked)}
                          />
                          <div className="min-w-0 flex-1">
                            <span className={task.done ? "line-through app-muted" : ""}>
                              {task.title}
                            </span>
                            <div className="text-xs app-muted font-mono-tabular mt-0.5">
                              {task.minutes}m · {KIND_LABELS[task.kind] || task.kind}
                            </div>
                          </div>
                        </label>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
