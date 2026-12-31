import { X } from "lucide-react";
import type { HomePayload, ThemeLook } from "../types";

type HelpModalProps = {
  open: boolean;
  onClose: () => void;
  look: ThemeLook;
  onSetLook: (look: ThemeLook) => void;
  bigText: boolean;
  onToggleBigText: (val: boolean) => void;
  home: HomePayload | null;
  onPatchPrefs: (body: Record<string, unknown>) => Promise<void>;
  contact: { team: string; email: string; phone: string };
};

export function HelpModal({
  open,
  onClose,
  look,
  onSetLook,
  bigText,
  onToggleBigText,
  home,
  onPatchPrefs,
  contact,
}: HelpModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Settings and help"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg app-surface rounded-xl overflow-hidden max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b app-divider flex items-center justify-between">
          <h2 className="text-base font-semibold">Settings &amp; Help</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-9 h-9 grid place-items-center rounded-lg hover:bg-[var(--surface-subtle)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 sm:space-y-6">
          <section className="space-y-3">
            <h3 className="text-xs font-semibold app-muted">Appearance</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(
                [
                  ["gamer", "Gamer · Purple & Gold"],
                  ["learner", "Learner · Pink & Navy"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => onSetLook(value)}
                  className={`py-2.5 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                    look === value
                      ? "app-btn-primary border-transparent"
                      : "app-btn-secondary"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-3 text-sm cursor-pointer pt-1 min-h-[36px]">
              <input
                type="checkbox"
                className="w-4 h-4 shrink-0"
                checked={bigText}
                onChange={(e) => onToggleBigText(e.target.checked)}
              />
              <span>Larger readable text</span>
            </label>
          </section>

          {home && (
            <section className="space-y-3 pt-4 border-t app-divider">
              <h3 className="text-xs font-semibold app-muted">Study Preferences</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block text-xs font-medium space-y-1">
                  <span>Daily study goal</span>
                  <select
                    className="app-input w-full px-3 py-2 rounded-lg text-sm"
                    value={home.me.goal}
                    onChange={(e) => onPatchPrefs({ goal: Number(e.target.value) })}
                  >
                    {[1, 2, 3, 4, 5, 6].map((h) => (
                      <option key={h} value={h}>
                        {h} {h === 1 ? "hour" : "hours"}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-medium space-y-1">
                  <span>Current semester</span>
                  <select
                    className="app-input w-full px-3 py-2 rounded-lg text-sm"
                    value={home.me.sem || ""}
                    onChange={(e) => onPatchPrefs({ sem: e.target.value })}
                  >
                    <option value="">Not set</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <option key={s} value={s}>
                        Semester {s}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={home.me.listed}
                    onChange={(e) => onPatchPrefs({ listed: e.target.checked })}
                  />
                  <span>Share my name and visit time on the recent visitors list</span>
                </label>
                <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={home.me.hide}
                    onChange={(e) => onPatchPrefs({ hide: e.target.checked })}
                  />
                  <span>Hide my name on the leaderboard (show as Private student)</span>
                </label>
              </div>
            </section>
          )}

          <section className="space-y-2 pt-4 border-t app-divider text-sm">
            <h3 className="text-xs font-semibold app-muted">How to use</h3>
            <ol className="list-decimal pl-5 space-y-1 text-xs app-muted leading-relaxed">
              <li>Start on Papers to master the most frequently repeated exam questions.</li>
              <li>Use Build AI Answer on any question for 2, 8, or 16-mark answer structures.</li>
              <li>Run Pomodoro focus sessions or generate quizzes in Practice to earn XP.</li>
              <li>Generate a personalized revision plan in Exam Planner based on your exam date.</li>
              <li>Pick Gamer for quests and ranks, or Learner for a clean light view.</li>
            </ol>
          </section>

          <section className="space-y-1 pt-4 border-t app-divider text-xs app-muted">
            <h3 className="font-semibold mb-1">Contact</h3>
            <p>{contact.team}</p>
            {contact.email && <p>{contact.email}</p>}
            {contact.phone && <p>{contact.phone}</p>}
            <p className="pt-1">
              <a
                href="https://licet.ac.in"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4 hover:text-[var(--ink)]"
              >
                LICET official website
              </a>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
