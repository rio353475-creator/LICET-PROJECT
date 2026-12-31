import { useState } from "react";
import { ArrowRight, BookOpen, Moon, Sun, UserPlus } from "lucide-react";
import type { ThemeLook } from "../types";

type LandingViewProps = {
  onOpenAuth: (role?: "student" | "admin", mode?: "login" | "signup") => void;
  contact: { team: string; email: string; phone: string };
  look: ThemeLook;
  onToggleLook: () => void;
};

const CAMPUS_GAMER = "/assets/aistudio/Gothic_Loyola-ICAM_Under_Shadowed_Skies_ba4211a1.png";
const CAMPUS_LEARNER = "/src/assets/images/licet_learner_campus_1798627619586.jpg";
const AI_STUDY_IMG = "/src/assets/images/feature_ai_study_1798532043817.jpg";
const EXAM_PREP_IMG = "/src/assets/images/feature_exam_prep_1798532043853.jpg";

function ResilientImage({
  src,
  alt,
  className = "",
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[var(--surface-subtle)] text-[var(--ink-muted)] p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <BookOpen className="w-8 h-8 mb-2 opacity-60" />
        <span className="text-xs font-medium">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}

export function LandingView({ onOpenAuth, contact, look, onToggleLook }: LandingViewProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--canvas)] text-[var(--ink)]">
      {/* Three-zone top navigation bar */}
      <header className="sticky top-0 z-30 app-header">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-6">
          <a
            href="#top"
            className="text-base sm:text-lg font-extrabold tracking-wider text-[var(--gold)] whitespace-nowrap shrink-0"
          >
            LICET X LEARN
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium app-muted">
            <a href="#features" className="hover:text-[var(--ink)] transition-colors whitespace-nowrap shrink-0">
              Study Vault
            </a>
            <a href="#ai-suite" className="hover:text-[var(--ink)] transition-colors whitespace-nowrap shrink-0">
              AI Learning
            </a>
            <a href="#syllabus-info" className="hover:text-[var(--ink)] transition-colors whitespace-nowrap shrink-0">
              Syllabus
            </a>
            <a href="#how-it-works" className="hover:text-[var(--ink)] transition-colors whitespace-nowrap shrink-0">
              How it works
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleLook}
              aria-label={look === "gamer" ? "Switch to Learner light theme" : "Switch to Gamer dark theme"}
              className="app-btn-secondary min-h-[38px] px-3 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {look === "gamer" ? <Sun className="w-3.5 h-3.5 text-[var(--gold)]" /> : <Moon className="w-3.5 h-3.5 text-[var(--accent)]" />}
              {look === "gamer" ? "Learner" : "Gamer"}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth("student", "login")}
              className="app-btn-primary min-h-[38px] px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap shrink-0"
            >
              Log in
            </button>
          </div>
        </div>
        <div className="gold-line" />
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-10 sm:pt-12 sm:pb-16 lg:pt-16 lg:pb-20 view-enter">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center gap-5 sm:gap-6">
              <div className="flex items-center gap-3">
                <span className="gold-line w-10" />
                <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-widest text-[var(--gold)]">
                  Regulation 2024 · LICET Student Portal
                </p>
              </div>
              <h1 className="font-display text-[clamp(1.95rem,5.5vw,3.8rem)] font-bold leading-[1.08] tracking-tight text-balance">
                Every past paper, smarter AI prep, one{" "}
                <span className="gold-text-gradient">powerful</span> workspace.
              </h1>
              <p className="text-sm sm:text-base leading-relaxed app-muted max-w-xl">
                Built for Loyola-ICAM engineering students. Discover repeated previous-year questions,
                track attendance and study streaks, explore the complete Regulation 2024 syllabus,
                and get instant step-by-step AI tutoring, quizzes, and study plans.
              </p>
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 sm:gap-3.5 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenAuth("student", "signup")}
                  className="app-btn-primary w-full sm:w-auto justify-center px-5 py-3 text-sm font-semibold rounded-lg inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-4 h-4" />
                  Create account
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth("student", "login")}
                  className="app-btn-secondary gold-outline w-full sm:w-auto justify-center px-5 py-3 text-sm font-semibold rounded-lg inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  Sign in / Google
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth("admin", "login")}
                  className="w-full sm:w-auto text-center text-sm font-medium app-muted hover:text-[var(--gold)] underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-2"
                >
                  Admin desk
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 relative aspect-[16/10] sm:aspect-[16/9] lg:aspect-auto lg:min-h-[420px] rounded-2xl overflow-hidden gold-frame shadow-2xl gold-shimmer-card">
              <ResilientImage
                src={CAMPUS_GAMER}
                alt="Gothic Loyola-ICAM College of Engineering and Technology campus"
                className="w-full h-full campus-ken-burns campus-gamer-img"
              />
              <ResilientImage
                src={CAMPUS_LEARNER}
                alt="Sunlit Loyola-ICAM College of Engineering and Technology campus courtyard"
                className="w-full h-full campus-ken-burns campus-learner-img"
              />
              <div className="landing-campus-scrim absolute inset-0 pointer-events-none" />
              <div className="absolute bottom-4 left-4 right-4 z-10 flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-widest text-[#f5c542] font-semibold">
                    Loyola-ICAM · Chennai
                  </p>
                  <p className="text-sm font-semibold text-white/95">
                    Learn. Level up. Shine.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="gold-line mt-8 sm:mt-12" />

          {/* Full-width 4-column summary strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6 pt-6 sm:pt-8">
            <div>
              <div className="text-xl sm:text-2xl font-bold tabular-nums text-[var(--gold)]">6 Depts</div>
              <p className="text-xs app-muted mt-1">CSE, IT, AI&amp;DS, ECE, EEE &amp; Mech</p>
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-bold tabular-nums">8 Semesters</div>
              <p className="text-xs app-muted mt-1">Full Regulation 2024 curriculum</p>
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-bold tabular-nums text-[var(--gold)]">Student DB</div>
              <p className="text-xs app-muted mt-1">Locked identity, attendance &amp; marks</p>
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-bold tabular-nums">AI Coach</div>
              <p className="text-xs app-muted mt-1">Tutor, photo solver, quizzes &amp; plans</p>
            </div>
          </div>
        </section>

        {/* Feature Pair 1: Vault & Repeated Questions */}
        <section id="features" className="border-t app-divider bg-[var(--surface)]/70 backdrop-blur-sm">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-20 grid lg:grid-cols-12 gap-8 lg:gap-14 items-center">
            <div className="lg:col-span-5 rounded-2xl overflow-hidden gold-frame aspect-[4/3]">
              <ResilientImage
                src={EXAM_PREP_IMG}
                alt="Printed exam booklets, index flashcards, and brushed steel ruler on a pale desk"
                className="w-full h-full"
              />
            </div>

            <div className="lg:col-span-7 space-y-5 sm:space-y-6">
              <div>
                <p className="text-xs font-semibold text-[var(--gold)] uppercase tracking-widest mb-2">
                  Previous-Year Paper Vault
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-balance">
                  Study the questions exams ask most often.
                </h2>
              </div>
              <p className="text-sm leading-relaxed app-muted max-w-xl">
                Papers are automatically normalized and ranked across years and exam types so your
                highest-yield topics surface first. Check off mastery as you revise, open uploaded
                PDFs securely, and build 2, 8, or 16-mark model answers on any question.
              </p>
              <div className="gold-line" />
              <div className="grid sm:grid-cols-3 gap-6">
                <div>
                  <h3 className="text-sm font-semibold">Study these first</h3>
                  <p className="text-xs app-muted mt-1 leading-relaxed">
                    Cross-paper repetition ranking tracks which questions appear repeatedly.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold">Practice Arena</h3>
                  <p className="text-xs app-muted mt-1 leading-relaxed">
                    Guess frequency, active-recall flip cards, and a 15-minute Boss Battle.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold">Focus &amp; Streaks</h3>
                  <p className="text-xs app-muted mt-1 leading-relaxed">
                    Live study timer, Pomodoro focus blocks, hydration &amp; late-night sleep checks.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Pair 2: AI Learning Suite */}
        <section id="ai-suite" className="border-t app-divider">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-20 grid lg:grid-cols-12 gap-8 lg:gap-14 items-center">
            <div className="lg:col-span-7 space-y-5 sm:space-y-6 order-2 lg:order-1">
              <div>
                <p className="text-xs font-semibold text-[var(--gold)] uppercase tracking-widest mb-2">
                  AI-Powered Learning Tools
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-balance">
                  From messy lecture notes to exam-ready mastery.
                </h2>
              </div>
              <p className="text-sm leading-relaxed app-muted max-w-xl">
                Every student tool connects to an engineering-aware AI engine that understands your
                department, semester, exam countdown, and unmastered repeated questions.
              </p>
              <div className="gold-line" />
              <div className="grid sm:grid-cols-2 gap-x-8 gap-y-5">
                <div>
                  <h3 className="text-sm font-semibold">01. Multi-mode AI Tutor &amp; Photo Solver</h3>
                  <p className="text-xs app-muted mt-1 leading-relaxed">
                    Switch between Simple Tutor, 16-Mark Answer, Viva Prep, or Step-by-Step Solver—and attach photos of diagrams or problems.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold">02. Daily AI Study Coach &amp; Quizzes</h3>
                  <p className="text-xs app-muted mt-1 leading-relaxed">
                    Get a personalized daily briefing and 5-question multiple-choice quizzes with instant explanations and weak-topic tracking.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold">03. Day-by-Day Exam Planner</h3>
                  <p className="text-xs app-muted mt-1 leading-relaxed">
                    Build a realistic revision roadmap based on your exam date, daily study goal, and remaining repeated questions.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold">04. Smart Notes &amp; Live Translate</h3>
                  <p className="text-xs app-muted mt-1 leading-relaxed">
                    Condense raw notes into cheat sheets, formula lists, or flashcards—plus real-time speech lecture translation.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl overflow-hidden gold-frame aspect-[4/3] order-1 lg:order-2">
              <ResilientImage
                src={AI_STUDY_IMG}
                alt="Minimalist engineering study desk with graph notebook, pen, and laptop in natural daylight"
                className="w-full h-full"
              />
            </div>
          </div>
        </section>

        {/* Syllabus & How it works */}
        <section id="syllabus-info" className="border-t app-divider bg-[var(--surface)]/70">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 grid md:grid-cols-2 gap-8 sm:gap-12">
            <div className="space-y-3 sm:space-y-4">
              <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-tight">
                Complete Regulation 2024 syllabus built in
              </h2>
              <p className="text-sm app-muted leading-relaxed">
                Browse subject codes, credits, and official curriculum PDF links for Computer
                Science, Information Technology, AI &amp; Data Science, ECE, EEE, and Mechanical
                Engineering. Expand any course to view or generate its 5-unit exam breakdown.
              </p>
            </div>
            <div id="how-it-works" className="space-y-3">
              <h2 className="font-display text-2xl font-semibold tracking-tight">
                How it works
              </h2>
              <ol className="space-y-2 text-sm app-muted">
                <li>1. Create an account with Gmail &amp; password (or continue with Google) and verify your register number, phone, and department.</li>
                <li>2. Fill in optional details like stay type, target CGPA, exam date, and emergency contact in Profile.</li>
                <li>3. Open Papers, AI Coach, and Flashcards to target repeated exam questions.</li>
                <li>4. Track daily hours, Pomodoro blocks, streaks, XP, and your attendance record.</li>
              </ol>
            </div>
          </div>
        </section>
      </main>

      <div className="gold-line" />
      <footer className="py-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs app-muted text-center sm:text-left">
          <span>LICET X LEARN · Unofficial student resource</span>
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <span>{contact.team}</span>
            {contact.email && <span>{contact.email}</span>}
            <a
              href="https://licet.ac.in"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4 hover:text-[var(--gold)]"
            >
              LICET official site
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
