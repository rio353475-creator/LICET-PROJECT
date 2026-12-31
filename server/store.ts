import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DEPTS } from "../src/shared/syllabus.ts";
import { ensureSeedPdfCopied, SEEDED_PDF_PAPERS } from "./seedPapers.ts";

export type GenderOption = "Male" | "Female" | "Transgender";

export type UserRecord = {
  id: number;
  uid: string;
  googleUid?: string | null;
  email: string;
  reg: string;
  name: string;
  gender?: GenderOption | null;
  dept: string | null;
  role: "student" | "admin";
  adminScope?: "main" | "department";
  onboarded: boolean;
  listed: boolean;
  hide: boolean;
  goal: number;
  sem: number | null;
  exam: string | null;
  examAssignedByAdmin?: boolean;
  bed: string | null;
  quietDay: string | null;
  address: string | null;
  phone: string | null;
  guardianPhone: string | null;
  stayType: string | null; // "Day Scholar" | "Hostel" | "PG"
  bloodGroup: string | null;
  targetCgpa: string | null;
  bio: string | null;
  avatarUrl?: string | null;
  authProvider: "google" | "password";
  passwordHash: string | null;
  passwordSalt: string | null;
  xp: number;
  createdAt: string;
};

export type StudyDayRecord = { userId: number; day: string; seconds: number };
export type ActiveTimerRecord = { userId: number; startedAt: number };
export type FocusSessionRecord = {
  id: number;
  userId: number;
  subject: string;
  minutes: number;
  day: string;
  createdAt: string;
};
export type WaterLogRecord = { userId: number; day: string; n: number; at: number };
export type ReadyQuestionRecord = { userId: number; questionKey: string };
export type XpAwardRecord = { userId: number; awardKey: string };
export type RosterRecord = { reg: string; name: string; cls: string; dept?: string | null };
export type AttendanceRecord = { reg: string; date: string; present: number };
export type PaperAiAnalysis = {
  summary: string;
  keyTopics: string[];
  repeatedPatterns: string[];
  analyzedAt: string;
};
export type PaperRecord = {
  id: number;
  subject: string;
  dept?: string | null;
  sem: number;
  type: string;
  year: number;
  questions: string[];
  pdfFile: string | null;
  seedKey?: string | null;
  assignedBy?: string | null;
  aiAnalysis?: PaperAiAnalysis | null;
  createdAt: string;
};
export type VisitRecord = {
  id: number;
  userId: number | null;
  name: string;
  dept: string | null;
  at: number;
};
export type NoteRecord = {
  id: number;
  userId: number;
  title: string;
  subject: string;
  content: string;
  kind: string;
  createdAt: string;
};
export type QuizAttemptRecord = {
  id: number;
  userId: number;
  subject: string;
  difficulty: string;
  score: number;
  total: number;
  weakTopic: string | null;
  createdAt: string;
};
export type ExamPlanRecord = {
  userId: number;
  title: string;
  examDate: string;
  planJson: unknown;
  updatedAt: number;
};
export type AssignmentRecord = {
  id: number;
  userId: number;
  title: string;
  subject: string;
  dueDate: string;
  priority: "low" | "medium" | "high";
  done: boolean;
  createdAt: string;
};
export type DeptAssignmentRecord = {
  id: number;
  title: string;
  subject: string;
  description: string;
  dueDate: string;
  priority: "low" | "medium" | "high";
  dept: string | null; // null = Entire College (Main Admin only)
  sem: number | null;
  assignedBy: string;
  assignedByRole: "main" | "department";
  createdAt: string;
};
export type AssignedCompletionRecord = {
  userId: number;
  assignedId: number;
  doneAt: string;
};
export type GpaCourseRecord = {
  id: number;
  userId: number;
  sem: number;
  code: string;
  title: string;
  credits: number;
  grade: string;
  createdAt: string;
};
export type FlashcardRecord = {
  id: number;
  userId: number;
  subject: string;
  front: string;
  back: string;
  mastered: boolean;
  createdAt: string;
};
export type MarkRecord = {
  id: number;
  reg: string;
  dept?: string | null;
  sem: number;
  code: string;
  subject: string;
  internalMarks: number;
  examMarks: number;
  grade: string;
  updatedAt: string;
};
export type AnnouncementRecord = {
  id: number;
  title: string;
  body: string;
  dept?: string | null; // null = Entire College (Main Admin only)
  authorName: string;
  authorScope?: "main" | "department";
  createdAt: string;
};

export type ExamSettings = {
  examDate: string | null;
  examTitle: string | null;
  updatedAt: string | null;
};

export type StoreData = {
  seq: Record<string, number>;
  settings?: ExamSettings;
  deptExamSettings?: Record<string, ExamSettings>;
  users: UserRecord[];
  studyDays: StudyDayRecord[];
  activeTimers: ActiveTimerRecord[];
  focusSessions: FocusSessionRecord[];
  waterLogs: WaterLogRecord[];
  readyQuestions: ReadyQuestionRecord[];
  xpAwards: XpAwardRecord[];
  roster: RosterRecord[];
  attendance: AttendanceRecord[];
  papers: PaperRecord[];
  visits: VisitRecord[];
  notes: NoteRecord[];
  quizAttempts: QuizAttemptRecord[];
  examPlans: ExamPlanRecord[];
  assignments: AssignmentRecord[];
  deptAssignments: DeptAssignmentRecord[];
  assignedCompletions: AssignedCompletionRecord[];
  gpaCourses: GpaCourseRecord[];
  flashcards: FlashcardRecord[];
  marks: MarkRecord[];
  announcements: AnnouncementRecord[];
};

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), "data"));
const DB_FILE = path.join(DATA_DIR, "licet-db.json");
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads"));

const SESSION_SECRET_FILE = path.join(DATA_DIR, ".session-secret");

function resolveSessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;
  try {
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const saved = fs.readFileSync(SESSION_SECRET_FILE, "utf8").trim();
      if (saved.length >= 32) return saved;
    }
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(SESSION_SECRET_FILE, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString("hex");
  }
}

const SESSION_SECRET = resolveSessionSecret();

function emptyData(): StoreData {
  return {
    seq: {
      users: 1,
      focusSessions: 1,
      papers: 1,
      visits: 1,
      notes: 1,
      quizAttempts: 1,
      assignments: 1,
      deptAssignments: 1,
      gpaCourses: 1,
      flashcards: 1,
      marks: 1,
      announcements: 1,
    },
    settings: {
      examDate: null,
      examTitle: null,
      updatedAt: null,
    },
    deptExamSettings: {},
    users: [],
    studyDays: [],
    activeTimers: [],
    focusSessions: [],
    waterLogs: [],
    readyQuestions: [],
    xpAwards: [],
    roster: [],
    attendance: [],
    papers: [],
    visits: [],
    notes: [],
    quizAttempts: [],
    examPlans: [],
    assignments: [],
    deptAssignments: [],
    assignedCompletions: [],
    gpaCourses: [],
    flashcards: [],
    marks: [],
    announcements: [],
  };
}

export function inferDeptFromClassOrReg(cls: string, reg: string, users: UserRecord[]): string | null {
  const matchedUser = users.find((u) => u.reg.toUpperCase() === reg.toUpperCase() && u.dept);
  if (matchedUser?.dept) return matchedUser.dept;
  const upper = cls.trim().toUpperCase();
  if (upper.startsWith("CSE") || upper.includes("COMPUTER")) return "Computer Science and Engineering";
  if (upper.startsWith("IT ") || upper === "IT" || upper.startsWith("IT-") || upper.includes("INFORMATION")) {
    return "Information Technology";
  }
  if (upper.startsWith("AI") || upper.includes("ARTIFICIAL") || upper.includes("DATA SCIENCE")) {
    return "Artificial Intelligence and Data Science";
  }
  if (upper.startsWith("ECE") || upper.includes("COMMUNICATION")) {
    return "Electronics and Communication Engineering";
  }
  if (upper.startsWith("EEE") || upper.includes("ELECTRICAL")) {
    return "Electrical and Electronics Engineering";
  }
  if (upper.startsWith("MECH") || upper.includes("MECHANICAL")) {
    return "Mechanical Engineering";
  }
  for (const d of Object.keys(DEPTS)) {
    if (upper.includes(d.toUpperCase())) return d;
  }
  return null;
}

function seedDefaults(data: StoreData): boolean {
  let changed = false;
  const envAdminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();

  // Backfill adminScope on existing admins
  for (const u of data.users) {
    if (u.role === "admin" && !u.adminScope) {
      u.adminScope = !u.dept || (envAdminEmail && u.email.toLowerCase() === envAdminEmail) ? "main" : "department";
      changed = true;
    }
  }

  // Backfill roster dept
  for (const r of data.roster) {
    if (r.dept === undefined) {
      r.dept = inferDeptFromClassOrReg(r.cls, r.reg, data.users);
      changed = true;
    }
  }

  // Legacy default papers if completely empty
  if (data.papers.length === 0) {
    const now = new Date().toISOString();
    const nextId = () => data.seq.papers++;
    data.papers.push(
      {
        id: nextId(),
        subject: "Data Structures & Algorithms",
        dept: "Computer Science and Engineering",
        sem: 3,
        type: "Semester",
        year: 2025,
        questions: [
          "Explain Dijkstra's shortest path algorithm with a step-by-step trace on a weighted directed graph.",
          "Compare AVL trees and Red-Black trees with respect to rotations, height bounds, and lookup complexity.",
          "Write the algorithm for converting an infix expression to postfix using a stack and evaluate a sample expression.",
          "Explain hashing collision resolution techniques: separate chaining, linear probing, and quadratic probing.",
          "Derive the time complexity of Merge Sort using the Master Theorem and compare with Quick Sort.",
        ],
        pdfFile: null,
        assignedBy: "Portal Admin",
        createdAt: now,
      },
      {
        id: nextId(),
        subject: "Data Structures & Algorithms",
        dept: "Computer Science and Engineering",
        sem: 3,
        type: "Internal",
        year: 2024,
        questions: [
          "Explain Dijkstra's shortest path algorithm with a step-by-step trace on a weighted directed graph.",
          "Write the algorithm for converting an infix expression to postfix using a stack and evaluate a sample expression.",
          "Differentiate between BFS and DFS graph traversals with applications.",
          "Construct a Binary Search Tree and demonstrate deletion of a node with two children.",
        ],
        pdfFile: null,
        assignedBy: "Portal Admin",
        createdAt: now,
      },
      {
        id: nextId(),
        subject: "Database Management Systems",
        dept: "Computer Science and Engineering",
        sem: 4,
        type: "Semester",
        year: 2025,
        questions: [
          "Explain Normalization up to BCNF with concrete functional dependency examples and lossless decomposition proof.",
          "Discuss Two-Phase Locking (2PL) protocol and how strict 2PL prevents cascading aborts.",
          "Explain B+ Tree indexing structure with insertion and deletion examples.",
          "Describe ACID properties and the states of a database transaction.",
          "Differentiate between conflict serializability and view serializability using precedence graphs.",
        ],
        pdfFile: null,
        assignedBy: "Portal Admin",
        createdAt: now,
      },
      {
        id: nextId(),
        subject: "Operating Systems",
        dept: "Computer Science and Engineering",
        sem: 4,
        type: "Semester",
        year: 2024,
        questions: [
          "Explain Banker's Algorithm for deadlock avoidance with a complete safety sequence example.",
          "Compare CPU scheduling algorithms: FCFS, SJF, Priority, and Round Robin with Gantt charts.",
          "Discuss Page Replacement algorithms (FIFO, LRU, Optimal) and Belady's Anomaly.",
          "Describe virtual memory, demand paging, and thrashing prevention strategies.",
        ],
        pdfFile: null,
        assignedBy: "Portal Admin",
        createdAt: now,
      },
      {
        id: nextId(),
        subject: "Matrices and Calculus",
        dept: null,
        sem: 1,
        type: "Semester",
        year: 2025,
        questions: [
          "Find the eigenvalues and eigenvectors of a symmetric 3x3 matrix and diagonalize it using an orthogonal transformation.",
          "Reduce a given quadratic form to canonical form using orthogonal reduction and find its nature.",
          "Evaluate double integrals by changing the order of integration.",
          "Find the maxima and minima of a function of two variables using Lagrange's multiplier method.",
        ],
        pdfFile: null,
        assignedBy: "Portal Admin",
        createdAt: now,
      },
      {
        id: nextId(),
        subject: "Computer Networks",
        dept: "Computer Science and Engineering",
        sem: 5,
        type: "Semester",
        year: 2025,
        questions: [
          "Explain the OSI 7-layer reference model and compare it with the TCP/IP protocol suite.",
          "Describe TCP congestion control phases: slow start, congestion avoidance, and fast recovery.",
          "Explain Distance Vector and Link State routing algorithms with count-to-infinity solution.",
          "Differentiate between IPv4 and IPv6 header formats with subnetting example.",
        ],
        pdfFile: null,
        assignedBy: "Portal Admin",
        createdAt: now,
      }
    );
    changed = true;
  } else {
    // Backfill dept on legacy papers that lacked dept field
    for (const p of data.papers) {
      if (p.dept === undefined) {
        p.dept = p.subject === "Matrices and Calculus" ? null : "Computer Science and Engineering";
        changed = true;
      }
    }
  }

  // Idempotently seed all 6 attached pre-scanned PDF question papers
  for (const spec of SEEDED_PDF_PAPERS) {
    const copiedName = ensureSeedPdfCopied(spec.assetFileName, spec.storedPdfName, UPLOAD_DIR);
    const existing = data.papers.find(
      (p) => p.seedKey === spec.seedKey || (p.pdfFile && p.pdfFile === spec.storedPdfName)
    );
    if (!existing) {
      data.papers.push({
        id: data.seq.papers++,
        seedKey: spec.seedKey,
        subject: spec.subject,
        dept: spec.dept,
        sem: spec.sem,
        type: spec.type,
        year: spec.year,
        questions: spec.questions,
        pdfFile: copiedName,
        assignedBy: spec.assignedBy,
        aiAnalysis: spec.aiAnalysis,
        createdAt: new Date().toISOString(),
      });
      changed = true;
    } else {
      if (!existing.pdfFile && copiedName) {
        existing.pdfFile = copiedName;
        changed = true;
      }
      if (!existing.aiAnalysis) {
        existing.aiAnalysis = spec.aiAnalysis;
        changed = true;
      }
      if (!existing.assignedBy) {
        existing.assignedBy = spec.assignedBy;
        changed = true;
      }
      if (existing.dept === undefined) {
        existing.dept = spec.dept;
        changed = true;
      }
    }
  }

  if (data.announcements.length === 0) {
    data.announcements.push(
      {
        id: data.seq.announcements++,
        title: "Regulation 2024 PYQ Vault Updated",
        body: "Pre-scanned downloadable CSE Semester I PDFs (CS6101, PH6151, MA6151) and repeated-question rankings are live.",
        dept: null,
        authorName: "LICET Study Desk",
        authorScope: "main",
        createdAt: new Date().toISOString(),
      },
      {
        id: data.seq.announcements++,
        title: "Department-Isolated Vault Active",
        body: "Your Question Papers, Assignments, Announcements, and AI Tutor now adapt strictly to your registered department.",
        dept: null,
        authorName: "LICET Study Desk",
        authorScope: "main",
        createdAt: new Date().toISOString(),
      }
    );
    changed = true;
  } else {
    for (const a of data.announcements) {
      if (a.dept === undefined) {
        a.dept = null;
        changed = true;
      }
    }
  }

  return changed;
}

class LocalJsonStore {
  data: StoreData;

  constructor() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    this.data = this.load();
    if (seedDefaults(this.data)) {
      this.save();
    }
  }

  private load(): StoreData {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, "utf8");
        const parsed = JSON.parse(raw) as Partial<StoreData>;
        return {
          ...emptyData(),
          ...parsed,
          deptExamSettings: parsed.deptExamSettings || {},
          deptAssignments: Array.isArray(parsed.deptAssignments) ? parsed.deptAssignments : [],
          assignedCompletions: Array.isArray(parsed.assignedCompletions) ? parsed.assignedCompletions : [],
          seq: { ...emptyData().seq, ...(parsed.seq || {}) },
        };
      }
    } catch (err) {
      console.warn("Could not read local DB file, starting fresh:", err);
    }
    return emptyData();
  }

  save(): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), "utf8");
    fs.renameSync(tmp, DB_FILE);
  }

  nextId(table: keyof StoreData["seq"]): number {
    const val = this.data.seq[table] || 1;
    this.data.seq[table] = val + 1;
    return val;
  }
}

export const store = new LocalJsonStore();

/* ---------- Password hashing & signed session tokens ---------- */
export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return { hash: derived, salt };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(storedHash, "hex");
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

export function createSessionToken(user: UserRecord): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: user.uid,
      iat: Date.now(),
      exp: Date.now() + 1000 * 60 * 60 * 24 * 30, // 30 days
    })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  return `lx.${payload}.${sig}`;
}

export function verifySessionToken(token: string): { uid: string } | null {
  if (!token.startsWith("lx.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  const expected = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      uid?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) return null;
    return { uid: parsed.uid };
  } catch {
    return null;
  }
}

/* ---------- User helpers ---------- */
export function buildTempReg(uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 14) || "STUDENT";
  return `PENDING${clean}`;
}

export function getUserByUid(uid: string): UserRecord | undefined {
  return store.data.users.find((u) => u.uid === uid || u.googleUid === uid);
}

export function getUserByEmail(email: string): UserRecord | undefined {
  const norm = email.trim().toLowerCase();
  return store.data.users.find((u) => u.email.toLowerCase() === norm);
}

export function getUserByReg(reg: string): UserRecord | undefined {
  const norm = reg.trim().toUpperCase();
  return store.data.users.find((u) => u.reg.toUpperCase() === norm);
}

export function getOrCreateGoogleUser(
  uid: string,
  email: string,
  displayName?: string,
  emailVerified: boolean = true
): UserRecord {
  const normalizedEmail = (email || "").trim().toLowerCase();
  const envAdminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const shouldBeAdmin = Boolean(envAdminEmail && normalizedEmail === envAdminEmail);

  // Check by primary uid, linked googleUid, or verified email so returning users keep all saved data.
  const existing =
    getUserByUid(uid) ||
    (emailVerified && normalizedEmail ? getUserByEmail(normalizedEmail) : undefined);

  if (existing) {
    let dirty = false;
    if (existing.googleUid !== uid && existing.uid !== uid) {
      existing.googleUid = uid;
      dirty = true;
    }
    if (existing.email !== normalizedEmail && normalizedEmail) {
      existing.email = normalizedEmail;
      dirty = true;
    }
    if (shouldBeAdmin) {
      if (existing.role !== "admin") {
        existing.role = "admin";
        dirty = true;
      }
      if (existing.adminScope !== "main") {
        existing.adminScope = "main";
        dirty = true;
      }
      if (!existing.onboarded) {
        existing.onboarded = true;
        dirty = true;
      }
    }
    if (dirty) store.save();
    return existing;
  }

  const fallbackName = (displayName || normalizedEmail.split("@")[0] || "Student")
    .trim()
    .slice(0, 80);

  const user: UserRecord = {
    id: store.nextId("users"),
    uid,
    googleUid: uid,
    email: normalizedEmail,
    reg: buildTempReg(uid),
    name: fallbackName,
    gender: null,
    dept: null,
    role: shouldBeAdmin ? "admin" : "student",
    ...(shouldBeAdmin ? { adminScope: "main" as const } : {}),
    onboarded: shouldBeAdmin,
    listed: false,
    hide: false,
    goal: 2,
    sem: null,
    exam: null,
    bed: null,
    quietDay: null,
    address: null,
    phone: null,
    guardianPhone: null,
    stayType: null,
    bloodGroup: null,
    targetCgpa: null,
    bio: null,
    avatarUrl: null,
    authProvider: "google",
    passwordHash: null,
    passwordSalt: null,
    xp: 0,
    createdAt: new Date().toISOString(),
  };

  store.data.users.push(user);
  store.save();
  return user;
}

export function isMainAdmin(u: UserRecord): boolean {
  if (u.role !== "admin") return false;
  if (u.adminScope === "main") return true;
  if (u.adminScope === "department") return false;
  return !u.dept;
}

export function getAdminDept(u: UserRecord): string | null {
  if (u.role !== "admin") return null;
  if (isMainAdmin(u)) return null;
  return u.dept || null;
}

export function hasAnyAdmin(): boolean {
  return store.data.users.some((u) => u.role === "admin");
}

