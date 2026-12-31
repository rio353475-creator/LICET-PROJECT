import { useEffect, useState } from "react";
import { Clock, Droplets, Moon, Pause, Play, RotateCcw, Trophy } from "lucide-react";
import { StatRow } from "./HomePanel";
import { api, formatClock, formatDuration } from "../lib/api";
import { parseSemesterSubjects } from "../shared/syllabus";
import type { HomePayload, StudentTab, ThemeLook } from "../types";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const WATER_REMIND_MIN = 45;

function weekdayOf(dayStr: string): number {
  return new Date(`${dayStr}T12:00:00Z`).getUTCDay();
}

function nightKey(): string {
  return new Date(Date.now() - 5 * 3600000 + 330 * 60000).toISOString().slice(0, 10);
}

function isLateBedtime(bed: string): boolean {
  const [h, m] = bed.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return false;
  const now = new Date();
  const since = (t: number) => (t - 17 * 60 + 1440) % 1440;
  const mins = now.getHours() * 60 + now.getMinutes();
  return since(mins) >= since(h * 60 + m) && since(mins) < since(5 * 60);
}

type DashboardPanelProps = {
  home: HomePayload;
  look: ThemeLook;
  onNavigate: (tab: StudentTab) => void;
  onUpdateHome: (next: HomePayload) => void;
  onPatchPrefs: (body: Record<string, unknown>) => Promise<void>;
};

export function DashboardPanel({
  home,
  look,
  onNavigate,
  onUpdateHome,
  onPatchPrefs,
}: DashboardPanelProps) {
  const [timerBusy, setTimerBusy] = useState(false);

  // Live ticking elapsed seconds while study timer runs
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!home.study.running) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [home.study.running]);

  const liveSeconds =
    home.study.running && home.study.startedAt
      ? Math.max(0, (Date.now() - home.study.startedAt) / 1000)
      : 0;
  void tick;

  // Pomodoro Focus Session
  const deptSubjects =
    home.me.dept && home.me.sem
      ? parseSemesterSubjects(home.me.dept, home.me.sem)
          .filter((s) => !s.title.toLowerCase().includes("laboratory"))
          .map((s) => s.title)
      : [];
  const [focusPreset, setFocusPreset] = useState<25 | 50>(25);
  const [focusSubject, setFocusSubject] = useState(deptSubjects[0] || "General Study");
  const [focusLeft, setFocusLeft] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);
  const [focusMessage, setFocusMessage] = useState("");

  useEffect(() => {
    if (!focusRunning) return;
    const id = window.setInterval(() => {
      setFocusLeft((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          api<{ xpEarned: number; home: HomePayload }>("/focus/complete", {
            body: { subject: focusSubject, minutes: focusPreset },
          })
            .then((res) => {
              onUpdateHome(res.home);
              setFocusMessage(`Focus session logged: +${res.xpEarned} XP`);
            })
            .catch(() => {
              setFocusMessage("Session ended, but could not save to server.");
            });
          return focusPreset * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusRunning, focusPreset, focusSubject, onUpdateHome]);

  async function toggleStudyTimer() {
    setTimerBusy(true);
    try {
      const next = await api<HomePayload>("/study/toggle", { body: {} });
      onUpdateHome(next);
    } finally {
      setTimerBusy(false);
    }
  }

  async function logWater() {
    const res = await api<{ n: number; at: number }>("/water", { body: {} });
    onUpdateHome({ ...home, water: res });
  }

  async function muteSleepTonight() {
    await api("/sleep/quiet", { body: {} });
    onUpdateHome({ ...home, me: { ...home.me, quietDay: nightKey() } });
  }

  const todayDisplaySecs = home.study.todaySeconds + (home.study.running ? liveSeconds : 0);
  const goalPct = Math.min(100, (todayDisplaySecs / 3600 / home.me.goal) * 100);
  const maxDaySecs = Math.max(3600, ...home.study.last7.map((d) => d.seconds));

  const idleWaterMin = Math.floor((Date.now() - home.water.at) / 60000);
  const waterDue = idleWaterMin >= WATER_REMIND_MIN;
  const bed = home.me.bed || "23:00";
  const isLate = isLateBedtime(bed);
  const showLateAlert = isLate && home.me.quietDay !== nightKey();

  return (
    <div className="space-y-6">
      <h1 className="page-title">Dashboard</h1>
      <StatRow home={home} />

      {/* Main row: Daily Goal + Live Study Timer + Pomodoro */}
      <div className="grid lg:grid-cols-12 gap-4 sm:gap-5">
        <div className="lg:col-span-7 app-surface rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4 sm:gap-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="text-base font-semibold inline-flex items-center gap-2"><span className="ico ico-planner"><Trophy className="w-4 h-4" /></span>Today&apos;s study progress</h2>
              <span className="text-xs font-mono-tabular app-muted">
                {formatDuration(todayDisplaySecs)} / {home.me.goal}h goal
                {goalPct >= 100 ? " · Goal reached" : ""}
              </span>
            </div>
            <div className="h-2.5 rounded-full app-subtle overflow-hidden">
              <div
                className="h-full bg-[var(--accent)] rounded-full transition-all duration-300"
                style={{ width: `${goalPct}%` }}
              />
            </div>
          </div>

          <div className="pt-4 border-t app-divider flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs app-muted">Session timer</p>
              <p className="text-2xl font-semibold font-mono-tabular mt-0.5">
                {home.study.running ? formatClock(liveSeconds) : formatDuration(todayDisplaySecs)}
              </p>
              <p className="text-xs app-muted mt-1 tabular-nums">
                Last 7 days: {formatDuration(home.study.weekSeconds)} · All time:{" "}
                {formatDuration(home.study.allSeconds)}
              </p>
            </div>
            <button
              type="button"
              disabled={timerBusy}
              onClick={toggleStudyTimer}
              className="app-btn-primary w-full sm:w-auto px-4 py-2.5 text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              {home.study.running ? (
                <>
                  <Pause className="w-4 h-4" />
                  Stop studying
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  Start studying
                </>
              )}
            </button>
          </div>

          {/* 7-day chart */}
          <div className="pt-4 border-t app-divider">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium app-muted">Study hours · Last 7 days</span>
              <span className="text-xs font-medium tabular-nums">
                Streak: {home.study.streak} {home.study.streak === 1 ? "day" : "days"}
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1 sm:gap-2 items-end text-center">
              {home.study.last7.map((d) => {
                const heightPct = Math.max(4, (d.seconds / maxDaySecs) * 100);
                return (
                  <div key={d.day} className="flex flex-col items-center gap-1.5">
                    <div className="w-full h-20 flex items-end justify-center rounded-md app-subtle p-1">
                      <div
                        className={`w-full rounded-sm transition-all ${
                          d.studied ? "study-bar" : "bg-[var(--border-hairline)]"
                        }`}
                        style={{ height: `${d.seconds > 0 ? heightPct : 4}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-medium">
                      {WEEKDAYS[weekdayOf(d.day)]}
                    </span>
                    <span className="text-[10px] font-mono-tabular app-muted">
                      {(d.seconds / 3600).toFixed(1)}h
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Pomodoro Focus Block (added feature) */}
        <div className="lg:col-span-5 app-surface rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold inline-flex items-center gap-2">
                <Clock className="w-4 h-4 app-muted" />
                Focus timer
              </h2>
              <span className="text-xs font-mono-tabular app-muted">
                {home.study.focusMinutesToday}m today
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg app-subtle">
              {([25, 50] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={focusRunning}
                  onClick={() => {
                    setFocusPreset(preset);
                    setFocusLeft(preset * 60);
                    setFocusMessage("");
                  }}
                  className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors ${
                    focusPreset === preset
                      ? "bg-[var(--surface)] text-[var(--ink)] shadow-sm"
                      : "app-muted hover:text-[var(--ink)]"
                  }`}
                >
                  {preset} min block
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs app-muted mb-1" htmlFor="focus-subject">
                Focus subject
              </label>
              <input
                id="focus-subject"
                list="focus-subject-list"
                className="app-input w-full px-3 py-2 rounded-lg text-sm"
                value={focusSubject}
                onChange={(e) => setFocusSubject(e.target.value)}
                disabled={focusRunning}
              />
              <datalist id="focus-subject-list">
                {deptSubjects.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="py-4 text-center border-y app-divider">
            <div className="text-3xl sm:text-4xl font-semibold font-mono-tabular tracking-tight">
              {formatClock(focusLeft)}
            </div>
            <p className="text-xs app-muted mt-1">
              {focusRunning ? "Deep work in progress" : `Completing awards +${focusPreset} XP`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFocusMessage("");
                setFocusRunning((r) => !r);
              }}
              className="app-btn-primary flex-1 py-2.5 px-4 text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2"
            >
              {focusRunning ? (
                <>
                  <Pause className="w-4 h-4" /> Pause
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" /> Start focus
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setFocusRunning(false);
                setFocusLeft(focusPreset * 60);
              }}
              aria-label="Reset focus timer"
              className="app-btn-secondary w-11 h-11 sm:w-auto sm:h-auto sm:p-2.5 rounded-lg grid place-items-center shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
          {focusMessage && <p className="text-xs text-[var(--success)] font-medium">{focusMessage}</p>}
        </div>
      </div>

      {/* Wellness Checks (always highlighted in Night mode, accessible calmly below) */}
      <div className={`grid md:grid-cols-2 gap-4 sm:gap-5 ${look === "gamer" ? "" : "opacity-95"}`}>
        <div
          className={`app-surface rounded-xl p-4 sm:p-5 space-y-3 ${
            waterDue && look === "gamer" ? "ring-2 ring-[var(--accent)]" : ""
          }`}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold inline-flex items-center gap-2">
              <span className="ico ico-profile"><Droplets className="w-4 h-4" /></span>
              Hydration check
            </h3>
            <span className="text-xs font-mono-tabular app-muted">
              {home.water.n} {home.water.n === 1 ? "glass" : "glasses"}
            </span>
          </div>
          <p className="text-xs app-muted">
            {waterDue
              ? "Time to drink a glass of water before your next chapter."
              : `Next gentle reminder in ${WATER_REMIND_MIN - idleWaterMin} min.`}
          </p>
          <button
            type="button"
            onClick={logWater}
            className="app-btn-secondary w-full sm:w-auto px-3.5 py-2.5 sm:py-2 text-xs font-semibold rounded-lg"
          >
            I drank a glass
          </button>
        </div>

        <div className="app-surface rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-sm font-semibold inline-flex items-center gap-2">
              <Moon className="w-4 h-4 app-muted" />
              Sleep check
            </h3>
            <input
              type="time"
              aria-label="My bedtime"
              className="app-input px-2.5 py-1 text-xs rounded-md font-mono-tabular"
              value={bed}
              onChange={(e) => {
                if (e.target.value) onPatchPrefs({ bed: e.target.value });
              }}
            />
          </div>
          <p className="text-xs app-muted">
            {showLateAlert
              ? "It's past your bedtime. Rest consolidates memory for exams."
              : isLate
                ? "Reminder muted for tonight. Rest when you finish."
                : "You are within your planned study hours."}
          </p>
          {showLateAlert && (
            <button
              type="button"
              onClick={muteSleepTonight}
              className="app-btn-secondary px-3.5 py-2 text-xs font-semibold rounded-lg"
            >
              Mute reminder tonight
            </button>
          )}
        </div>
      </div>

      {/* Bottom row: Exam Date, Leaderboard, Recent Visitors */}
      <div className="grid md:grid-cols-3 gap-4 sm:gap-5">
        <div className="app-surface rounded-xl p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-semibold">Exam countdown</h3>
          <p className="text-xs app-muted">Set your target exam date to personalize your AI planner.</p>
          <input
            type="date"
            aria-label="Exam date"
            className="app-input w-full px-3 py-2 text-sm rounded-lg"
            value={home.me.exam || ""}
            onChange={(e) => onPatchPrefs({ exam: e.target.value })}
          />
          <button
            type="button"
            onClick={() => onNavigate("planner")}
            className="app-btn-secondary w-full py-2.5 sm:py-2 px-3 text-xs font-semibold rounded-lg"
          >
            Open AI Exam Planner
          </button>
        </div>

        <div className="app-surface rounded-xl p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-semibold">Leaderboard</h3>
          {home.board.length === 0 ? (
            <p className="text-xs app-muted">No students yet.</p>
          ) : (
            <ol className="divide-y app-divider text-sm">
              {home.board.map((row, idx) => (
                <li key={`${row.name}-${idx}`} className="py-2 flex items-center justify-between gap-2">
                  <span className="truncate">
                    <span className="font-mono-tabular app-muted mr-2">{idx + 1}.</span>
                    {row.name}
                  </span>
                  <span className="font-mono-tabular text-xs font-medium shrink-0">
                    {row.xp} XP
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="app-surface rounded-xl p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-semibold">Recent visitors</h3>
          {home.visitors.length === 0 ? (
            <p className="text-xs app-muted">Only students who opt in appear here.</p>
          ) : (
            <ul className="divide-y app-divider text-xs space-y-1">
              {home.visitors.slice(0, 5).map((v, idx) => (
                <li key={`${v.name}-${idx}`} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium truncate text-[var(--ink)]">{v.name}</div>
                    <div className="app-muted truncate">{v.dept}</div>
                  </div>
                  <span className="app-muted shrink-0 font-mono-tabular">
                    {new Date(v.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
