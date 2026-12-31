import { relations } from "drizzle-orm";
import {
  bigint,
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  uid: text("uid").notNull().unique(),
  email: text("email").notNull().default(""),
  reg: text("reg").notNull().unique(),
  name: text("name").notNull(),
  dept: text("dept"),
  role: text("role").notNull().default("student"), // 'student' | 'admin'
  onboarded: boolean("onboarded").notNull().default(false),
  listed: boolean("listed").notNull().default(false),
  hide: boolean("hide").notNull().default(false),
  goal: integer("goal").notNull().default(2),
  sem: integer("sem"),
  exam: text("exam"),
  bed: text("bed"),
  quietDay: text("quiet_day"),
  address: text("address"),
  phone: text("phone"),
  xp: integer("xp").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const studyDays = pgTable(
  "study_days",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    seconds: doublePrecision("seconds").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })]
);

export const activeTimers = pgTable("active_timers", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  startedAt: bigint("started_at", { mode: "number" }).notNull(),
});

export const focusSessions = pgTable("focus_sessions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  subject: text("subject").notNull(),
  minutes: integer("minutes").notNull(),
  day: text("day").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const waterLogs = pgTable("water_logs", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  day: text("day").notNull(),
  n: integer("n").notNull().default(0),
  at: bigint("at", { mode: "number" }).notNull(),
});

export const readyQuestions = pgTable(
  "ready_questions",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    questionKey: text("question_key").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.questionKey] })]
);

export const xpAwards = pgTable(
  "xp_awards",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    awardKey: text("award_key").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.awardKey] })]
);

export const roster = pgTable("roster", {
  reg: text("reg").primaryKey(),
  name: text("name").notNull(),
  cls: text("cls").notNull(),
});

export const attendance = pgTable(
  "attendance",
  {
    reg: text("reg")
      .notNull()
      .references(() => roster.reg, { onDelete: "cascade" }),
    date: text("date").notNull(),
    present: integer("present").notNull(),
  },
  (t) => [primaryKey({ columns: [t.reg, t.date] })]
);

export const papers = pgTable("papers", {
  id: serial("id").primaryKey(),
  subject: text("subject").notNull(),
  sem: integer("sem").notNull(),
  type: text("type").notNull(),
  year: integer("year").notNull(),
  questions: jsonb("questions").$type<string[]>().notNull(),
  pdfFile: text("pdf_file"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const visits = pgTable("visits", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  dept: text("dept"),
  at: bigint("at", { mode: "number" }).notNull(),
});

export const notes = pgTable("notes", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  subject: text("subject").notNull(),
  content: text("content").notNull(),
  kind: text("kind").notNull().default("note"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const quizAttempts = pgTable("quiz_attempts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  subject: text("subject").notNull(),
  difficulty: text("difficulty").notNull(),
  score: integer("score").notNull(),
  total: integer("total").notNull(),
  weakTopic: text("weak_topic"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const examPlans = pgTable("exam_plans", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  examDate: text("exam_date").notNull(),
  planJson: jsonb("plan_json").notNull(),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
});

export const assignments = pgTable("assignments", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  subject: text("subject").notNull(),
  dueDate: text("due_date").notNull(),
  priority: text("priority").notNull().default("medium"), // 'low' | 'medium' | 'high'
  done: boolean("done").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const gpaCourses = pgTable("gpa_courses", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  sem: integer("sem").notNull(),
  code: text("code").notNull().default(""),
  title: text("title").notNull(),
  credits: integer("credits").notNull().default(3),
  grade: text("grade").notNull().default("A"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const flashcards = pgTable("flashcards", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  subject: text("subject").notNull(),
  front: text("front").notNull(),
  back: text("back").notNull(),
  mastered: boolean("mastered").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const marks = pgTable("marks", {
  id: serial("id").primaryKey(),
  reg: text("reg").notNull(),
  sem: integer("sem").notNull(),
  code: text("code").notNull().default(""),
  subject: text("subject").notNull(),
  internalMarks: integer("internal_marks").notNull().default(0),
  examMarks: integer("exam_marks").notNull().default(0),
  grade: text("grade").notNull().default("A"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const announcements = pgTable("announcements", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  authorName: text("author_name").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  studyDays: many(studyDays),
  focusSessions: many(focusSessions),
  notes: many(notes),
  quizAttempts: many(quizAttempts),
  assignments: many(assignments),
  gpaCourses: many(gpaCourses),
  flashcards: many(flashcards),
}));
