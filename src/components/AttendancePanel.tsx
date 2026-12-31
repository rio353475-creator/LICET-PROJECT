import { useState } from "react";
import type { HomePayload } from "../types";

export function AttendancePanel({ home }: { home: HomePayload }) {
  const { att } = home;
  const isLow = att.pct !== null && att.pct < att.min;

  // Interactive "What-if" Attendance Simulator
  const [simCame, setSimCame] = useState(att.held > 0 ? att.came : 18);
  const [simHeld, setSimHeld] = useState(att.held > 0 ? att.held : 24);
  const [futureAttend, setFutureAttend] = useState(0);
  const [futureMiss, setFutureMiss] = useState(0);

  const projectedHeld = simHeld + futureAttend + futureMiss;
  const projectedCame = simCame + futureAttend;
  const projectedPct = projectedHeld > 0 ? (projectedCame / projectedHeld) * 100 : 0;
  const projLow = projectedPct < att.min;

  const needToHit75 = Math.max(
    0,
    Math.ceil((att.min * projectedHeld - 100 * projectedCame) / (100 - att.min))
  );
  const canMiss = Math.max(
    0,
    Math.floor((100 * projectedCame - att.min * projectedHeld) / att.min)
  );

  return (
    <div className="space-y-5 max-w-3xl">
      <h1 className="page-title">Attendance</h1>

      <section className="app-surface rounded-xl p-4 sm:p-6 space-y-4 sm:space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 sm:gap-4">
          <div>
            <h2 className="text-base font-semibold">Official attendance record</h2>
            <p className="text-xs app-muted mt-0.5">
              Matched to register number{" "}
              <span className="font-mono-tabular">{home.me.reg}</span>.
            </p>
          </div>
          <span
            className={`text-xs font-semibold ${
              att.pct === null
                ? "app-muted"
                : isLow
                  ? "text-[var(--danger)]"
                  : "text-[var(--success)]"
            }`}
          >
            {att.pct === null ? "Pending" : isLow ? "Below target" : "On track"}
          </span>
        </div>

        <div
          className={`text-3xl sm:text-4xl font-semibold font-mono-tabular ${
            isLow ? "text-[var(--danger)]" : ""
          }`}
        >
          {att.pct === null ? "No record" : `${att.pct}%`}
        </div>

        <div className="relative h-3 rounded-full app-subtle overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              isLow ? "bg-[var(--danger)]" : "bg-[var(--accent)]"
            }`}
            style={{ width: `${Math.min(100, att.pct || 0)}%` }}
          />
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-[var(--ink)]/60"
            style={{ left: `${att.min}%` }}
            title={`${att.min}% required threshold`}
          />
        </div>

        <p className="text-sm leading-relaxed app-muted">{att.note}</p>

        <div className="grid grid-cols-3 gap-2 sm:gap-4 pt-4 border-t app-divider">
          <div>
            <p className="text-[11px] sm:text-xs app-muted">Days present</p>
            <p className="text-lg sm:text-xl font-semibold font-mono-tabular mt-0.5">{att.came}</p>
          </div>
          <div>
            <p className="text-[11px] sm:text-xs app-muted">Total days held</p>
            <p className="text-lg sm:text-xl font-semibold font-mono-tabular mt-0.5">{att.held}</p>
          </div>
          <div>
            <p className="text-[11px] sm:text-xs app-muted">Minimum required</p>
            <p className="text-lg sm:text-xl font-semibold font-mono-tabular mt-0.5">{att.min}%</p>
          </div>
        </div>
      </section>

      {/* Interactive What-If Simulator */}
      <section className="app-surface gold rounded-xl p-4 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold">What-If Attendance Calculator</h2>
          <p className="text-xs app-muted mt-0.5">
            Simulate attending or missing upcoming classes to stay safely above {att.min}%.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block text-xs font-medium space-y-1">
            Current classes attended
            <input
              type="number"
              min={0}
              className="app-input w-full px-3 py-2 text-sm rounded-lg font-mono-tabular"
              value={simCame}
              onChange={(e) => setSimCame(Math.max(0, Number(e.target.value) || 0))}
            />
          </label>
          <label className="block text-xs font-medium space-y-1">
            Current total classes held
            <input
              type="number"
              min={0}
              className="app-input w-full px-3 py-2 text-sm rounded-lg font-mono-tabular"
              value={simHeld}
              onChange={(e) => setSimHeld(Math.max(0, Number(e.target.value) || 0))}
            />
          </label>
          <label className="block text-xs font-medium space-y-1">
            Next classes I attend: <span className="font-mono-tabular text-[var(--success)]">+{futureAttend}</span>
            <input
              type="range"
              min={0}
              max={30}
              className="w-full accent-[var(--accent)]"
              value={futureAttend}
              onChange={(e) => setFutureAttend(Number(e.target.value))}
            />
          </label>
          <label className="block text-xs font-medium space-y-1">
            Next classes I miss: <span className="font-mono-tabular text-[var(--danger)]">+{futureMiss}</span>
            <input
              type="range"
              min={0}
              max={20}
              className="w-full accent-[var(--danger)]"
              value={futureMiss}
              onChange={(e) => setFutureMiss(Number(e.target.value))}
            />
          </label>
        </div>

        <div className="pt-4 border-t app-divider flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div>
            <p className="text-xs app-muted">Projected attendance ({projectedCame} / {projectedHeld})</p>
            <p className={`text-2xl sm:text-3xl font-bold font-mono-tabular ${projLow ? "text-[var(--danger)]" : "text-[var(--success)]"}`}>
              {projectedPct.toFixed(1)}%
            </p>
          </div>
          <p className="text-xs app-muted max-w-xs sm:text-right">
            {projLow
              ? `Attend the next ${needToHit75} consecutive classes to recover to ${att.min}%.`
              : `Safe zone! You could miss ${canMiss} more classes and stay at ${att.min}% or above.`}
          </p>
        </div>
      </section>
    </div>
  );
}
