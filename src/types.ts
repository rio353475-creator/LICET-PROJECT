export type ThemeLook = "gamer" | "learner";

export type GenderOption = "Male" | "Female" | "Transgender";

export type AuthUser = {
  name: string;
  reg: string;
  email?: string;
  gender?: GenderOption | null;
  phone?: string | null;
  role: "student" | "admin";
  adminScope?: "main" | "department";
  dept: string | null;
  avatarUrl?: string | null;
  onboarded?: boolean;
  authProvider?: "google" | "password";
};

export type StudyDay = {
  day: string;
  seconds: number;
  studied: boolean;
};

export type HunterStats = {
  str: number;
  int: number;
  vit: number;
  agi: number;
  per: number;
};

export type AnnouncementItem = {
  id: number;
  title: string;
  body: string;
  dept?: string | null;
  authorName: string;
  authorScope?: "main" | "department";
  createdAt: string;
};

export type HomePayload = {
  me: {
    name: string;
    reg: string;
    email?: string;
    gender?: GenderOption | null;
    role?: string;
    adminScope?: "main" | "department";
    onboarded?: boolean;
    authProvider?: "google" | "password";
    address: string | null;
    phone: string | null;
    guardianPhone?: string | null;
    stayType?: string | null;
    bloodGroup?: string | null;
    targetCgpa?: string | null;
    bio?: string | null;
    avatarUrl?: string | null;
    dept: string | null;
    goal: number;
    sem: number | null;
    exam: string | null;
    bed: string | null;
    listed: boolean;
    hide: boolean;
    quietDay: string | null;
  };
  today: string;
  daysToExam: number | null;
  examMeta?: {
    date: string | null;
    title: string | null;
    assignedByAdmin: boolean;
  };
  study: {
    todaySeconds: number;
    allSeconds: number;
    weekSeconds: number;
    last7: StudyDay[];
    streak: number;
    running: boolean;
    startedAt: number | null;
    focusMinutesToday: number;
  };
  water: { n: number; at: number };
  xp: { total: number; level: number; inLevel: number };
  hunterStats: HunterStats;
  ready: { done: number; total: number };
  notesCount: number;
  assignmentsPending: number;
  flashcardsDue: number;
  announcements: AnnouncementItem[];
  att: {
    pct: number | null;
    held: number;
    came: number;
    min: number;
    note: string;
  };
  board: Array<{ name: string; xp: number }>;
  visitors: Array<{ name: string; dept: string | null; at: number }>;
  aiReady: boolean;
};

export type PaperAiAnalysis = {
  summary: string;
  keyTopics: string[];
  repeatedPatterns: string[];
  analyzedAt: string;
};

export type Paper = {
  id: number;
  subject: string;
  dept?: string | null;
  sem: number;
  type: string;
  year: number;
  questions: string[];
  hasPdf: boolean;
  assignedBy?: string | null;
  aiAnalysis?: PaperAiAnalysis | null;
};

export type RepeatedQuestion = {
  key: string;
  q: string;
  subject: string;
  sem: number;
  n: number;
  done?: boolean;
};

export type QuizQuestion = {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
};

export type QuizAttempt = {
  id: number;
  subject: string;
  difficulty: string;
  score: number;
  total: number;
  weak_topic: string | null;
  created_at: number;
};

export type StudyPlanTask = {
  id: string;
  title: string;
  minutes: number;
  kind: "concept" | "practice" | "revision" | "mock";
  done: boolean;
};

export type StudyPlanDay = {
  dayNumber: number;
  label: string;
  focus: string;
  tasks: StudyPlanTask[];
};

export type StudyPlan = {
  title: string;
  examDate: string;
  days: StudyPlanDay[];
  updatedAt: number;
};

export type NoteItem = {
  id: number;
  title: string;
  subject: string;
  content: string;
  kind: string;
  created_at: number;
};

export type AssignmentItem = {
  id: number;
  title: string;
  subject: string;
  dueDate: string;
  priority: "low" | "medium" | "high";
  done: boolean;
  createdAt: string;
};

export type DeptAssignmentItem = {
  id: number;
  title: string;
  subject: string;
  description: string;
  dueDate: string;
  priority: "low" | "medium" | "high";
  dept: string | null;
  sem: number | null;
  assignedBy: string;
  assignedByRole: "main" | "department";
  done?: boolean;
  completedCount?: number;
  createdAt: string;
};

export type AssignmentsResponse = {
  personal: AssignmentItem[];
  assigned: DeptAssignmentItem[];
};

export type FlashcardItem = {
  id: number;
  subject: string;
  front: string;
  back: string;
  mastered: boolean;
  createdAt: string;
};

export type GpaCourseItem = {
  id: number;
  sem: number;
  code: string;
  title: string;
  credits: number;
  grade: "O" | "A+" | "A" | "B+" | "B" | "C" | "U";
  createdAt: string;
};

export type MarkItem = {
  id: number;
  reg: string;
  sem: number;
  code: string;
  subject: string;
  internalMarks: number;
  examMarks: number;
  grade: string;
  updatedAt: string;
};

export type AdminExamMeta = {
  examDate: string | null;
  examTitle: string | null;
  updatedAt: string | null;
};

export type AdminSummary = {
  adminScope: "main" | "department";
  adminDept: string | null;
  students: number;
  rosterCount?: number;
  average: number | null;
  below: number;
  papers: number;
  notes?: number;
  deptAssignmentsCount?: number;
  min: number;
  adminExam?: AdminExamMeta;
  deptExams?: Record<string, AdminExamMeta>;
};

export type RosterResponse = {
  date: string;
  saved: boolean;
  min: number;
  students: Array<{
    reg: string;
    name: string;
    pct: number | null;
    present: boolean;
    marked: boolean;
  }>;
};

export type StudentTab =
  | "home"
  | "dashboard"
  | "marks"
  | "quests"
  | "about"
  | "profile"
  | "papers"
  | "practice"
  | "ai"
  | "planner"
  | "assignments"
  | "flashcards"
  | "notes"
  | "syllabus"
  | "translate"
  | "attendance";

export type AdminStudentRow = {
  id: number;
  name: string;
  reg: string;
  email: string;
  gender?: GenderOption | null;
  phone: string | null;
  guardianPhone: string | null;
  dept: string | null;
  sem: number | null;
  stayType: string | null;
  bloodGroup: string | null;
  targetCgpa: string | null;
  address: string | null;
  bio: string | null;
  goal: number;
  exam: string | null;
  bed: string | null;
  listed: boolean;
  hide: boolean;
  onboarded: boolean;
  role: "student" | "admin";
  adminScope?: "main" | "department";
  authProvider: "google" | "password";
  xp: number;
  level: number;
  attPct: number | null;
  notesCount: number;
  createdAt: string;
};

export type AdminStudentDetail = AdminStudentRow & {
  attHeld: number;
  attCame: number;
  assignmentsCount: number;
  flashcardsCount: number;
  quizAttemptsCount: number;
  marksCount: number;
  totalStudySeconds: number;
};

export type PdfPaperAnalysis = {
  subject: string;
  sem: number;
  type: "Internal" | "Semester" | "Full year";
  year: number;
  summary: string;
  keyTopics: string[];
  repeatedPatterns: string[];
  questions: string[];
};

export type StudyCoachBriefing = {
  headline: string;
  focusMessage: string;
  actions: Array<{
    title: string;
    reason: string;
    tab: "papers" | "flashcards" | "planner" | "practice" | "ai" | "attendance";
  }>;
};
