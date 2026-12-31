import { useEffect, useState } from "react";
import { ArrowRight, Loader2, Sparkles } from "lucide-react";
import { Ic, type IcName } from "./Ic";
import { StudentIdCard } from "./StudentIdCard";
import { SystemWindow } from "./SystemWindow";
import { api } from "../lib/api";
import type { HomePayload, StudentTab, StudyCoachBriefing } from "../types";

const CAMPUS_GAMER = "/assets/aistudio/Gothic_Loyola-ICAM_Under_Shadowed_Skies_ba4211a1.png";
const CAMPUS_LEARNER = "/src/assets/images/licet_learner_campus_1798627619586.jpg";

export const TITLES = [
  "E-Rank Novice",
  "D-Rank Apprentice",
  "C-Rank Challenger",
  "B-Rank Scholar",
  "A-Rank Elite",
  "S-Rank Monarch",
];

export const titleOf = (level: number) =>
  TITLES[Math.min(TITLES.length - 1, Math.floor((level - 1) / 3))];

type P = { home: HomePayload; onNavigate: (t: StudentTab) => void };

const Head = ({ icon, text }: { icon: IcName; text: string }) => (
  <h2 className="flex items-center gap-2 font-semibold text-sm">
    <Ic n={icon} />
    {text}
  </h2>
);

const Bar = ({ pct, gold }: { pct: number; gold?: boolean }) => (
  <div className={`xp-track ${gold ? "gold-track" : ""}`}>
    <div style={{ width: `${Math.min(100, pct)}%` }} />
  </div>
);

export function StatRow({ home }: { home: HomePayload }) {
  const { xp, study } = home;
  return (
    <div className="stagger-in grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
      <div className="app-surface gold rounded-lg p-3.5 sm:p-4">
        <div className="flex items-center gap-3">
          <Ic n="shield" lg />
          <div className="min-w-0">
            <p className="text-xs app-muted">Level</p>
            <p className="big text-[var(--gold)]">Lv. {xp.level}</p>
            <p className="text-xs truncate">{titleOf(xp.level)}</p>
          </div>
        </div>
        <Bar pct={xp.inLevel / 4} gold />
        <p className="text-[11px] font-mono-tabular text-right app-muted">{xp.inLevel} / 400 XP</p>
      </div>

      <div className="app-surface rounded-lg p-3.5 sm:p-4 flex items-center gap-2.5 sm:gap-3">
        <Ic n="bolt" lg />
        <div className="min-w-0">
          <p className="text-xs app-muted">Total Power (XP)</p>
          <p className="big">
            {xp.total} <span className="text-xs font-medium app-muted">XP</span>
          </p>
        </div>
      </div>

      <div className="app-surface gold rounded-lg p-3.5 sm:p-4 flex items-center gap-2.5 sm:gap-3">
        <Ic n="flame" lg />
        <div className="min-w-0">
          <p className="text-xs app-muted">Streak</p>
          <p className="big text-[var(--gold)]">
            {study.streak} {study.streak === 1 ? "Day" : "Days"}
          </p>
          <p className="text-xs app-muted truncate">Keep the chain alive</p>
        </div>
      </div>

      <div className="app-surface rounded-lg p-3.5 sm:p-4 flex items-center gap-2.5 sm:gap-3">
        <Ic n="clock" lg />
        <div className="min-w-0">
          <p className="text-xs app-muted">Total Study Time</p>
          <p className="big">
            {(study.allSeconds / 3600).toFixed(1)} <span className="text-sm app-muted">hrs</span>
          </p>
        </div>
      </div>
    </div>
  );
}

function computeExamCountdown(examDate: string | null) {
  if (!examDate) return null;
  const targetMs = Date.parse(`${examDate}T09:00:00`);
  if (Number.isNaN(targetMs)) return null;
  const diff = Math.max(0, targetMs - Date.now());
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);
  return { days, hours, minutes, seconds, finished: diff === 0 };
}

export function HomePanel({
  home,
  onNavigate,
  gamer,
  soundEnabled,
  onToggleSound,
  onPreviewLevelUp,
}: P & {
  gamer: boolean;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onPreviewLevelUp?: () => void;
}) {
  const { me, study, att, announcements } = home;
  const isAdminAssigned = Boolean(home.examMeta?.assignedByAdmin && home.examMeta?.date);
  const assignedExamDate = isAdminAssigned ? home.examMeta!.date! : null;
  const assignedExamTitle = home.examMeta?.title || "Official Exam";

  const [countdown, setCountdown] = useState(() => computeExamCountdown(assignedExamDate));

  useEffect(() => {
    setCountdown(computeExamCountdown(assignedExamDate));
    if (!assignedExamDate) return;
    const id = window.setInterval(() => {
      setCountdown(computeExamCountdown(assignedExamDate));
    }, 1000);
    return () => window.clearInterval(id);
  }, [assignedExamDate]);

  const days = study.last7;
  const max = Math.max(3, Math.ceil(Math.max(...days.map((d) => d.seconds / 3600))));
  const pts = days.map((d, i) => [30 + i * 60, 110 - (d.seconds / 3600 / max) * 100]);
  const line = pts.map((p) => p.join(",")).join(" ");
  const goalPct = Math.round(Math.min(100, (study.todaySeconds / 3600 / Math.max(1, me.goal)) * 100));

  const [coachBusy, setCoachBusy] = useState(false);
  const [coachError, setCoachError] = useState("");
  const [briefing, setBriefing] = useState<StudyCoachBriefing | null>(null);

  async function loadCoachBriefing() {
    setCoachBusy(true);
    setCoachError("");
    try {
      const res = await api<{ briefing: StudyCoachBriefing }>("/ai/study-coach", { body: {} });
      setBriefing(res.briefing);
    } catch (err) {
      setCoachError(
        err instanceof Error ? err.message : "Could not generate your AI study briefing right now."
      );
    } finally {
      setCoachBusy(false);
    }
  }

  const quick: Array<[StudentTab, string]> = [
    ["papers", "Papers"],
    ["practice", "Practice"],
    ["flashcards", "Flashcards"],
    ["assignments", "Tasks"],
    ["marks", "GPA Calc"],
    ["ai", "Ask AI"],
  ];

  const pad2 = (n: number) => String(n).padStart(2, "0");

  return (
    <div className="space-y-4">
      <section className="hero gold-frame gold-shimmer-card">
        <div className="absolute inset-0 overflow-hidden rounded-[inherit] pointer-events-none">
          <img
            src={CAMPUS_GAMER}
            alt="Gothic Loyola-ICAM College of Engineering and Technology campus"
            className="hero-art campus-ken-burns campus-gamer-img"
          />
          <img
            src={CAMPUS_LEARNER}
            alt="Sunlit Loyola-ICAM College of Engineering and Technology campus courtyard"
            referrerPolicy="no-referrer"
            className="hero-art campus-ken-burns campus-learner-img"
          />
        </div>
        <div className="relative z-10 w-full p-4 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5 min-w-0">
          <div className="min-w-0 flex-1 flex flex-col justify-center">
            <p className="hero-serif text-base sm:text-xl font-medium opacity-85 tracking-tight">Welcome back,</p>
            <p className="hero-serif text-2xl sm:text-5xl font-extrabold tracking-tight flex flex-wrap items-center gap-2 sm:gap-3 break-words mt-0.5">
              {me.name}
              <Ic n="crown" />
            </p>
            <p className="hero-serif text-sm sm:text-base font-medium mt-1.5 sm:mt-2 text-white/80 tracking-wide">
              Learn. Level up. Shine.
            </p>

            {/* Classic transparent live Exam Countdown — shown ONLY once Admin assigns the exam date */}
            {isAdminAssigned && countdown && assignedExamDate && (
              <div className="hero-countdown-strip mt-4 sm:mt-5 max-w-xl">
                <div className="gold-line-top gold-line-animated mb-3 opacity-80" />
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] uppercase tracking-[0.16em] font-semibold">
                    <span className="inline-flex items-center gap-1.5 text-[#fde047]">
                      <span className="live-pulse-dot" />
                      {assignedExamTitle}
                    </span>
                    <span className="text-white/75 font-mono-tabular">
                      {new Date(`${assignedExamDate}T12:00`).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate("planner")}
                    className="hero-transparent-link text-xs font-semibold text-[#fde047] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Open planner →
                  </button>
                </div>

                <div className="hero-countdown-digits font-mono-tabular">
                  {(
                    [
                      [pad2(countdown.days), "Days"],
                      [pad2(countdown.hours), "Hours"],
                      [pad2(countdown.minutes), "Minutes"],
                      [pad2(countdown.seconds), "Seconds"],
                    ] as const
                  ).map(([val, unit], idx) => (
                    <div key={unit} className="flex items-center gap-2 sm:gap-3.5">
                      {idx > 0 && (
                        <span className="text-[#fde047]/65 font-light text-xl sm:text-3xl leading-none select-none">
                          :
                        </span>
                      )}
                      <div className="hero-countdown-cell">
                        <span className="text-2xl sm:text-4xl font-bold text-white leading-none tracking-tight">
                          {val}
                        </span>
                        <span className="text-[9px] sm:text-[10px] uppercase tracking-[0.16em] text-[#fde047]/90 mt-1 font-medium">
                          {unit}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Hanging Draggable 1-Click Flip Student ID Card */}
          <div className="shrink-0 flex justify-center md:justify-end self-center md:self-start -mt-1 md:-mt-4">
            <StudentIdCard me={me} compact />
          </div>
        </div>
      </section>

      {gamer && (
        <SystemWindow
          home={home}
          onNavigate={onNavigate}
          soundEnabled={soundEnabled}
          onToggleSound={onToggleSound}
          onPreviewLevelUp={onPreviewLevelUp}
        />
      )}

      {/* AI Daily Study Coach Card */}
      <section className="app-surface gold gold-card rounded-xl overflow-hidden">
        <div className="gold-line-top" />
        <div className="p-3.5 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <Ic n="ai" lg />
              <div className="min-w-0">
                <h2 className="font-semibold text-sm flex items-center gap-1.5">
                  AI Daily Study Coach
                  <Sparkles className="w-3.5 h-3.5 text-[var(--gold)] shrink-0" />
                </h2>
                <p className="text-xs app-muted leading-snug">
                  Personalized briefing from your streak, attendance, pending tasks, and repeated exam questions.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={coachBusy || !home.aiReady}
              onClick={() => void loadCoachBriefing()}
              className="app-btn-primary w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              {coachBusy ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  {briefing ? "Refresh briefing" : "Generate daily briefing"}
                </>
              )}
            </button>
          </div>

          {!home.aiReady && (
            <p className="text-xs app-muted border-t app-divider pt-3">
              AI tools require a server-side <span className="font-mono-tabular font-semibold">GEMINI_API_KEY</span> environment secret. Configure it in your workspace secrets settings and reload to enable tutoring, coaching, quizzes, and live translate.
            </p>
          )}

          {coachError && (
            <p role="alert" className="text-xs text-[var(--danger)] font-medium pt-1">
              {coachError}
            </p>
          )}

          {briefing && (
            <div className="pt-3 border-t app-divider space-y-3">
              <div>
                <p className="font-display text-lg font-bold text-[var(--gold)]">{briefing.headline}</p>
                <p className="text-sm app-muted mt-1 leading-relaxed">{briefing.focusMessage}</p>
              </div>
              <div className="grid md:grid-cols-3 gap-2.5">
                {briefing.actions.map((act, i) => (
                  <button
                    key={`${act.tab}-${i}`}
                    type="button"
                    onClick={() => onNavigate(act.tab)}
                    className="app-subtle border app-divider hover:border-[var(--gold)] rounded-xl p-3 text-left transition-all cursor-pointer group"
                  >
                    <p className="text-xs font-semibold flex items-center justify-between gap-2">
                      <span className="truncate">{act.title}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0 text-[var(--gold)] transition-transform group-hover:translate-x-0.5" />
                    </p>
                    <p className="text-[11px] app-muted mt-1 leading-snug">{act.reason}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      <StatRow home={home} />

      <div className="grid xl:grid-cols-2 gap-4 stagger-in">
        <div className="app-surface rounded-lg p-4">
          <div className="flex justify-between items-center gap-2">
            <Head icon="dashboard" text="Weekly Study Curve" />
            <button
              type="button"
              className="pill-action"
              onClick={() => onNavigate("dashboard")}
            >
              Timer &amp; stats →
            </button>
          </div>
          <svg
            viewBox="0 0 420 135"
            className="w-full mt-3"
            role="img"
            aria-label="Study hours, last 7 days"
          >
            {[0, 1, 2, 3].map((i) => (
              <g key={i}>
                <line
                  x1="30"
                  x2="400"
                  y1={110 - (i * 100) / 3}
                  y2={110 - (i * 100) / 3}
                  stroke="var(--border-hairline)"
                />
                <text x="0" y={114 - (i * 100) / 3} fontSize="10" fill="currentColor" opacity="0.7">
                  {Math.round((max * i) / 3)}h
                </text>
              </g>
            ))}
            <polygon points={`30,110 ${line} 390,110`} fill="var(--accent)" opacity=".18" />
            <polyline points={line} fill="none" stroke="var(--accent)" strokeWidth="2.2" />
            {pts.map(([x, y], i) => (
              <g key={days[i].day}>
                <circle cx={x} cy={y} r="4" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" />
                <text x={x} y="130" textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.75">
                  {new Date(`${days[i].day}T12:00`).toLocaleDateString("en-GB", { weekday: "short" })}
                </text>
              </g>
            ))}
          </svg>
        </div>

        <div className="app-surface gold rounded-lg p-4">
          <Head icon="bolt" text="Quick Access" />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 mt-3">
            {quick.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                className="quick"
              >
                <Ic n={id as IcName} lg />
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4 stagger-in">
        <button
          type="button"
          className="app-surface rounded-lg p-4 text-left"
          onClick={() => onNavigate("attendance")}
        >
          <Head icon="attendance" text="Attendance & Simulator" />
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3.5 sm:gap-4 mt-3">
            <span
              className="ring"
              style={{
                background: `conic-gradient(var(--accent) ${att.pct ?? 0}%, var(--surface-subtle) 0)`,
              }}
            >
              <span>{att.pct === null ? "—" : `${att.pct}%`}</span>
            </span>
            <span className="text-sm flex-1 min-w-0">
              Present
              <br />
              <span className="font-mono-tabular font-semibold">
                {att.came} / {att.held}
              </span>{" "}
              classes
              <Bar pct={att.pct ?? 0} />
            </span>
          </div>
        </button>

        <div className="app-surface rounded-lg p-4 flex flex-col justify-between">
          <div>
            <Head icon="trophy" text="Today's Goal" />
            <p className="text-sm mt-3">
              Target: <b className="font-mono-tabular">{me.goal} hours</b>
            </p>
            <div className="flex items-center gap-3 mt-2">
              <div className="flex-1">
                <Bar pct={goalPct} gold />
              </div>
              <span className="font-mono-tabular text-xs font-semibold">{goalPct}%</span>
            </div>
          </div>
          <div className="flex items-center justify-between pt-3 mt-3 border-t app-divider text-xs">
            <span className="app-muted">Water: {home.water.n} glasses</span>
            <button
              type="button"
              className="text-[var(--accent)] font-semibold hover:underline"
              onClick={() => onNavigate("dashboard")}
            >
              Log &amp; focus →
            </button>
          </div>
        </div>

        <div className="app-surface rounded-lg p-4 space-y-2.5">
          <Head icon="megaphone" text="System Announcements" />
          {announcements.length === 0 ? (
            <p className="text-xs app-muted">No announcements right now.</p>
          ) : (
            <div className="space-y-2.5 max-h-36 overflow-y-auto pr-1">
              {announcements.slice(0, 3).map((a) => (
                <div key={a.id} className="text-xs border-b app-divider pb-2 last:border-b-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <p className="font-semibold text-[var(--ink)]">{a.title}</p>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold border border-[var(--gold)]/40 bg-[var(--gold-soft)] text-[var(--ink)] shrink-0">
                      {a.dept || "Entire College"}
                    </span>
                  </div>
                  <p className="app-muted mt-0.5 leading-relaxed">{a.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
