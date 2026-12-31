import { GoogleGenAI } from "@google/genai";

const MODEL = "gemini-helium";

class AiHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function getApiKey(): string | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") return null;
  return apiKey;
}

let cachedClientKey: string | null = null;
let cachedClient: GoogleGenAI | null = null;

function requireClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new AiHttpError(
      503,
      "Gemini AI is not yet enabled because GEMINI_API_KEY is missing. Please add it in Settings > Secrets and try again."
    );
  }
  if (!cachedClient || cachedClientKey !== apiKey) {
    cachedClientKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedClient;
}

function mapGeminiError(err: unknown): never {
  if (err instanceof AiHttpError) throw err;
  const msg = err instanceof Error ? err.message : String(err || "");
  if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED|\b403\b/i.test(msg)) {
    throw new AiHttpError(
      403,
      "The configured GEMINI_API_KEY was rejected. Please verify it in Settings > Secrets."
    );
  }
  if (/RESOURCE_EXHAUSTED|\b429\b|quota/i.test(msg)) {
    throw new AiHttpError(
      429,
      "Gemini API rate limit or quota reached. Wait a moment or select a billing-enabled key in Settings > Secrets."
    );
  }
  throw err instanceof Error ? err : new Error(msg || "Gemini request failed.");
}

let cachedLiveKey: string | null = null;
let cachedLiveClient: GoogleGenAI | null = null;

/**
 * Returns a module-scope Live API client configured with apiVersion: "v1beta".
 * Reused across WebSocket connections for the lifetime of the configured API key.
 */
export function getLiveClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new AiHttpError(
      503,
      "Gemini AI is not yet enabled because GEMINI_API_KEY is missing. Please add it in Settings > Secrets and try again."
    );
  }
  if (!cachedLiveClient || cachedLiveKey !== apiKey) {
    cachedLiveKey = apiKey;
    cachedLiveClient = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedLiveClient;
}

export function isAiConfigured(): boolean {
  return Boolean(getApiKey());
}

export type SearchSource = {
  url: string;
  title?: string;
};

function parseJsonSafe<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

export type ChatTurn = {
  role: "user" | "assistant";
  content: string;
};

export type TutorContext = {
  name: string;
  dept: string | null;
  sem: number | null;
  exam: string | null;
  mode: string;
  repeatedSummary: string;
  image?: { mimeType: string; base64: string } | null;
  useSearch?: boolean;
};

const MODE_INSTRUCTIONS: Record<string, string> = {
  tutor: "Explain clearly in plain student-friendly language with short steps, intuition, and a small example where helpful.",
  exam16:
    "Write a well-structured university exam answer suitable for 8 to 16 marks: Definition/Introduction, Core Concept with numbered headings, Key Formulas or Pseudocode, Neat Text Diagram sketch, Advantages/Applications, and a concise Conclusion.",
  viva: "Prepare the student for an oral viva or technical interview: give crisp talking points followed by 3 likely follow-up viva questions with short sample answers.",
  solver:
    "Solve the problem step by step. Show formulas first, substitute values clearly, verify units or edge cases, and highlight the final answer clearly.",
};

function buildTutorRequest(messages: ChatTurn[], ctx: TutorContext) {
  const modeHint = MODE_INSTRUCTIONS[ctx.mode] || MODE_INSTRUCTIONS.tutor;
  const systemInstruction = `You are a fast, friendly, knowledgeable AI assistant and study tutor inside LICET X LEARN.
Student context (use when relevant to college/syllabus questions): Name=${ctx.name}, Department=${ctx.dept || "Engineering"}, Semester=${ctx.sem || "Not set"}, Exam date=${ctx.exam || "Not set"}.
Core capabilities:
- Answer ANY question the user asks clearly and accurately — including general knowledge, science, history, geography, technology, everyday life, career guidance, coding, mathematics, language, and creativity — NOT just college syllabus questions.
- When the user asks specifically about their college syllabus, exams, or LICET courses, tailor examples and guidance to their ${ctx.dept || "Engineering"} department and reference the repeated vault questions below if relevant.
- Do not restrict general knowledge questions to engineering topics.
Mode guidance: ${modeHint}
Formatting rules:
- Use clean plain markdown headings (##), bullet points, numbered steps, and code blocks when relevant.
- Keep answers accurate, well-structured, concise, and easy to read or listen to aloud.
- Never claim to see live private attendance records or official college marks; if asked about those, tell the student to check the Attendance/Marksheet tab.

Most repeated questions in the ${ctx.dept || "Engineering"} vault (for exam-related questions only):
${ctx.repeatedSummary}`;

  const transcript = messages
    .slice(-8)
    .map((m) => `${m.role === "user" ? "Student" : "Tutor"}: ${m.content}`)
    .join("\n\n");

  const inputBlocks: Array<
    | { type: "text"; text: string }
    | { type: "image"; mime_type: string; data: string }
  > = [];

  if (ctx.image) {
    inputBlocks.push({
      type: "image",
      mime_type: ctx.image.mimeType,
      data: ctx.image.base64,
    });
  }

  inputBlocks.push({
    type: "text",
    text: ctx.image
      ? `The student attached a study photo/diagram along with this conversation:\n\n${transcript}`
      : transcript,
  });

  return { systemInstruction, inputBlocks };
}

function extractUrlSources(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }>;
}): SearchSource[] {
  const seenUrls = new Set<string>();
  const sources: SearchSource[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === "model_output") {
      for (const block of step.content ?? []) {
        if (block.type === "text") {
          for (const ann of block.annotations ?? []) {
            if (
              ann.type === "url_citation" &&
              ann.url &&
              /^https?:\/\//i.test(ann.url) &&
              !seenUrls.has(ann.url)
            ) {
              seenUrls.add(ann.url);
              sources.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 6);
}

export async function chatWithTutor(
  messages: ChatTurn[],
  ctx: TutorContext
): Promise<{ answer: string; sources: SearchSource[] }> {
  const ai = requireClient();
  const { systemInstruction, inputBlocks } = buildTutorRequest(messages, ctx);

  let interaction;
  try {
    interaction = await ai.interactions.create({
      model: MODEL,
      input: inputBlocks,
      system_instruction: systemInstruction,
      ...(ctx.useSearch ? { tools: [{ type: "google_search" as const }] } : {}),
      generation_config: { thinking_level: "minimal" },
      store: false,
    });
  } catch (err) {
    mapGeminiError(err);
  }

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error("Could not generate an answer. Please try rephrasing your question.");
  }

  return { answer: text, sources: extractUrlSources(interaction) };
}

export async function streamChatWithTutor(
  messages: ChatTurn[],
  ctx: TutorContext,
  onDelta: (chunk: string) => void
): Promise<{ answer: string; sources: SearchSource[] }> {
  const ai = requireClient();
  const { systemInstruction, inputBlocks } = buildTutorRequest(messages, ctx);

  let stream;
  try {
    stream = await ai.interactions.create({
      model: MODEL,
      input: inputBlocks,
      system_instruction: systemInstruction,
      ...(ctx.useSearch ? { tools: [{ type: "google_search" as const }] } : {}),
      generation_config: { thinking_level: "minimal" },
      stream: true,
      store: false,
    });
  } catch (err) {
    mapGeminiError(err);
  }

  let answer = "";
  const seenUrls = new Set<string>();
  const sources: SearchSource[] = [];

  try {
    for await (const event of stream) {
      if (event.event_type === "step.delta" && event.delta?.type === "text" && event.delta.text) {
        answer += event.delta.text;
        onDelta(event.delta.text);
      } else if (event.event_type === "interaction.completed" && event.interaction) {
        for (const s of extractUrlSources(event.interaction)) {
          if (!seenUrls.has(s.url)) {
            seenUrls.add(s.url);
            sources.push(s);
          }
        }
      }
    }
  } catch (err) {
    mapGeminiError(err);
  }

  if (!answer.trim()) {
    throw new Error("Could not generate an answer. Please try rephrasing your question.");
  }

  return { answer: answer.trim(), sources: sources.slice(0, 6) };
}

export async function generateExamAnswer(
  question: string,
  subject: string,
  marks: "2" | "8" | "16",
  dept: string | null
): Promise<string> {
  const ai = requireClient();

  const lengthGuide =
    marks === "2"
      ? "Write a crisp, high-scoring 2-mark university exam answer (3-5 focused sentences with exact definition and one example)."
      : marks === "8"
        ? "Write a structured 8-mark university exam answer with clear headings, key points, formula/code snippet if applicable, and a quick summary."
        : "Write a thorough 16-mark university exam answer with Introduction, detailed sub-headings, step-by-step explanation, pseudocode/derivation/text diagram, comparisons or applications, and Conclusion.";

  let interaction;
  try {
    interaction = await ai.interactions.create({
      model: MODEL,
      input: `Subject: ${subject}\nDepartment: ${dept || "Engineering"}\nMarks: ${marks}\nQuestion: ${question}`,
      system_instruction: `You are an experienced engineering university examiner preparing a model answer key for LICET ${dept || "Engineering"} students. ${lengthGuide} Keep terminology and examples aligned with the ${dept || "Engineering"} curriculum. Use clear headings and bullet points.`,
      generation_config: { thinking_level: "low" },
      store: false,
    });
  } catch (err) {
    mapGeminiError(err);
  }

  return (
    interaction.output_text?.trim() ||
    "Unable to generate the model answer right now."
  );
}

export type GeneratedQuizQuestion = {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
};

export async function generateQuiz(
  subject: string,
  topic: string,
  difficulty: string,
  dept: string | null,
  sem: number | null
): Promise<GeneratedQuizQuestion[]> {
  const ai = requireClient();

  let interaction;
  try {
    interaction = await ai.interactions.create({
      model: MODEL,
      input: `Generate 5 multiple-choice exam practice questions for:
Subject: ${subject}
Focus topic: ${topic || "Core exam concepts"}
Difficulty: ${difficulty}
Department: ${dept || "Engineering"}, Semester: ${sem || "General"}
Return exactly 5 questions with 4 distinct options each (no letter prefixes in options), zero-based correctIndex (0-3), a concise explanation, and a short 2-4 word topic tag.`,
      system_instruction:
        `You are an engineering professor creating accurate, university-level multiple-choice quizzes strictly aligned with the ${dept || "Engineering"} department syllabus. Ensure exactly one option is unequivocally correct.`,
      generation_config: { thinking_level: "low" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "array",
          items: {
            type: "object",
            properties: {
              question: { type: "string" },
              options: {
                type: "array",
                items: { type: "string" },
              },
              correctIndex: { type: "integer" },
              explanation: { type: "string" },
              topic: { type: "string" },
            },
            required: ["question", "options", "correctIndex", "explanation", "topic"],
          },
        },
      },
    });
  } catch (err) {
    mapGeminiError(err);
  }

  const parsed = parseJsonSafe<GeneratedQuizQuestion[]>(
    interaction.output_text,
    []
  );
  return parsed
    .filter(
      (q) =>
        q &&
        typeof q.question === "string" &&
        Array.isArray(q.options) &&
        q.options.length === 4 &&
        Number.isInteger(q.correctIndex) &&
        q.correctIndex >= 0 &&
        q.correctIndex < 4
    )
    .slice(0, 5);
}

export type StudyPlanDay = {
  dayNumber: number;
  label: string;
  focus: string;
  tasks: Array<{
    id: string;
    title: string;
    minutes: number;
    kind: "concept" | "practice" | "revision" | "mock";
    done: boolean;
  }>;
};

export async function generateStudyPlan(params: {
  dept: string | null;
  sem: number;
  examDate: string;
  daysLeft: number;
  dailyHours: number;
  subjects: string[];
  weakTopics: string[];
}): Promise<{ title: string; days: StudyPlanDay[] }> {
  const ai = requireClient();

  const planDays = Math.max(3, Math.min(10, params.daysLeft > 0 ? params.daysLeft : 7));

  let interaction;
  try {
    interaction = await ai.interactions.create({
      model: MODEL,
      input: `Create a practical ${planDays}-day study plan:
Department: ${params.dept || "Engineering"}
Semester: ${params.sem}
Exam date: ${params.examDate} (${params.daysLeft} days left)
Daily study time: ${params.dailyHours} hours (${params.dailyHours * 60} minutes per day)
Subjects to cover: ${params.subjects.slice(0, 6).join(", ") || "Core semester subjects"}
Priority / repeated questions not yet mastered: ${params.weakTopics.slice(0, 6).join(" | ") || "General repeated questions"}

For each day, include 3-4 actionable tasks whose minutes roughly add up to ${params.dailyHours * 60} minutes. Make the final day focused on mock revision and active recall.`,
      system_instruction:
        `You are an academic study coach creating realistic, burnout-free exam preparation roadmaps tailored strictly to LICET ${params.dept || "Engineering"} students.`,
      generation_config: { thinking_level: "low" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            days: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  dayNumber: { type: "integer" },
                  label: { type: "string" },
                  focus: { type: "string" },
                  tasks: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        title: { type: "string" },
                        minutes: { type: "integer" },
                        kind: {
                          type: "string",
                          enum: ["concept", "practice", "revision", "mock"],
                        },
                      },
                      required: ["title", "minutes", "kind"],
                    },
                  },
                },
                required: ["dayNumber", "label", "focus", "tasks"],
              },
            },
          },
          required: ["title", "days"],
        },
      },
    });
  } catch (err) {
    mapGeminiError(err);
  }

  const raw = parseJsonSafe<{
    title: string;
    days: Array<{
      dayNumber: number;
      label: string;
      focus: string;
      tasks: Array<{
        title: string;
        minutes: number;
        kind: "concept" | "practice" | "revision" | "mock";
      }>;
    }>;
  }>(interaction.output_text, { title: "Exam Study Plan", days: [] });

  const days: StudyPlanDay[] = (raw.days || []).map((d, dIdx) => ({
    dayNumber: d.dayNumber || dIdx + 1,
    label: d.label || `Day ${dIdx + 1}`,
    focus: d.focus || "Core Revision",
    tasks: (d.tasks || []).map((t, tIdx) => ({
      id: `d${dIdx + 1}-t${tIdx + 1}`,
      title: String(t.title || "Review key topics"),
      minutes: Math.max(10, Math.min(240, Number(t.minutes) || 30)),
      kind: ["concept", "practice", "revision", "mock"].includes(t.kind)
        ? t.kind
        : "concept",
      done: false,
    })),
  }));

  return {
    title: raw.title || `Semester ${params.sem} Exam Roadmap`,
    days,
  };
}

export async function generateUnitBreakdown(
  code: string,
  title: string,
  dept: string
): Promise<Array<{ unit: string; topics: string; examTip: string }>> {
  const ai = requireClient();

  let interaction;
  try {
    interaction = await ai.interactions.create({
      model: MODEL,
      input: `Provide a likely 5-unit syllabus breakdown and one high-yield exam tip per unit for the undergraduate engineering course:
Code: ${code || "Core Subject"}
Title: ${title}
Department: ${dept} (Anna University / LICET Regulation 2024 style).`,
      system_instruction:
        "You are an engineering curriculum guide. Produce accurate, clearly organized 5-unit topic summaries.",
      generation_config: { thinking_level: "low" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "array",
          items: {
            type: "object",
            properties: {
              unit: { type: "string" },
              topics: { type: "string" },
              examTip: { type: "string" },
            },
            required: ["unit", "topics", "examTip"],
          },
        },
      },
    });
  } catch (err) {
    mapGeminiError(err);
  }

  return parseJsonSafe<Array<{ unit: string; topics: string; examTip: string }>>(
    interaction.output_text,
    []
  ).slice(0, 5);
}

export async function transformNotes(
  rawText: string,
  subject: string,
  action: "cheat_sheet" | "formulas" | "flashcards",
  dept: string | null = null
): Promise<string> {
  const ai = requireClient();

  const instructionMap: Record<string, string> = {
    cheat_sheet:
      "Distill these notes into a compact, last-minute exam cheat sheet with clear headings, crisp bullets, bold key terms, and common pitfalls to avoid.",
    formulas:
      "Extract all key definitions, theorems, formulas, laws, algorithms, or syntax patterns from these notes into a clean quick-reference list. If none are explicit, include the essential foundational definitions for this subject.",
    flashcards:
      "Turn these notes into 6 to 8 high-yield Q&A flashcards formatted clearly as:\n**Q1:** ...\n**A1:** ...\nFocus on concepts most likely to appear in exams.",
  };

  let interaction;
  try {
    interaction = await ai.interactions.create({
      model: MODEL,
      input: `Department: ${dept || "Engineering"}\nSubject: ${subject}\n\nNotes:\n${rawText.slice(0, 8000)}`,
      system_instruction: `${instructionMap[action] || instructionMap.cheat_sheet} Tailor examples to the ${dept || "Engineering"} department.`,
      generation_config: { thinking_level: "low" },
      store: false,
    });
  } catch (err) {
    mapGeminiError(err);
  }

  return interaction.output_text?.trim() || "Could not process notes.";
}

export async function extractQuestionsFromText(rawText: string): Promise<string[]> {
  const ai = requireClient();

  let interaction;
  try {
    interaction = await ai.interactions.create({
      model: MODEL,
      input: `Extract each individual exam question from this messy pasted question paper text. Clean up numbering, page headers, footers, marks markers like (16), and broken line wraps. Return an array of clean question strings.\n\n${rawText.slice(0, 10000)}`,
      system_instruction:
        "You extract clean, individual question sentences from pasted university exam papers. Ignore headers, instructions, and course codes.",
      generation_config: { thinking_level: "low" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "array",
          items: { type: "string" },
        },
      },
    });
  } catch (err) {
    mapGeminiError(err);
  }

  return parseJsonSafe<string[]>(interaction.output_text, [])
    .map((q) => String(q).trim())
    .filter((q) => q.length > 5)
    .slice(0, 100);
}

export async function generateFlashcardsFromTopic(
  subject: string,
  topic: string,
  count: number = 5,
  dept: string | null = null
): Promise<Array<{ front: string; back: string }>> {
  const ai = requireClient();

  const safeCount = Math.max(3, Math.min(8, Math.round(count) || 5));
  let interaction;
  try {
    interaction = await ai.interactions.create({
      model: MODEL,
      input: `Create ${safeCount} crisp, high-yield exam revision flashcards for:
Department: ${dept || "Engineering"}
Subject: ${subject}
Topic: ${topic || "Core exam concepts"}
Each card should have a concise question/term on the front and a clear 1-3 sentence exam-ready answer on the back.`,
      system_instruction:
        `You create accurate, concise university engineering flashcards for ${dept || "Engineering"} students for active recall and spaced repetition.`,
      generation_config: { thinking_level: "low" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "array",
          items: {
            type: "object",
            properties: {
              front: { type: "string" },
              back: { type: "string" },
            },
            required: ["front", "back"],
          },
        },
      },
    });
  } catch (err) {
    mapGeminiError(err);
  }

  return parseJsonSafe<Array<{ front: string; back: string }>>(interaction.output_text, [])
    .filter((c) => c && typeof c.front === "string" && typeof c.back === "string")
    .map((c) => ({ front: c.front.trim().slice(0, 400), back: c.back.trim().slice(0, 1000) }))
    .filter((c) => c.front.length > 2 && c.back.length > 2)
    .slice(0, safeCount);
}

export type StudyCoachBriefing = {
  headline: string;
  focusMessage: string;
  actions: Array<{ title: string; reason: string; tab: "papers" | "flashcards" | "planner" | "practice" | "ai" | "attendance" }>;
};

export async function generateStudyCoachBriefing(params: {
  name: string;
  dept: string | null;
  sem: number | null;
  daysToExam: number | null;
  streak: number;
  todayHours: number;
  goalHours: number;
  attPct: number | null;
  pendingTasks: number;
  flashcardsDue: number;
  topQuestions: string[];
}): Promise<StudyCoachBriefing> {
  const ai = requireClient();

  let interaction;
  try {
    interaction = await ai.interactions.create({
      model: MODEL,
      input: `Generate a crisp, encouraging daily exam-readiness briefing for this engineering student:
Name: ${params.name}
Department: ${params.dept || "Engineering"} · Semester: ${params.sem || "Not set"}
Days to exam: ${params.daysToExam ?? "Not set"}
Streak: ${params.streak} days · Today: ${params.todayHours.toFixed(1)}h / ${params.goalHours}h goal
Attendance: ${params.attPct === null ? "Not marked yet" : `${params.attPct}%`}
Pending tasks: ${params.pendingTasks} · Flashcards due: ${params.flashcardsDue}
Top repeated exam questions: ${params.topQuestions.slice(0, 4).join(" | ") || "None yet"}

Return a short motivating headline (max 9 words), a 1-2 sentence focusMessage, and 3 concrete actions targeting valid tabs from: papers, flashcards, planner, practice, ai, attendance.`,
      system_instruction:
        `You are a supportive academic coach for ${params.dept || "Engineering"} students at LICET. Keep advice specific to their department syllabus, actionable, and concise.`,
      generation_config: { thinking_level: "low" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            headline: { type: "string" },
            focusMessage: { type: "string" },
            actions: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  reason: { type: "string" },
                  tab: {
                    type: "string",
                    enum: ["papers", "flashcards", "planner", "practice", "ai", "attendance"],
                  },
                },
                required: ["title", "reason", "tab"],
              },
            },
          },
          required: ["headline", "focusMessage", "actions"],
        },
      },
    });
  } catch (err) {
    mapGeminiError(err);
  }

  const parsed = parseJsonSafe<StudyCoachBriefing>(interaction.output_text, {
    headline: "Stay sharp and target high-yield topics",
    focusMessage: "Focus on repeated past-paper questions first, then reinforce with active recall.",
    actions: [
      { title: "Review top repeated questions", reason: "Highest exam return per minute", tab: "papers" },
      { title: "Clear due flashcards", reason: "Lock in formulas and definitions", tab: "flashcards" },
      { title: "Ask AI for a 16-mark outline", reason: "Structure your long answers cleanly", tab: "ai" },
    ],
  });

  const allowedTabs = new Set(["papers", "flashcards", "planner", "practice", "ai", "attendance"]);
  return {
    headline: String(parsed.headline || "Daily Exam Focus").slice(0, 120),
    focusMessage: String(parsed.focusMessage || "").slice(0, 320),
    actions: (Array.isArray(parsed.actions) ? parsed.actions : [])
      .slice(0, 3)
      .map((a) => ({
        title: String(a.title || "Continue studying").slice(0, 80),
        reason: String(a.reason || "").slice(0, 120),
        tab: (allowedTabs.has(a.tab) ? a.tab : "papers") as StudyCoachBriefing["actions"][number]["tab"],
      })),
  };
}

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

export async function analyzeQuestionPaperPdf(
  base64Pdf: string,
  hintSubject?: string
): Promise<PdfPaperAnalysis> {
  const ai = requireClient();

  const currentYear = new Date().getFullYear();
  const prompt = `Analyze this uploaded university engineering question paper PDF thoroughly.
${hintSubject ? `Admin hint for subject: ${hintSubject}` : ""}
Extract:
- subject: Official subject name (clean, concise)
- sem: Estimated semester number from 1 to 8 (default 1 if unclear)
- type: One of "Internal", "Semester", or "Full year"
- year: 4-digit exam year (default ${currentYear} if unclear)
- summary: 2-3 sentence overview of exam difficulty, structure (Part A/B/C), and high-yield focus areas
- keyTopics: 4 to 8 core syllabus topics tested in this paper
- repeatedPatterns: 3 to 5 observations on question weightage, common styles, or frequently tested concepts
- questions: Clean, individual extracted exam questions with page headers/footers/boilerplate stripped (up to 60 questions).`;

  let interaction;
  try {
    interaction = await ai.interactions.create({
      model: MODEL,
      input: [
        {
          type: "document",
          mime_type: "application/pdf",
          data: base64Pdf,
        },
        {
          type: "text",
          text: prompt,
        },
      ],
      system_instruction:
        "You are an expert university engineering exam analyst. Parse uploaded PDF question papers accurately into structured JSON, extracting clean questions without administrative headers, roll number boxes, or instructions.",
      generation_config: { thinking_level: "low" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            subject: { type: "string" },
            sem: { type: "integer" },
            type: { type: "string", enum: ["Internal", "Semester", "Full year"] },
            year: { type: "integer" },
            summary: { type: "string" },
            keyTopics: { type: "array", items: { type: "string" } },
            repeatedPatterns: { type: "array", items: { type: "string" } },
            questions: { type: "array", items: { type: "string" } },
          },
          required: [
            "subject",
            "sem",
            "type",
            "year",
            "summary",
            "keyTopics",
            "repeatedPatterns",
            "questions",
          ],
        },
      },
    });
  } catch (err) {
    mapGeminiError(err);
  }

  const parsed = parseJsonSafe<Partial<PdfPaperAnalysis>>(interaction.output_text, {});
  const validTypes = new Set(["Internal", "Semester", "Full year"]);
  const rawSem = Number(parsed.sem);
  const rawYear = Number(parsed.year);

  return {
    subject: String(parsed.subject || hintSubject || "").trim().slice(0, 120),
    sem: Number.isFinite(rawSem) && rawSem >= 1 && rawSem <= 8 ? Math.round(rawSem) : 1,
    type: validTypes.has(String(parsed.type)) ? (parsed.type as PdfPaperAnalysis["type"]) : "Semester",
    year: Number.isFinite(rawYear) && rawYear >= 2000 && rawYear <= 2100 ? Math.round(rawYear) : currentYear,
    summary: String(parsed.summary || "PDF analyzed successfully.").trim().slice(0, 800),
    keyTopics: (Array.isArray(parsed.keyTopics) ? parsed.keyTopics : [])
      .map((t) => String(t).trim())
      .filter(Boolean)
      .slice(0, 10),
    repeatedPatterns: (Array.isArray(parsed.repeatedPatterns) ? parsed.repeatedPatterns : [])
      .map((p) => String(p).trim())
      .filter(Boolean)
      .slice(0, 6),
    questions: (Array.isArray(parsed.questions) ? parsed.questions : [])
      .map((q) => String(q).trim())
      .filter((q) => q.length > 4)
      .slice(0, 80),
  };
}
