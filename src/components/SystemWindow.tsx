import { Sparkles, Volume2, VolumeX } from "lucide-react";
import type { HomePayload, StudentTab } from "../types";
import { titleOf } from "./HomePanel";
import { QuestsPanel } from "./ExtraPanels";

export const RANK_CREST_IMG: Partial<Record<string, string>> = {
  E: "/assets/aistudio/Neon_Purple_Rank_E_Emblem_f4d70483.png",
  D: "/assets/aistudio/Icy_Blue_D_Rank_Crest_0fd515b1.png",
};

export function RankCrest({
  rank,
  size = "md",
  staticMode = false,
}: {
  rank: string;
  size?: "md" | "lg";
  staticMode?: boolean;
}) {
  const imgSrc = RANK_CREST_IMG[rank];
  const isSRank = rank === "S";
  const auraClass = rank === "E" ? "rank-aura-e" : rank === "D" ? "rank-aura-d" : isSRank ? "rank-aura-s" : "rank-aura-default";
  const dims = size === "lg" ? "w-28 h-28" : "w-24 h-24";

  if (imgSrc) {
    return (
      <div
        className={`rank-crest-wrap ${dims} ${auraClass} ${staticMode ? "rank-crest-static" : ""}`}
        aria-label={`${rank}-Rank emblem`}
      >
        <span className="rank-ember rank-ember-1" aria-hidden="true" />
        <span className="rank-ember rank-ember-2" aria-hidden="true" />
        <span className="rank-ember rank-ember-3" aria-hidden="true" />
        <img src={imgSrc} alt={`${rank}-Rank crest`} className="rank-crest-game-img" />
        <div className={`rank-crest-learner sys-rank ${isSRank ? "rank-s" : ""}`}>
          <span>{rank}</span>
          <small>Rank</small>
        </div>
      </div>
    );
  }

  return (
    <div className={`sys-rank ${isSRank ? "rank-s" : ""} ${staticMode ? "rank-crest-static" : ""}`}>
      <span>{rank}</span>
      <small>Rank</small>
    </div>
  );
}

export function SystemWindow({
  home,
  onNavigate,
  soundEnabled = true,
  onToggleSound,
  onPreviewLevelUp,
}: {
  home: HomePayload;
  onNavigate: (t: StudentTab) => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onPreviewLevelUp?: () => void;
}) {
  const { me, xp, study, att } = home;
  const rankIdx = Math.min(5, Math.floor((xp.level - 1) / 3));
  const rank = ["E", "D", "C", "B", "A", "S"][rankIdx];

  const hpPct = att.pct === null ? 100 : Math.min(100, Math.round(att.pct));
  const mpPct = Math.min(100, Math.round((study.todaySeconds / 3600 / Math.max(1, me.goal)) * 100));
  const xpPct = Math.min(100, Math.round((xp.inLevel / 400) * 100));

  return (
    <section
      className="sys sys-scan-sweep grid lg:grid-cols-12 gap-4 sm:gap-5 p-3.5 sm:p-5"
      aria-label="Status and daily quests"
    >
      {/* Left: Hunter Status */}
      <div className="lg:col-span-6 space-y-3.5 sm:space-y-4 min-w-0">
        <h2 className="sys-title mb-2 sm:mb-3.5">Status</h2>

        <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-center sm:items-start">
          <div className="shrink-0 flex justify-center">
            <RankCrest rank={rank} size="md" />
          </div>

          <div className="w-full flex-1 min-w-0 space-y-2 text-sm">
            <div className="text-center sm:text-left space-y-0.5">
              <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2">
                <span className="font-bold text-base sm:text-[17px] leading-tight break-words">
                  {me.name}
                </span>
                <span className="font-mono-tabular text-[11px] font-bold px-2 py-0.5 rounded-md border border-[var(--gold)]/60 bg-[var(--gold-soft)] text-[var(--gold)] shrink-0">
                  Lv. {xp.level}
                </span>
              </div>
              <p className="text-xs app-muted leading-snug">
                {titleOf(xp.level)} · {me.dept || "Department not set"}
                {me.sem ? ` · Sem ${me.sem}` : ""}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 pt-1 text-xs font-mono-tabular">
              <div>
                <div className="flex justify-between items-center">
                  <span className="text-[var(--success)] font-semibold">HP · Attendance</span>
                  <span className="font-semibold">{att.pct === null ? "—" : `${att.pct}%`}</span>
                </div>
                <div className="xp-track hp-track">
                  <div style={{ width: `${hpPct}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between items-center">
                  <span className="text-[var(--accent)] font-semibold">MP · Daily Goal</span>
                  <span className="font-semibold">{mpPct}%</span>
                </div>
                <div className="xp-track mp-track">
                  <div style={{ width: `${mpPct}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between items-center">
                  <span className="text-[var(--gold)] font-semibold">XP · Next Level</span>
                  <span className="font-semibold">{xp.inLevel} / 400</span>
                </div>
                <div className="xp-track gold-track">
                  <div style={{ width: `${xpPct}%` }} />
                </div>
              </div>
            </div>
          </div>
        </div>

        {(onToggleSound || onPreviewLevelUp) && (
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between gap-2 pt-0.5">
            {onToggleSound && (
              <button
                type="button"
                onClick={onToggleSound}
                className="app-btn-secondary w-full sm:w-auto px-2.5 py-2 sm:py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5 shrink-0" /> : <VolumeX className="w-3.5 h-3.5 shrink-0" />}
                <span>{soundEnabled ? "Audio on" : "Audio muted"}</span>
              </button>
            )}
            {onPreviewLevelUp && (
              <button
                type="button"
                onClick={onPreviewLevelUp}
                className="pill-action w-full sm:w-auto py-2 sm:py-1.5 inline-flex items-center justify-center gap-1.5 text-[11px]"
              >
                <Sparkles className="w-3 h-3 text-[var(--gold)] shrink-0" />
                <span>Preview rank-up</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Right: Daily Quest Window */}
      <div className="lg:col-span-6 flex flex-col justify-between gap-3 pt-2 lg:pt-0 border-t lg:border-t-0 app-divider min-w-0">
        <div>
          <h2 className="sys-title mb-2 sm:mb-3.5">Daily Quest</h2>
          <QuestsPanel home={home} onNavigate={onNavigate} compact />
        </div>
        <div className="space-y-2.5 pt-2.5 border-t app-divider">
          <div className="grid grid-cols-3 gap-1.5 text-center sm:hidden">
            <div className="rounded-md border app-divider bg-[var(--surface-subtle)]/60 py-1.5 px-1">
              <div className="text-[10px] app-muted uppercase tracking-wide">Streak</div>
              <div className="text-xs font-bold font-mono-tabular text-[var(--gold)]">{study.streak}d</div>
            </div>
            <div className="rounded-md border app-divider bg-[var(--surface-subtle)]/60 py-1.5 px-1">
              <div className="text-[10px] app-muted uppercase tracking-wide">Tasks</div>
              <div className="text-xs font-bold font-mono-tabular text-[var(--ink)]">{home.assignmentsPending}</div>
            </div>
            <div className="rounded-md border app-divider bg-[var(--surface-subtle)]/60 py-1.5 px-1">
              <div className="text-[10px] app-muted uppercase tracking-wide">Cards</div>
              <div className="text-xs font-bold font-mono-tabular text-[var(--ink)]">{home.flashcardsDue}</div>
            </div>
          </div>
          <div className="flex items-center justify-center sm:justify-between gap-2 text-xs">
            <span className="hidden sm:inline app-muted">
              Streak: <b className="text-[var(--gold)] font-mono-tabular">{study.streak}d</b> · Pending tasks:{" "}
              <b className="font-mono-tabular text-[var(--ink)]">{home.assignmentsPending}</b> · Cards due:{" "}
              <b className="font-mono-tabular text-[var(--ink)]">{home.flashcardsDue}</b>
            </span>
            <button
              type="button"
              onClick={() => onNavigate("quests")}
              className="text-[var(--accent)] font-semibold hover:underline whitespace-nowrap"
            >
              View all quests →
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
