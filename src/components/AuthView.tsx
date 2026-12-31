import React, { useEffect, useState } from "react";
import { ArrowLeft, Check, Copy, Eye, EyeOff, Loader2, Lock, Mail, Moon, Shield, Sun, UserPlus } from "lucide-react";
import { ui } from "../assets/ui";
import { AnimatedAuthBg } from "./AnimatedAuthBg";
import { api, setAuthToken } from "../lib/api";
import { signInWithGoogle } from "../lib/firebase";
import { DEPTS } from "../shared/syllabus";
import type { AuthUser, GenderOption, HomePayload, ThemeLook } from "../types";

const CAMPUS_GAMER = "/assets/aistudio/Gothic_Loyola-ICAM_Under_Shadowed_Skies_ba4211a1.png";
const CAMPUS_LEARNER = "/src/assets/images/licet_learner_campus_1798627619586.jpg";

type AuthViewProps = {
  initialRole: "student" | "admin";
  initialMode?: "login" | "signup";
  pendingOnboardingUser?: AuthUser | null;
  bannerMessage?: string;
  look?: ThemeLook;
  onToggleLook?: () => void;
  onBack: () => void;
  onAuthenticated: (user: AuthUser, home?: HomePayload) => void;
};

export function AuthView({
  initialRole,
  initialMode = "login",
  pendingOnboardingUser = null,
  bannerMessage = "",
  look = "gamer",
  onToggleLook,
  onBack,
  onAuthenticated,
}: AuthViewProps) {
  const [role, setRole] = useState<"student" | "admin">(initialRole);
  const [authMode, setAuthMode] = useState<"login" | "signup">(initialMode);
  const [step, setStep] = useState<"signin" | "onboarding">(
    pendingOnboardingUser && !pendingOnboardingUser.onboarded ? "onboarding" : "signin"
  );
  const [error, setError] = useState(bannerMessage);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [domainCopied, setDomainCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  // Email / password & signup fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [gender, setGender] = useState<"" | GenderOption>("");
  const [reg, setReg] = useState("");
  const [phone, setPhone] = useState("");
  const [dept, setDept] = useState(Object.keys(DEPTS)[0] || "");
  const [sem, setSem] = useState(1);
  const [listed, setListed] = useState(true);

  useEffect(() => {
    setError(bannerMessage);
  }, [bannerMessage]);

  useEffect(() => {
    if (pendingOnboardingUser && !pendingOnboardingUser.onboarded) {
      setStep("onboarding");
      if (pendingOnboardingUser.name && !name) {
        setName(pendingOnboardingUser.name);
      }
    }
  }, [pendingOnboardingUser]);

  async function handleGoogleSignIn(targetRole: "student" | "admin") {
    setError("");
    setUnauthorizedDomain(null);
    setBusy(true);
    try {
      setAuthToken(null);
      const cred = await signInWithGoogle();
      const meRes = await api<{ user: AuthUser }>("/me");

      if (targetRole === "admin") {
        if (meRes.user.role === "admin") {
          onAuthenticated(meRes.user);
          return;
        }
        setError(
          "Admin accounts cannot be created here. Sign in with an authorized admin account provisioned by the portal owner."
        );
        return;
      }

      if (meRes.user.role === "admin" && !meRes.user.onboarded) {
        onAuthenticated(meRes.user);
        return;
      }

      if (!meRes.user.onboarded) {
        setName(cred.user.displayName || meRes.user.name || "");
        setStep("onboarding");
        return;
      }

      const home = await api<HomePayload>("/home");
      onAuthenticated(meRes.user, home);
    } catch (err) {
      const code = (err as { code?: string })?.code || "";
      const msg = err instanceof Error ? err.message : "Google sign-in failed.";
      if (code === "auth/unauthorized-domain" || msg.includes("auth/unauthorized-domain")) {
        const host = window.location.hostname || "this domain";
        setUnauthorizedDomain(host);
        setError(
          `Google Sign-In is blocked because "${host}" is not yet in Firebase Authorized domains.`
        );
      } else if (code === "auth/popup-closed-by-user" || msg.includes("popup-closed-by-user")) {
        setError("Sign-in window was closed. Please try again.");
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  }

  async function copyDomain() {
    if (!unauthorizedDomain) return;
    try {
      await navigator.clipboard.writeText(unauthorizedDomain);
      setDomainCopied(true);
      window.setTimeout(() => setDomainCopied(false), 2000);
    } catch {
      // clipboard unavailable
    }
  }

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await api<{ token: string; user: AuthUser; home: HomePayload }>("/auth/login", {
        public: true,
        body: { email, password },
      });
      setAuthToken(res.token);
      if (role === "admin" && res.user.role !== "admin") {
        setError("This account does not have admin desk privileges.");
        setAuthToken(null);
        return;
      }
      onAuthenticated(res.user, res.home);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePasswordSignup(e: React.FormEvent) {
    e.preventDefault();
    if (!gender) {
      setError("Please select your gender.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const res = await api<{ token: string; user: AuthUser; home: HomePayload }>("/auth/signup", {
        public: true,
        body: { name, email, password, reg, phone, gender, dept, sem, listed },
      });
      setAuthToken(res.token);
      onAuthenticated(res.user, res.home);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account.");
    } finally {
      setBusy(false);
    }
  }

  async function handleOnboardingSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!gender) {
      setError("Please select your gender.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const res = await api<{ user: AuthUser; home: HomePayload }>("/onboarding", {
        body: { name, reg, phone, gender, dept, sem, listed },
      });
      onAuthenticated(res.user, res.home);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save student profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page bg-[var(--canvas)] text-[var(--ink)] relative overflow-hidden">
      <aside className="auth-art relative overflow-hidden gold-border-right">
        <img
          src={CAMPUS_GAMER}
          alt="Gothic Loyola-ICAM College of Engineering and Technology campus"
          className="auth-campus-img campus-gamer-img"
        />
        <img
          src={CAMPUS_LEARNER}
          alt="Sunlit Loyola-ICAM College of Engineering and Technology campus courtyard"
          referrerPolicy="no-referrer"
          className="auth-campus-img campus-learner-img"
        />
        <div className="auth-campus-scrim" />
        <div className="relative z-10 flex flex-col items-start gap-1.5 sm:gap-2.5">
          <div className="w-12 h-12 sm:w-16 sm:h-16 lg:w-20 lg:h-20 rounded-xl lg:rounded-2xl p-1 gold-frame bg-black/40 backdrop-blur-sm">
            <img src={ui.seal} alt="LICET seal" className="w-full h-full object-contain rounded-lg lg:rounded-xl" />
          </div>
          <div className="gold-line w-20 sm:w-28 my-0.5 lg:my-1" />
          <p className="auth-brand">LICET X LEARN</p>
          <p className="hidden sm:block text-xs lg:text-sm text-white/90 max-w-sm">
            Loyola-ICAM College of Engineering and Technology · Regulation 2024 Study Vault
          </p>
          <p className="auth-tag text-xs sm:text-sm">Learn. Level up. Shine.</p>
        </div>
      </aside>

      <div className="relative flex flex-col min-h-0 lg:min-h-[100dvh] overflow-hidden">
        <AnimatedAuthBg />

        <header className="relative z-10 max-w-5xl w-full mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 sm:gap-2 min-h-[38px] text-xs sm:text-sm font-medium app-muted hover:text-[var(--ink)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to home
          </button>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {onToggleLook && (
              <button
                type="button"
                onClick={onToggleLook}
                className="app-btn-secondary min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                {look === "gamer" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {look === "gamer" ? "Learner" : "Gamer"}
              </button>
            )}
            <span className="hidden sm:inline text-sm font-bold tracking-wide text-[var(--gold)] whitespace-nowrap shrink-0">
              LICET X LEARN
            </span>
          </div>
        </header>

        <main className="relative z-10 flex-1 flex items-center justify-center px-3.5 sm:px-5 py-5 sm:py-8">
          <div className="w-full max-w-[460px] app-surface gold-card rounded-2xl overflow-hidden view-enter">
            <div className="gold-line-top" />

            {step === "signin" ? (
              <>
                <div className="px-4 sm:px-6 pt-5 sm:pt-6 pb-4 border-b app-divider">
                  <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                    {role === "admin"
                      ? "Admin desk sign in"
                      : authMode === "signup"
                        ? "Create student account"
                        : "Sign in to study vault"}
                  </h1>
                  <p className="text-xs app-muted mt-1.5 leading-relaxed">
                    {role === "admin"
                      ? "Admin accounts cannot be created here. Sign in with an account authorized by the portal owner."
                      : authMode === "signup"
                        ? "Register with your Gmail, password, college register number, phone number, and department. These details stay locked after signup."
                        : "Continue with Google or sign in with your registered Gmail and password."}
                  </p>
                </div>

                <div className="p-4 sm:p-6 space-y-4">
                  {/* Role selector */}
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl app-subtle border app-divider">
                    <button
                      type="button"
                      onClick={() => {
                        setRole("student");
                        setError("");
                      }}
                      className={`py-2 px-3 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                        role === "student"
                          ? "bg-[var(--surface)] text-[var(--ink)] shadow-sm border border-[var(--gold)]/40"
                          : "app-muted hover:text-[var(--ink)]"
                      }`}
                    >
                      Student
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRole("admin");
                        setAuthMode("login");
                        setError("");
                      }}
                      className={`py-2 px-3 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                        role === "admin"
                          ? "bg-[var(--surface)] text-[var(--ink)] shadow-sm border border-[var(--gold)]/40"
                          : "app-muted hover:text-[var(--ink)]"
                      }`}
                    >
                      Admin desk
                    </button>
                  </div>

                  {/* Login / Create account toggle (student only) */}
                  {role === "student" && (
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl app-subtle border app-divider">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode("login");
                          setError("");
                        }}
                        className={`py-2 px-3 text-xs font-semibold rounded-lg transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                          authMode === "login"
                            ? "app-btn-primary"
                            : "app-muted hover:text-[var(--ink)]"
                        }`}
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Sign in
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode("signup");
                          setError("");
                        }}
                        className={`py-2 px-3 text-xs font-semibold rounded-lg transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                          authMode === "signup"
                            ? "app-btn-primary"
                            : "app-muted hover:text-[var(--ink)]"
                        }`}
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Create account
                      </button>
                    </div>
                  )}

                  {authMode === "login" || role === "admin" ? (
                    <form onSubmit={handlePasswordLogin} className="space-y-3.5">
                      <div>
                        <label className="block text-xs font-semibold mb-1.5" htmlFor="login-email">
                          Gmail / Email address
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 app-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="login-email"
                            type="email"
                            required
                            autoComplete="email"
                            placeholder="name@gmail.com"
                            className="app-input w-full pl-9 pr-3.5 py-2.5 text-sm rounded-lg"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold mb-1.5" htmlFor="login-pwd">
                          Password
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 app-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="login-pwd"
                            type={showPwd ? "text" : "password"}
                            required
                            autoComplete="current-password"
                            placeholder="Enter your password"
                            className="app-input w-full pl-9 pr-10 py-2.5 text-sm rounded-lg"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPwd((v) => !v)}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 app-muted hover:text-[var(--ink)] p-2 cursor-pointer"
                            aria-label={showPwd ? "Hide password" : "Show password"}
                          >
                            {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        className="app-btn-primary w-full py-2.5 px-4 text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                        {role === "admin" ? "Sign in to admin desk" : "Sign in with email"}
                      </button>

                      {role === "student" && (
                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEmail("rio353475@gmail.com");
                              setPassword("MASTER123");
                            }}
                            className="w-full py-2 px-3 rounded-lg border border-[var(--gold)]/50 bg-[var(--gold-soft)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--gold)] transition-all cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            <span>⚡ Fill Demo Account (rio353475@gmail.com / MASTER123)</span>
                          </button>
                        </div>
                      )}
                    </form>
                  ) : (
                    <form onSubmit={handlePasswordSignup} className="space-y-3">
                      <div className="grid sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold mb-1" htmlFor="su-name">
                            Full name
                          </label>
                          <input
                            id="su-name"
                            required
                            placeholder="e.g. Arun Kumar"
                            className="app-input w-full px-3.5 py-2 text-sm rounded-lg"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1" htmlFor="su-gender">
                            Gender <span className="text-[var(--danger)]">*</span>
                          </label>
                          <select
                            id="su-gender"
                            required
                            className="app-input w-full px-2.5 py-2 text-sm rounded-lg"
                            value={gender}
                            onChange={(e) => setGender(e.target.value as "" | GenderOption)}
                          >
                            <option value="">Select</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Transgender">Transgender</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold mb-1" htmlFor="su-email">
                            Gmail / Email
                          </label>
                          <input
                            id="su-email"
                            type="email"
                            required
                            autoComplete="email"
                            placeholder="student@gmail.com"
                            className="app-input w-full px-3 py-2 text-sm rounded-lg"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1" htmlFor="su-pwd">
                            Password
                          </label>
                          <div className="relative">
                            <input
                              id="su-pwd"
                              type={showPwd ? "text" : "password"}
                              required
                              minLength={6}
                              autoComplete="new-password"
                              placeholder="Min 6 chars"
                              className="app-input w-full pl-3 pr-10 py-2 text-sm rounded-lg"
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                            />
                            <button
                              type="button"
                              onClick={() => setShowPwd((v) => !v)}
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 app-muted hover:text-[var(--ink)] p-2 cursor-pointer"
                              aria-label={showPwd ? "Hide password" : "Show password"}
                            >
                              {showPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold mb-1" htmlFor="su-reg">
                            Register number
                          </label>
                          <input
                            id="su-reg"
                            required
                            placeholder="311124104001"
                            className="app-input w-full px-3 py-2 text-sm rounded-lg font-mono-tabular"
                            value={reg}
                            onChange={(e) => setReg(e.target.value.toUpperCase())}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1" htmlFor="su-phone">
                            Phone number
                          </label>
                          <input
                            id="su-phone"
                            type="tel"
                            required
                            placeholder="+91 98765 43210"
                            className="app-input w-full px-3 py-2 text-sm rounded-lg font-mono-tabular"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold mb-1" htmlFor="su-dept">
                            Department
                          </label>
                          <select
                            id="su-dept"
                            className="app-input w-full px-3 py-2 text-sm rounded-lg"
                            value={dept}
                            onChange={(e) => setDept(e.target.value)}
                            required
                          >
                            {Object.keys(DEPTS).map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1" htmlFor="su-sem">
                            Semester
                          </label>
                          <select
                            id="su-sem"
                            className="app-input w-full px-2.5 py-2 text-sm rounded-lg"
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
                      </div>

                      <label className="flex items-start gap-2 text-xs app-muted cursor-pointer pt-0.5">
                        <input
                          type="checkbox"
                          className="mt-0.5 rounded"
                          checked={listed}
                          onChange={(e) => setListed(e.target.checked)}
                        />
                        <span>Appear on the recent visitors list for fellow students</span>
                      </label>

                      <button
                        type="submit"
                        disabled={busy}
                        className="app-btn-primary w-full py-2.5 px-4 text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2"
                      >
                        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                        Create account &amp; continue
                      </button>

                      <p className="text-[11px] app-muted text-center">
                        Name, Gmail, register number, phone, password &amp; department are locked once saved.
                      </p>
                    </form>
                  )}

                  {role === "student" && (
                    <>
                      {/* Divider */}
                      <div className="flex items-center gap-3 pt-1">
                        <div className="gold-line flex-1" />
                        <span className="text-[11px] app-muted uppercase tracking-wider">or</span>
                        <div className="gold-line flex-1" />
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleGoogleSignIn("student")}
                        className="app-btn-secondary gold-outline w-full py-2.5 px-4 text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2.5"
                      >
                        {busy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Shield className="w-4 h-4 text-[var(--gold)]" />
                        )}
                        Continue with Google
                      </button>
                    </>
                  )}

                  {error && (
                    <div
                      role="alert"
                      className="text-xs font-medium px-3.5 py-3 rounded-lg border border-[var(--danger)]/45 text-[var(--danger)] bg-[var(--surface-subtle)] space-y-2.5"
                    >
                      <p>{error}</p>
                      {unauthorizedDomain && (
                        <div className="space-y-2 pt-1.5 border-t border-[var(--danger)]/20 text-[var(--ink)]">
                          <p className="text-[11px] app-muted leading-relaxed">
                            Fix in <b>Firebase Console</b> → Authentication → Settings → <b>Authorized domains</b> → Add domain:
                          </p>
                          <div className="flex items-center gap-2">
                            <code className="flex-1 min-w-0 truncate px-2.5 py-1.5 rounded bg-[var(--canvas)] border app-divider font-mono-tabular text-[11px]">
                              {unauthorizedDomain}
                            </code>
                            <button
                              type="button"
                              onClick={() => void copyDomain()}
                              className="app-btn-secondary px-2.5 py-1.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                            >
                              {domainCopied ? <Check className="w-3.5 h-3.5 text-[var(--success)]" /> : <Copy className="w-3.5 h-3.5" />}
                              {domainCopied ? "Copied" : "Copy"}
                            </button>
                          </div>
                          {role === "student" && (
                            <p className="text-[11px] text-[var(--gold)]">
                              Meanwhile, students can sign in or create an account right above using Gmail &amp; Password.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="px-4 sm:px-6 pt-5 sm:pt-6 pb-4 border-b app-divider">
                  <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                    Complete student profile
                  </h1>
                  <p className="text-xs app-muted mt-1.5 leading-relaxed">
                    Enter your register number, phone number, and department. These details are locked after registration.
                  </p>
                </div>

                <form onSubmit={handleOnboardingSubmit} className="p-4 sm:p-6 space-y-3.5">
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1" htmlFor="onb-name">
                        Full name
                      </label>
                      <input
                        id="onb-name"
                        className="app-input w-full px-3.5 py-2.5 text-sm rounded-lg"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1" htmlFor="onb-gender">
                        Gender <span className="text-[var(--danger)]">*</span>
                      </label>
                      <select
                        id="onb-gender"
                        required
                        className="app-input w-full px-2.5 py-2.5 text-sm rounded-lg"
                        value={gender}
                        onChange={(e) => setGender(e.target.value as "" | GenderOption)}
                      >
                        <option value="">Select</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Transgender">Transgender</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1" htmlFor="onb-reg">
                        Register number
                      </label>
                      <input
                        id="onb-reg"
                        className="app-input w-full px-3 py-2.5 text-sm rounded-lg font-mono-tabular"
                        placeholder="311124104001"
                        value={reg}
                        onChange={(e) => setReg(e.target.value.toUpperCase())}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1" htmlFor="onb-phone">
                        Phone number
                      </label>
                      <input
                        id="onb-phone"
                        type="tel"
                        className="app-input w-full px-3 py-2.5 text-sm rounded-lg font-mono-tabular"
                        placeholder="+91 98765 43210"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1" htmlFor="onb-dept">
                        Department
                      </label>
                      <select
                        id="onb-dept"
                        className="app-input w-full px-3 py-2.5 text-sm rounded-lg"
                        value={dept}
                        onChange={(e) => setDept(e.target.value)}
                        required
                      >
                        {Object.keys(DEPTS).map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1" htmlFor="onb-sem">
                        Semester
                      </label>
                      <select
                        id="onb-sem"
                        className="app-input w-full px-3 py-2.5 text-sm rounded-lg"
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
                  </div>
                  <label className="flex items-start gap-2.5 text-xs app-muted cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5 rounded"
                      checked={listed}
                      onChange={(e) => setListed(e.target.checked)}
                    />
                    <span>Appear on the recent visitors list for fellow students</span>
                  </label>
                  <button
                    type="submit"
                    disabled={busy}
                    className="app-btn-primary w-full py-2.5 px-4 text-sm font-semibold rounded-lg"
                  >
                    {busy ? "Saving profile..." : "Enter workspace"}
                  </button>
                  {error && (
                    <p role="alert" className="text-xs text-[var(--danger)] font-medium">
                      {error}
                    </p>
                  )}
                </form>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
