import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import type { Request, Response, NextFunction } from "express";
import multer from "multer";
import { WebSocketServer } from "ws";
import { Modality, type LiveServerMessage } from "@google/genai";
import { adminAuth } from "./src/lib/firebase-admin.ts";
import {
  createSessionToken,
  getAdminDept,
  getOrCreateGoogleUser,
  getUserByEmail,
  getUserByReg,
  getUserByUid,
  hasAnyAdmin,
  hashPassword,
  inferDeptFromClassOrReg,
  isMainAdmin,
  store,
  verifyPassword,
  verifySessionToken,
  type PaperAiAnalysis,
  type UserRecord,
} from "./server/store.ts";
import {
  analyzeQuestionPaperPdf,
  chatWithTutor,
  extractQuestionsFromText,
  generateExamAnswer,
  generateFlashcardsFromTopic,
  generateQuiz,
  generateStudyCoachBriefing,
  generateStudyPlan,
  generateUnitBreakdown,
  getLiveClient,
  isAiConfigured,
  transformNotes,
} from "./server/ai.ts";
import type { ChatTurn, StudyPlanDay } from "./server/ai.ts";
import { DEPTS, UNITS, parseSemesterSubjects } from "./src/shared/syllabus.ts";

const PORT = Number(process.env.PORT) || 3000;
const UPLOAD_DIR = path.resolve(
  process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads")
);
const MIN_ATTENDANCE = 75;
const IST_OFFSET = 330 * 60000;
const MAX_TIMER_SECONDS = 4 * 3600;

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

type AuthedRequest = Request & { appUser?: UserRecord };

/* ---------- helpers ---------- */
const wrap =
  (fn: (req: AuthedRequest, res: Response, next: NextFunction) => unknown) =>
  (req: AuthedRequest, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

const dayKey = (ts: number) => new Date(ts + IST_OFFSET).toISOString().slice(0, 10);
const todayKey = () => dayKey(Date.now());
const daysFromNow = (dateStr: string) =>
  Math.round((Date.parse(dateStr) - Date.parse(todayKey())) / 864e5);
const normQ = (q: string) => q.toLowerCase().replace(/[^a-z0-9]/g, "");
const isDate = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const clip = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);
const csvCell = (val: unknown) => {
  const s = String(val ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const VALID_GRADES = ["O", "A+", "A", "B+", "B", "C", "U"] as const;
const VALID_GENDERS = ["Male", "Female", "Transgender"] as const;
const normalizeGender = (val: unknown): "Male" | "Female" | "Transgender" | null => {
  const s = clip(val, 20);
  if (s === "Male" || s === "Female" || s === "Transgender") return s;
  return null;
};
const VALID_STAY_TYPES = ["Day Scholar", "Hostel", "PG / Outside"] as const;
const VALID_BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

// AI rate limit: 50 calls per user per hour
const aiUsage = new Map<number, { n: number; reset: number }>();
function consumeAiQuota(userId: number): boolean {
  const now = Date.now();
  const entry = aiUsage.get(userId) || { n: 0, reset: now + 3600000 };
  if (entry.reset <= now) {
    entry.n = 0;
    entry.reset = now + 3600000;
  }
  if (entry.n >= 50) return false;
  entry.n++;
  aiUsage.set(userId, entry);
  return true;
}

const publicUser = (u: UserRecord) => ({
  name: u.name,
  reg: u.reg,
  email: u.email,
  gender: u.gender ?? null,
  role: u.role,
  adminScope: u.role === "admin" ? (isMainAdmin(u) ? ("main" as const) : ("department" as const)) : undefined,
  dept: u.dept,
  phone: u.phone,
  avatarUrl: u.avatarUrl ?? null,
  onboarded: u.onboarded,
  authProvider: u.authProvider,
});

/* ---------- express app ---------- */
const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  if (req.path === "/api/chat") return next();
  return express.json({ limit: "600kb" })(req, res, next);
});
const chatJsonParser = express.json({ limit: "8mb" });

/* ---------- dual auth middleware (Firebase Google OR local session token) ---------- */
async function resolveUserFromToken(token: string): Promise<UserRecord | null> {
  if (!token) return null;
  if (token.startsWith("lx.")) {
    const verified = verifySessionToken(token);
    if (!verified) return null;
    return getUserByUid(verified.uid) ?? null;
  }
  const decoded = await adminAuth.verifyIdToken(token);
  return getOrCreateGoogleUser(
    decoded.uid,
    decoded.email ?? "",
    typeof decoded.name === "string" ? decoded.name : undefined,
    Boolean(decoded.email_verified)
  );
}

async function requireUser(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Please sign in to continue." });
    return;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: "Please sign in to continue." });
    return;
  }
  try {
    const user = await resolveUserFromToken(token);
    if (!user) {
      res.status(401).json({ error: "Your sign-in session expired. Please sign in again." });
      return;
    }
    req.appUser = user;
    next();
  } catch (err) {
    console.error("Auth verification failed:", err);
    res.status(401).json({ error: "Your sign-in session expired. Please sign in again." });
  }
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  void requireUser(req, res, () => {
    if (!req.appUser || req.appUser.role !== "admin") {
      res.status(403).json({ error: "Admin desk access required." });
      return;
    }
    if (!isMainAdmin(req.appUser) && !getAdminDept(req.appUser)) {
      res.status(403).json({ error: "Department admin account is missing an assigned department." });
      return;
    }
    next();
  });
}

function canStudentAccessDept(userDept: string | null | undefined, itemDept: string | null | undefined): boolean {
  if (!itemDept) return true; // college-wide / common
  if (!userDept) return false;
  return itemDept === userDept;
}

function canAdminAccessDept(admin: UserRecord, itemDept: string | null | undefined): boolean {
  if (isMainAdmin(admin)) return true;
  const adminDept = getAdminDept(admin);
  if (!adminDept) return false;
  return !itemDept || itemDept === adminDept;
}

function canAdminMutateDept(admin: UserRecord, itemDept: string | null | undefined): boolean {
  if (isMainAdmin(admin)) return true;
  const adminDept = getAdminDept(admin);
  return Boolean(adminDept && itemDept === adminDept);
}

/* ---------- store helpers ---------- */
type RepeatedItem = {
  key: string;
  q: string;
  subject: string;
  sem: number;
  n: number;
};

function getAllPapers(deptFilter?: string | null, includeAllDepts = false) {
  return [...store.data.papers]
    .filter((r) => includeAllDepts || canStudentAccessDept(deptFilter, r.dept ?? null))
    .sort((a, b) => b.year - a.year || b.id - a.id)
    .map((r) => ({
      id: r.id,
      subject: r.subject,
      dept: r.dept ?? null,
      sem: r.sem,
      type: r.type,
      year: r.year,
      questions: Array.isArray(r.questions) ? r.questions : [],
      hasPdf: Boolean(r.pdfFile),
      assignedBy: r.assignedBy ?? null,
      aiAnalysis: r.aiAnalysis ?? null,
    }));
}

function repeatedCounts(
  sem?: number | null,
  dept?: string | null,
  includeAllDepts = false
): RepeatedItem[] {
  const all = getAllPapers(dept, includeAllDepts);
  const map = new Map<string, RepeatedItem>();
  for (const p of all) {
    if (sem && p.sem !== sem) continue;
    const seen = new Set<string>();
    for (const q of p.questions) {
      const normalized = normQ(q);
      if (!normalized) continue;
      const key = `${p.subject}|${normalized}`;
      if (!seen.has(key)) {
        seen.add(key);
        const existing = map.get(key) || { key, q, subject: p.subject, sem: p.sem, n: 0 };
        existing.n++;
        map.set(key, existing);
      }
    }
  }
  return [...map.values()].sort((a, b) => b.n - a.n);
}

function attendanceFor(reg: string) {
  const normReg = reg.toUpperCase();
  const rows = store.data.attendance.filter((a) => a.reg.toUpperCase() === normReg);
  const held = rows.length;
  const came = rows.reduce((sum, r) => sum + (r.present ? 1 : 0), 0);
  const pct = held ? (came / held) * 100 : null;
  const lastDate = rows.length ? rows.map((r) => r.date).sort()[rows.length - 1] : null;
  let note: string;
  if (pct === null) {
    note = "Your attendance hasn't been added yet. Ask your class admin or use the What-If simulator below.";
  } else {
    const need = Math.ceil((MIN_ATTENDANCE * held - 100 * came) / (100 - MIN_ATTENDANCE));
    const spare = Math.floor((100 * came - MIN_ATTENDANCE * held) / MIN_ATTENDANCE);
    note =
      `Present ${came} of ${held} days. ` +
      (pct < MIN_ATTENDANCE
        ? `Attend the next ${Math.max(1, need)} days to reach ${MIN_ATTENDANCE}%.`
        : `You can miss ${Math.max(0, spare)} more days and stay at ${MIN_ATTENDANCE}% or above.`) +
      (lastDate ? ` Updated ${lastDate}.` : "");
  }
  return {
    pct: pct === null ? null : Math.floor(pct * 10) / 10,
    held,
    came,
    min: MIN_ATTENDANCE,
    note,
  };
}

function addStudySeconds(uid: number, day: string, seconds: number) {
  const existing = store.data.studyDays.find((s) => s.userId === uid && s.day === day);
  if (existing) {
    existing.seconds += seconds;
  } else {
    store.data.studyDays.push({ userId: uid, day, seconds });
  }
}

function grantXp(uid: number, awardKey: string, points: number): boolean {
  const dayKeyed = `${todayKey()}|${awardKey}`;
  const exists = store.data.xpAwards.some((a) => a.userId === uid && a.awardKey === dayKeyed);
  if (exists) return false;
  store.data.xpAwards.push({ userId: uid, awardKey: dayKeyed });
  const user = store.data.users.find((u) => u.id === uid);
  if (user) user.xp += points;
  store.save();
  return true;
}

function getRecentVisitors() {
  const userMap = new Map(store.data.users.map((u) => [u.id, u]));
  return [...store.data.visits]
    .filter((v) => {
      if (!v.userId) return false;
      const u = userMap.get(v.userId);
      return Boolean(u && u.listed && !u.hide);
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, 10)
    .map(({ name, dept, at }) => ({ name, dept, at }));
}

function recordVisit(u: UserRecord) {
  if (u.listed && !u.hide) {
    store.data.visits.push({
      id: store.nextId("visits"),
      userId: u.id,
      name: u.name,
      dept: u.dept,
      at: Date.now(),
    });
    if (store.data.visits.length > 200) {
      store.data.visits = store.data.visits.slice(-200);
    }
    store.save();
  }
}

function getGlobalExamSettings() {
  const s = store.data.settings;
  return {
    examDate: s?.examDate || null,
    examTitle: s?.examTitle || null,
    updatedAt: s?.updatedAt || null,
  };
}

function getDeptExamSettings(dept: string) {
  const s = store.data.deptExamSettings?.[dept];
  return {
    examDate: s?.examDate || null,
    examTitle: s?.examTitle || null,
    updatedAt: s?.updatedAt || null,
  };
}

function homePayload(u: UserRecord) {
  const now = Date.now();
  const today = todayKey();
  const isAdmin = u.role === "admin";
  const mainAdmin = isMainAdmin(u);
  const viewerDept = isAdmin ? getAdminDept(u) : u.dept;

  const daysMap: Record<string, number> = {};
  for (const s of store.data.studyDays) {
    if (s.userId === u.id) daysMap[s.day] = s.seconds;
  }
  const timer = store.data.activeTimers.find((t) => t.userId === u.id);
  const runningSecs = timer ? Math.min((now - timer.startedAt) / 1000, MAX_TIMER_SECONDS) : 0;
  const timerDay = timer ? dayKey(timer.startedAt) : null;
  const secondsOn = (k: string) => (daysMap[k] || 0) + (timerDay === k ? runningSecs : 0);
  const studiedOn = (k: string) => secondsOn(k) >= 60;

  let streak = 0;
  for (let i = studiedOn(today) ? 0 : 1; studiedOn(dayKey(now - i * 864e5)); i++) {
    streak++;
  }

  const last7 = [6, 5, 4, 3, 2, 1, 0].map((i) => {
    const day = dayKey(now - i * 864e5);
    return { day, seconds: secondsOn(day), studied: studiedOn(day) };
  });
  const allSeconds = Object.values(daysMap).reduce((a, b) => a + b, 0) + runningSecs;

  const w = store.data.waterLogs.find((x) => x.userId === u.id);
  const water = w && w.day === today ? { n: w.n, at: w.at } : { n: 0, at: now };

  const top = repeatedCounts(null, viewerDept, mainAdmin).slice(0, 5);
  const doneKeys = new Set(
    store.data.readyQuestions.filter((r) => r.userId === u.id).map((r) => r.questionKey)
  );
  const readyDone = top.filter((x) => doneKeys.has(x.key)).length;

  const board = [...store.data.users]
    .filter((x) => x.role === "student" && (!u.dept || x.dept === u.dept))
    .sort((a, b) => b.xp - a.xp)
    .slice(0, 5)
    .map((s) => ({ name: s.hide ? "Shadow Hunter" : s.name, xp: s.xp }));

  const focusMinutesToday = store.data.focusSessions
    .filter((f) => f.userId === u.id && f.day === today)
    .reduce((sum, f) => sum + f.minutes, 0);

  const notesCount = store.data.notes.filter((n) => n.userId === u.id).length;
  const quizzesCount = store.data.quizAttempts.filter((q) => q.userId === u.id).length;
  const userAssignments = store.data.assignments.filter((a) => a.userId === u.id);

  const completedAssigned = new Set(
    store.data.assignedCompletions.filter((c) => c.userId === u.id).map((c) => c.assignedId)
  );
  const visibleDeptAssignments = !isAdmin
    ? store.data.deptAssignments.filter(
        (a) => canStudentAccessDept(u.dept, a.dept) && (!a.sem || !u.sem || a.sem === u.sem)
      )
    : [];
  const deptPending = visibleDeptAssignments.filter((a) => !completedAssigned.has(a.id)).length;
  const deptDone = visibleDeptAssignments.filter((a) => completedAssigned.has(a.id)).length;

  const assignmentsPending = userAssignments.filter((a) => !a.done).length + deptPending;
  const assignmentsDone = userAssignments.filter((a) => a.done).length + deptDone;
  const userCards = store.data.flashcards.filter((c) => c.userId === u.id);
  const flashcardsDue = userCards.filter((c) => !c.mastered).length;
  const flashcardsMastered = userCards.filter((c) => c.mastered).length;

  const att = attendanceFor(u.reg);
  const level = Math.floor(u.xp / 400) + 1;
  const hunterStats = {
    str: Math.min(99, 10 + Math.floor(allSeconds / 1800) + streak * 3 + assignmentsDone * 2),
    int: Math.min(99, 10 + notesCount * 4 + quizzesCount * 6 + flashcardsMastered * 2 + readyDone * 5),
    vit: Math.min(99, 10 + water.n * 5 + (u.bed ? 10 : 0) + Math.min(30, Math.floor((att.pct ?? 0) * 0.3))),
    agi: Math.min(99, 10 + Math.floor(focusMinutesToday / 5) + streak * 2),
    per: Math.min(99, 10 + Math.floor((att.pct ?? 50) * 0.7) + readyDone * 3),
  };

  const deptExam = u.dept ? getDeptExamSettings(u.dept) : { examDate: null, examTitle: null, updatedAt: null };
  const globalExam = getGlobalExamSettings();
  const adminUserExam = u.examAssignedByAdmin ? u.exam : null;
  const adminExamDate = deptExam.examDate || globalExam.examDate || adminUserExam || null;
  const adminExamTitle = deptExam.examDate
    ? deptExam.examTitle || `${u.dept} Official Exam`
    : globalExam.examDate
      ? globalExam.examTitle || "Official Semester Exam"
      : adminUserExam
        ? "Assigned Exam Date"
        : null;
  const effectiveExam = adminExamDate || u.exam || null;

  const visibleAnnouncements = [...store.data.announcements]
    .filter((a) =>
      mainAdmin
        ? true
        : isAdmin
          ? canAdminAccessDept(u, a.dept)
          : canStudentAccessDept(u.dept, a.dept)
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 6);

  return {
    me: {
      name: u.name,
      reg: u.reg,
      email: u.email,
      gender: u.gender ?? null,
      role: u.role,
      adminScope: isAdmin ? (mainAdmin ? ("main" as const) : ("department" as const)) : undefined,
      onboarded: u.onboarded,
      authProvider: u.authProvider,
      address: u.address ?? null,
      phone: u.phone ?? null,
      guardianPhone: u.guardianPhone ?? null,
      stayType: u.stayType ?? null,
      bloodGroup: u.bloodGroup ?? null,
      targetCgpa: u.targetCgpa ?? null,
      bio: u.bio ?? null,
      avatarUrl: u.avatarUrl ?? null,
      dept: u.dept,
      goal: u.goal,
      sem: u.sem,
      exam: effectiveExam,
      bed: u.bed,
      listed: Boolean(u.listed),
      hide: Boolean(u.hide),
      quietDay: u.quietDay,
    },
    today,
    daysToExam: adminExamDate ? daysFromNow(adminExamDate) : null,
    examMeta: {
      date: adminExamDate,
      title: adminExamTitle,
      assignedByAdmin: Boolean(adminExamDate),
    },
    study: {
      todaySeconds: secondsOn(today),
      allSeconds,
      weekSeconds: last7.reduce((t, d) => t + d.seconds, 0),
      last7,
      streak,
      running: Boolean(timer),
      startedAt: timer ? timer.startedAt : null,
      focusMinutesToday,
    },
    water,
    xp: { total: u.xp, level, inLevel: u.xp % 400 },
    hunterStats,
    ready: { done: readyDone, total: top.length },
    notesCount,
    assignmentsPending,
    flashcardsDue,
    announcements: visibleAnnouncements,
    att,
    board,
    visitors: getRecentVisitors(),
    aiReady: isAiConfigured(),
  };
}

/* ---------- public routes ---------- */
app.get("/api/syllabus", (_req, res) => {
  res.json({ depts: DEPTS, units: UNITS });
});

app.get("/api/contact", (_req, res) => {
  res.json({
    team: process.env.CONTACT_TEAM || "LICET Student Study Collective",
    email: process.env.CONTACT_EMAIL || "",
    phone: process.env.CONTACT_PHONE || "",
  });
});

app.get("/api/auth/admin/status", (_req, res) => {
  res.json({
    needsSetup: false,
    envConfigured: Boolean((process.env.ADMIN_EMAIL || "").trim()),
  });
});

/* ---------- email/password signup & login ---------- */
app.post(
  "/api/auth/signup",
  wrap(async (req, res) => {
    const name = clip(req.body?.name, 80);
    const email = clip(req.body?.email, 160).toLowerCase();
    const password = String(req.body?.password || "");
    const reg = clip(req.body?.reg, 30).toUpperCase();
    const phone = clip(req.body?.phone, 20);
    const gender = normalizeGender(req.body?.gender);
    const dept = clip(req.body?.dept, 100);
    const semRaw = req.body?.sem ? Number(req.body.sem) : 1;
    const sem = semRaw >= 1 && semRaw <= 8 ? semRaw : 1;
    const listed = req.body?.listed !== false;

    if (name.length < 2) {
      res.status(400).json({ error: "Please enter your full name." });
      return;
    }
    if (!gender || !VALID_GENDERS.includes(gender)) {
      res.status(400).json({ error: "Please select your gender." });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: "Please enter a valid Gmail or email address." });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: "Password must be at least 6 characters long." });
      return;
    }
    if (!/^[A-Z0-9]{3,30}$/.test(reg)) {
      res.status(400).json({ error: "Register number should contain letters and digits only." });
      return;
    }
    const cleanDigits = phone.replace(/\D/g, "");
    if (cleanDigits.length < 8 || cleanDigits.length > 15) {
      res.status(400).json({ error: "Please enter a valid phone number." });
      return;
    }
    if (!DEPTS[dept]) {
      res.status(400).json({ error: "Please choose your department." });
      return;
    }
    if (getUserByEmail(email)) {
      res.status(409).json({ error: "An account with this email already exists. Please sign in." });
      return;
    }
    if (getUserByReg(reg)) {
      res.status(409).json({ error: "That register number is already registered." });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const envAdminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const role: "student" | "admin" =
      envAdminEmail && email === envAdminEmail ? "admin" : "student";

    const user: UserRecord = {
      id: store.nextId("users"),
      uid: `pwd_${crypto.randomBytes(12).toString("hex")}`,
      email,
      reg,
      name,
      gender,
      dept,
      role,
      onboarded: true,
      listed,
      hide: false,
      goal: 2,
      sem,
      exam: null,
      bed: "23:00",
      quietDay: null,
      address: null,
      phone,
      guardianPhone: null,
      stayType: null,
      bloodGroup: null,
      targetCgpa: null,
      bio: null,
      authProvider: "password",
      passwordHash: hash,
      passwordSalt: salt,
      xp: 0,
      createdAt: new Date().toISOString(),
    };

    store.data.users.push(user);
    // Automatically ensure the student is also in the roster for attendance if absent
    if (!store.data.roster.some((r) => r.reg.toUpperCase() === reg)) {
      const shortDept = dept.split(" ")[0] || "ENG";
      store.data.roster.push({ reg, name, cls: `${shortDept} Sem ${sem}`, dept });
    }
    store.save();
    recordVisit(user);

    const token = createSessionToken(user);
    res.status(201).json({ token, user: publicUser(user), home: homePayload(user) });
  })
);

app.post(
  "/api/auth/login",
  wrap(async (req, res) => {
    const email = clip(req.body?.email, 160).toLowerCase();
    const password = String(req.body?.password || "");
    if (!email || !password) {
      res.status(400).json({ error: "Enter both email and password." });
      return;
    }

    // Optional owner-provisioned admin login via environment variables (no hardcoded credentials).
    const envAdminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const envAdminPassword = process.env.ADMIN_PASSWORD || "";
    if (envAdminEmail && envAdminPassword && email === envAdminEmail) {
      const a = Buffer.from(password);
      const b = Buffer.from(envAdminPassword);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        let adminUser = getUserByEmail(envAdminEmail);
        if (!adminUser) {
          const { hash, salt } = hashPassword(password);
          adminUser = {
            id: store.nextId("users"),
            uid: `admin:${crypto.randomBytes(12).toString("hex")}`,
            email: envAdminEmail,
            reg: "ADMIN001",
            name: clip(process.env.ADMIN_NAME || "Portal Admin", 80),
            dept: null,
            role: "admin",
            adminScope: "main",
            onboarded: true,
            listed: false,
            hide: true,
            goal: 2,
            sem: null,
            exam: null,
            bed: "23:00",
            quietDay: null,
            address: null,
            phone: null,
            guardianPhone: null,
            stayType: null,
            bloodGroup: null,
            targetCgpa: null,
            bio: null,
            avatarUrl: null,
            authProvider: "password",
            passwordHash: hash,
            passwordSalt: salt,
            xp: 0,
            createdAt: new Date().toISOString(),
          };
          store.data.users.push(adminUser);
          store.save();
        } else if (adminUser.role !== "admin" || adminUser.adminScope !== "main") {
          adminUser.role = "admin";
          adminUser.adminScope = "main";
          adminUser.dept = null;
          adminUser.onboarded = true;
          store.save();
        }
        recordVisit(adminUser);
        const token = createSessionToken(adminUser);
        res.json({ token, user: publicUser(adminUser), home: homePayload(adminUser) });
        return;
      }
    }

    const user = getUserByEmail(email);
    if (!user || user.authProvider !== "password" || !user.passwordHash || !user.passwordSalt) {
      res.status(401).json({ error: "Invalid email or password. If you signed up with Google, use Google Sign-In." });
      return;
    }
    if (!verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    recordVisit(user);
    const token = createSessionToken(user);
    res.json({ token, user: publicUser(user), home: homePayload(user) });
  })
);

/* ---------- auth & onboarding routes ---------- */
app.get(
  "/api/me",
  requireUser,
  wrap(async (req, res) => {
    const u = req.appUser!;
    recordVisit(u);
    res.json({ user: publicUser(u) });
  })
);

app.post(
  "/api/onboarding",
  requireUser,
  wrap(async (req, res) => {
    const u = req.appUser!;
    if (u.onboarded) {
      res.status(400).json({ error: "Your registration details are already locked." });
      return;
    }
    const name = clip(req.body?.name, 80);
    const reg = clip(req.body?.reg, 30).toUpperCase();
    const phone = clip(req.body?.phone, 20);
    const gender = normalizeGender(req.body?.gender);
    const dept = clip(req.body?.dept, 100);
    const sem = Number(req.body?.sem);
    const listed = Boolean(req.body?.listed);

    if (name.length < 2) {
      res.status(400).json({ error: "Please enter your full name." });
      return;
    }
    if (!gender || !VALID_GENDERS.includes(gender)) {
      res.status(400).json({ error: "Please select your gender." });
      return;
    }
    if (!/^[A-Z0-9]{3,30}$/.test(reg)) {
      res.status(400).json({ error: "Register number should use letters and digits only." });
      return;
    }
    if (!DEPTS[dept]) {
      res.status(400).json({ error: "Please choose your department." });
      return;
    }
    if (!(sem >= 1 && sem <= 8)) {
      res.status(400).json({ error: "Please pick a semester between 1 and 8." });
      return;
    }
    const clash = getUserByReg(reg);
    if (clash && clash.id !== u.id) {
      res.status(409).json({ error: "That register number is already linked to another account." });
      return;
    }

    u.name = name;
    u.reg = reg;
    u.phone = phone || u.phone;
    u.gender = gender;
    u.dept = dept;
    u.sem = sem;
    u.listed = listed;
    u.onboarded = true;
    if (!store.data.roster.some((r) => r.reg.toUpperCase() === reg)) {
      const shortDept = dept.split(" ")[0] || "ENG";
      store.data.roster.push({ reg, name, cls: `${shortDept} Sem ${sem}`, dept });
    }
    store.save();
    recordVisit(u);

    res.json({ user: publicUser(u), home: homePayload(u) });
  })
);

app.post(
  "/api/auth/admin/claim",
  requireUser,
  wrap(async (req, res) => {
    const u = req.appUser!;
    if (u.role === "admin") {
      res.json({ user: publicUser(u) });
      return;
    }
    res.status(403).json({
      error: "Admin accounts cannot be created from the portal. Please contact the portal owner.",
    });
  })
);

/* ---------- student dashboard, profile (locked identity fields) & wellness ---------- */
app.get(
  "/api/home",
  requireUser,
  wrap(async (req, res) => {
    res.json(homePayload(req.appUser!));
  })
);

app.patch(
  "/api/me",
  requireUser,
  wrap(async (req, res) => {
    const b = req.body || {};
    const u = req.appUser!;

    // Security invariant: name, email, reg, phone, dept, and password are LOCKED after signup/onboarding.
    if (b.goal !== undefined) {
      const g = Number(b.goal);
      if (![1, 2, 3, 4, 5, 6].includes(g)) {
        res.status(400).json({ error: "Goal must be 1 to 6 hours." });
        return;
      }
      u.goal = g;
    }
    if (b.sem !== undefined) {
      const s = b.sem === "" || b.sem === null ? null : Number(b.sem);
      if (s !== null && !(s >= 1 && s <= 8)) {
        res.status(400).json({ error: "Semester must be 1 to 8." });
        return;
      }
      u.sem = s;
    }
    if (b.exam !== undefined) {
      if (b.exam && !isDate(b.exam)) {
        res.status(400).json({ error: "Pick a valid date." });
        return;
      }
      u.exam = b.exam || null;
      u.examAssignedByAdmin = false;
    }
    if (b.bed !== undefined) {
      if (b.bed && !/^\d{2}:\d{2}$/.test(String(b.bed))) {
        res.status(400).json({ error: "Pick a valid time." });
        return;
      }
      u.bed = b.bed || null;
    }
    if (b.address !== undefined) {
      u.address = clip(b.address, 300) || null;
    }
    if (b.guardianPhone !== undefined) {
      u.guardianPhone = clip(b.guardianPhone, 20) || null;
    }
    if (b.stayType !== undefined) {
      const st = clip(b.stayType, 30);
      u.stayType = VALID_STAY_TYPES.includes(st as (typeof VALID_STAY_TYPES)[number]) ? st : null;
    }
    if (b.bloodGroup !== undefined) {
      const bg = clip(b.bloodGroup, 10).toUpperCase();
      u.bloodGroup = VALID_BLOOD_GROUPS.includes(bg as (typeof VALID_BLOOD_GROUPS)[number]) ? bg : null;
    }
    if (b.targetCgpa !== undefined) {
      u.targetCgpa = clip(b.targetCgpa, 10) || null;
    }
    if (b.bio !== undefined) {
      u.bio = clip(b.bio, 240) || null;
    }
    if (b.gender !== undefined) {
      const gVal = normalizeGender(b.gender);
      if (gVal) u.gender = gVal;
    }
    if (b.avatarUrl !== undefined) {
      if (b.avatarUrl === null || b.avatarUrl === "") {
        u.avatarUrl = null;
      } else {
        const raw = String(b.avatarUrl).trim();
        const isPreset = /^preset:(person|crown|scholar|spark|shield|rocket|flame)$/.test(raw);
        const isSafeDataImg =
          raw.length <= 350000 &&
          /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(raw);
        if (!isPreset && !isSafeDataImg) {
          res.status(400).json({ error: "Please upload a valid PNG, JPG, or WebP logo under 250 KB." });
          return;
        }
        u.avatarUrl = raw;
      }
    }
    if (b.hide !== undefined) {
      u.hide = Boolean(b.hide);
    }
    if (b.listed !== undefined) {
      u.listed = Boolean(b.listed);
    }

    store.save();
    res.json(homePayload(u));
  })
);

app.post(
  "/api/study/toggle",
  requireUser,
  wrap(async (req, res) => {
    const now = Date.now();
    const u = req.appUser!;
    const idx = store.data.activeTimers.findIndex((t) => t.userId === u.id);

    if (idx === -1) {
      store.data.activeTimers.push({ userId: u.id, startedAt: now });
    } else {
      const timer = store.data.activeTimers[idx];
      const secs = Math.min((now - timer.startedAt) / 1000, MAX_TIMER_SECONDS);
      const day = dayKey(timer.startedAt);
      addStudySeconds(u.id, day, secs);
      const xpGain = Math.floor(secs / 60);
      if (xpGain > 0) u.xp += xpGain;
      store.data.activeTimers.splice(idx, 1);
    }
    store.save();
    res.json(homePayload(u));
  })
);

app.post(
  "/api/focus/complete",
  requireUser,
  wrap(async (req, res) => {
    const u = req.appUser!;
    const subject = clip(req.body?.subject || "General Study", 120);
    const minutes = Math.max(5, Math.min(120, Math.round(Number(req.body?.minutes) || 25)));
    const today = todayKey();

    store.data.focusSessions.push({
      id: store.nextId("focusSessions"),
      userId: u.id,
      subject,
      minutes,
      day: today,
      createdAt: new Date().toISOString(),
    });
    addStudySeconds(u.id, today, minutes * 60);
    u.xp += minutes;
    store.save();

    res.json({ xpEarned: minutes, home: homePayload(u) });
  })
);

app.post(
  "/api/water",
  requireUser,
  wrap(async (req, res) => {
    const today = todayKey();
    const now = Date.now();
    const u = req.appUser!;
    let entry = store.data.waterLogs.find((w) => w.userId === u.id);
    if (!entry) {
      entry = { userId: u.id, day: today, n: 1, at: now };
      store.data.waterLogs.push(entry);
    } else {
      entry.n = entry.day === today ? entry.n + 1 : 1;
      entry.day = today;
      entry.at = now;
    }
    store.save();
    if (entry.n === 6) {
      grantXp(u.id, "water_daily_6", 20);
    }
    res.json({ n: entry.n, at: now });
  })
);

app.post(
  "/api/sleep/quiet",
  requireUser,
  wrap(async (req, res) => {
    req.appUser!.quietDay = dayKey(Date.now() - 5 * 3600000);
    store.save();
    res.json({ ok: true });
  })
);

app.get("/api/visitors", requireUser, (_req, res) => {
  res.json(getRecentVisitors());
});

/* ---------- assignments ---------- */
app.get("/api/assignments", requireUser, (req: AuthedRequest, res) => {
  const u = req.appUser!;
  const personal = store.data.assignments
    .filter((a) => a.userId === u.id)
    .sort((a, b) => Number(a.done) - Number(b.done) || a.dueDate.localeCompare(b.dueDate));

  const completedIds = new Set(
    store.data.assignedCompletions.filter((c) => c.userId === u.id).map((c) => c.assignedId)
  );
  const assigned = store.data.deptAssignments
    .filter((a) => {
      if (u.role === "admin") {
        return isMainAdmin(u) ? true : canAdminAccessDept(u, a.dept);
      }
      return canStudentAccessDept(u.dept, a.dept) && (!a.sem || !u.sem || a.sem === u.sem);
    })
    .map((a) => ({ ...a, done: completedIds.has(a.id) }))
    .sort((a, b) => Number(a.done) - Number(b.done) || a.dueDate.localeCompare(b.dueDate));

  res.json({ personal, assigned });
});

app.patch("/api/assignments/assigned/:id", requireUser, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const u = req.appUser!;
  const target = store.data.deptAssignments.find((a) => a.id === id);
  if (!target) {
    res.status(404).json({ error: "Assigned task not found." });
    return;
  }
  if (u.role !== "admin" && (!canStudentAccessDept(u.dept, target.dept) || (target.sem && u.sem && target.sem !== u.sem))) {
    res.status(403).json({ error: "This assignment belongs to another department." });
    return;
  }
  const done = Boolean(req.body?.done);
  const idx = store.data.assignedCompletions.findIndex(
    (c) => c.userId === u.id && c.assignedId === id
  );
  if (done && idx === -1) {
    store.data.assignedCompletions.push({
      userId: u.id,
      assignedId: id,
      doneAt: new Date().toISOString(),
    });
  } else if (!done && idx !== -1) {
    store.data.assignedCompletions.splice(idx, 1);
  }
  store.save();
  const xpEarned = done && grantXp(u.id, `assign_dept|${id}`, 15) ? 15 : 0;
  res.json({ item: { ...target, done }, xpEarned });
});

app.post("/api/assignments", requireUser, (req: AuthedRequest, res) => {
  const title = clip(req.body?.title, 160);
  const subject = clip(req.body?.subject || "General", 100);
  const dueDate = isDate(req.body?.dueDate) ? req.body.dueDate : todayKey();
  const rawPriority = String(req.body?.priority || "medium");
  const priority = (["low", "medium", "high"].includes(rawPriority) ? rawPriority : "medium") as
    | "low"
    | "medium"
    | "high";
  if (!title) {
    res.status(400).json({ error: "Enter an assignment or task title." });
    return;
  }
  const row = {
    id: store.nextId("assignments"),
    userId: req.appUser!.id,
    title,
    subject,
    dueDate,
    priority,
    done: false,
    createdAt: new Date().toISOString(),
  };
  store.data.assignments.push(row);
  store.save();
  res.status(201).json(row);
});

app.patch("/api/assignments/:id", requireUser, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const row = store.data.assignments.find((a) => a.id === id && a.userId === req.appUser!.id);
  if (!row) {
    res.status(404).json({ error: "Task not found." });
    return;
  }
  row.done = Boolean(req.body?.done);
  store.save();
  const xpEarned = row.done && grantXp(req.appUser!.id, `assign|${id}`, 15) ? 15 : 0;
  res.json({ item: row, xpEarned });
});

app.delete("/api/assignments/:id", requireUser, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  store.data.assignments = store.data.assignments.filter(
    (a) => !(a.id === id && a.userId === req.appUser!.id)
  );
  store.save();
  res.json({ ok: true });
});

/* ---------- flashcards ---------- */
app.get("/api/flashcards", requireUser, (req: AuthedRequest, res) => {
  const rows = store.data.flashcards
    .filter((c) => c.userId === req.appUser!.id)
    .sort((a, b) => Number(a.mastered) - Number(b.mastered) || b.id - a.id);
  res.json(rows);
});

app.post("/api/flashcards", requireUser, (req: AuthedRequest, res) => {
  const subject = clip(req.body?.subject || "General", 100);
  const front = clip(req.body?.front, 400);
  const back = clip(req.body?.back, 1200);
  if (!front || !back) {
    res.status(400).json({ error: "Both front question and back answer are required." });
    return;
  }
  const row = {
    id: store.nextId("flashcards"),
    userId: req.appUser!.id,
    subject,
    front,
    back,
    mastered: false,
    createdAt: new Date().toISOString(),
  };
  store.data.flashcards.push(row);
  store.save();
  res.status(201).json(row);
});

app.patch("/api/flashcards/:id", requireUser, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const row = store.data.flashcards.find((c) => c.id === id && c.userId === req.appUser!.id);
  if (!row) {
    res.status(404).json({ error: "Flashcard not found." });
    return;
  }
  row.mastered = Boolean(req.body?.mastered);
  store.save();
  const xpEarned = row.mastered && grantXp(req.appUser!.id, `card|${id}`, 5) ? 5 : 0;
  res.json({ card: row, xpEarned });
});

app.delete("/api/flashcards/:id", requireUser, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  store.data.flashcards = store.data.flashcards.filter(
    (c) => !(c.id === id && c.userId === req.appUser!.id)
  );
  store.save();
  res.json({ ok: true });
});

app.post(
  "/api/ai/flashcards/generate",
  requireUser,
  wrap(async (req, res) => {
    if (!consumeAiQuota(req.appUser!.id)) {
      res.status(429).json({ error: "Hourly AI limit reached. Try again shortly." });
      return;
    }
    const subject = clip(req.body?.subject, 120);
    const topic = clip(req.body?.topic || "", 200);
    const count = Math.max(3, Math.min(8, Number(req.body?.count) || 5));
    if (!subject) {
      res.status(400).json({ error: "Enter a subject first." });
      return;
    }
    const generated = await generateFlashcardsFromTopic(subject, topic, count, req.appUser!.dept);
    if (!generated.length) {
      res.status(502).json({ error: "Could not generate flashcards right now. Please try again." });
      return;
    }
    const now = new Date().toISOString();
    const saved = generated.map((c) => {
      const card = {
        id: store.nextId("flashcards"),
        userId: req.appUser!.id,
        subject,
        front: c.front,
        back: c.back,
        mastered: false,
        createdAt: now,
      };
      store.data.flashcards.push(card);
      return card;
    });
    store.save();
    res.status(201).json({ cards: saved });
  })
);

/* ---------- GPA / CGPA & marks ---------- */
app.get("/api/gpa", requireUser, (req: AuthedRequest, res) => {
  const rows = store.data.gpaCourses
    .filter((g) => g.userId === req.appUser!.id)
    .sort((a, b) => a.sem - b.sem || a.id - b.id);
  res.json(rows);
});

app.post("/api/gpa", requireUser, (req: AuthedRequest, res) => {
  const sem = Math.max(1, Math.min(8, Number(req.body?.sem) || 1));
  const code = clip(req.body?.code || "", 20).toUpperCase();
  const title = clip(req.body?.title, 140);
  const credits = Math.max(1, Math.min(10, Number(req.body?.credits) || 3));
  const grade = VALID_GRADES.includes(req.body?.grade) ? req.body.grade : "A";
  if (!title) {
    res.status(400).json({ error: "Enter a course title." });
    return;
  }
  const row = {
    id: store.nextId("gpaCourses"),
    userId: req.appUser!.id,
    sem,
    code,
    title,
    credits,
    grade,
    createdAt: new Date().toISOString(),
  };
  store.data.gpaCourses.push(row);
  store.save();
  res.status(201).json(row);
});

app.post("/api/gpa/seed-semester", requireUser, (req: AuthedRequest, res) => {
  const u = req.appUser!;
  const sem = Math.max(1, Math.min(8, Number(req.body?.sem || u.sem || 1)));
  const dept = u.dept || Object.keys(DEPTS)[0];
  const subjects = parseSemesterSubjects(dept, sem);
  if (!subjects.length) {
    res.status(400).json({ error: "No syllabus subjects found for that semester." });
    return;
  }
  const have = new Set(
    store.data.gpaCourses
      .filter((r) => r.userId === u.id && r.sem === sem)
      .map((r) => r.title.toLowerCase())
  );
  const now = new Date().toISOString();
  for (const s of subjects) {
    if (have.has(s.title.toLowerCase())) continue;
    store.data.gpaCourses.push({
      id: store.nextId("gpaCourses"),
      userId: u.id,
      sem,
      code: s.code || "",
      title: s.title,
      credits: Math.max(1, Math.min(10, Number(s.credits) || 3)),
      grade: "A",
      createdAt: now,
    });
  }
  store.save();
  const rows = store.data.gpaCourses
    .filter((g) => g.userId === u.id)
    .sort((a, b) => a.sem - b.sem || a.id - b.id);
  res.json(rows);
});

app.patch("/api/gpa/:id", requireUser, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const row = store.data.gpaCourses.find((g) => g.id === id && g.userId === req.appUser!.id);
  if (!row) {
    res.status(404).json({ error: "Course not found." });
    return;
  }
  if (req.body?.grade && VALID_GRADES.includes(req.body.grade)) row.grade = req.body.grade;
  if (req.body?.credits !== undefined) {
    row.credits = Math.max(1, Math.min(10, Number(req.body.credits) || 3));
  }
  store.save();
  res.json(row);
});

app.delete("/api/gpa/:id", requireUser, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  store.data.gpaCourses = store.data.gpaCourses.filter(
    (g) => !(g.id === id && g.userId === req.appUser!.id)
  );
  store.save();
  res.json({ ok: true });
});

app.get("/api/marks", requireUser, (req: AuthedRequest, res) => {
  const rows = store.data.marks
    .filter((m) => m.reg.toUpperCase() === req.appUser!.reg.toUpperCase())
    .sort((a, b) => a.sem - b.sem || a.subject.localeCompare(b.subject));
  res.json(rows);
});

app.get("/api/announcements", requireUser, (req: AuthedRequest, res) => {
  const u = req.appUser!;
  const rows = [...store.data.announcements]
    .filter((a) =>
      u.role === "admin"
        ? isMainAdmin(u) || canAdminAccessDept(u, a.dept)
        : canStudentAccessDept(u.dept, a.dept)
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 15);
  res.json(rows);
});

/* ---------- papers & practice ---------- */
app.get("/api/papers", requireUser, (req: AuthedRequest, res) => {
  const u = req.appUser!;
  const mainAdmin = isMainAdmin(u);
  const viewerDept = u.role === "admin" ? getAdminDept(u) : u.dept;
  res.json(getAllPapers(viewerDept, mainAdmin));
});

app.get("/api/papers/:id/pdf", requireUser, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const u = req.appUser!;
  const paper = store.data.papers.find((p) => p.id === id);
  if (!paper?.pdfFile) {
    res.status(404).json({ error: "No PDF for this paper." });
    return;
  }
  if (u.role === "admin") {
    if (!isMainAdmin(u) && !canAdminAccessDept(u, paper.dept)) {
      res.status(403).json({ error: "This paper belongs to another department." });
      return;
    }
  } else if (!canStudentAccessDept(u.dept, paper.dept)) {
    res.status(403).json({ error: "This paper belongs to another department." });
    return;
  }
  const safeName = path.basename(paper.pdfFile);
  const resolved = path.resolve(UPLOAD_DIR, safeName);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: "The PDF file is missing." });
    return;
  }
  const downloadMode = req.query.download === "1" || req.query.download === "true";
  const downloadSlug = `${paper.subject.replace(/[^a-zA-Z0-9._-]+/g, "_")}_${paper.year}.pdf`;
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `${downloadMode ? "attachment" : "inline"}; filename="${downloadSlug}"`
  );
  res.sendFile(resolved);
});

app.get("/api/practice/top", requireUser, (req: AuthedRequest, res) => {
  const u = req.appUser!;
  const sem = Number(req.query.sem) || null;
  const done = new Set(
    store.data.readyQuestions.filter((r) => r.userId === u.id).map((r) => r.questionKey)
  );
  const items = repeatedCounts(sem, u.dept, isMainAdmin(u))
    .slice(0, 6)
    .map((x) => ({ ...x, done: done.has(x.key) }));
  res.json({ items, done: items.filter((x) => x.done).length });
});

app.post("/api/practice/ready", requireUser, (req: AuthedRequest, res) => {
  const key = clip(req.body?.key, 300);
  if (!key) {
    res.status(400).json({ error: "Missing question." });
    return;
  }
  if (req.body.done) {
    if (!store.data.readyQuestions.some((r) => r.userId === req.appUser!.id && r.questionKey === key)) {
      store.data.readyQuestions.push({ userId: req.appUser!.id, questionKey: key });
      store.save();
    }
    grantXp(req.appUser!.id, `ready|${key}`, 5);
  } else {
    store.data.readyQuestions = store.data.readyQuestions.filter(
      (r) => !(r.userId === req.appUser!.id && r.questionKey === key)
    );
    store.save();
  }
  res.json({ ok: true });
});

app.get("/api/practice/counts", requireUser, (req: AuthedRequest, res) => {
  const u = req.appUser!;
  res.json(repeatedCounts(null, u.dept, isMainAdmin(u)).slice(0, 60));
});

app.get("/api/practice/guess", requireUser, (req: AuthedRequest, res) => {
  const u = req.appUser!;
  const list = repeatedCounts(null, u.dept, isMainAdmin(u));
  if (!list.length) {
    res.json({ empty: true });
    return;
  }
  const g = list[Math.floor(Math.random() * list.length)];
  res.json({ key: g.key, q: g.q, subject: g.subject, sem: g.sem, maxOption: Math.max(3, g.n) });
});

app.post("/api/practice/guess", requireUser, (req: AuthedRequest, res) => {
  const u = req.appUser!;
  const key = clip(req.body?.key, 300);
  const n = Number(req.body?.n);
  const item = repeatedCounts(null, u.dept, isMainAdmin(u)).find((x) => x.key === key);
  if (!item) {
    res.status(404).json({ error: "Question not found." });
    return;
  }
  const correct = n === item.n;
  const got = correct && grantXp(u.id, `guess|${key}`, 10);
  res.json({ correct, answer: item.n, xp: got ? 10 : 0 });
});

app.post("/api/practice/boss", requireUser, (req: AuthedRequest, res) => {
  const u = req.appUser!;
  const key = clip(req.body?.key, 300);
  if (!repeatedCounts(null, u.dept, isMainAdmin(u)).some((x) => x.key === key)) {
    res.status(404).json({ error: "Question not found." });
    return;
  }
  const got = grantXp(u.id, `boss|${key}`, 5);
  res.json({ xp: got ? 5 : 0 });
});

/* ---------- AI study routes (server-side Gemini API, department-scoped) ---------- */
app.post(
  "/api/ai/study-coach",
  requireUser,
  wrap(async (req, res) => {
    if (!consumeAiQuota(req.appUser!.id)) {
      res.status(429).json({ error: "Hourly AI limit reached. Try again later." });
      return;
    }
    const u = req.appUser!;
    const hp = homePayload(u);
    const topQuestions = repeatedCounts(u.sem, u.dept, isMainAdmin(u))
      .slice(0, 4)
      .map((x) => `${x.subject}: ${x.q}`);
    const briefing = await generateStudyCoachBriefing({
      name: u.name,
      dept: u.dept,
      sem: u.sem,
      daysToExam: hp.daysToExam,
      streak: hp.study.streak,
      todayHours: hp.study.todaySeconds / 3600,
      goalHours: u.goal,
      attPct: hp.att.pct,
      pendingTasks: hp.assignmentsPending,
      flashcardsDue: hp.flashcardsDue,
      topQuestions,
    });
    res.json({ briefing });
  })
);

app.post(
  "/api/chat",
  chatJsonParser,
  requireUser,
  wrap(async (req, res) => {
    if (!consumeAiQuota(req.appUser!.id)) {
      res.status(429).json({ error: "You have used all your AI requests for this hour. Try again shortly." });
      return;
    }
    const rawMsgs = Array.isArray(req.body?.messages) ? req.body.messages : [];
    const msgs: ChatTurn[] = rawMsgs
      .filter(
        (m: unknown): m is ChatTurn =>
          Boolean(m) &&
          typeof m === "object" &&
          ((m as ChatTurn).role === "user" || (m as ChatTurn).role === "assistant") &&
          typeof (m as ChatTurn).content === "string"
      )
      .slice(-9)
      .map((m: ChatTurn) => ({ role: m.role, content: m.content.slice(0, 2500) }));

    if (!msgs.length || msgs[msgs.length - 1].role !== "user") {
      res.status(400).json({ error: "Send a question first." });
      return;
    }

    let imagePayload: { mimeType: string; base64: string } | null = null;
    if (req.body?.image && typeof req.body.image === "object") {
      const mimeType = String(req.body.image.mimeType || "");
      const base64 = String(req.body.image.base64 || "");
      if (
        ["image/png", "image/jpeg", "image/webp"].includes(mimeType) &&
        base64.length > 0 &&
        base64.length < 7_000_000
      ) {
        imagePayload = { mimeType, base64 };
      }
    }

    const u = req.appUser!;
    const mode = clip(req.body?.mode || "tutor", 20);
    const repeated = repeatedCounts(null, u.dept, isMainAdmin(u)).filter((x) => x.n > 1).slice(0, 12);
    const repeatedSummary =
      repeated.map((x) => `- ${x.q} (${x.subject}, asked in ${x.n} papers)`).join("\n") ||
      "- None repeated yet";

    const result = await chatWithTutor(msgs, {
      name: u.name,
      dept: u.dept,
      sem: u.sem,
      exam: u.exam,
      mode,
      repeatedSummary,
      image: imagePayload,
      useSearch: Boolean(req.body?.useSearch),
    });
    res.json(result);
  })
);

app.post(
  "/api/ai/answer",
  requireUser,
  wrap(async (req, res) => {
    if (!consumeAiQuota(req.appUser!.id)) {
      res.status(429).json({ error: "Hourly AI limit reached. Try again later." });
      return;
    }
    const question = clip(req.body?.question, 800);
    const subject = clip(req.body?.subject || "Engineering Subject", 120);
    const marksRaw = String(req.body?.marks || "8");
    const marksVal: "2" | "8" | "16" = marksRaw === "2" || marksRaw === "16" ? marksRaw : "8";
    if (!question) {
      res.status(400).json({ error: "Question text is required." });
      return;
    }
    const answer = await generateExamAnswer(question, subject, marksVal, req.appUser!.dept);
    res.json({ answer, marks: marksVal });
  })
);

app.post(
  "/api/ai/quiz",
  requireUser,
  wrap(async (req, res) => {
    if (!consumeAiQuota(req.appUser!.id)) {
      res.status(429).json({ error: "Hourly AI limit reached. Try again later." });
      return;
    }
    const subject = clip(req.body?.subject, 120);
    const topic = clip(req.body?.topic || "", 200);
    const difficulty = clip(req.body?.difficulty || "Exam Standard", 40);
    if (!subject) {
      res.status(400).json({ error: "Choose or enter a subject." });
      return;
    }
    const questions = await generateQuiz(subject, topic, difficulty, req.appUser!.dept, req.appUser!.sem);
    if (!questions.length) {
      res.status(502).json({ error: "Could not build quiz questions. Please try again." });
      return;
    }
    res.json({ subject, topic, difficulty, questions });
  })
);

app.post("/api/ai/quiz/submit", requireUser, (req: AuthedRequest, res) => {
  const subject = clip(req.body?.subject || "General", 120);
  const difficulty = clip(req.body?.difficulty || "Exam Standard", 40);
  const score = Math.max(0, Math.min(20, Math.round(Number(req.body?.score) || 0)));
  const total = Math.max(1, Math.min(20, Math.round(Number(req.body?.total) || 5)));
  const weakTopic = clip(req.body?.weakTopic || "", 120) || null;
  store.data.quizAttempts.push({
    id: store.nextId("quizAttempts"),
    userId: req.appUser!.id,
    subject,
    difficulty,
    score,
    total,
    weakTopic,
    createdAt: new Date().toISOString(),
  });
  const xpEarned = score * 10 + 5;
  req.appUser!.xp += xpEarned;
  store.save();
  res.json({ xpEarned });
});

app.get("/api/quizzes", requireUser, (req: AuthedRequest, res) => {
  const rows = store.data.quizAttempts
    .filter((q) => q.userId === req.appUser!.id)
    .sort((a, b) => b.id - a.id)
    .slice(0, 12)
    .map((r) => ({
      id: r.id,
      subject: r.subject,
      difficulty: r.difficulty,
      score: r.score,
      total: r.total,
      weak_topic: r.weakTopic,
      created_at: Date.parse(r.createdAt),
    }));
  res.json(rows);
});

app.get("/api/planner", requireUser, (req: AuthedRequest, res) => {
  const row = store.data.examPlans.find((p) => p.userId === req.appUser!.id);
  if (!row) {
    res.json({ plan: null });
    return;
  }
  res.json({
    plan: {
      title: row.title,
      examDate: row.examDate,
      days: (Array.isArray(row.planJson) ? row.planJson : []) as StudyPlanDay[],
      updatedAt: row.updatedAt,
    },
  });
});

app.post(
  "/api/planner/generate",
  requireUser,
  wrap(async (req, res) => {
    if (!consumeAiQuota(req.appUser!.id)) {
      res.status(429).json({ error: "Hourly AI limit reached. Try again later." });
      return;
    }
    const u = req.appUser!;
    const sem = Number(req.body?.sem || u.sem || 1);
    const examDate = isDate(req.body?.examDate)
      ? req.body.examDate
      : u.exam || dayKey(Date.now() + 7 * 864e5);
    const dailyHours = Math.max(1, Math.min(8, Number(req.body?.dailyHours || u.goal || 2)));
    const daysLeft = Math.max(1, daysFromNow(examDate));

    const deptSubjects = u.dept
      ? parseSemesterSubjects(u.dept, sem)
          .filter((s) => !s.title.toLowerCase().includes("laboratory"))
          .map((s) => s.title)
      : [];
    const customFocus = clip(req.body?.subjects || "", 300);
    const subjects = customFocus
      ? customFocus.split(",").map((s) => s.trim()).filter(Boolean)
      : deptSubjects;

    const doneKeys = new Set(
      store.data.readyQuestions.filter((r) => r.userId === u.id).map((r) => r.questionKey)
    );
    const weakTopics = repeatedCounts(sem, u.dept, isMainAdmin(u))
      .filter((x) => !doneKeys.has(x.key))
      .slice(0, 6)
      .map((x) => `${x.subject}: ${x.q}`);

    const generated = await generateStudyPlan({
      dept: u.dept,
      sem,
      examDate,
      daysLeft,
      dailyHours,
      subjects,
      weakTopics,
    });

    const now = Date.now();
    const existing = store.data.examPlans.find((p) => p.userId === u.id);
    if (existing) {
      existing.title = generated.title;
      existing.examDate = examDate;
      existing.planJson = generated.days;
      existing.updatedAt = now;
    } else {
      store.data.examPlans.push({
        userId: u.id,
        title: generated.title,
        examDate,
        planJson: generated.days,
        updatedAt: now,
      });
    }
    u.exam = examDate;
    u.sem = u.sem ?? sem;
    store.save();

    res.json({
      plan: { title: generated.title, examDate, days: generated.days, updatedAt: now },
    });
  })
);

app.patch("/api/planner/tasks", requireUser, (req: AuthedRequest, res) => {
  const taskId = clip(req.body?.taskId, 40);
  const done = Boolean(req.body?.done);
  const row = store.data.examPlans.find((p) => p.userId === req.appUser!.id);
  if (!row) {
    res.status(404).json({ error: "No study plan found." });
    return;
  }
  const days = (Array.isArray(row.planJson) ? row.planJson : []) as StudyPlanDay[];
  let found = false;
  for (const d of days) {
    for (const t of d.tasks) {
      if (t.id === taskId) {
        t.done = done;
        found = true;
      }
    }
  }
  if (!found) {
    res.status(404).json({ error: "Task not found." });
    return;
  }
  row.planJson = days;
  row.updatedAt = Date.now();
  store.save();
  if (done) grantXp(req.appUser!.id, `plan|${taskId}`, 8);
  res.json({ plan: { title: row.title, examDate: row.examDate, days, updatedAt: row.updatedAt } });
});

app.get("/api/notes", requireUser, (req: AuthedRequest, res) => {
  const rows = store.data.notes
    .filter((n) => n.userId === req.appUser!.id)
    .sort((a, b) => b.id - a.id)
    .slice(0, 60)
    .map((r) => ({
      id: r.id,
      title: r.title,
      subject: r.subject,
      content: r.content,
      kind: r.kind,
      created_at: Date.parse(r.createdAt),
    }));
  res.json(rows);
});

app.post("/api/notes", requireUser, (req: AuthedRequest, res) => {
  const title = clip(req.body?.title, 120);
  const subject = clip(req.body?.subject || "General", 100);
  const content = String(req.body?.content || "").trim().slice(0, 12000);
  const kind = clip(req.body?.kind || "note", 30);
  if (!title || !content) {
    res.status(400).json({ error: "Title and content are required." });
    return;
  }
  const row = {
    id: store.nextId("notes"),
    userId: req.appUser!.id,
    title,
    subject,
    content,
    kind,
    createdAt: new Date().toISOString(),
  };
  store.data.notes.push(row);
  store.save();
  res.status(201).json({
    id: row.id,
    title: row.title,
    subject: row.subject,
    content: row.content,
    kind: row.kind,
    created_at: Date.parse(row.createdAt),
  });
});

app.delete("/api/notes/:id", requireUser, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  store.data.notes = store.data.notes.filter(
    (n) => !(n.id === id && n.userId === req.appUser!.id)
  );
  store.save();
  res.json({ ok: true });
});

app.post(
  "/api/ai/notes/transform",
  requireUser,
  wrap(async (req, res) => {
    if (!consumeAiQuota(req.appUser!.id)) {
      res.status(429).json({ error: "Hourly AI limit reached. Try again later." });
      return;
    }
    const content = String(req.body?.content || "").trim().slice(0, 8000);
    const subject = clip(req.body?.subject || "Engineering Subject", 100);
    const actionRaw = String(req.body?.action || "cheat_sheet");
    const action: "cheat_sheet" | "formulas" | "flashcards" =
      actionRaw === "formulas" || actionRaw === "flashcards" ? actionRaw : "cheat_sheet";
    if (!content) {
      res.status(400).json({ error: "Paste or write some notes first." });
      return;
    }
    const result = await transformNotes(content, subject, action, req.appUser!.dept);
    res.json({ result });
  })
);

app.post(
  "/api/ai/syllabus/units",
  requireUser,
  wrap(async (req, res) => {
    if (!consumeAiQuota(req.appUser!.id)) {
      res.status(429).json({ error: "Hourly AI limit reached. Try again later." });
      return;
    }
    const code = clip(req.body?.code || "", 20);
    const title = clip(req.body?.title, 140);
    const dept = req.appUser!.role === "admin" && isMainAdmin(req.appUser!)
      ? clip(req.body?.dept || "Engineering", 100)
      : clip(req.appUser!.dept || req.body?.dept || "Engineering", 100);
    if (!title) {
      res.status(400).json({ error: "Subject title is required." });
      return;
    }
    const units = await generateUnitBreakdown(code, title, dept);
    res.json({ units });
  })
);

/* ---------- admin routes + two-tier Main / Department RBAC ---------- */
function resolveTargetDeptForAdmin(
  admin: UserRecord,
  rawDept: unknown
): { ok: true; dept: string | null } | { ok: false; status: number; error: string } {
  const main = isMainAdmin(admin);
  const adminDept = getAdminDept(admin);
  const reqDeptStr = rawDept === undefined || rawDept === null ? "" : String(rawDept).trim();
  const requestedDept =
    !reqDeptStr || reqDeptStr.toUpperCase() === "ALL" ? null : reqDeptStr;

  if (!main) {
    if (!adminDept) {
      return { ok: false, status: 403, error: "Department admin has no assigned department." };
    }
    if (reqDeptStr && (requestedDept === null || requestedDept !== adminDept)) {
      return {
        ok: false,
        status: 403,
        error: `Department Admin can only manage ${adminDept}.`,
      };
    }
    return { ok: true, dept: adminDept };
  }

  if (requestedDept !== null && !DEPTS[requestedDept]) {
    return { ok: false, status: 400, error: "Choose a valid department or Entire College." };
  }
  return { ok: true, dept: requestedDept };
}

function rosterDeptOf(r: { reg: string; cls: string; dept?: string | null }): string | null {
  return r.dept || inferDeptFromClassOrReg(r.cls, r.reg, store.data.users);
}

app.get("/api/admin/summary", requireAdmin, (req: AuthedRequest, res) => {
  const u = req.appUser!;
  const main = isMainAdmin(u);
  const adminDept = getAdminDept(u);

  const visibleRoster = main
    ? store.data.roster
    : store.data.roster.filter((r) => rosterDeptOf(r) === adminDept);
  const pcts: number[] = [];
  for (const r of visibleRoster) {
    const a = attendanceFor(r.reg);
    if (a.pct !== null) pcts.push(a.pct);
  }

  const visibleUsers = main
    ? store.data.users
    : store.data.users.filter((x) => x.dept === adminDept && x.role === "student");
  const visibleUserIds = new Set(visibleUsers.map((x) => x.id));
  const visiblePapers = main
    ? store.data.papers
    : store.data.papers.filter((p) => !p.dept || p.dept === adminDept);
  const visibleAssignments = main
    ? store.data.deptAssignments
    : store.data.deptAssignments.filter((a) => !a.dept || a.dept === adminDept);

  res.json({
    adminScope: main ? "main" : "department",
    adminDept,
    students: visibleUsers.length,
    rosterCount: visibleRoster.length,
    average: pcts.length
      ? Math.floor((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10
      : null,
    below: pcts.filter((p) => p < MIN_ATTENDANCE).length,
    papers: visiblePapers.length,
    notes: store.data.notes.filter((n) => visibleUserIds.has(n.userId)).length,
    deptAssignmentsCount: visibleAssignments.length,
    min: MIN_ATTENDANCE,
    adminExam: main ? getGlobalExamSettings() : getDeptExamSettings(adminDept!),
    deptExams: main
      ? store.data.deptExamSettings || {}
      : adminDept
        ? { [adminDept]: getDeptExamSettings(adminDept) }
        : {},
  });
});

app.put("/api/admin/exam-date", requireAdmin, (req: AuthedRequest, res) => {
  const resolved = resolveTargetDeptForAdmin(req.appUser!, req.body?.dept);
  if (!resolved.ok) {
    res.status(resolved.status).json({ error: resolved.error });
    return;
  }
  const rawDate = req.body?.examDate;
  const examDate = rawDate === null || rawDate === "" ? null : clip(rawDate, 20);
  if (examDate !== null && !isDate(examDate)) {
    res.status(400).json({ error: "Enter a valid YYYY-MM-DD exam date." });
    return;
  }
  const examTitle = examDate
    ? clip(req.body?.examTitle, 80) ||
      (resolved.dept ? `${resolved.dept} Exam` : "Official Semester Exam")
    : null;
  const updated: { examDate: string | null; examTitle: string | null; updatedAt: string } = {
    examDate,
    examTitle,
    updatedAt: new Date().toISOString(),
  };

  if (resolved.dept) {
    if (!store.data.deptExamSettings) store.data.deptExamSettings = {};
    store.data.deptExamSettings[resolved.dept] = updated;
  } else {
    store.data.settings = updated;
  }
  store.save();
  res.json({
    adminExam: resolved.dept ? getDeptExamSettings(resolved.dept) : getGlobalExamSettings(),
    dept: resolved.dept,
    deptExams: isMainAdmin(req.appUser!)
      ? store.data.deptExamSettings || {}
      : resolved.dept
        ? { [resolved.dept]: getDeptExamSettings(resolved.dept) }
        : {},
  });
});

app.get("/api/admin/students", requireAdmin, (req: AuthedRequest, res) => {
  const admin = req.appUser!;
  const main = isMainAdmin(admin);
  const adminDept = getAdminDept(admin);
  const q = clip(req.query.q || "", 100).toLowerCase();
  const deptFilter = clip(req.query.dept || "", 100);
  const roleFilter = clip(req.query.role || "", 20);

  const rows = [...store.data.users]
    .filter((u) => {
      if (!main) {
        if (u.dept !== adminDept) return false;
        if (isMainAdmin(u)) return false;
      } else if (deptFilter) {
        if (u.dept !== deptFilter) return false;
      }
      if (roleFilter === "admin" && u.role !== "admin") return false;
      if (roleFilter === "student" && u.role !== "student") return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.reg.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone || "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((u) => {
      const att = attendanceFor(u.reg);
      return {
        id: u.id,
        name: u.name,
        reg: u.reg,
        email: u.email,
        gender: u.gender ?? null,
        phone: u.phone,
        guardianPhone: u.guardianPhone,
        dept: u.dept,
        sem: u.sem,
        stayType: u.stayType,
        bloodGroup: u.bloodGroup,
        targetCgpa: u.targetCgpa,
        address: u.address,
        bio: u.bio,
        goal: u.goal,
        exam: u.exam,
        bed: u.bed,
        listed: u.listed,
        hide: u.hide,
        onboarded: u.onboarded,
        role: u.role,
        adminScope: u.role === "admin" ? (isMainAdmin(u) ? "main" : "department") : undefined,
        authProvider: u.authProvider,
        xp: u.xp,
        level: Math.floor(u.xp / 400) + 1,
        attPct: att.pct,
        notesCount: store.data.notes.filter((n) => n.userId === u.id).length,
        createdAt: u.createdAt,
      };
    });
  res.json(rows);
});

app.get("/api/admin/students/export", requireAdmin, (req: AuthedRequest, res) => {
  const admin = req.appUser!;
  const main = isMainAdmin(admin);
  const adminDept = getAdminDept(admin);
  const usersToExport = main
    ? store.data.users
    : store.data.users.filter((u) => u.dept === adminDept && u.role === "student");

  const headers = [
    "ID",
    "Name",
    "Gender",
    "Register No",
    "Email",
    "Phone",
    "Guardian Phone",
    "Department",
    "Semester",
    "Stay Type",
    "Blood Group",
    "Target CGPA",
    "Role",
    "XP",
    "Attendance %",
    "Joined",
  ];
  const lines = [headers.join(",")];
  for (const u of usersToExport) {
    const att = attendanceFor(u.reg);
    lines.push(
      [
        u.id,
        u.name,
        u.gender ?? "",
        u.reg,
        u.email,
        u.phone ?? "",
        u.guardianPhone ?? "",
        u.dept ?? "",
        u.sem ?? "",
        u.stayType ?? "",
        u.bloodGroup ?? "",
        u.targetCgpa ?? "",
        u.role,
        u.xp,
        att.pct ?? "",
        u.createdAt,
      ]
        .map(csvCell)
        .join(",")
    );
  }
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="licet-students.csv"');
  res.send(lines.join("\n"));
});

app.patch("/api/admin/students/:id/role", requireAdmin, (req: AuthedRequest, res) => {
  if (!isMainAdmin(req.appUser!)) {
    res.status(403).json({ error: "Only the Main Admin can appoint or revoke admin roles." });
    return;
  }
  const id = Number(req.params.id);
  const role = req.body?.role === "admin" ? "admin" : "student";
  const target = store.data.users.find((u) => u.id === id);
  if (!target) {
    res.status(404).json({ error: "Student not found." });
    return;
  }
  if (target.id === req.appUser!.id && role !== "admin") {
    res.status(400).json({ error: "You cannot remove your own admin access." });
    return;
  }
  if (role === "admin") {
    const reqScope = req.body?.adminScope === "main" ? "main" : "department";
    if (reqScope === "department") {
      const assignedDept = clip(req.body?.dept || target.dept || "", 100);
      if (!DEPTS[assignedDept]) {
        res.status(400).json({ error: "Choose a valid department for this Department Admin." });
        return;
      }
      target.dept = assignedDept;
      target.adminScope = "department";
    } else {
      target.adminScope = "main";
    }
    target.onboarded = true;
  } else {
    delete target.adminScope;
  }
  target.role = role;
  store.save();
  res.json({
    ok: true,
    id: target.id,
    role: target.role,
    adminScope: target.adminScope,
    dept: target.dept,
  });
});

app.post("/api/admin/department-admins", requireAdmin, (req: AuthedRequest, res) => {
  if (!isMainAdmin(req.appUser!)) {
    res.status(403).json({ error: "Only the Main Admin can create Department Admins." });
    return;
  }
  const name = clip(req.body?.name, 80);
  const email = clip(req.body?.email, 160).toLowerCase();
  const password = String(req.body?.password || "");
  const dept = clip(req.body?.dept, 100);
  const phone = clip(req.body?.phone || "", 20) || null;
  const regRaw = clip(req.body?.reg || "", 30).toUpperCase();

  if (name.length < 2) {
    res.status(400).json({ error: "Enter the Department Admin's name." });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: "Enter a valid email address." });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters." });
    return;
  }
  if (!DEPTS[dept]) {
    res.status(400).json({ error: "Choose a valid department." });
    return;
  }
  if (getUserByEmail(email)) {
    res.status(409).json({ error: "An account with this email already exists." });
    return;
  }

  const shortCode = dept.split(" ")[0].replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 6) || "DEPT";
  const reg = regRaw || `ADMIN${shortCode}${String(store.data.seq.users).padStart(2, "0")}`;
  if (getUserByReg(reg)) {
    res.status(409).json({ error: "That admin ID/register number is already in use." });
    return;
  }

  const { hash, salt } = hashPassword(password);
  const created: UserRecord = {
    id: store.nextId("users"),
    uid: `deptadmin_${crypto.randomBytes(12).toString("hex")}`,
    email,
    reg,
    name,
    dept,
    role: "admin",
    adminScope: "department",
    onboarded: true,
    listed: false,
    hide: true,
    goal: 2,
    sem: null,
    exam: null,
    bed: "23:00",
    quietDay: null,
    address: null,
    phone,
    guardianPhone: null,
    stayType: null,
    bloodGroup: null,
    targetCgpa: null,
    bio: null,
    avatarUrl: null,
    authProvider: "password",
    passwordHash: hash,
    passwordSalt: salt,
    xp: 0,
    createdAt: new Date().toISOString(),
  };

  store.data.users.push(created);
  store.save();
  res.status(201).json({
    id: created.id,
    name: created.name,
    email: created.email,
    reg: created.reg,
    dept: created.dept,
    role: created.role,
    adminScope: created.adminScope,
  });
});

app.get("/api/admin/student-records/:id", requireAdmin, (req: AuthedRequest, res) => {
  const admin = req.appUser!;
  const id = Number(req.params.id);
  const target = store.data.users.find((u) => u.id === id);
  if (!target) {
    res.status(404).json({ error: "Student record not found." });
    return;
  }
  if (!isMainAdmin(admin)) {
    const adminDept = getAdminDept(admin);
    if (target.dept !== adminDept || isMainAdmin(target)) {
      res.status(403).json({ error: "You can only view records in your assigned department." });
      return;
    }
  }
  const att = attendanceFor(target.reg);
  const totalSeconds = store.data.studyDays
    .filter((s) => s.userId === target.id)
    .reduce((sum, s) => sum + s.seconds, 0);
  res.json({
    id: target.id,
    name: target.name,
    reg: target.reg,
    email: target.email,
    gender: target.gender ?? null,
    phone: target.phone,
    guardianPhone: target.guardianPhone,
    dept: target.dept,
    sem: target.sem,
    stayType: target.stayType,
    bloodGroup: target.bloodGroup,
    targetCgpa: target.targetCgpa,
    address: target.address,
    bio: target.bio,
    goal: target.goal,
    exam: target.exam,
    bed: target.bed,
    listed: target.listed,
    hide: target.hide,
    onboarded: target.onboarded,
    role: target.role,
    adminScope: target.role === "admin" ? (isMainAdmin(target) ? "main" : "department") : undefined,
    authProvider: target.authProvider,
    xp: target.xp,
    level: Math.floor(target.xp / 400) + 1,
    attPct: att.pct,
    attHeld: att.held,
    attCame: att.came,
    notesCount: store.data.notes.filter((n) => n.userId === target.id).length,
    assignmentsCount: store.data.assignments.filter((a) => a.userId === target.id).length,
    flashcardsCount: store.data.flashcards.filter((f) => f.userId === target.id).length,
    quizAttemptsCount: store.data.quizAttempts.filter((q) => q.userId === target.id).length,
    marksCount: store.data.marks.filter((m) => m.reg.toUpperCase() === target.reg.toUpperCase()).length,
    totalStudySeconds: totalSeconds,
    createdAt: target.createdAt,
  });
});

app.patch("/api/admin/student-records/:id", requireAdmin, (req: AuthedRequest, res) => {
  const admin = req.appUser!;
  const main = isMainAdmin(admin);
  const adminDept = getAdminDept(admin);
  const id = Number(req.params.id);
  const target = store.data.users.find((u) => u.id === id);
  if (!target) {
    res.status(404).json({ error: "Student record not found." });
    return;
  }
  if (!main && (target.dept !== adminDept || target.role === "admin")) {
    res.status(403).json({ error: "You can only edit student records in your assigned department." });
    return;
  }

  const b = req.body || {};
  const prevReg = target.reg.toUpperCase();

  if (b.name !== undefined) {
    const nextName = clip(b.name, 80);
    if (nextName.length < 2) {
      res.status(400).json({ error: "Name must be at least 2 characters." });
      return;
    }
    target.name = nextName;
  }

  if (b.email !== undefined) {
    const nextEmail = clip(b.email, 160).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      res.status(400).json({ error: "Enter a valid email address." });
      return;
    }
    const clash = getUserByEmail(nextEmail);
    if (clash && clash.id !== target.id) {
      res.status(409).json({ error: "That email is already linked to another account." });
      return;
    }
    target.email = nextEmail;
  }

  if (b.reg !== undefined) {
    const nextReg = clip(b.reg, 30).toUpperCase();
    if (!/^[A-Z0-9]{3,30}$/.test(nextReg)) {
      res.status(400).json({ error: "Register number must use letters and digits only (3-30 chars)." });
      return;
    }
    const clash = getUserByReg(nextReg);
    if (clash && clash.id !== target.id) {
      res.status(409).json({ error: "That register number is already linked to another account." });
      return;
    }
    target.reg = nextReg;
  }

  if (b.phone !== undefined) target.phone = b.phone ? clip(b.phone, 20) : null;
  if (b.gender !== undefined) {
    target.gender = b.gender ? normalizeGender(b.gender) : null;
  }
  if (b.guardianPhone !== undefined) target.guardianPhone = b.guardianPhone ? clip(b.guardianPhone, 20) : null;
  if (b.dept !== undefined) {
    if (!main && b.dept !== adminDept) {
      res.status(403).json({ error: "Department Admin cannot transfer students to another department." });
      return;
    }
    if (b.dept === "" || b.dept === null) {
      target.dept = null;
    } else if (!DEPTS[String(b.dept)]) {
      res.status(400).json({ error: "Choose a valid department." });
      return;
    } else {
      target.dept = String(b.dept);
    }
  }
  if (b.sem !== undefined) {
    if (b.sem === "" || b.sem === null) {
      target.sem = null;
    } else {
      const semNum = Number(b.sem);
      if (!(semNum >= 1 && semNum <= 8)) {
        res.status(400).json({ error: "Semester must be between 1 and 8." });
        return;
      }
      target.sem = Math.round(semNum);
    }
  }
  if (b.stayType !== undefined) target.stayType = b.stayType ? clip(b.stayType, 30) : null;
  if (b.bloodGroup !== undefined) target.bloodGroup = b.bloodGroup ? clip(b.bloodGroup, 10) : null;
  if (b.targetCgpa !== undefined) target.targetCgpa = b.targetCgpa ? clip(b.targetCgpa, 10) : null;
  if (b.address !== undefined) target.address = b.address ? clip(b.address, 300) : null;
  if (b.bio !== undefined) target.bio = b.bio ? clip(b.bio, 240) : null;
  if (b.goal !== undefined) {
    const g = Number(b.goal);
    if (Number.isFinite(g) && g >= 1 && g <= 12) target.goal = Math.round(g);
  }
  if (b.exam !== undefined) {
    target.exam = b.exam && isDate(b.exam) ? b.exam : null;
    target.examAssignedByAdmin = Boolean(target.exam);
  }
  if (b.bed !== undefined) target.bed = b.bed && /^\d{2}:\d{2}$/.test(String(b.bed)) ? String(b.bed) : null;
  if (b.listed !== undefined) target.listed = Boolean(b.listed);
  if (b.hide !== undefined) target.hide = Boolean(b.hide);
  if (b.onboarded !== undefined) target.onboarded = Boolean(b.onboarded);
  if (b.xp !== undefined) {
    const xpVal = Number(b.xp);
    if (Number.isFinite(xpVal) && xpVal >= 0 && xpVal <= 1000000) {
      target.xp = Math.round(xpVal);
    }
  }
  if (b.role !== undefined && b.role !== target.role) {
    if (!main) {
      res.status(403).json({ error: "Only the Main Admin can change admin roles." });
      return;
    }
    const nextRole = b.role === "admin" ? "admin" : "student";
    if (target.id === req.appUser!.id && nextRole !== "admin") {
      res.status(400).json({ error: "You cannot remove your own admin access." });
      return;
    }
    target.role = nextRole;
    if (nextRole === "admin") {
      target.adminScope = b.adminScope === "main" ? "main" : "department";
    } else {
      delete target.adminScope;
    }
  }
  if (typeof b.newPassword === "string" && b.newPassword.trim().length > 0) {
    if (b.newPassword.length < 6) {
      res.status(400).json({ error: "New password must be at least 6 characters." });
      return;
    }
    const { hash, salt } = hashPassword(b.newPassword);
    target.passwordHash = hash;
    target.passwordSalt = salt;
    target.authProvider = "password";
  }

  // Keep roster and attendance references synced if register number or name changed.
  const nextRegUpper = target.reg.toUpperCase();
  if (prevReg !== nextRegUpper) {
    for (const r of store.data.roster) {
      if (r.reg.toUpperCase() === prevReg) {
        r.reg = target.reg;
        r.name = target.name;
        if (target.dept) r.dept = target.dept;
      }
    }
    for (const a of store.data.attendance) {
      if (a.reg.toUpperCase() === prevReg) a.reg = target.reg;
    }
    for (const m of store.data.marks) {
      if (m.reg.toUpperCase() === prevReg) m.reg = target.reg;
    }
  } else {
    for (const r of store.data.roster) {
      if (r.reg.toUpperCase() === nextRegUpper) {
        r.name = target.name;
        if (target.dept) r.dept = target.dept;
      }
    }
  }

  store.save();
  const att = attendanceFor(target.reg);
  res.json({
    ok: true,
    student: {
      id: target.id,
      name: target.name,
      reg: target.reg,
      email: target.email,
      gender: target.gender ?? null,
      phone: target.phone,
      guardianPhone: target.guardianPhone,
      dept: target.dept,
      sem: target.sem,
      stayType: target.stayType,
      bloodGroup: target.bloodGroup,
      targetCgpa: target.targetCgpa,
      address: target.address,
      bio: target.bio,
      goal: target.goal,
      exam: target.exam,
      bed: target.bed,
      listed: target.listed,
      hide: target.hide,
      onboarded: target.onboarded,
      role: target.role,
      adminScope: target.role === "admin" ? (isMainAdmin(target) ? "main" : "department") : undefined,
      authProvider: target.authProvider,
      xp: target.xp,
      level: Math.floor(target.xp / 400) + 1,
      attPct: att.pct,
      notesCount: store.data.notes.filter((n) => n.userId === target.id).length,
      createdAt: target.createdAt,
    },
  });
});

app.delete("/api/admin/student-records/:id", requireAdmin, (req: AuthedRequest, res) => {
  const admin = req.appUser!;
  const id = Number(req.params.id);
  const idx = store.data.users.findIndex((u) => u.id === id);
  if (idx === -1) {
    res.status(404).json({ error: "Student record not found." });
    return;
  }
  const target = store.data.users[idx];
  if (target.id === admin.id) {
    res.status(400).json({ error: "You cannot delete your own admin account." });
    return;
  }
  if (!isMainAdmin(admin)) {
    const adminDept = getAdminDept(admin);
    if (target.dept !== adminDept || target.role === "admin") {
      res.status(403).json({ error: "You can only remove student records in your own department." });
      return;
    }
  }
  const normReg = target.reg.toUpperCase();
  store.data.users.splice(idx, 1);
  store.data.studyDays = store.data.studyDays.filter((r) => r.userId !== id);
  store.data.activeTimers = store.data.activeTimers.filter((r) => r.userId !== id);
  store.data.focusSessions = store.data.focusSessions.filter((r) => r.userId !== id);
  store.data.waterLogs = store.data.waterLogs.filter((r) => r.userId !== id);
  store.data.readyQuestions = store.data.readyQuestions.filter((r) => r.userId !== id);
  store.data.xpAwards = store.data.xpAwards.filter((r) => r.userId !== id);
  store.data.visits = store.data.visits.filter((r) => r.userId !== id);
  store.data.notes = store.data.notes.filter((r) => r.userId !== id);
  store.data.quizAttempts = store.data.quizAttempts.filter((r) => r.userId !== id);
  store.data.examPlans = store.data.examPlans.filter((r) => r.userId !== id);
  store.data.assignments = store.data.assignments.filter((r) => r.userId !== id);
  store.data.assignedCompletions = store.data.assignedCompletions.filter((r) => r.userId !== id);
  store.data.gpaCourses = store.data.gpaCourses.filter((r) => r.userId !== id);
  store.data.flashcards = store.data.flashcards.filter((r) => r.userId !== id);
  store.data.roster = store.data.roster.filter((r) => r.reg.toUpperCase() !== normReg);
  store.data.attendance = store.data.attendance.filter((a) => a.reg.toUpperCase() !== normReg);
  store.data.marks = store.data.marks.filter((r) => r.reg.toUpperCase() !== normReg);
  store.save();
  res.json({ ok: true });
});

app.get("/api/admin/classes", requireAdmin, (req: AuthedRequest, res) => {
  const admin = req.appUser!;
  const main = isMainAdmin(admin);
  const adminDept = getAdminDept(admin);
  const set = new Set(
    store.data.roster
      .filter((r) => main || rosterDeptOf(r) === adminDept)
      .map((r) => r.cls)
  );
  res.json([...set].sort());
});

app.get("/api/admin/roster", requireAdmin, (req: AuthedRequest, res) => {
  const admin = req.appUser!;
  const main = isMainAdmin(admin);
  const adminDept = getAdminDept(admin);
  const cls = clip(req.query.cls, 60);
  const date = isDate(req.query.date) ? req.query.date : todayKey();
  const rows = store.data.roster
    .filter((r) => r.cls === cls && (main || rosterDeptOf(r) === adminDept))
    .sort((a, b) => a.reg.localeCompare(b.reg));
  const markMap = new Map(
    store.data.attendance.filter((a) => a.date === date).map((m) => [m.reg.toUpperCase(), m.present])
  );
  const students = rows.map((s) => ({
    reg: s.reg,
    name: s.name,
    pct: attendanceFor(s.reg).pct,
    present: markMap.has(s.reg.toUpperCase()) ? Boolean(markMap.get(s.reg.toUpperCase())) : true,
    marked: markMap.has(s.reg.toUpperCase()),
  }));
  res.json({
    date,
    students,
    saved: rows.length > 0 && rows.every((r) => markMap.has(r.reg.toUpperCase())),
    min: MIN_ATTENDANCE,
  });
});

app.post("/api/admin/attendance", requireAdmin, (req: AuthedRequest, res) => {
  const admin = req.appUser!;
  const main = isMainAdmin(admin);
  const adminDept = getAdminDept(admin);
  const { cls, date, marks: marksBody } = req.body || {};
  if (!isDate(date) || date > todayKey()) {
    res.status(400).json({ error: "Pick today or an earlier date." });
    return;
  }
  if (!marksBody || typeof marksBody !== "object") {
    res.status(400).json({ error: "No attendance sent." });
    return;
  }
  const inClass = new Set(
    store.data.roster
      .filter((r) => r.cls === clip(cls, 60) && (main || rosterDeptOf(r) === adminDept))
      .map((r) => r.reg.toUpperCase())
  );
  if (inClass.size === 0) {
    res.status(403).json({ error: "No accessible students found in that class." });
    return;
  }
  let saved = 0;
  for (const [reg, present] of Object.entries(marksBody as Record<string, unknown>)) {
    const key = reg.toUpperCase();
    if (!inClass.has(key)) continue;
    const existing = store.data.attendance.find((a) => a.reg.toUpperCase() === key && a.date === date);
    if (existing) {
      existing.present = present ? 1 : 0;
    } else {
      store.data.attendance.push({ reg: key, date, present: present ? 1 : 0 });
    }
    saved++;
  }
  store.save();
  res.json({ saved });
});

app.post("/api/admin/students", requireAdmin, (req: AuthedRequest, res) => {
  const admin = req.appUser!;
  const main = isMainAdmin(admin);
  const adminDept = getAdminDept(admin);
  const cls = clip(req.body?.cls, 60);
  if (!cls) {
    res.status(400).json({ error: "Enter a class name." });
    return;
  }
  const reqDept = clip(req.body?.dept || "", 100);
  const inferred = reqDept && DEPTS[reqDept] ? reqDept : inferDeptFromClassOrReg(cls, "", store.data.users);
  if (!main && inferred && inferred !== adminDept) {
    res.status(403).json({ error: `Department Admin can only add roster students in ${adminDept}.` });
    return;
  }
  const assignedDept = main ? inferred : adminDept;

  const lines = String(req.body?.list || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const have = new Set(store.data.roster.map((r) => r.reg.toUpperCase()));
  let added = 0;
  let skipped = 0;
  for (const line of lines) {
    const [reg, ...rest] = line.split(",");
    const key = clip(reg, 30).toUpperCase();
    const name = clip(rest.join(","), 80);
    if (!key || !name || !/^[A-Z0-9]+$/.test(key) || have.has(key)) {
      skipped++;
      continue;
    }
    have.add(key);
    store.data.roster.push({ reg: key, name, cls, dept: assignedDept });
    added++;
  }
  store.save();
  res.json({ added, skipped });
});

app.delete("/api/admin/students/:reg", requireAdmin, (req: AuthedRequest, res) => {
  const admin = req.appUser!;
  const reg = String(req.params.reg || "").toUpperCase();
  const target = store.data.roster.find((r) => r.reg.toUpperCase() === reg);
  if (target && !isMainAdmin(admin) && rosterDeptOf(target) !== getAdminDept(admin)) {
    res.status(403).json({ error: "You can only remove roster entries from your own department." });
    return;
  }
  store.data.roster = store.data.roster.filter((r) => r.reg.toUpperCase() !== reg);
  store.data.attendance = store.data.attendance.filter((a) => a.reg.toUpperCase() !== reg);
  store.save();
  res.json({ ok: true });
});

app.post("/api/admin/marks", requireAdmin, (req: AuthedRequest, res) => {
  const admin = req.appUser!;
  const main = isMainAdmin(admin);
  const adminDept = getAdminDept(admin);
  const reg = clip(req.body?.reg, 30).toUpperCase();
  const sem = Math.max(1, Math.min(8, Number(req.body?.sem) || 1));
  const code = clip(req.body?.code || "", 20).toUpperCase();
  const subject = clip(req.body?.subject, 120);
  const internalMarks = Math.max(0, Math.min(100, Math.round(Number(req.body?.internalMarks) || 0)));
  const examMarks = Math.max(0, Math.min(100, Math.round(Number(req.body?.examMarks) || 0)));
  const grade = VALID_GRADES.includes(req.body?.grade) ? req.body.grade : "A";
  if (!reg || !subject) {
    res.status(400).json({ error: "Register number and subject are required." });
    return;
  }
  const matchedStudent = getUserByReg(reg);
  const matchedRoster = store.data.roster.find((r) => r.reg.toUpperCase() === reg);
  const studentDept = matchedStudent?.dept || (matchedRoster ? rosterDeptOf(matchedRoster) : null);
  if (!main && studentDept && studentDept !== adminDept) {
    res.status(403).json({ error: `Register ${reg} belongs to ${studentDept}, not ${adminDept}.` });
    return;
  }
  const row = {
    id: store.nextId("marks"),
    reg,
    dept: studentDept || adminDept || null,
    sem,
    code,
    subject,
    internalMarks,
    examMarks,
    grade,
    updatedAt: new Date().toISOString(),
  };
  store.data.marks.push(row);
  store.save();
  res.status(201).json(row);
});

app.get("/api/admin/marks", requireAdmin, (req: AuthedRequest, res) => {
  const admin = req.appUser!;
  const main = isMainAdmin(admin);
  const adminDept = getAdminDept(admin);
  const reg = clip(req.query.reg || "", 30).toUpperCase();
  const deptAllowed = (m: { reg: string; dept?: string | null }) => {
    if (main) return true;
    if (m.dept) return m.dept === adminDept;
    const stu = getUserByReg(m.reg);
    if (stu?.dept) return stu.dept === adminDept;
    const ros = store.data.roster.find((r) => r.reg.toUpperCase() === m.reg.toUpperCase());
    return ros ? rosterDeptOf(ros) === adminDept : false;
  };
  const filtered = store.data.marks.filter((m) => deptAllowed(m));
  const rows = reg
    ? filtered
        .filter((m) => m.reg.toUpperCase() === reg)
        .sort((a, b) => a.sem - b.sem || a.subject.localeCompare(b.subject))
    : filtered.sort((a, b) => b.id - a.id).slice(0, 50);
  res.json(rows);
});

app.delete("/api/admin/marks/:id", requireAdmin, (req: AuthedRequest, res) => {
  const admin = req.appUser!;
  const id = Number(req.params.id);
  const target = store.data.marks.find((m) => m.id === id);
  if (target && !isMainAdmin(admin)) {
    const adminDept = getAdminDept(admin);
    const stuDept = target.dept || getUserByReg(target.reg)?.dept || null;
    if (stuDept !== adminDept) {
      res.status(403).json({ error: "You can only delete marks for your own department." });
      return;
    }
  }
  store.data.marks = store.data.marks.filter((m) => m.id !== id);
  store.save();
  res.json({ ok: true });
});

app.post("/api/admin/announcements", requireAdmin, (req: AuthedRequest, res) => {
  const resolved = resolveTargetDeptForAdmin(req.appUser!, req.body?.dept);
  if (!resolved.ok) {
    res.status(resolved.status).json({ error: resolved.error });
    return;
  }
  const title = clip(req.body?.title, 120);
  const body = clip(req.body?.body, 1000);
  if (!title || !body) {
    res.status(400).json({ error: "Title and message are required." });
    return;
  }
  const row = {
    id: store.nextId("announcements"),
    title,
    body,
    dept: resolved.dept,
    authorName: req.appUser!.name,
    authorScope: isMainAdmin(req.appUser!) ? ("main" as const) : ("department" as const),
    createdAt: new Date().toISOString(),
  };
  store.data.announcements.push(row);
  store.save();
  res.status(201).json(row);
});

app.delete("/api/admin/announcements/:id", requireAdmin, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const target = store.data.announcements.find((a) => a.id === id);
  if (target && !canAdminMutateDept(req.appUser!, target.dept ?? null)) {
    res.status(403).json({ error: "You can only delete announcements created for your department." });
    return;
  }
  store.data.announcements = store.data.announcements.filter((a) => a.id !== id);
  store.save();
  res.json({ ok: true });
});

/* ---------- department / college assignments ---------- */
app.get("/api/admin/assignments", requireAdmin, (req: AuthedRequest, res) => {
  const admin = req.appUser!;
  const main = isMainAdmin(admin);
  const rows = [...store.data.deptAssignments]
    .filter((a) => main || canAdminAccessDept(admin, a.dept))
    .sort((a, b) => b.id - a.id)
    .map((a) => ({
      ...a,
      completedCount: store.data.assignedCompletions.filter((c) => c.assignedId === a.id).length,
    }));
  res.json(rows);
});

app.post("/api/admin/assignments", requireAdmin, (req: AuthedRequest, res) => {
  const resolved = resolveTargetDeptForAdmin(req.appUser!, req.body?.dept);
  if (!resolved.ok) {
    res.status(resolved.status).json({ error: resolved.error });
    return;
  }
  const title = clip(req.body?.title, 160);
  const subject = clip(req.body?.subject || "General", 100);
  const description = clip(req.body?.description || "", 800);
  const dueDate = isDate(req.body?.dueDate) ? req.body.dueDate : todayKey();
  const rawPriority = String(req.body?.priority || "medium");
  const priority = (["low", "medium", "high"].includes(rawPriority) ? rawPriority : "medium") as
    | "low"
    | "medium"
    | "high";
  const rawSem = req.body?.sem === null || req.body?.sem === "" || req.body?.sem === undefined
    ? null
    : Number(req.body.sem);
  const sem = rawSem !== null && rawSem >= 1 && rawSem <= 8 ? Math.round(rawSem) : null;

  if (!title) {
    res.status(400).json({ error: "Enter an assignment title." });
    return;
  }

  const row = {
    id: store.nextId("deptAssignments"),
    title,
    subject,
    description,
    dueDate,
    priority,
    dept: resolved.dept,
    sem,
    assignedBy: req.appUser!.name,
    assignedByRole: isMainAdmin(req.appUser!) ? ("main" as const) : ("department" as const),
    createdAt: new Date().toISOString(),
  };
  store.data.deptAssignments.push(row);
  store.save();
  res.status(201).json({ ...row, completedCount: 0 });
});

app.delete("/api/admin/assignments/:id", requireAdmin, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const target = store.data.deptAssignments.find((a) => a.id === id);
  if (!target) {
    res.status(404).json({ error: "Assignment not found." });
    return;
  }
  if (!canAdminMutateDept(req.appUser!, target.dept)) {
    res.status(403).json({ error: "You can only delete assignments issued by your department." });
    return;
  }
  store.data.deptAssignments = store.data.deptAssignments.filter((a) => a.id !== id);
  store.data.assignedCompletions = store.data.assignedCompletions.filter((c) => c.assignedId !== id);
  store.save();
  res.json({ ok: true });
});

app.post(
  "/api/admin/papers/extract",
  requireAdmin,
  wrap(async (req, res) => {
    const rawText = String(req.body?.text || "").trim();
    if (!rawText) {
      res.status(400).json({ error: "Paste question paper text first." });
      return;
    }
    const questions = await extractQuestionsFromText(rawText);
    res.json({ questions });
  })
);

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, _file, cb) => cb(null, `${crypto.randomBytes(16).toString("hex")}.pdf`),
  }),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === "application/pdf") {
      cb(null, true);
      return;
    }
    const err = new Error("Only PDF files can be uploaded.") as Error & { status?: number };
    err.status = 400;
    cb(err);
  },
});

app.post(
  "/api/admin/papers/analyze-pdf",
  requireAdmin,
  upload.single("pdf"),
  wrap(async (req, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "Select a PDF question paper first." });
      return;
    }
    try {
      const head = Buffer.alloc(5);
      const fd = fs.openSync(file.path, "r");
      fs.readSync(fd, head, 0, 5, 0);
      fs.closeSync(fd);
      if (head.toString() !== "%PDF-") {
        res.status(400).json({ error: "That file is not a valid PDF." });
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        res.status(400).json({ error: "Please keep PDFs under 10 MB for AI analysis." });
        return;
      }
      const base64Pdf = fs.readFileSync(file.path).toString("base64");
      const hintSubject = clip(req.body?.subject || "", 120);
      const analysis = await analyzeQuestionPaperPdf(base64Pdf, hintSubject || undefined);
      res.json(analysis);
    } finally {
      if (fs.existsSync(file.path)) {
        fs.unlink(file.path, () => {});
      }
    }
  })
);

app.post(
  "/api/admin/papers/:id/analyze",
  requireAdmin,
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const paper = store.data.papers.find((p) => p.id === id);
    if (!paper) {
      res.status(404).json({ error: "Paper not found." });
      return;
    }
    if (!canAdminAccessDept(req.appUser!, paper.dept)) {
      res.status(403).json({ error: "You cannot analyze papers from another department." });
      return;
    }
    if (!paper.pdfFile) {
      res.status(400).json({ error: "This paper does not have an attached PDF." });
      return;
    }
    const resolved = path.resolve(UPLOAD_DIR, path.basename(paper.pdfFile));
    if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: "Stored PDF file was not found." });
      return;
    }
    const stat = fs.statSync(resolved);
    if (stat.size > 10 * 1024 * 1024) {
      res.status(400).json({ error: "PDF is larger than 10 MB and cannot be analyzed automatically." });
      return;
    }
    const base64Pdf = fs.readFileSync(resolved).toString("base64");
    const analysis = await analyzeQuestionPaperPdf(base64Pdf, paper.subject);
    paper.aiAnalysis = {
      summary: analysis.summary,
      keyTopics: analysis.keyTopics,
      repeatedPatterns: analysis.repeatedPatterns,
      analyzedAt: new Date().toISOString(),
    };
    if (analysis.questions.length > 0 && paper.questions.length === 0) {
      paper.questions = analysis.questions;
    }
    store.save();
    res.json(analysis);
  })
);

app.post(
  "/api/admin/papers",
  requireAdmin,
  upload.single("pdf"),
  wrap(async (req, res) => {
    const discard = () => {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlink(req.file.path, () => {});
      }
    };
    const resolvedDept = resolveTargetDeptForAdmin(req.appUser!, req.body?.dept);
    if (!resolvedDept.ok) {
      discard();
      res.status(resolvedDept.status).json({ error: resolvedDept.error });
      return;
    }

    const b = req.body || {};
    const subject = clip(b.subject, 120);
    const sem = Number(b.sem);
    const year = Number(b.year);
    const type = clip(b.type, 30);
    let questions = String(b.questions || "")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 200);

    if (!subject) {
      discard();
      res.status(400).json({ error: "Enter the subject." });
      return;
    }
    if (!(sem >= 1 && sem <= 8)) {
      discard();
      res.status(400).json({ error: "Pick a semester." });
      return;
    }
    if (!["Internal", "Semester", "Full year"].includes(type)) {
      discard();
      res.status(400).json({ error: "Pick an exam type." });
      return;
    }
    if (!(year >= 2000 && year <= 2100)) {
      discard();
      res.status(400).json({ error: "Enter a year between 2000 and 2100." });
      return;
    }

    if (req.file) {
      const head = Buffer.alloc(5);
      const fd = fs.openSync(req.file.path, "r");
      fs.readSync(fd, head, 0, 5, 0);
      fs.closeSync(fd);
      if (head.toString() !== "%PDF-") {
        discard();
        res.status(400).json({ error: "That file is not a valid PDF." });
        return;
      }
    }

    let aiAnalysis: PaperAiAnalysis | null = null;
    if (typeof b.aiAnalysisJson === "string" && b.aiAnalysisJson.trim()) {
      try {
        const parsed = JSON.parse(b.aiAnalysisJson) as Partial<PaperAiAnalysis>;
        if (parsed && typeof parsed.summary === "string" && parsed.summary.trim()) {
          aiAnalysis = {
            summary: parsed.summary.trim().slice(0, 800),
            keyTopics: Array.isArray(parsed.keyTopics)
              ? parsed.keyTopics.map((t) => String(t).trim()).filter(Boolean).slice(0, 10)
              : [],
            repeatedPatterns: Array.isArray(parsed.repeatedPatterns)
              ? parsed.repeatedPatterns.map((p) => String(p).trim()).filter(Boolean).slice(0, 6)
              : [],
            analyzedAt: new Date().toISOString(),
          };
        }
      } catch {
        // ignore invalid pre-analysis JSON
      }
    } else if (req.file && req.file.size <= 10 * 1024 * 1024 && isAiConfigured()) {
      try {
        const base64Pdf = fs.readFileSync(req.file.path).toString("base64");
        const autoAnalyzed = await analyzeQuestionPaperPdf(base64Pdf, subject);
        aiAnalysis = {
          summary: autoAnalyzed.summary,
          keyTopics: autoAnalyzed.keyTopics,
          repeatedPatterns: autoAnalyzed.repeatedPatterns,
          analyzedAt: new Date().toISOString(),
        };
        if (questions.length === 0 && autoAnalyzed.questions.length > 0) {
          questions = autoAnalyzed.questions;
        }
      } catch (err) {
        console.warn("Auto PDF analysis skipped on upload:", err);
      }
    }

    if (!questions.length) {
      discard();
      res.status(400).json({ error: "Type at least one question or upload a readable PDF for AI scan." });
      return;
    }

    const admin = req.appUser!;
    const created = {
      id: store.nextId("papers"),
      subject,
      dept: resolvedDept.dept,
      sem,
      type,
      year,
      questions,
      pdfFile: req.file ? req.file.filename : null,
      assignedBy: isMainAdmin(admin)
        ? `${admin.name} (Main Admin)`
        : `${admin.name} (${getAdminDept(admin)})`,
      aiAnalysis,
      createdAt: new Date().toISOString(),
    };
    store.data.papers.push(created);
    store.save();
    res.status(201).json({ id: created.id, aiAnalysis: created.aiAnalysis });
  })
);

app.delete("/api/admin/papers/:id", requireAdmin, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const idx = store.data.papers.findIndex((p) => p.id === id);
  if (idx === -1) {
    res.status(404).json({ error: "Paper not found." });
    return;
  }
  const target = store.data.papers[idx];
  if (!canAdminMutateDept(req.appUser!, target.dept ?? null)) {
    res.status(403).json({ error: "You can only delete question papers assigned to your department." });
    return;
  }
  const [removed] = store.data.papers.splice(idx, 1);
  if (removed.pdfFile) {
    const resolved = path.resolve(UPLOAD_DIR, path.basename(removed.pdfFile));
    if (resolved.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(resolved)) {
      fs.unlink(resolved, () => {});
    }
  }
  store.save();
  res.json({ ok: true });
});

/* ---------- API errors ---------- */
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found." });
});

app.use((err: Error & { status?: number; code?: string }, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    res.status(400).json({
      error: err.code === "LIMIT_FILE_SIZE" ? "The PDF is larger than 15 MB." : "Upload failed.",
    });
    return;
  }
  if (err.status) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  console.error(err);
  res.status(500).json({ error: err.message || "Something went wrong. Please try again." });
});

/* ---------- Vite dev middleware or production static build ---------- */
async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    // Serve a WebSocket-free /@vite/client stub when HMR is disabled behind reverse proxies
    // (Vite 8 middlewareMode still emits a ws://...:24678 connection inside the default client).
    app.get("/@vite/client", (_req, res) => {
      res.type("application/javascript").send(`
const sheetsMap = new Map();
let lastInsertedStyle;
export class ErrorOverlay extends HTMLElement {}
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== "." && url[0] !== "/")) return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${search ? "&" + search.slice(1) : ""}\${hash || ""}\`;
}
`);
    });

    const { createServer } = await import("vite");
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`LICET X LEARN running on http://localhost:${PORT}`);
  });

  // Live speech-to-speech translation WebSocket bridge (/api/live-translate)
  const wss = new WebSocketServer({ noServer: true });
  server.on("upgrade", (req, socket, head) => {
    const pathname = (req.url || "").split("?")[0];
    if (pathname !== "/api/live-translate") return;
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
  });

  const ALLOWED_LANGS = new Set(["en", "ta", "hi", "te", "ml", "kn", "fr", "de", "es", "ja", "ko", "ar"]);
  const ALLOWED_VOICES = new Set(["Kore", "Zephyr", "Puck", "Charon", "Fenrir"]);

  wss.on("connection", (clientWs) => {
    let session: Awaited<ReturnType<ReturnType<typeof getLiveClient>["live"]["connect"]>> | null = null;
    let started = false;
    let closed = false;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (session) {
        try {
          session.close();
        } catch {
          // ignore close errors
        }
        session = null;
      }
    };

    clientWs.on("close", cleanup);
    clientWs.on("error", cleanup);

    clientWs.on("message", async (raw) => {
      let msg: {
        type?: string;
        token?: string;
        targetLanguageCode?: string;
        voiceName?: string;
        audio?: string;
      };
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (!started) {
        if (msg.type !== "start" || !msg.token) {
          clientWs.send(JSON.stringify({ type: "error", message: "Authentication required." }));
          clientWs.close();
          return;
        }
        started = true;
        try {
          const user = await resolveUserFromToken(msg.token);
          if (!user) throw new Error("Invalid token");
        } catch {
          clientWs.send(JSON.stringify({ type: "error", message: "Invalid or expired sign-in token." }));
          clientWs.close();
          return;
        }

        const lang = ALLOWED_LANGS.has(String(msg.targetLanguageCode)) ? String(msg.targetLanguageCode) : "ta";
        const voice = msg.voiceName && ALLOWED_VOICES.has(msg.voiceName) ? msg.voiceName : undefined;

        try {
          const liveAi = getLiveClient();
          session = await liveAi.live.connect({
            model: "gemini-4-live-translate",
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              translationConfig: {
                targetLanguageCode: lang,
                echoTargetLanguage: false,
              },
              ...(voice
                ? {
                    speechConfig: {
                      voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
                    },
                  }
                : {}),
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                if (closed || clientWs.readyState !== clientWs.OPEN) return;
                const content = message.serverContent;
                if (content?.inputTranscription?.text) {
                  clientWs.send(JSON.stringify({ inputTranscript: content.inputTranscription.text }));
                }
                if (content?.outputTranscription?.text) {
                  clientWs.send(JSON.stringify({ outputTranscript: content.outputTranscription.text }));
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
                  }
                }
              },
              onerror: (e: unknown) => {
                if (!closed && clientWs.readyState === clientWs.OPEN) {
                  clientWs.send(
                    JSON.stringify({
                      type: "error",
                      message: e instanceof Error ? e.message : "Live translation stream error.",
                    })
                  );
                }
              },
              onclose: () => {
                cleanup();
              },
            },
          });

          if (!closed && clientWs.readyState === clientWs.OPEN) {
            clientWs.send(JSON.stringify({ type: "ready" }));
          }
        } catch (err) {
          clientWs.send(
            JSON.stringify({
              type: "error",
              message: err instanceof Error ? err.message : "Could not start live translation.",
            })
          );
          clientWs.close();
          cleanup();
        }
        return;
      }

      if (msg.audio && session) {
        session.sendRealtimeInput({
          audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
        });
      }
    });
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
