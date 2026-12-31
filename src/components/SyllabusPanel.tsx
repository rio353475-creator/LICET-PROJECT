import { useState } from "react";
import { ChevronDown, ChevronRight, ExternalLink, Loader2 } from "lucide-react";
import { api } from "../lib/api";
import { DEPTS, UNITS, parseSemesterSubjects } from "../shared/syllabus";

type SyllabusPanelProps = {
  defaultDept: string | null;
  defaultSem: number | null;
  onAskAboutSubject: (prompt: string) => void;
  onQuizSubject: (subjectTitle: string) => void;
};

type GeneratedUnit = {
  unit: string;
  topics: string;
  examTip: string;
};

export function SyllabusPanel({
  defaultDept,
  defaultSem,
  onAskAboutSubject,
  onQuizSubject,
}: SyllabusPanelProps) {
  const deptNames = Object.keys(DEPTS);
  const [dept, setDept] = useState(
    defaultDept && DEPTS[defaultDept] ? defaultDept : deptNames[0]
  );
  const [sem, setSem] = useState(defaultSem && defaultSem >= 1 && defaultSem <= 8 ? defaultSem : 1);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [aiUnits, setAiUnits] = useState<Record<string, GeneratedUnit[]>>({});
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [unitError, setUnitError] = useState("");

  const subjects = parseSemesterSubjects(dept, sem);
  const pdfUrl = DEPTS[dept]?.url;

  async function loadAiUnits(code: string, title: string, key: string) {
    setUnitError("");
    setLoadingKey(key);
    try {
      const res = await api<{ units: GeneratedUnit[] }>("/ai/syllabus/units", {
        body: { code, title, dept },
      });
      setAiUnits((prev) => ({ ...prev, [key]: res.units }));
    } catch (err) {
      setUnitError(err instanceof Error ? err.message : "Could not load unit outline.");
    } finally {
      setLoadingKey(null);
    }
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="app-surface rounded-xl p-4 sm:p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">Regulation 2024 Syllabus</h2>
            <p className="text-xs app-muted mt-0.5">
              Pick your department and semester to browse credits, units, and quick AI study guides.
            </p>
          </div>
          {pdfUrl && (
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="app-btn-secondary px-3 py-1.5 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              Official PDF
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-medium" htmlFor="syl-dept">
              Department
            </label>
            {defaultDept && DEPTS[defaultDept] && (
              <span className="text-[11px] font-medium text-[var(--gold)]">
                AI study guides scoped to {defaultDept}
              </span>
            )}
          </div>
          <select
            id="syl-dept"
            className="app-input w-full max-w-md px-3 py-2.5 text-sm rounded-lg"
            value={dept}
            onChange={(e) => {
              setDept(e.target.value);
              setOpenKey(null);
            }}
          >
            {deptNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap gap-2 pt-1" role="group" aria-label="Semester">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => {
                  setSem(n);
                  setOpenKey(null);
                }}
                className={`px-3.5 py-2 sm:px-3 sm:py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap ${
                  sem === n ? "app-btn-primary" : "app-btn-secondary"
                }`}
              >
                Sem {n}
              </button>
            ))}
          </div>
        </div>

        {unitError && (
          <p role="alert" className="text-xs text-[var(--danger)] font-medium">
            {unitError}
          </p>
        )}

        <div className="divide-y app-divider border-t app-divider">
          {subjects.map((subj, idx) => {
            const key = `${dept}-${sem}-${subj.code || idx}`;
            const preloaded = subj.code && UNITS[subj.code] ? UNITS[subj.code].split("|") : null;
            const generated = aiUnits[key];
            const isOpen = openKey === key;

            return (
              <div key={key} className="py-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setOpenKey(isOpen ? null : key)}
                    className="flex items-center gap-2 text-left min-w-0 flex-1"
                  >
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 app-muted shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 app-muted shrink-0" />
                    )}
                    <div className="min-w-0">
                      <span className="text-sm font-medium">{subj.title}</span>
                      <span className="text-xs app-muted ml-2 font-mono-tabular">
                        {subj.code ? `${subj.code} · ` : ""}
                        {subj.credits} credits
                      </span>
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-2 sm:pl-0 shrink-0">
                    <button
                      type="button"
                      onClick={() => onQuizSubject(subj.title)}
                      className="app-btn-secondary px-3 py-2 sm:px-2.5 sm:py-1 text-xs font-medium rounded-md whitespace-nowrap"
                    >
                      Quiz me
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAskAboutSubject(
                          `Give me a concise exam preparation roadmap and top 5 key topics for ${subj.title} (${subj.code || "Regulation 2024"}).`
                        )
                      }
                      className="app-btn-secondary px-3 py-2 sm:px-2.5 sm:py-1 text-xs font-medium rounded-md whitespace-nowrap"
                    >
                      Ask AI
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="mt-3 pl-3 sm:pl-6 space-y-2.5">
                    {preloaded ? (
                      <ol className="list-decimal pl-5 space-y-1 text-xs leading-relaxed">
                        {preloaded.map((unit, uIdx) => (
                          <li key={uIdx}>{unit}</li>
                        ))}
                      </ol>
                    ) : generated ? (
                      <ol className="space-y-2">
                        {generated.map((u, uIdx) => (
                          <li key={uIdx} className="p-3 rounded-lg app-subtle text-xs space-y-1">
                            <div className="font-semibold">{u.unit}</div>
                            <div className="app-muted leading-relaxed">{u.topics}</div>
                            <div className="text-[var(--accent)] font-medium">
                              Exam tip: {u.examTip}
                            </div>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-xs app-muted">
                          Unit outline not pre-loaded locally.
                        </span>
                        <button
                          type="button"
                          disabled={loadingKey === key}
                          onClick={() => loadAiUnits(subj.code, subj.title, key)}
                          className="app-btn-primary px-3.5 py-2 sm:px-3 sm:py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5"
                        >
                          {loadingKey === key ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              Generating...
                            </>
                          ) : (
                            "Generate 5-unit outline"
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
