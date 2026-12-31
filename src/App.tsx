import { useCallback, useEffect, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  LogOut,
  Menu,
  Settings,
  Zap,
} from "lucide-react";
import { ui } from "./assets/ui";
import { api, hasStoredSessionToken, setAuthToken, setUnauthorizedHandler } from "./lib/api";
import { auth, logOut } from "./lib/firebase";
import { LandingView } from "./components/LandingView";
import { AuthView } from "./components/AuthView";
import { AdminView } from "./components/AdminView";
import { DashboardPanel } from "./components/DashboardPanel";
import { PapersPanel } from "./components/PapersPanel";
import { PracticePanel } from "./components/PracticePanel";
import { AiTutorPanel } from "./components/AiTutorPanel";
import { PlannerPanel } from "./components/PlannerPanel";
import { NotesPanel } from "./components/NotesPanel";
import { SyllabusPanel } from "./components/SyllabusPanel";
import { AttendancePanel } from "./components/AttendancePanel";
import { AssignmentsPanel } from "./components/AssignmentsPanel";
import { FlashcardsPanel } from "./components/FlashcardsPanel";
import { LiveTranslatePanel } from "./components/LiveTranslatePanel";
import { ProfilePanel } from "./components/ProfilePanel";
import { HomePanel, titleOf } from "./components/HomePanel";
import { AboutPanel, MarksPanel, QuestsPanel } from "./components/ExtraPanels";
import { Ic, UserAvatar } from "./components/Ic";
import { QuestPopup } from "./components/QuestPopup";
import { TopBar } from "./components/TopBar";
import { HelpModal } from "./components/HelpModal";
import { SystemLoader } from "./components/SystemLoader";
import { LevelUpModal, readSoundEnabled, saveSoundEnabled } from "./components/LevelUpModal";
import type { AuthUser, HomePayload, StudentTab, ThemeLook } from "./types";

const GROUPS: Partial<Record<StudentTab, string>> = {
  home: "Main",
  syllabus: "Study",
  quests: "Progress",
  profile: "Account",
};

const NAV_ITEMS: Array<{ id: StudentTab; label: string }> = [
  { id: "home", label: "Home" },
  { id: "dashboard", label: "Dashboard" },
  { id: "syllabus", label: "Syllabus" },
  { id: "papers", label: "Question Papers" },
  { id: "flashcards", label: "Flashcards" },
  { id: "assignments", label: "Tasks" },
  { id: "notes", label: "Notes" },
  { id: "practice", label: "Practice" },
  { id: "ai", label: "Ask AI" },
  { id: "translate", label: "Live Translate" },
  { id: "quests", label: "Quests" },
  { id: "planner", label: "Exam Planner" },
  { id: "attendance", label: "Attendance" },
  { id: "marks", label: "Marksheet" },
  { id: "profile", label: "Profile" },
  { id: "about", label: "About us" },
];

function readSavedLook(): ThemeLook {
  try {
    const val = localStorage.getItem("pyqTheme");
    if (val === "learner") return "learner";
  } catch {
    // ignore storage errors
  }
  return "gamer";
}

function readSavedBigText(): boolean {
  try {
    return localStorage.getItem("pyqBigText") === "1";
  } catch {
    return false;
  }
}

export default function App() {
  const [view, setView] = useState<"landing" | "auth" | "student" | "admin">("landing");
  const [authRole, setAuthRole] = useState<"student" | "admin">("student");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authBanner, setAuthBanner] = useState("");
  const [pendingOnboardingUser, setPendingOnboardingUser] = useState<AuthUser | null>(null);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [home, setHome] = useState<HomePayload | null>(null);
  const [activeTab, setActiveTab] = useState<StudentTab>("home");
  const [toast, setToast] = useState<string | null>(null);
  const [bootPhase, setBootPhase] = useState<"loading" | "fading" | "done">("loading");
  const [soundEnabled, setSoundEnabled] = useState<boolean>(readSoundEnabled);
  const [levelUpEvent, setLevelUpEvent] = useState<{ fromLevel: number; toLevel: number } | null>(null);
  const lastLevelRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const restoredRef = useRef(false);
  const restoringSilentRef = useRef(false);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      saveSoundEnabled(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const t1 = window.setTimeout(() => setBootPhase("fading"), 900);
    const t2 = window.setTimeout(() => setBootPhase("done"), 1320);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  const [look, setLook] = useState<ThemeLook>(readSavedLook);
  const [bigText, setBigText] = useState<boolean>(readSavedBigText);
  const [helpOpen, setHelpOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(() => {
    try { return localStorage.getItem("pyqMenu") !== "0"; } catch { return true; }
  });
  const [contact, setContact] = useState({
    team: "LICET Student Study Collective",
    email: "",
    phone: "",
  });

  // Cross-tab action handoffs
  const [pendingAiPrompt, setPendingAiPrompt] = useState<string | null>(null);
  const [pendingQuizSubject, setPendingQuizSubject] = useState("");

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Sync theme classes onto <html> so Tailwind v4 @custom-variant dark works everywhere
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("dark", "gamer", "learner");
    root.classList.add(...(look === "gamer" ? ["dark", "gamer"] : ["learner"]));
    try {
      localStorage.setItem("pyqTheme", look);
    } catch {
      // ignore
    }
  }, [look]);

  useEffect(() => {
    document.body.style.fontSize = bigText ? "17.5px" : "";
    try {
      localStorage.setItem("pyqBigText", bigText ? "1" : "0");
    } catch {
      // ignore
    }
  }, [bigText]);

  useEffect(() => {
    api<{ team: string; email: string; phone: string }>("/contact", { public: true })
      .then(setContact)
      .catch(() => {});
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (restoringSilentRef.current) {
        setAuthToken(null);
        return;
      }
      setAuthToken(null);
      setUser(null);
      setHome(null);
      setAuthBanner("Your session has ended. Please sign in again.");
      setView("auth");
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // Automatically restore saved email/password OR Firebase Google session once on load
  useEffect(() => {
    let active = true;
    const restoreSession = async () => {
      if (restoredRef.current) return;
      restoredRef.current = true;
      restoringSilentRef.current = true;
      try {
        const tryFetchAccount = async () => {
          const meRes = await api<{ user: AuthUser }>("/me");
          if (!active) return true;
          if (meRes.user.role === "admin") {
            setUser(meRes.user);
            setView("admin");
            return true;
          }
          if (meRes.user.onboarded) {
            const payload = await api<HomePayload>("/home");
            if (!active) return true;
            setPendingOnboardingUser(null);
            setUser(meRes.user);
            setHome(payload);
            setView("student");
            return true;
          }
          setPendingOnboardingUser(meRes.user);
          setAuthRole("student");
          setView("auth");
          return true;
        };

        if (hasStoredSessionToken()) {
          try {
            if (await tryFetchAccount()) return;
          } catch {
            setAuthToken(null);
          }
        }

        await auth.authStateReady();
        if (!active || !auth.currentUser) return;
        await tryFetchAccount();
      } catch {
        // Stay on landing view if saved session cannot be restored
      } finally {
        restoringSilentRef.current = false;
      }
    };

    void restoreSession();
    const unsub = onAuthStateChanged(auth, () => {
      // Initial restoration is handled sequentially by restoreSession()
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const refreshHome = useCallback(async () => {
    try {
      const next = await api<HomePayload>("/home");
      setHome(next);
    } catch {
      // handled gracefully
    }
  }, []);

  // Automatically celebrate whenever XP crosses a level threshold
  useEffect(() => {
    if (!home) {
      lastLevelRef.current = null;
      return;
    }
    const current = home.xp.level;
    if (lastLevelRef.current !== null && current > lastLevelRef.current) {
      setLevelUpEvent({ fromLevel: lastLevelRef.current, toLevel: current });
    }
    lastLevelRef.current = current;
  }, [home?.xp.level, home]);

  const patchPrefs = useCallback(async (body: Record<string, unknown>) => {
    const next = await api<HomePayload>("/me", { method: "PATCH", body });
    setHome(next);
    if ("avatarUrl" in body || "gender" in body) {
      setUser((prev) =>
        prev
          ? {
              ...prev,
              avatarUrl: next.me.avatarUrl ?? null,
              gender: next.me.gender ?? prev.gender ?? null,
            }
          : prev
      );
    }
  }, []);

  async function handleAuthenticated(nextUser: AuthUser, preloadedHome?: HomePayload) {
    setPendingOnboardingUser(null);
    setUser(nextUser);
    setAuthBanner("");
    if (nextUser.role === "admin") {
      setView("admin");
      return;
    }
    const payload = preloadedHome ?? (await api<HomePayload>("/home"));
    setHome(payload);
    setActiveTab("home");
    setView("student");
  }

  async function handleLogout() {
    setAuthToken(null);
    await logOut().catch(() => {});
    lastLevelRef.current = null;
    setPendingOnboardingUser(null);
    setUser(null);
    setHome(null);
    setHelpOpen(false);
    setToast(null);
    setView("landing");
  }

  function openAuth(role: "student" | "admin" = "student", mode: "login" | "signup" = "login") {
    setPendingOnboardingUser(null);
    setAuthRole(role);
    setAuthMode(mode);
    setAuthBanner("");
    setView("auth");
  }

  const toggleLook = useCallback(() => {
    setLook((prev) => (prev === "gamer" ? "learner" : "gamer"));
  }, []);

  if (view === "landing") {
    return (
      <>
        <LandingView
          onOpenAuth={openAuth}
          contact={contact}
          look={look}
          onToggleLook={toggleLook}
        />
        {bootPhase !== "done" && (
          <SystemLoader
            fading={bootPhase === "fading"}
            sublabel="Preparing study portal..."
          />
        )}
      </>
    );
  }

  if (view === "auth") {
    return (
      <AuthView
        initialRole={authRole}
        initialMode={authMode}
        pendingOnboardingUser={pendingOnboardingUser}
        look={look}
        onToggleLook={toggleLook}
        bannerMessage={authBanner}
        onBack={() => {
          setPendingOnboardingUser(null);
          setView("landing");
        }}
        onAuthenticated={(u, h) => void handleAuthenticated(u, h)}
      />
    );
  }

  if (view === "admin" && user) {
    return <AdminView user={user} onLogout={() => void handleLogout()} />;
  }

  if (!home || !user) {
    return <SystemLoader sublabel="Syncing hunter profile & study data..." />;
  }

  return (
    <div className="min-h-[100dvh] flex bg-[var(--canvas)] text-[var(--ink)] overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside id="side-menu" className={`hidden app-sidebar ${menuOpen ? "lg:flex" : ""} w-56 shrink-0 flex-col border-r app-divider bg-[var(--surface)] sticky top-0 h-[100dvh]`}>
        <div className="pt-4 pb-2 px-3 text-center">
          <button type="button" onClick={() => setActiveTab("profile")} aria-label="Change student logo or edit profile" className="relative group cursor-pointer">
            <span className="avatar-ring">
              <UserAvatar name={user.name} gender={home.me.gender ?? user.gender} avatarUrl={home.me.avatarUrl ?? user.avatarUrl} sizeClass="w-[84px] h-[84px]" textClass="text-2xl" />
            </span>
            <span className="absolute right-0 bottom-1 rounded-full app-btn-primary w-7 h-7 grid place-items-center text-xs shadow-lg">✎</span>
          </button>
          <p className="font-semibold truncate mt-1">{user.name}</p>
          <p className="text-xs app-muted">Lv. {home.xp.level} • {titleOf(home.xp.level)}</p>
          {home.me.dept && (
            <p className="text-[11px] app-muted truncate mt-0.5" title={home.me.dept}>
              {home.me.dept}
            </p>
          )}
          <div className="gold-rule">✦</div>
        </div>
        <nav className="flex-1 min-h-0 px-2 overflow-y-auto" aria-label="Workspace navigation">
          {NAV_ITEMS.map(({ id, label }) => (
            <div key={id}>
            {GROUPS[id] && <p className="nav-heading">{GROUPS[id]}</p>}
            <button
              type="button"
              aria-current={activeTab === id ? "page" : undefined}
              onClick={() => {
                setActiveTab(id);
                if (id === "home" || id === "dashboard" || id === "attendance" || id === "quests") void refreshHome();
              }}
              className="nav-item"
            >
              <Ic n={id} />
              {label}
            </button>
            </div>
          ))}
          <p className="motto">Learn. Level up.<br />Shine.</p>
        </nav>
        <div className="p-3 border-t app-divider flex items-center gap-2">
          <button type="button" onClick={() => setActiveTab("profile")} className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer">
            <UserAvatar name={user.name} gender={home.me.gender ?? user.gender} avatarUrl={home.me.avatarUrl ?? user.avatarUrl} sizeClass="w-9 h-9" textClass="text-xs" />
            <span className="min-w-0"><span className="block text-sm truncate">{user.name}</span><span className="block text-xs app-muted truncate">{user.reg}</span></span>
          </button>
          <button type="button" onClick={() => setHelpOpen(true)} aria-label="Settings" className="app-btn-secondary p-1.5 rounded-lg"><Settings className="w-4 h-4" /></button>
          <button type="button" onClick={() => void handleLogout()} aria-label="Log out" className="app-btn-secondary p-1.5 rounded-lg"><LogOut className="w-4 h-4" /></button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-20 app-header">
          <div className="px-2.5 sm:px-6 lg:px-8 min-h-14 sm:min-h-16 py-1.5 sm:py-2 flex items-center justify-between gap-2 sm:gap-4">
            <div className="min-w-0 flex items-center gap-1.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-label={menuOpen ? "Hide menu" : "Show menu"}
                className="app-btn-secondary w-10 h-10 sm:w-auto sm:h-auto sm:p-2 rounded-lg grid place-items-center shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
              <img src={ui.seal} alt="LICET seal" className="w-9 h-9 sm:w-10 sm:h-10 hidden sm:block drop-shadow-sm shrink-0" />
              <span className="brand min-w-0 truncate">
                LICET X LEARN<small>STUDENT STUDY PORTAL</small>
              </span>
              <span className="hidden xl:block text-xs app-muted leading-tight pl-2 border-l app-divider shrink-0">
                Loyola-ICAM College of<br />Engineering and Technology
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <TopBar />
              <div className="flex items-center gap-0.5 p-0.5 rounded-lg app-subtle border app-divider">
                {(
                  [
                    ["gamer", "Gamer"],
                    ["learner", "Learner"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setLook(value)}
                    className={`px-2 sm:px-2.5 py-1.5 sm:py-1 text-[11px] sm:text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      look === value
                        ? "bg-[var(--surface)] text-[var(--ink)] shadow-sm"
                        : "app-muted hover:text-[var(--ink)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                aria-label="Settings and help"
                className="lg:hidden app-btn-secondary w-10 h-10 rounded-lg grid place-items-center"
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                aria-label="Log out"
                className="lg:hidden app-btn-secondary w-10 h-10 rounded-lg grid place-items-center"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mobile horizontal tabs */}
          <nav
            className={`${menuOpen ? "flex" : "hidden"} lg:hidden gap-1.5 overflow-x-auto px-3 sm:px-4 pb-2.5 snap-x`}
            aria-label="Mobile workspace tabs"
          >
            {NAV_ITEMS.map(({ id, label }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    setMenuOpen(false);
                    if (id === "home" || id === "dashboard" || id === "attendance" || id === "quests") void refreshHome();
                  }}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 snap-start inline-flex items-center ${
                    active ? "app-btn-primary" : "app-btn-secondary"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>
        </header>

        <main className="flex-1 px-3 sm:px-6 lg:px-8 py-4 sm:py-6 max-w-[1400px] w-full mx-auto">
          <div key={activeTab} className="view-enter">
          {activeTab === "home" && (
            <HomePanel
              gamer={look === "gamer"}
              home={home}
              onNavigate={setActiveTab}
              soundEnabled={soundEnabled}
              onToggleSound={toggleSound}
              onPreviewLevelUp={() =>
                setLevelUpEvent({
                  fromLevel: home.xp.level,
                  toLevel: Math.max(home.xp.level + 1, Math.floor((home.xp.level - 1) / 3) * 3 + 4),
                })
              }
            />
          )}
          {activeTab === "translate" && <LiveTranslatePanel />}
          {activeTab === "marks" && <MarksPanel home={home} />}
          {activeTab === "quests" && <QuestsPanel home={home} onNavigate={setActiveTab} />}
          {activeTab === "about" && <AboutPanel contact={contact} />}
          {activeTab === "assignments" && (
            <AssignmentsPanel
              home={home}
              onXpToast={showToast}
              onRefreshHome={() => void refreshHome()}
            />
          )}
          {activeTab === "flashcards" && (
            <FlashcardsPanel
              home={home}
              onXpToast={showToast}
              onRefreshHome={() => void refreshHome()}
            />
          )}

          {activeTab === "dashboard" && (
            <DashboardPanel
              home={home}
              look={look}
              onNavigate={(tab) => setActiveTab(tab)}
              onUpdateHome={(next) => setHome(next)}
              onPatchPrefs={patchPrefs}
            />
          )}

          {activeTab === "profile" && <ProfilePanel home={home} onEdit={() => setHelpOpen(true)} onSave={patchPrefs} />}

          {activeTab === "papers" && (
            <PapersPanel
              dept={home.me.dept}
              defaultSem={home.me.sem}
              onRefreshHome={() => void refreshHome()}
              onSavedNote={() => void refreshHome()}
            />
          )}

          {activeTab === "practice" && (
            <PracticePanel
              home={home}
              initialQuizSubject={pendingQuizSubject}
              onExplainWithAi={(prompt) => {
                setPendingAiPrompt(prompt);
                setActiveTab("ai");
              }}
              onRefreshHome={() => void refreshHome()}
            />
          )}

          {activeTab === "ai" && (
            <AiTutorPanel
              dept={home.me.dept}
              pendingPrompt={pendingAiPrompt}
              onConsumePendingPrompt={() => setPendingAiPrompt(null)}
              onSavedNote={() => void refreshHome()}
            />
          )}

          {activeTab === "planner" && (
            <PlannerPanel
              home={home}
              onRefreshHome={() => void refreshHome()}
            />
          )}

          {activeTab === "notes" && (
            <NotesPanel
              dept={home.me.dept}
              onRefreshHome={() => void refreshHome()}
            />
          )}

          {activeTab === "syllabus" && (
            <SyllabusPanel
              defaultDept={home.me.dept}
              defaultSem={home.me.sem}
              onAskAboutSubject={(prompt) => {
                setPendingAiPrompt(prompt);
                setActiveTab("ai");
              }}
              onQuizSubject={(subj) => {
                setPendingQuizSubject(subj);
                setActiveTab("practice");
              }}
            />
          )}

          {activeTab === "attendance" && <AttendancePanel home={home} />}
          </div>
        </main>
      </div>

      {look === "gamer" && <QuestPopup goal={home.me.goal} onAccept={() => setActiveTab("quests")} />}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="sys-toast app-surface gold px-4 py-2.5 flex items-center gap-2 text-xs font-semibold"
        >
          <Zap className="w-4 h-4 text-[var(--gold)] shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {levelUpEvent && (
        <LevelUpModal
          fromLevel={levelUpEvent.fromLevel}
          toLevel={levelUpEvent.toLevel}
          soundEnabled={soundEnabled}
          onToggleSound={toggleSound}
          onClose={() => setLevelUpEvent(null)}
        />
      )}

      <HelpModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        look={look}
        onSetLook={setLook}
        bigText={bigText}
        onToggleBigText={setBigText}
        home={home}
        onPatchPrefs={patchPrefs}
        contact={contact}
      />
    </div>
  );
}
