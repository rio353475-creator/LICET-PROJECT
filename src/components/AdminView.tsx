import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Download,
  Edit3,
  FileSearch,
  Loader2,
  LogOut,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { api, downloadAuthorizedPdf, formatDuration, getActiveAuthToken, todayLocalDate } from "../lib/api";
import { DEPTS } from "../shared/syllabus";
import type {
  AdminStudentDetail,
  AdminStudentRow,
  AdminSummary,
  AnnouncementItem,
  AuthUser,
  DeptAssignmentItem,
  MarkItem,
  Paper,
  PdfPaperAnalysis,
  RosterResponse,
} from "../types";

type AdminViewProps = {
  user: AuthUser;
  onLogout: () => void;
};

const GRADES = ["O", "A+", "A", "B+", "B", "C", "U"] as const;

export function AdminView({ user, onLogout }: AdminViewProps) {
  const [desk, setDesk] = useState<
    "students" | "assignments" | "attendance" | "papers" | "marks" | "announcements"
  >("students");
  const [summary, setSummary] = useState<AdminSummary | null>(null);

  const isMain = summary ? summary.adminScope === "main" : user.adminScope !== "department";
  const adminDept = summary?.adminDept ?? user.dept ?? null;

  // Student Database state
  const [dbStudents, setDbStudents] = useState<AdminStudentRow[]>([]);
  const [dbSearch, setDbSearch] = useState("");
  const [dbDept, setDbDept] = useState("");
  const [dbLoading, setDbLoading] = useState(false);
  const [dbError, setDbError] = useState("");
  const [exportingCsv, setExportingCsv] = useState(false);
  const [roleUpdatingId, setRoleUpdatingId] = useState<number | null>(null);

  // Appoint Department Admin form (Main Admin only)
  const [showCreateDeptAdmin, setShowCreateDeptAdmin] = useState(false);
  const [daName, setDaName] = useState("");
  const [daEmail, setDaEmail] = useState("");
  const [daPassword, setDaPassword] = useState("");
  const [daDept, setDaDept] = useState(Object.keys(DEPTS)[0] || "Computer Science and Engineering");
  const [daReg, setDaReg] = useState("");
  const [daSaving, setDaSaving] = useState(false);
  const [daStatus, setDaStatus] = useState("");
  const [daError, setDaError] = useState("");

  // Full Student Control Modal state
  const [selectedStudent, setSelectedStudent] = useState<AdminStudentDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editDeleting, setEditDeleting] = useState(false);
  const [confirmDeleteStudent, setConfirmDeleteStudent] = useState(false);
  const [editStatus, setEditStatus] = useState("");
  const [editError, setEditError] = useState("");
  const [editForm, setEditForm] = useState({
    name: "",
    email: "",
    gender: "",
    reg: "",
    phone: "",
    dept: "",
    sem: "",
    stayType: "",
    bloodGroup: "",
    targetCgpa: "",
    guardianPhone: "",
    address: "",
    bio: "",
    goal: "2",
    exam: "",
    bed: "",
    xp: "0",
    role: "student" as "student" | "admin",
    adminScope: "department" as "main" | "department",
    listed: true,
    hide: false,
    onboarded: true,
    newPassword: "",
  });

  // Department / College Assignments state
  const [deptTasks, setDeptTasks] = useState<DeptAssignmentItem[]>([]);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskSubject, setTaskSubject] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskDue, setTaskDue] = useState(todayLocalDate());
  const [taskPriority, setTaskPriority] = useState<"low" | "medium" | "high">("medium");
  const [taskSem, setTaskSem] = useState("");
  const [taskDept, setTaskDept] = useState("ALL");
  const [savingTask, setSavingTask] = useState(false);
  const [taskStatus, setTaskStatus] = useState("");
  const [taskError, setTaskError] = useState("");
  const [confirmDeleteTask, setConfirmDeleteTask] = useState<number | null>(null);

  // Attendance state
  const [classes, setClasses] = useState<string[]>([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [date, setDate] = useState(todayLocalDate());
  const [roster, setRoster] = useState<RosterResponse | null>(null);
  const [draftMarks, setDraftMarks] = useState<Record<string, boolean>>({});
  const [attStatus, setAttStatus] = useState("");
  const [attError, setAttError] = useState("");
  const [confirmRemoveReg, setConfirmRemoveReg] = useState<string | null>(null);

  // Add students form
  const [newClass, setNewClass] = useState("");
  const [newRosterDept, setNewRosterDept] = useState("");
  const [newStudentsList, setNewStudentsList] = useState("");
  const [addStatus, setAddStatus] = useState("");
  const [addError, setAddError] = useState("");

  // Papers state
  const [papers, setPapers] = useState<Paper[]>([]);
  const [subject, setSubject] = useState("");
  const [paperDept, setPaperDept] = useState("ALL");
  const [sem, setSem] = useState("1");
  const [type, setType] = useState("Semester");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [questions, setQuestions] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [paperStatus, setPaperStatus] = useState("");
  const [paperError, setPaperError] = useState("");
  const [savingPaper, setSavingPaper] = useState(false);
  const [confirmDeletePaper, setConfirmDeletePaper] = useState<number | null>(null);
  const [downloadingPaperId, setDownloadingPaperId] = useState<number | null>(null);

  // AI Question Extractor & PDF Analyzer
  const [rawPaste, setRawPaste] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [analyzingPdf, setAnalyzingPdf] = useState(false);
  const [analyzingPaperId, setAnalyzingPaperId] = useState<number | null>(null);
  const [pdfAnalysis, setPdfAnalysis] = useState<PdfPaperAnalysis | null>(null);

  // Marks state
  const [marksList, setMarksList] = useState<MarkItem[]>([]);
  const [markReg, setMarkReg] = useState("");
  const [markSem, setMarkSem] = useState("1");
  const [markCode, setMarkCode] = useState("");
  const [markSubject, setMarkSubject] = useState("");
  const [markInternal, setMarkInternal] = useState("40");
  const [markExam, setMarkExam] = useState("80");
  const [markGrade, setMarkGrade] = useState<(typeof GRADES)[number]>("A");
  const [markStatus, setMarkStatus] = useState("");
  const [markError, setMarkError] = useState("");
  const [savingMark, setSavingMark] = useState(false);
  const [confirmDeleteMark, setConfirmDeleteMark] = useState<number | null>(null);

  // Announcements state
  const [annList, setAnnList] = useState<AnnouncementItem[]>([]);
  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annDept, setAnnDept] = useState("ALL");
  const [annStatus, setAnnStatus] = useState("");
  const [annError, setAnnError] = useState("");
  const [savingAnn, setSavingAnn] = useState(false);
  const [confirmDeleteAnn, setConfirmDeleteAnn] = useState<number | null>(null);

  // Exam Countdown control (Main Admin assigns college-wide or per-dept; Dept Admin assigns own dept)
  const [examTargetDept, setExamTargetDept] = useState("ALL");
  const [globalExamDate, setGlobalExamDate] = useState("");
  const [globalExamTitle, setGlobalExamTitle] = useState("");
  const [examSaving, setExamSaving] = useState(false);
  const [examMsg, setExamMsg] = useState("");
  const [examErr, setExamErr] = useState("");

  const loadSummary = useCallback(async () => {
    const s = await api<AdminSummary>("/admin/summary").catch(() => null);
    if (s) {
      setSummary(s);
      if (s.adminScope === "department" && s.adminDept) {
        setExamTargetDept(s.adminDept);
        setTaskDept(s.adminDept);
        setPaperDept(s.adminDept);
        setAnnDept(s.adminDept);
        setNewRosterDept(s.adminDept);
        const deptMeta = s.deptExams?.[s.adminDept] || s.adminExam;
        setGlobalExamDate(deptMeta?.examDate || "");
        setGlobalExamTitle(deptMeta?.examTitle || "");
      } else {
        setGlobalExamDate(s.adminExam?.examDate || "");
        setGlobalExamTitle(s.adminExam?.examTitle || "");
      }
    }
  }, []);

  useEffect(() => {
    if (!summary) return;
    if (summary.adminScope === "department" && summary.adminDept) {
      const meta = summary.deptExams?.[summary.adminDept] || summary.adminExam;
      setGlobalExamDate(meta?.examDate || "");
      setGlobalExamTitle(meta?.examTitle || "");
      return;
    }
    if (examTargetDept === "ALL") {
      setGlobalExamDate(summary.adminExam?.examDate || "");
      setGlobalExamTitle(summary.adminExam?.examTitle || "");
    } else {
      const meta = summary.deptExams?.[examTargetDept];
      setGlobalExamDate(meta?.examDate || "");
      setGlobalExamTitle(meta?.examTitle || "");
    }
  }, [examTargetDept, summary]);

  async function saveGlobalExam(clear = false) {
    setExamSaving(true);
    setExamMsg("");
    setExamErr("");
    try {
      const targetDate = clear ? null : globalExamDate.trim() || null;
      if (!clear && !targetDate) {
        setExamErr("Pick an exam date first to start the student countdown.");
        return;
      }
      const targetDeptPayload = isMain ? examTargetDept : adminDept;
      const res = await api<{
        adminExam: { examDate: string | null; examTitle: string | null; updatedAt: string | null };
        dept: string | null;
        deptExams?: AdminSummary["deptExams"];
      }>("/admin/exam-date", {
        method: "PUT",
        body: {
          dept: targetDeptPayload,
          examDate: targetDate,
          examTitle: clear
            ? null
            : globalExamTitle.trim() ||
              (targetDeptPayload && targetDeptPayload !== "ALL"
                ? `${targetDeptPayload} Exam`
                : "Official Semester Exam"),
        },
      });
      setGlobalExamDate(res.adminExam.examDate || "");
      setGlobalExamTitle(res.adminExam.examTitle || "");
      setSummary((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          adminExam: !res.dept ? res.adminExam : prev.adminExam,
          deptExams: res.deptExams ?? prev.deptExams,
        };
      });
      const scopeLabel = res.dept || "Entire College";
      setExamMsg(
        res.adminExam.examDate
          ? `Countdown started for ${scopeLabel} (${res.adminExam.examDate}).`
          : `Countdown cleared for ${scopeLabel}.`
      );
    } catch (err) {
      setExamErr(err instanceof Error ? err.message : "Could not update exam date.");
    } finally {
      setExamSaving(false);
    }
  }

  const loadClasses = useCallback(async (preferred?: string) => {
    const list = await api<string[]>("/admin/classes").catch((): string[] => []);
    setClasses(list);
    setSelectedClass((prev) => {
      if (preferred && list.includes(preferred)) return preferred;
      if (prev && list.includes(prev)) return prev;
      return list[0] || "";
    });
  }, []);

  const loadRoster = useCallback(async (cls: string, dt: string) => {
    if (!cls) {
      setRoster(null);
      return;
    }
    const res = await api<RosterResponse>(
      `/admin/roster?cls=${encodeURIComponent(cls)}&date=${encodeURIComponent(dt)}`
    );
    setRoster(res);
    setDraftMarks(Object.fromEntries(res.students.map((s) => [s.reg, s.present])));
  }, []);

  const loadPapers = useCallback(async () => {
    const list = await api<Paper[]>("/papers").catch((): Paper[] => []);
    setPapers(list);
  }, []);

  const loadMarks = useCallback(async () => {
    const list = await api<MarkItem[]>("/admin/marks").catch((): MarkItem[] => []);
    setMarksList(list);
  }, []);

  const loadAnnouncements = useCallback(async () => {
    const list = await api<AnnouncementItem[]>("/announcements").catch((): AnnouncementItem[] => []);
    setAnnList(list);
  }, []);

  const loadDeptTasks = useCallback(async () => {
    const list = await api<DeptAssignmentItem[]>("/admin/assignments").catch(
      (): DeptAssignmentItem[] => []
    );
    setDeptTasks(list);
  }, []);

  const loadStudentsDb = useCallback(async (q: string, dept: string) => {
    setDbLoading(true);
    setDbError("");
    try {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set("q", q.trim());
      if (dept) qs.set("dept", dept);
      const list = await api<AdminStudentRow[]>(`/admin/students${qs.toString() ? `?${qs.toString()}` : ""}`);
      setDbStudents(list);
    } catch (err) {
      setDbError(err instanceof Error ? err.message : "Could not load student database.");
    } finally {
      setDbLoading(false);
    }
  }, []);

  async function handleExportCsv() {
    setExportingCsv(true);
    setDbError("");
    try {
      const token = await getActiveAuthToken();
      if (!token) throw new Error("Sign in again to export CSV.");
      const res = await fetch("/api/admin/students/export", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Export failed.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `licet-students-${todayLocalDate()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setDbError(err instanceof Error ? err.message : "Could not export student database.");
    } finally {
      setExportingCsv(false);
    }
  }

  async function handleToggleRole(row: AdminStudentRow) {
    setRoleUpdatingId(row.id);
    setDbError("");
    try {
      const nextRole = row.role === "admin" ? "student" : "admin";
      await api(`/admin/students/${row.id}/role`, {
        method: "PATCH",
        body: {
          role: nextRole,
          adminScope: nextRole === "admin" ? "department" : undefined,
          dept: row.dept || undefined,
        },
      });
      await loadStudentsDb(dbSearch, dbDept);
    } catch (err) {
      setDbError(err instanceof Error ? err.message : "Could not update role.");
    } finally {
      setRoleUpdatingId(null);
    }
  }

  async function handleCreateDeptAdmin(e: React.FormEvent) {
    e.preventDefault();
    setDaSaving(true);
    setDaStatus("");
    setDaError("");
    try {
      const created = await api<{ name: string; email: string; dept: string }>(
        "/admin/department-admins",
        {
          body: {
            name: daName.trim(),
            email: daEmail.trim().toLowerCase(),
            password: daPassword,
            dept: daDept,
            reg: daReg.trim().toUpperCase(),
          },
        }
      );
      setDaStatus(`Created Department Admin ${created.name} (${created.dept}).`);
      setDaName("");
      setDaEmail("");
      setDaPassword("");
      setDaReg("");
      await loadStudentsDb(dbSearch, dbDept);
    } catch (err) {
      setDaError(err instanceof Error ? err.message : "Could not create Department Admin.");
    } finally {
      setDaSaving(false);
    }
  }

  async function handleCreateDeptTask(e: React.FormEvent) {
    e.preventDefault();
    setSavingTask(true);
    setTaskStatus("");
    setTaskError("");
    try {
      await api("/admin/assignments", {
        body: {
          title: taskTitle.trim(),
          subject: taskSubject.trim() || "General",
          description: taskDesc.trim(),
          dueDate: taskDue,
          priority: taskPriority,
          sem: taskSem ? Number(taskSem) : null,
          dept: isMain ? taskDept : adminDept,
        },
      });
      setTaskTitle("");
      setTaskSubject("");
      setTaskDesc("");
      setTaskStatus("Assignment issued to target students.");
      await loadDeptTasks();
      await loadSummary();
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : "Could not issue assignment.");
    } finally {
      setSavingTask(false);
    }
  }

  async function handleDeleteDeptTask(id: number) {
    try {
      await api(`/admin/assignments/${id}`, { method: "DELETE" });
      setConfirmDeleteTask(null);
      await loadDeptTasks();
      await loadSummary();
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : "Could not delete assignment.");
    }
  }

  async function openStudentControl(row: AdminStudentRow) {
    setEditError("");
    setEditStatus("");
    setConfirmDeleteStudent(false);
    setDetailLoading(true);
    setEditForm({
      name: row.name || "",
      email: row.email || "",
      gender: row.gender || "",
      reg: row.reg || "",
      phone: row.phone || "",
      dept: row.dept || "",
      sem: row.sem ? String(row.sem) : "",
      stayType: row.stayType || "",
      bloodGroup: row.bloodGroup || "",
      targetCgpa: row.targetCgpa || "",
      guardianPhone: row.guardianPhone || "",
      address: row.address || "",
      bio: row.bio || "",
      goal: String(row.goal || 2),
      exam: row.exam || "",
      bed: row.bed || "",
      xp: String(row.xp || 0),
      role: row.role,
      adminScope: row.adminScope || "department",
      listed: Boolean(row.listed),
      hide: Boolean(row.hide),
      onboarded: Boolean(row.onboarded),
      newPassword: "",
    });
    setSelectedStudent({
      ...row,
      attHeld: 0,
      attCame: 0,
      assignmentsCount: 0,
      flashcardsCount: 0,
      quizAttemptsCount: 0,
      marksCount: 0,
      totalStudySeconds: 0,
    });
    try {
      const detail = await api<AdminStudentDetail>(`/admin/student-records/${row.id}`);
      setSelectedStudent(detail);
      setEditForm({
        name: detail.name || "",
        email: detail.email || "",
        gender: detail.gender || "",
        reg: detail.reg || "",
        phone: detail.phone || "",
        dept: detail.dept || "",
        sem: detail.sem ? String(detail.sem) : "",
        stayType: detail.stayType || "",
        bloodGroup: detail.bloodGroup || "",
        targetCgpa: detail.targetCgpa || "",
        guardianPhone: detail.guardianPhone || "",
        address: detail.address || "",
        bio: detail.bio || "",
        goal: String(detail.goal || 2),
        exam: detail.exam || "",
        bed: detail.bed || "",
        xp: String(detail.xp || 0),
        role: detail.role,
        adminScope: detail.adminScope || "department",
        listed: Boolean(detail.listed),
        hide: Boolean(detail.hide),
        onboarded: Boolean(detail.onboarded),
        newPassword: "",
      });
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Could not load full student record.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleSaveStudentRecord(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudent) return;
    setEditSaving(true);
    setEditError("");
    setEditStatus("");
    try {
      const payload: Record<string, unknown> = {
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        gender: editForm.gender || null,
        reg: editForm.reg.trim().toUpperCase(),
        phone: editForm.phone.trim(),
        dept: editForm.dept,
        sem: editForm.sem ? Number(editForm.sem) : null,
        stayType: editForm.stayType.trim(),
        bloodGroup: editForm.bloodGroup.trim(),
        targetCgpa: editForm.targetCgpa.trim(),
        guardianPhone: editForm.guardianPhone.trim(),
        address: editForm.address.trim(),
        bio: editForm.bio.trim(),
        goal: Number(editForm.goal) || 2,
        exam: editForm.exam || null,
        bed: editForm.bed || null,
        xp: Number(editForm.xp) || 0,
        role: editForm.role,
        adminScope: editForm.role === "admin" ? editForm.adminScope : undefined,
        listed: editForm.listed,
        hide: editForm.hide,
        onboarded: editForm.onboarded,
      };
      if (editForm.newPassword.trim()) {
        payload.newPassword = editForm.newPassword;
      }
      await api(`/admin/student-records/${selectedStudent.id}`, {
        method: "PATCH",
        body: payload,
      });
      setEditForm((prev) => ({ ...prev, newPassword: "" }));
      setEditStatus("Student record updated in the database.");
      await loadStudentsDb(dbSearch, dbDept);
      await loadSummary();
      await loadClasses();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Could not update student record.");
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDeleteStudentRecord() {
    if (!selectedStudent) return;
    setEditDeleting(true);
    setEditError("");
    try {
      await api(`/admin/student-records/${selectedStudent.id}`, { method: "DELETE" });
      setSelectedStudent(null);
      setConfirmDeleteStudent(false);
      await loadStudentsDb(dbSearch, dbDept);
      await loadSummary();
      await loadClasses();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Could not delete student record.");
    } finally {
      setEditDeleting(false);
    }
  }

  useEffect(() => {
    void loadSummary();
    void loadClasses();
    void loadPapers();
    void loadMarks();
    void loadAnnouncements();
    void loadDeptTasks();
  }, [loadSummary, loadClasses, loadPapers, loadMarks, loadAnnouncements, loadDeptTasks]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadStudentsDb(dbSearch, dbDept);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [dbSearch, dbDept, loadStudentsDb]);

  useEffect(() => {
    if (selectedClass) {
      setAttStatus("");
      setAttError("");
      void loadRoster(selectedClass, date);
    }
  }, [selectedClass, date, loadRoster]);

  async function saveAttendance() {
    setAttStatus("");
    setAttError("");
    try {
      await api("/admin/attendance", {
        body: { cls: selectedClass, date, marks: draftMarks },
      });
      await loadRoster(selectedClass, date);
      await loadSummary();
      setAttStatus("Attendance saved.");
    } catch (err) {
      setAttError(err instanceof Error ? err.message : "Could not save attendance.");
    }
  }

  async function handleRemoveStudent(reg: string) {
    await api(`/admin/students/${encodeURIComponent(reg)}`, { method: "DELETE" });
    setConfirmRemoveReg(null);
    await loadRoster(selectedClass, date);
    await loadClasses();
    await loadSummary();
  }

  async function handleAddStudents(e: React.FormEvent) {
    e.preventDefault();
    setAddStatus("");
    setAddError("");
    try {
      const res = await api<{ added: number; skipped: number }>("/admin/students", {
        body: {
          cls: newClass.trim(),
          dept: isMain ? newRosterDept || undefined : adminDept || undefined,
          list: newStudentsList,
        },
      });
      setAddStatus(
        `Added ${res.added}. Skipped ${res.skipped} (already listed or missing a name).`
      );
      setNewStudentsList("");
      await loadClasses(newClass.trim());
      await loadSummary();
    } catch (err) {
      setAddError(err instanceof Error ? err.message : "Could not add students.");
    }
  }

  async function handleExtractQuestions() {
    if (!rawPaste.trim()) return;
    setExtracting(true);
    setPaperError("");
    setPaperStatus("");
    try {
      const res = await api<{ questions: string[] }>("/admin/papers/extract", {
        body: { text: rawPaste },
      });
      setQuestions(res.questions.join("\n"));
      setRawPaste("");
      setPaperStatus(`Extracted ${res.questions.length} clean questions below.`);
    } catch (err) {
      setPaperError(err instanceof Error ? err.message : "Could not extract questions.");
    } finally {
      setExtracting(false);
    }
  }

  async function handleAnalyzePdfFile() {
    if (!pdfFile) {
      setPaperError("Attach a PDF question paper first.");
      return;
    }
    setAnalyzingPdf(true);
    setPaperError("");
    setPaperStatus("");
    setPdfAnalysis(null);
    try {
      const form = new FormData();
      form.append("pdf", pdfFile);
      if (subject.trim()) form.append("subject", subject.trim());
      const analysis = await api<PdfPaperAnalysis>("/admin/papers/analyze-pdf", { form });
      setPdfAnalysis(analysis);
      if (analysis.subject) setSubject(analysis.subject);
      if (analysis.sem) setSem(String(analysis.sem));
      if (analysis.type) setType(analysis.type);
      if (analysis.year) setYear(String(analysis.year));
      if (analysis.questions.length > 0) {
        setQuestions(analysis.questions.join("\n"));
      }
      setPaperStatus(
        `AI analyzed the PDF and extracted ${analysis.questions.length} questions. Review and click Add paper to publish.`
      );
    } catch (err) {
      setPaperError(err instanceof Error ? err.message : "Could not analyze PDF with AI.");
    } finally {
      setAnalyzingPdf(false);
    }
  }

  async function handleAnalyzeSavedPaper(paperId: number) {
    setAnalyzingPaperId(paperId);
    setPaperError("");
    setPaperStatus("");
    setPdfAnalysis(null);
    try {
      const analysis = await api<PdfPaperAnalysis>(`/admin/papers/${paperId}/analyze`, {
        method: "POST",
      });
      setPdfAnalysis(analysis);
      setPaperStatus(`AI analysis complete and saved for "${analysis.subject}".`);
      await loadPapers();
    } catch (err) {
      setPaperError(err instanceof Error ? err.message : "Could not analyze stored PDF.");
    } finally {
      setAnalyzingPaperId(null);
    }
  }

  async function handleAddPaper(e: React.FormEvent) {
    e.preventDefault();
    setPaperStatus("");
    setPaperError("");
    setSavingPaper(true);
    try {
      const form = new FormData();
      form.append("subject", subject);
      form.append("sem", sem);
      form.append("type", type);
      form.append("year", year);
      form.append("questions", questions);
      form.append("dept", isMain ? paperDept : adminDept || "ALL");
      if (pdfFile) form.append("pdf", pdfFile);
      if (pdfAnalysis) {
        form.append("aiAnalysisJson", JSON.stringify(pdfAnalysis));
      }

      await api("/admin/papers", { form });
      setSubject("");
      setQuestions("");
      setPdfFile(null);
      setPdfAnalysis(null);
      setPaperStatus("Question paper analyzed & published to the department vault.");
      await loadPapers();
      await loadSummary();
    } catch (err) {
      setPaperError(err instanceof Error ? err.message : "Could not add paper.");
    } finally {
      setSavingPaper(false);
    }
  }

  async function handleDeletePaper(id: number) {
    try {
      await api(`/admin/papers/${id}`, { method: "DELETE" });
      setConfirmDeletePaper(null);
      await loadPapers();
      await loadSummary();
    } catch (err) {
      setPaperError(err instanceof Error ? err.message : "Could not delete paper.");
    }
  }

  async function handleDownloadPaperPdf(p: Paper) {
    setDownloadingPaperId(p.id);
    setPaperError("");
    try {
      const safeSlug = `${p.subject}_${p.year}`.replace(/[^a-zA-Z0-9_-]+/g, "_");
      await downloadAuthorizedPdf(p.id, `${safeSlug}.pdf`);
    } catch (err) {
      setPaperError(err instanceof Error ? err.message : "Could not download PDF.");
    } finally {
      setDownloadingPaperId(null);
    }
  }

  async function handlePublishMark(e: React.FormEvent) {
    e.preventDefault();
    setMarkStatus("");
    setMarkError("");
    setSavingMark(true);
    try {
      await api("/admin/marks", {
        body: {
          reg: markReg.trim().toUpperCase(),
          sem: Number(markSem),
          code: markCode.trim().toUpperCase(),
          subject: markSubject.trim(),
          internalMarks: Number(markInternal),
          examMarks: Number(markExam),
          grade: markGrade,
        },
      });
      setMarkSubject("");
      setMarkCode("");
      setMarkStatus("Marks published for student.");
      await loadMarks();
    } catch (err) {
      setMarkError(err instanceof Error ? err.message : "Could not publish marks.");
    } finally {
      setSavingMark(false);
    }
  }

  async function handleDeleteMark(id: number) {
    await api(`/admin/marks/${id}`, { method: "DELETE" });
    setConfirmDeleteMark(null);
    await loadMarks();
  }

  async function handlePublishAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setAnnStatus("");
    setAnnError("");
    setSavingAnn(true);
    try {
      await api("/admin/announcements", {
        body: {
          title: annTitle.trim(),
          body: annBody.trim(),
          dept: isMain ? annDept : adminDept,
        },
      });
      setAnnTitle("");
      setAnnBody("");
      setAnnStatus("Announcement posted to matching student home screens.");
      await loadAnnouncements();
    } catch (err) {
      setAnnError(err instanceof Error ? err.message : "Could not post announcement.");
    } finally {
      setSavingAnn(false);
    }
  }

  async function handleDeleteAnnouncement(id: number) {
    try {
      await api(`/admin/announcements/${id}`, { method: "DELETE" });
      setConfirmDeleteAnn(null);
      await loadAnnouncements();
    } catch (err) {
      setAnnError(err instanceof Error ? err.message : "Could not delete announcement.");
    }
  }

  return (
    <div className="min-h-[100dvh] bg-[var(--canvas)] text-[var(--ink)] overflow-x-clip">
      <header className="sticky top-0 z-20 app-header">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-sm sm:text-base font-extrabold tracking-wide text-[var(--gold)] whitespace-nowrap shrink-0">
              LICET X LEARN
            </span>
            <span className="text-xs app-muted whitespace-nowrap hidden sm:inline">
              {isMain ? "Main Admin · Entire College" : `Department Admin · ${adminDept || user.reg}`}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider border ${
                isMain
                  ? "border-[var(--gold)]/60 bg-[var(--gold-soft)] text-[var(--gold)]"
                  : "border-[var(--accent)]/50 bg-[var(--surface-subtle)] text-[var(--ink)]"
              }`}
            >
              {isMain ? "Main Admin" : "Dept Admin"}
            </span>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="app-btn-secondary gold-outline px-3 sm:px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Log out
          </button>
        </div>
        <div className="gold-line" />
      </header>

      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-4 sm:space-y-6">
        {/* KPI strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          <div className="app-surface rounded-xl p-3.5 sm:p-4">
            <p className="text-xs app-muted">
              {isMain ? "Students across college" : `${adminDept || "Dept"} students`}
            </p>
            <p className="text-xl sm:text-2xl font-semibold tabular-nums mt-1">{summary?.students ?? "—"}</p>
          </div>
          <div className="app-surface rounded-xl p-3.5 sm:p-4">
            <p className="text-xs app-muted">Average attendance</p>
            <p className="text-xl sm:text-2xl font-semibold tabular-nums mt-1">
              {summary?.average === null || summary?.average === undefined
                ? "—"
                : `${summary.average}%`}
            </p>
          </div>
          <div className="app-surface rounded-xl p-3.5 sm:p-4">
            <p className="text-xs app-muted">Below {summary?.min ?? 75}%</p>
            <p
              className={`text-xl sm:text-2xl font-semibold tabular-nums mt-1 ${
                summary && summary.below > 0 ? "text-[var(--danger)]" : ""
              }`}
            >
              {summary?.below ?? "—"}
            </p>
          </div>
          <div className="app-surface rounded-xl p-3.5 sm:p-4">
            <p className="text-xs app-muted">Question papers</p>
            <p className="text-xl sm:text-2xl font-semibold tabular-nums mt-1">{summary?.papers ?? "—"}</p>
          </div>
        </div>

        {/* Official Exam Countdown Assignment */}
        <section className="app-surface gold gold-card rounded-2xl overflow-hidden">
          <div className="gold-line-top gold-line-animated" />
          <div className="p-4 sm:p-5 flex flex-col xl:flex-row xl:items-end justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <h2 className="text-sm font-semibold flex flex-wrap items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[var(--gold)] shrink-0" />
                <span>Official Exam Countdown Control</span>
                {globalExamDate && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular text-[var(--success)]">
                    <span className="live-pulse-dot" />
                    Active · {globalExamDate}
                  </span>
                )}
              </h2>
              <p className="text-xs app-muted">
                {isMain
                  ? "Main Admin can assign an exam countdown for the entire college or override a specific department."
                  : `Department Admin countdown applies to ${adminDept || "your department"} students.`}
              </p>
            </div>
            <div className="w-full xl:w-auto grid sm:flex sm:flex-wrap items-center gap-2.5 shrink-0">
              {isMain ? (
                <select
                  aria-label="Exam countdown target department"
                  className="app-input w-full sm:w-auto sm:max-w-[220px] px-3 py-2 text-xs sm:text-sm rounded-lg"
                  value={examTargetDept}
                  onChange={(e) => setExamTargetDept(e.target.value)}
                >
                  <option value="ALL">Entire College (All Depts)</option>
                  {Object.keys(DEPTS).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="px-2.5 py-2 rounded-lg app-subtle border app-divider text-xs font-medium inline-flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[var(--gold)]" />
                  {adminDept}
                </span>
              )}
              <input
                type="text"
                className="app-input w-full sm:w-auto sm:min-w-[180px] px-3 py-2 text-xs sm:text-sm rounded-lg"
                placeholder="Exam label (e.g. End Semester Exam)"
                value={globalExamTitle}
                onChange={(e) => setGlobalExamTitle(e.target.value)}
              />
              <input
                type="date"
                aria-label="Official exam date"
                className="app-input w-full sm:w-auto px-3 py-2 text-xs sm:text-sm rounded-lg font-mono-tabular"
                value={globalExamDate}
                onChange={(e) => setGlobalExamDate(e.target.value)}
              />
              <button
                type="button"
                disabled={examSaving}
                onClick={() => void saveGlobalExam(false)}
                className="app-btn-primary w-full sm:w-auto justify-center px-4 py-2.5 sm:py-2 text-xs font-semibold rounded-lg whitespace-nowrap"
              >
                {examSaving ? "Saving..." : "Assign & start countdown"}
              </button>
              {globalExamDate && (
                <button
                  type="button"
                  disabled={examSaving}
                  onClick={() => void saveGlobalExam(true)}
                  className="app-btn-secondary w-full sm:w-auto justify-center px-3 py-2.5 sm:py-2 text-xs font-semibold rounded-lg"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
          {(examMsg || examErr) && (
            <div className="px-4 sm:px-5 pb-3.5 text-xs font-medium">
              {examMsg && <span className="text-[var(--success)]">{examMsg}</span>}
              {examErr && <span className="text-[var(--danger)]">{examErr}</span>}
            </div>
          )}
        </section>

        {/* Desk tabs */}
        <div className="flex gap-1 p-1 rounded-xl app-subtle border app-divider w-full sm:w-fit overflow-x-auto">
          {(
            [
              ["students", "Student Database"],
              ["assignments", "Assignments"],
              ["attendance", "Attendance"],
              ["papers", "Question papers"],
              ["marks", "Marks"],
              ["announcements", "Announcements"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setDesk(value)}
              className={`px-3.5 sm:px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                desk === value
                  ? "app-btn-primary"
                  : "app-muted hover:text-[var(--ink)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {desk === "students" ? (
          <div className="space-y-4">
            {isMain && (
              <section className="app-surface rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold flex items-center gap-2">
                      <UserPlus className="w-4 h-4 text-[var(--gold)]" />
                      Department Admin Accounts
                    </h2>
                    <p className="text-xs app-muted mt-0.5">
                      Main Admin oversees all departments and can appoint separate Department Admins isolated to their department.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateDeptAdmin((v) => !v);
                      setDaStatus("");
                      setDaError("");
                    }}
                    className="app-btn-secondary gold-outline px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {showCreateDeptAdmin ? "Hide form" : "Create Department Admin"}
                  </button>
                </div>

                {showCreateDeptAdmin && (
                  <form onSubmit={handleCreateDeptAdmin} className="pt-3 border-t app-divider space-y-3">
                    <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                      <input
                        className="app-input px-3 py-2 text-sm rounded-lg"
                        placeholder="Admin full name"
                        value={daName}
                        onChange={(e) => setDaName(e.target.value)}
                        required
                      />
                      <input
                        type="email"
                        className="app-input px-3 py-2 text-sm rounded-lg"
                        placeholder="Department admin email"
                        value={daEmail}
                        onChange={(e) => setDaEmail(e.target.value)}
                        required
                      />
                      <input
                        type="password"
                        minLength={6}
                        className="app-input px-3 py-2 text-sm rounded-lg"
                        placeholder="Password (min 6 chars)"
                        value={daPassword}
                        onChange={(e) => setDaPassword(e.target.value)}
                        required
                      />
                      <select
                        aria-label="Department for admin"
                        className="app-input px-3 py-2 text-sm rounded-lg"
                        value={daDept}
                        onChange={(e) => setDaDept(e.target.value)}
                      >
                        {Object.keys(DEPTS).map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                      <input
                        className="app-input px-3 py-2 text-sm rounded-lg font-mono-tabular"
                        placeholder="Admin ID (optional)"
                        value={daReg}
                        onChange={(e) => setDaReg(e.target.value.toUpperCase())}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="submit"
                        disabled={daSaving}
                        className="app-btn-primary px-4 py-2 text-xs font-semibold rounded-lg"
                      >
                        {daSaving ? "Creating..." : "Create Department Admin"}
                      </button>
                      {daStatus && <span className="text-xs font-medium text-[var(--success)]">{daStatus}</span>}
                      {daError && <span role="alert" className="text-xs font-medium text-[var(--danger)]">{daError}</span>}
                    </div>
                  </form>
                )}
              </section>
            )}

            <section className="app-surface gold gold-card rounded-2xl overflow-hidden">
              <div className="gold-line-top" />
              <div className="p-4 sm:p-5 border-b app-divider flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                <div>
                  <h2 className="text-base font-semibold flex items-center gap-2">
                    <Users className="w-4 h-4 text-[var(--gold)]" />
                    {isMain ? "Student & Admin Database" : `${adminDept || "Department"} Student Database`} ({dbStudents.length})
                  </h2>
                  <p className="text-xs app-muted mt-0.5">
                    {isMain
                      ? "Full Main Admin Control Center — inspect and edit any student record, appoint Department Admins, or export CSV."
                      : `Department Control Center — manage student records strictly within ${adminDept || "your department"}.`}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={exportingCsv}
                  onClick={() => void handleExportCsv()}
                  className="app-btn-primary w-full sm:w-auto justify-center px-4 py-2.5 sm:py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  {exportingCsv ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  Export CSV
                </button>
              </div>

              <div className="p-4 sm:p-5 border-b app-divider flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3">
                <div className="relative w-full sm:flex-1 sm:min-w-[220px]">
                  <Search className="w-4 h-4 app-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    className="app-input w-full pl-9 pr-3 py-2 text-sm rounded-lg"
                    placeholder="Search name, register no, email, or phone..."
                    value={dbSearch}
                    onChange={(e) => setDbSearch(e.target.value)}
                  />
                </div>
                {isMain ? (
                  <select
                    aria-label="Filter by department"
                    className="app-input w-full sm:w-auto sm:min-w-[180px] px-3 py-2 text-sm rounded-lg"
                    value={dbDept}
                    onChange={(e) => setDbDept(e.target.value)}
                  >
                    <option value="">All departments</option>
                    {Object.keys(DEPTS).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="px-3 py-2 rounded-lg app-subtle border app-divider text-xs font-medium inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[var(--gold)]" />
                    Scoped to {adminDept}
                  </span>
                )}
              </div>

              {dbError && (
                <p role="alert" className="px-5 pt-4 text-xs font-medium text-[var(--danger)]">
                  {dbError}
                </p>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[960px]">
                  <thead className="app-subtle border-b app-divider text-[11px] uppercase tracking-wider app-muted">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Student</th>
                      <th className="py-3 px-3 font-semibold">Reg No.</th>
                      <th className="py-3 px-3 font-semibold">Contact</th>
                      <th className="py-3 px-3 font-semibold">Dept / Sem</th>
                      <th className="py-3 px-3 font-semibold">Stay / Guardian</th>
                      <th className="py-3 px-3 font-semibold">XP / Lv</th>
                      <th className="py-3 px-3 font-semibold">Att %</th>
                      <th className="py-3 px-3 font-semibold">Role</th>
                      <th className="py-3 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y app-divider">
                    {dbLoading && dbStudents.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-10 text-center app-muted">
                          <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                          Loading student records...
                        </td>
                      </tr>
                    ) : dbStudents.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-10 text-center app-muted">
                          No students matched your filters.
                        </td>
                      </tr>
                    ) : (
                      dbStudents.map((s) => (
                        <tr key={s.id} className="hover:bg-[var(--surface-subtle)]/55 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[var(--ink)]">{s.name}</div>
                            <div className="text-[11px] app-muted truncate max-w-[200px]">{s.email}</div>
                          </td>
                          <td className="py-3 px-3 font-mono-tabular font-medium">{s.reg}</td>
                          <td className="py-3 px-3 font-mono-tabular">
                            <div>{s.phone || "—"}</div>
                            <div className="text-[10px] app-muted uppercase">{s.authProvider}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="truncate max-w-[140px]">{s.dept || "—"}</div>
                            <div className="text-[11px] app-muted">{s.sem ? `Sem ${s.sem}` : "Sem —"}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div>{s.stayType || "—"}</div>
                            <div className="text-[11px] app-muted font-mono-tabular">{s.guardianPhone || "—"}</div>
                          </td>
                          <td className="py-3 px-3 font-mono-tabular">
                            <span className="font-semibold text-[var(--gold)]">Lv. {s.level}</span>
                            <div className="text-[11px] app-muted">{s.xp} XP</div>
                          </td>
                          <td className="py-3 px-3 font-mono-tabular font-semibold">
                            <span className={s.attPct !== null && s.attPct < (summary?.min ?? 75) ? "text-[var(--danger)]" : ""}>
                              {s.attPct === null ? "—" : `${s.attPct}%`}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold text-[11px] ${
                                s.role === "admin"
                                  ? "border border-[var(--gold)]/60 text-[var(--gold)] bg-[var(--gold-soft)]"
                                  : "app-subtle app-muted"
                              }`}
                            >
                              {s.role === "admin" && <Shield className="w-3 h-3" />}
                              {s.role === "admin"
                                ? s.adminScope === "main"
                                  ? "Main Admin"
                                  : "Dept Admin"
                                : "student"}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {(isMain || s.role !== "admin") && (
                                <button
                                  type="button"
                                  onClick={() => void openStudentControl(s)}
                                  className="app-btn-primary px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  Manage
                                </button>
                              )}
                              {isMain && (
                                <button
                                  type="button"
                                  disabled={roleUpdatingId === s.id || s.email === user.email}
                                  onClick={() => void handleToggleRole(s)}
                                  className="app-btn-secondary px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap"
                                >
                                  {roleUpdatingId === s.id
                                    ? "Saving..."
                                    : s.role === "admin"
                                      ? "Set student"
                                      : "Make Dept Admin"}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        ) : desk === "assignments" ? (
          <div className="grid lg:grid-cols-12 gap-5 sm:gap-6 items-start">
            <section className="lg:col-span-5 app-surface rounded-xl p-4 sm:p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-[var(--gold)]" />
                  Assign Department / College Task
                </h2>
                <p className="text-xs app-muted mt-0.5">
                  {isMain
                    ? "Main Admin can issue assignments to the entire college or target a single department."
                    : `Tasks you publish are visible exclusively to ${adminDept || "your department"} students.`}
                </p>
              </div>
              <form onSubmit={handleCreateDeptTask} className="space-y-3">
                <input
                  className="app-input w-full px-3.5 py-2 text-sm rounded-lg"
                  placeholder="Assignment title (e.g. Lab Record 2 Submission)"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  required
                />
                <input
                  className="app-input w-full px-3.5 py-2 text-sm rounded-lg"
                  placeholder="Subject (e.g. CS6101 Programming with C)"
                  value={taskSubject}
                  onChange={(e) => setTaskSubject(e.target.value)}
                  required
                />
                <textarea
                  rows={3}
                  className="app-input w-full px-3.5 py-2 text-sm rounded-lg"
                  placeholder="Instructions or notes (optional)"
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {isMain ? (
                    <select
                      aria-label="Target department"
                      className="app-input px-3 py-2 text-sm rounded-lg"
                      value={taskDept}
                      onChange={(e) => setTaskDept(e.target.value)}
                    >
                      <option value="ALL">Entire College (All Depts)</option>
                      {Object.keys(DEPTS).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="app-input px-3 py-2 text-xs font-medium rounded-lg flex items-center gap-1.5 app-subtle">
                      <Building2 className="w-3.5 h-3.5 text-[var(--gold)] shrink-0" />
                      <span className="truncate">{adminDept}</span>
                    </div>
                  )}
                  <select
                    aria-label="Target semester"
                    className="app-input px-3 py-2 text-sm rounded-lg"
                    value={taskSem}
                    onChange={(e) => setTaskSem(e.target.value)}
                  >
                    <option value="">All semesters</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        Sem {n}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="date"
                    aria-label="Due date"
                    className="app-input px-3 py-2 text-sm rounded-lg font-mono-tabular"
                    value={taskDue}
                    onChange={(e) => setTaskDue(e.target.value)}
                    required
                  />
                  <select
                    aria-label="Priority"
                    className="app-input px-3 py-2 text-sm rounded-lg"
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as "low" | "medium" | "high")}
                  >
                    <option value="high">High priority</option>
                    <option value="medium">Medium priority</option>
                    <option value="low">Low priority</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={savingTask}
                  className="app-btn-primary w-full py-2.5 text-sm font-semibold rounded-lg"
                >
                  {savingTask ? "Assigning..." : "Publish assignment"}
                </button>
              </form>
              {taskStatus && <p className="text-xs text-[var(--success)] font-medium">{taskStatus}</p>}
              {taskError && (
                <p role="alert" className="text-xs text-[var(--danger)] font-medium">
                  {taskError}
                </p>
              )}
            </section>

            <section className="lg:col-span-7 app-surface rounded-xl p-4 sm:p-5 space-y-3">
              <h2 className="text-base font-semibold">Issued assignments ({deptTasks.length})</h2>
              {deptTasks.length === 0 ? (
                <p className="text-sm app-muted py-6">No department or college assignments published yet.</p>
              ) : (
                <div className="divide-y app-divider border-t app-divider max-h-[560px] overflow-y-auto">
                  {deptTasks.map((t) => {
                    const canDelete = isMain || (t.dept !== null && t.dept === adminDept);
                    return (
                      <div key={t.id} className="py-3.5 flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold">{t.title}</span>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide border border-[var(--gold)]/45 bg-[var(--gold-soft)] text-[var(--ink)]">
                              {t.dept || "Entire College"}
                            </span>
                            {t.sem && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-medium app-subtle app-muted">
                                Sem {t.sem}
                              </span>
                            )}
                          </div>
                          {t.description && (
                            <p className="text-xs app-muted leading-relaxed">{t.description}</p>
                          )}
                          <div className="text-[11px] app-muted font-mono-tabular">
                            {t.subject} · Due {t.dueDate} · {t.priority} · {t.completedCount ?? 0} completed · By {t.assignedBy}
                          </div>
                        </div>

                        {canDelete && (
                          confirmDeleteTask === t.id ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleDeleteDeptTask(t.id)}
                                className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-[var(--danger)] text-white"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTask(null)}
                                className="app-btn-secondary px-2 py-1.5 text-xs rounded-md"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTask(t.id)}
                              aria-label={`Delete ${t.title}`}
                              className="app-btn-secondary w-9 h-9 grid place-items-center rounded-lg shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        ) : desk === "attendance" ? (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-7 app-surface rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 className="text-base font-semibold">Mark daily attendance</h2>
                <div className="flex flex-wrap gap-3">
                  <label className="text-xs font-medium space-y-1">
                    <span className="block app-muted">Class</span>
                    <select
                      className="app-input px-3 py-1.5 text-sm rounded-lg"
                      value={selectedClass}
                      onChange={(e) => setSelectedClass(e.target.value)}
                    >
                      {classes.length === 0 && <option value="">No classes yet</option>}
                      {classes.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-medium space-y-1">
                    <span className="block app-muted">Date</span>
                    <input
                      type="date"
                      max={todayLocalDate()}
                      className="app-input px-3 py-1.5 text-sm rounded-lg"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </label>
                </div>
              </div>

              {!selectedClass ? (
                <p className="text-sm app-muted py-6">
                  Add students on the right to create your first class roster.
                </p>
              ) : !roster || roster.students.length === 0 ? (
                <p className="text-sm app-muted py-6">No students in this class yet.</p>
              ) : (
                <>
                  <p className="text-xs app-muted">
                    {roster.saved
                      ? "Already saved for this date. Toggle any status and save again to update."
                      : "Not saved for this date yet. Tap Present/Absent to adjust, then save."}
                  </p>
                  <div className="divide-y app-divider border-t app-divider">
                    {roster.students.map((s) => {
                      const isPresent = Boolean(draftMarks[s.reg]);
                      const isLow = s.pct !== null && s.pct < roster.min;
                      return (
                        <div
                          key={s.reg}
                          className="py-3 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-sm font-medium">{s.name}</div>
                            <div className="text-xs app-muted font-mono-tabular">
                              {s.reg} ·{" "}
                              <span className={isLow ? "text-[var(--danger)] font-semibold" : ""}>
                                {s.pct === null ? "No record" : `${s.pct}%`}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setDraftMarks((prev) => ({ ...prev, [s.reg]: !prev[s.reg] }))
                              }
                              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border min-w-[82px] ${
                                isPresent
                                  ? "border-[var(--success)] text-[var(--success)] bg-[var(--success)]/10"
                                  : "border-[var(--danger)] text-[var(--danger)] bg-[var(--danger)]/10"
                              }`}
                            >
                              {isPresent ? "Present" : "Absent"}
                            </button>

                            {confirmRemoveReg === s.reg ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveStudent(s.reg)}
                                  className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-[var(--danger)] text-white"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveReg(null)}
                                  className="app-btn-secondary px-2 py-1.5 text-xs rounded-md"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveReg(s.reg)}
                                aria-label={`Remove ${s.name}`}
                                className="app-btn-secondary p-1.5 rounded-lg"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={saveAttendance}
                      className="app-btn-primary w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm font-semibold rounded-lg"
                    >
                      Save attendance
                    </button>
                    {attStatus && (
                      <span className="text-xs text-[var(--success)] font-medium">{attStatus}</span>
                    )}
                    {attError && (
                      <span role="alert" className="text-xs text-[var(--danger)] font-medium">
                        {attError}
                      </span>
                    )}
                  </div>
                </>
              )}
            </section>

            <section className="lg:col-span-5 app-surface rounded-xl p-4 sm:p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold">Add students to roster</h2>
                <p className="text-xs app-muted mt-0.5">
                  One student per line: <span className="font-mono-tabular">REGISTER_NO, Name</span>
                </p>
              </div>
              <form onSubmit={handleAddStudents} className="space-y-3">
                {isMain ? (
                  <select
                    aria-label="Class department"
                    className="app-input w-full px-3.5 py-2 text-sm rounded-lg"
                    value={newRosterDept}
                    onChange={(e) => setNewRosterDept(e.target.value)}
                  >
                    <option value="">Auto-detect department from class name</option>
                    {Object.keys(DEPTS).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="app-input px-3.5 py-2 text-xs font-medium rounded-lg app-subtle flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[var(--gold)]" />
                    Department: {adminDept}
                  </div>
                )}
                <input
                  className="app-input w-full px-3.5 py-2 text-sm rounded-lg"
                  placeholder="Class name (e.g. CSE - B)"
                  value={newClass}
                  onChange={(e) => setNewClass(e.target.value)}
                  required
                />
                <textarea
                  rows={6}
                  className="app-input w-full px-3.5 py-2.5 text-sm rounded-lg font-mono-tabular"
                  placeholder={"311124104001, Ananya Rao\n311124104002, Karthik S"}
                  value={newStudentsList}
                  onChange={(e) => setNewStudentsList(e.target.value)}
                  required
                />
                <button
                  type="submit"
                  className="app-btn-primary w-full py-2.5 text-sm font-semibold rounded-lg"
                >
                  Add students
                </button>
              </form>
              {addStatus && <p className="text-xs text-[var(--success)] font-medium">{addStatus}</p>}
              {addError && (
                <p role="alert" className="text-xs text-[var(--danger)] font-medium">
                  {addError}
                </p>
              )}
            </section>
          </div>
        ) : desk === "papers" ? (
          <div className="grid lg:grid-cols-12 gap-5 sm:gap-6 items-start">
            <section className="lg:col-span-6 app-surface rounded-xl p-4 sm:p-5 space-y-5">
              <h2 className="text-base font-semibold">Add question paper</h2>

              {/* AI Question Extractor */}
              <div className="p-3.5 rounded-lg app-subtle space-y-2.5">
                <label className="block text-xs font-semibold">
                  AI Question Extractor (optional)
                </label>
                <p className="text-xs app-muted">
                  Paste messy raw text from a paper and let AI split it into clean one-per-line
                  questions.
                </p>
                <textarea
                  rows={3}
                  className="app-input w-full px-3 py-2 text-xs rounded-md"
                  placeholder="Paste raw question paper text here..."
                  value={rawPaste}
                  onChange={(e) => setRawPaste(e.target.value)}
                />
                <button
                  type="button"
                  disabled={extracting || !rawPaste.trim()}
                  onClick={handleExtractQuestions}
                  className="app-btn-secondary px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5"
                >
                  {extracting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Extract questions
                </button>
              </div>

              <form onSubmit={handleAddPaper} className="space-y-3">
                <input
                  className="app-input w-full px-3.5 py-2 text-sm rounded-lg"
                  placeholder="Subject name"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  required
                />
                {isMain ? (
                  <select
                    aria-label="Paper target department"
                    className="app-input w-full px-3.5 py-2 text-sm rounded-lg"
                    value={paperDept}
                    onChange={(e) => setPaperDept(e.target.value)}
                  >
                    <option value="ALL">Entire College (All Departments)</option>
                    {Object.keys(DEPTS).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="app-input px-3.5 py-2 text-xs font-medium rounded-lg app-subtle flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[var(--gold)]" />
                    Assigned exclusively to: {adminDept}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-2">
                  <select
                    aria-label="Semester"
                    className="app-input px-2.5 py-2 text-sm rounded-lg"
                    value={sem}
                    onChange={(e) => setSem(e.target.value)}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        Sem {n}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Exam type"
                    className="app-input px-2.5 py-2 text-sm rounded-lg"
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                  >
                    {["Internal", "Semester", "Full year"].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={2000}
                    max={2100}
                    aria-label="Year"
                    className="app-input px-2.5 py-2 text-sm rounded-lg font-mono-tabular"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    required
                  />
                </div>
                <textarea
                  rows={5}
                  className="app-input w-full px-3.5 py-2.5 text-sm rounded-lg"
                  placeholder="Questions, one per line..."
                  value={questions}
                  onChange={(e) => setQuestions(e.target.value)}
                  required
                />
                <div className="p-3.5 rounded-lg border border-[var(--gold)]/35 bg-[var(--surface-subtle)] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-medium cursor-pointer min-w-0">
                      <Upload className="w-4 h-4 text-[var(--gold)] shrink-0" />
                      <span className="truncate">
                        {pdfFile ? pdfFile.name : "Attach PDF question paper (Admin only, max 15 MB)"}
                      </span>
                      <input
                        type="file"
                        accept="application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          setPdfFile(e.target.files?.[0] || null);
                          setPdfAnalysis(null);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={!pdfFile || analyzingPdf}
                      onClick={() => void handleAnalyzePdfFile()}
                      className="app-btn-secondary gold-outline px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      {analyzingPdf ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-[var(--gold)]" />
                      )}
                      {analyzingPdf ? "Analyzing PDF..." : "Analyze PDF with AI"}
                    </button>
                  </div>
                  <p className="text-[11px] app-muted">
                    AI scans the uploaded PDF to auto-fill subject, semester, year, extracted questions, key topics, and exam insights.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={savingPaper}
                  className="app-btn-primary w-full py-2.5 text-sm font-semibold rounded-lg"
                >
                  {savingPaper ? "Uploading..." : "Add paper"}
                </button>
              </form>
              {paperStatus && (
                <p className="text-xs text-[var(--success)] font-medium">{paperStatus}</p>
              )}
              {paperError && (
                <p role="alert" className="text-xs text-[var(--danger)] font-medium">
                  {paperError}
                </p>
              )}
            </section>

            <section className="lg:col-span-6 space-y-5">
              {pdfAnalysis && (
                <div className="app-surface gold gold-card rounded-xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold flex items-center gap-1.5 text-[var(--gold)]">
                        <FileSearch className="w-4 h-4" />
                        AI PDF Analysis · {pdfAnalysis.subject}
                      </h3>
                      <p className="text-[11px] app-muted mt-0.5">
                        Sem {pdfAnalysis.sem} · {pdfAnalysis.type} · {pdfAnalysis.year} · {pdfAnalysis.questions.length} questions extracted
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPdfAnalysis(null)}
                      aria-label="Close AI analysis"
                      className="app-btn-secondary p-1 rounded-md"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed">{pdfAnalysis.summary}</p>
                  {pdfAnalysis.keyTopics.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider app-muted">Key topics tested</p>
                      <div className="flex flex-wrap gap-1.5">
                        {pdfAnalysis.keyTopics.map((topic) => (
                          <span
                            key={topic}
                            className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-[var(--gold)]/40 bg-[var(--gold-soft)] text-[var(--ink)]"
                          >
                            {topic}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {pdfAnalysis.repeatedPatterns.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wider app-muted">Exam pattern insights</p>
                      <ul className="list-disc pl-4 space-y-1 text-xs app-muted">
                        {pdfAnalysis.repeatedPatterns.map((pat) => (
                          <li key={pat}>{pat}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <div className="app-surface rounded-xl p-5 space-y-3">
                <h2 className="text-base font-semibold">Vault papers ({papers.length})</h2>
                <div className="divide-y app-divider border-t app-divider max-h-[560px] overflow-y-auto">
                  {papers.map((p) => {
                    const canDeletePaper = isMain || (p.dept !== null && p.dept !== undefined && p.dept === adminDept);
                    return (
                      <div key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-medium truncate">
                              {p.subject} ({p.year})
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide border border-[var(--gold)]/45 bg-[var(--gold-soft)] text-[var(--ink)]">
                              {p.dept || "Entire College"}
                            </span>
                            {p.aiAnalysis && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold border border-[var(--success)]/45 text-[var(--success)] inline-flex items-center gap-1">
                                <Sparkles className="w-2.5 h-2.5" />
                                AI Scanned
                              </span>
                            )}
                          </div>
                          <div className="text-xs app-muted tabular-nums">
                            Sem {p.sem} · {p.type} · {p.questions.length} Qs
                            {p.hasPdf ? " · PDF ready" : ""}
                            {p.assignedBy ? ` · By ${p.assignedBy}` : ""}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {p.hasPdf && (
                            <>
                              <button
                                type="button"
                                disabled={downloadingPaperId === p.id}
                                onClick={() => void handleDownloadPaperPdf(p)}
                                className="app-btn-secondary px-2.5 py-1.5 text-xs rounded-md inline-flex items-center gap-1"
                              >
                                <Download className="w-3.5 h-3.5" />
                                {downloadingPaperId === p.id ? "Saving..." : "Download"}
                              </button>
                              <button
                                type="button"
                                disabled={analyzingPaperId === p.id}
                                onClick={() => void handleAnalyzeSavedPaper(p.id)}
                                className="app-btn-secondary gold-outline px-2.5 py-1.5 text-xs rounded-md inline-flex items-center gap-1"
                              >
                                {analyzingPaperId === p.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Sparkles className="w-3.5 h-3.5 text-[var(--gold)]" />
                                )}
                                {p.aiAnalysis ? "Re-Scan AI" : "AI Analyze"}
                              </button>
                            </>
                          )}
                          {canDeletePaper && (
                            confirmDeletePaper === p.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeletePaper(p.id)}
                                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-[var(--danger)] text-white"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePaper(null)}
                                  className="app-btn-secondary px-2 py-1 text-xs rounded-md"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePaper(p.id)}
                                className="app-btn-secondary px-2.5 py-1.5 text-xs rounded-md inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>
        ) : desk === "marks" ? (
          <div className="grid lg:grid-cols-12 gap-5 sm:gap-6 items-start">
            <section className="lg:col-span-5 app-surface rounded-xl p-4 sm:p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold">Publish student marks</h2>
                <p className="text-xs app-muted mt-0.5">
                  Students immediately see published grades under Marksheet &rarr; College Marks.
                </p>
              </div>
              <form onSubmit={handlePublishMark} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    className="app-input px-3 py-2 text-sm rounded-lg font-mono-tabular"
                    placeholder="Register number"
                    value={markReg}
                    onChange={(e) => setMarkReg(e.target.value.toUpperCase())}
                    required
                  />
                  <select
                    aria-label="Semester"
                    className="app-input px-3 py-2 text-sm rounded-lg"
                    value={markSem}
                    onChange={(e) => setMarkSem(e.target.value)}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        Sem {n}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-2">
                  <input
                    className="app-input px-3 py-2 text-sm rounded-lg font-mono-tabular"
                    placeholder="Code"
                    value={markCode}
                    onChange={(e) => setMarkCode(e.target.value.toUpperCase())}
                  />
                  <input
                    className="sm:col-span-2 app-input px-3 py-2 text-sm rounded-lg"
                    placeholder="Subject name"
                    value={markSubject}
                    onChange={(e) => setMarkSubject(e.target.value)}
                    required
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="text-xs space-y-1">
                    <span className="block app-muted">Internal</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      className="app-input w-full px-2.5 py-2 text-sm rounded-lg font-mono-tabular"
                      value={markInternal}
                      onChange={(e) => setMarkInternal(e.target.value)}
                    />
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="block app-muted">Exam</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      className="app-input w-full px-2.5 py-2 text-sm rounded-lg font-mono-tabular"
                      value={markExam}
                      onChange={(e) => setMarkExam(e.target.value)}
                    />
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="block app-muted">Grade</span>
                    <select
                      className="app-input w-full px-2.5 py-2 text-sm rounded-lg"
                      value={markGrade}
                      onChange={(e) => setMarkGrade(e.target.value as (typeof GRADES)[number])}
                    >
                      {GRADES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={savingMark}
                  className="app-btn-primary w-full py-2.5 text-sm font-semibold rounded-lg"
                >
                  {savingMark ? "Publishing..." : "Publish mark"}
                </button>
              </form>
              {markStatus && <p className="text-xs text-[var(--success)] font-medium">{markStatus}</p>}
              {markError && (
                <p role="alert" className="text-xs text-[var(--danger)] font-medium">
                  {markError}
                </p>
              )}
            </section>

            <section className="lg:col-span-7 app-surface rounded-xl p-4 sm:p-5 space-y-3">
              <h2 className="text-base font-semibold">Recent marks ({marksList.length})</h2>
              {marksList.length === 0 ? (
                <p className="text-sm app-muted py-6">No marks published yet.</p>
              ) : (
                <div className="divide-y app-divider border-t app-divider max-h-[560px] overflow-y-auto">
                  {marksList.map((m) => (
                    <div key={m.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">
                          {m.code ? `${m.code} · ` : ""}
                          {m.subject}
                        </div>
                        <div className="text-xs app-muted font-mono-tabular">
                          {m.reg} · Sem {m.sem} · Int {m.internalMarks} / Exam {m.examMarks} ·{" "}
                          <span className="text-[var(--gold)] font-semibold">{m.grade}</span>
                        </div>
                      </div>

                      {confirmDeleteMark === m.id ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleDeleteMark(m.id)}
                            className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-[var(--danger)] text-white"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMark(null)}
                            className="app-btn-secondary px-2 py-1.5 text-xs rounded-md"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMark(m.id)}
                          aria-label={`Delete mark for ${m.subject}`}
                          className="app-btn-secondary w-9 h-9 grid place-items-center rounded-lg shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-5 sm:gap-6 items-start">
            <section className="lg:col-span-5 app-surface rounded-xl p-4 sm:p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold">Post announcement</h2>
                <p className="text-xs app-muted mt-0.5">
                  Broadcast exam dates, lab notices, or reminders to the student Home screen.
                </p>
              </div>
              <form onSubmit={handlePublishAnnouncement} className="space-y-3">
                {isMain ? (
                  <select
                    aria-label="Target department for announcement"
                    className="app-input w-full px-3.5 py-2 text-sm rounded-lg"
                    value={annDept}
                    onChange={(e) => setAnnDept(e.target.value)}
                  >
                    <option value="ALL">Entire College (All Departments)</option>
                    {Object.keys(DEPTS).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="app-input px-3.5 py-2 text-xs font-medium rounded-lg app-subtle flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[var(--gold)]" />
                    Visible to: {adminDept}
                  </div>
                )}
                <input
                  className="app-input w-full px-3.5 py-2 text-sm rounded-lg"
                  placeholder="Headline (e.g. Internal Assessment II Timetable)"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  required
                />
                <textarea
                  rows={5}
                  className="app-input w-full px-3.5 py-2.5 text-sm rounded-lg"
                  placeholder="Announcement details..."
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  required
                />
                <button
                  type="submit"
                  disabled={savingAnn}
                  className="app-btn-primary w-full py-2.5 text-sm font-semibold rounded-lg"
                >
                  {savingAnn ? "Posting..." : "Publish announcement"}
                </button>
              </form>
              {annStatus && <p className="text-xs text-[var(--success)] font-medium">{annStatus}</p>}
              {annError && (
                <p role="alert" className="text-xs text-[var(--danger)] font-medium">
                  {annError}
                </p>
              )}
            </section>

            <section className="lg:col-span-7 app-surface rounded-xl p-4 sm:p-5 space-y-3">
              <h2 className="text-base font-semibold">Live announcements ({annList.length})</h2>
              {annList.length === 0 ? (
                <p className="text-sm app-muted py-6">No announcements posted yet.</p>
              ) : (
                <div className="divide-y app-divider border-t app-divider max-h-[560px] overflow-y-auto">
                  {annList.map((a) => {
                    const canDeleteAnn = isMain || (a.dept !== null && a.dept !== undefined && a.dept === adminDept);
                    return (
                      <div key={a.id} className="py-3.5 flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold">{a.title}</span>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide border border-[var(--gold)]/45 bg-[var(--gold-soft)] text-[var(--ink)]">
                              {a.dept || "Entire College"}
                            </span>
                          </div>
                          <p className="text-xs app-muted leading-relaxed whitespace-pre-wrap">
                            {a.body}
                          </p>
                          <div className="text-[11px] app-muted">
                            Posted by {a.authorName}
                          </div>
                        </div>

                        {canDeleteAnn && (
                          confirmDeleteAnn === a.id ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleDeleteAnnouncement(a.id)}
                                className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-[var(--danger)] text-white"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAnn(null)}
                                className="app-btn-secondary px-2 py-1.5 text-xs rounded-md"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAnn(a.id)}
                              aria-label={`Delete ${a.title}`}
                              className="app-btn-secondary w-9 h-9 grid place-items-center rounded-lg shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Full Admin Student Record Control Modal */}
      {selectedStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Manage student record for ${selectedStudent.name}`}
          onClick={() => setSelectedStudent(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[92dvh] overflow-y-auto app-surface gold gold-card rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b app-divider pb-3.5 sm:pb-4">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold flex items-center gap-2">
                  <Shield className="w-5 h-5 text-[var(--gold)] shrink-0" />
                  Control Student Record
                </h2>
                <p className="text-xs app-muted mt-0.5 font-mono-tabular">
                  ID #{selectedStudent.id} · Joined {new Date(selectedStudent.createdAt).toLocaleDateString()} ·{" "}
                  {selectedStudent.authProvider === "password" ? "Email/Password" : "Google Sign-In"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                aria-label="Close student editor"
                className="app-btn-secondary w-9 h-9 grid place-items-center rounded-lg shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Live Student Snapshot Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
              <div className="rounded-lg app-subtle p-2.5 border app-divider">
                <div className="text-[10px] app-muted uppercase">Attendance</div>
                <div className="text-sm font-bold font-mono-tabular">
                  {detailLoading ? "…" : selectedStudent.attPct === null ? "—" : `${selectedStudent.attPct}%`}
                </div>
              </div>
              <div className="rounded-lg app-subtle p-2.5 border app-divider">
                <div className="text-[10px] app-muted uppercase">Study Time</div>
                <div className="text-sm font-bold font-mono-tabular">
                  {detailLoading ? "…" : formatDuration(selectedStudent.totalStudySeconds)}
                </div>
              </div>
              <div className="rounded-lg app-subtle p-2.5 border app-divider">
                <div className="text-[10px] app-muted uppercase">Notes</div>
                <div className="text-sm font-bold font-mono-tabular">{selectedStudent.notesCount}</div>
              </div>
              <div className="rounded-lg app-subtle p-2.5 border app-divider">
                <div className="text-[10px] app-muted uppercase">Tasks / Cards</div>
                <div className="text-sm font-bold font-mono-tabular">
                  {detailLoading ? "…" : `${selectedStudent.assignmentsCount} / ${selectedStudent.flashcardsCount}`}
                </div>
              </div>
              <div className="rounded-lg app-subtle p-2.5 border app-divider col-span-2 sm:col-span-1">
                <div className="text-[10px] app-muted uppercase">Quizzes / Marks</div>
                <div className="text-sm font-bold font-mono-tabular">
                  {detailLoading ? "…" : `${selectedStudent.quizAttemptsCount} / ${selectedStudent.marksCount}`}
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveStudentRecord} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3.5">
                <label className="text-xs font-semibold space-y-1">
                  <span>Full name</span>
                  <input
                    required
                    className="app-input w-full px-3 py-2 text-sm rounded-lg"
                    value={editForm.name}
                    onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                  />
                </label>
                <label className="text-xs font-semibold space-y-1">
                  <span>Gmail / Email</span>
                  <input
                    required
                    type="email"
                    className="app-input w-full px-3 py-2 text-sm rounded-lg"
                    value={editForm.email}
                    onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                  />
                </label>
                <label className="text-xs font-semibold space-y-1">
                  <span>Gender</span>
                  <select
                    className="app-input w-full px-3 py-2 text-sm rounded-lg"
                    value={editForm.gender}
                    onChange={(e) => setEditForm((f) => ({ ...f, gender: e.target.value }))}
                  >
                    <option value="">Not set</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Transgender">Transgender</option>
                  </select>
                </label>
                <label className="text-xs font-semibold space-y-1">
                  <span>Register number</span>
                  <input
                    required
                    className="app-input w-full px-3 py-2 text-sm rounded-lg font-mono-tabular"
                    value={editForm.reg}
                    onChange={(e) => setEditForm((f) => ({ ...f, reg: e.target.value.toUpperCase() }))}
                  />
                </label>
                <label className="text-xs font-semibold space-y-1">
                  <span>Phone number</span>
                  <input
                    className="app-input w-full px-3 py-2 text-sm rounded-lg font-mono-tabular"
                    value={editForm.phone}
                    onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                  />
                </label>
                <label className="text-xs font-semibold space-y-1">
                  <span>Department</span>
                  <select
                    disabled={!isMain}
                    className="app-input w-full px-3 py-2 text-sm rounded-lg"
                    value={editForm.dept}
                    onChange={(e) => setEditForm((f) => ({ ...f, dept: e.target.value }))}
                  >
                    <option value="">Not set</option>
                    {Object.keys(DEPTS).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="text-xs font-semibold space-y-1">
                    <span>Semester</span>
                    <select
                      className="app-input w-full px-2.5 py-2 text-sm rounded-lg"
                      value={editForm.sem}
                      onChange={(e) => setEditForm((f) => ({ ...f, sem: e.target.value }))}
                    >
                      <option value="">—</option>
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                        <option key={n} value={n}>
                          Sem {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-semibold space-y-1">
                    <span>Role</span>
                    <select
                      disabled={!isMain || selectedStudent.email === user.email}
                      className="app-input w-full px-2.5 py-2 text-sm rounded-lg"
                      value={editForm.role}
                      onChange={(e) =>
                        setEditForm((f) => ({
                          ...f,
                          role: e.target.value === "admin" ? "admin" : "student",
                        }))
                      }
                    >
                      <option value="student">Student</option>
                      <option value="admin">Admin</option>
                    </select>
                  </label>
                </div>
                {isMain && editForm.role === "admin" && (
                  <label className="text-xs font-semibold space-y-1 sm:col-span-2">
                    <span>Admin tier scope</span>
                    <select
                      disabled={selectedStudent.email === user.email}
                      className="app-input w-full px-3 py-2 text-sm rounded-lg"
                      value={editForm.adminScope}
                      onChange={(e) =>
                        setEditForm((f) => ({
                          ...f,
                          adminScope: e.target.value === "main" ? "main" : "department",
                        }))
                      }
                    >
                      <option value="department">Department Admin (isolated to selected department)</option>
                      <option value="main">Main Admin (Entire College)</option>
                    </select>
                  </label>
                )}
              </div>

              <div className="gold-line" />

              <div className="grid sm:grid-cols-3 gap-3">
                <label className="text-xs font-semibold space-y-1">
                  <span>Stay type</span>
                  <select
                    className="app-input w-full px-3 py-2 text-sm rounded-lg"
                    value={editForm.stayType}
                    onChange={(e) => setEditForm((f) => ({ ...f, stayType: e.target.value }))}
                  >
                    <option value="">Not set</option>
                    <option value="Day Scholar">Day Scholar</option>
                    <option value="Hostel">Hostel</option>
                    <option value="PG / Outside">PG / Outside</option>
                  </select>
                </label>
                <label className="text-xs font-semibold space-y-1">
                  <span>Blood group</span>
                  <input
                    className="app-input w-full px-3 py-2 text-sm rounded-lg"
                    value={editForm.bloodGroup}
                    onChange={(e) => setEditForm((f) => ({ ...f, bloodGroup: e.target.value }))}
                  />
                </label>
                <label className="text-xs font-semibold space-y-1">
                  <span>Target CGPA</span>
                  <input
                    className="app-input w-full px-3 py-2 text-sm rounded-lg font-mono-tabular"
                    value={editForm.targetCgpa}
                    onChange={(e) => setEditForm((f) => ({ ...f, targetCgpa: e.target.value }))}
                  />
                </label>
                <label className="text-xs font-semibold space-y-1">
                  <span>Guardian phone</span>
                  <input
                    className="app-input w-full px-3 py-2 text-sm rounded-lg font-mono-tabular"
                    value={editForm.guardianPhone}
                    onChange={(e) => setEditForm((f) => ({ ...f, guardianPhone: e.target.value }))}
                  />
                </label>
                <label className="text-xs font-semibold space-y-1">
                  <span>XP</span>
                  <input
                    type="number"
                    min={0}
                    className="app-input w-full px-3 py-2 text-sm rounded-lg font-mono-tabular"
                    value={editForm.xp}
                    onChange={(e) => setEditForm((f) => ({ ...f, xp: e.target.value }))}
                  />
                </label>
                <label className="text-xs font-semibold space-y-1">
                  <span>Daily goal (hrs)</span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    className="app-input w-full px-3 py-2 text-sm rounded-lg font-mono-tabular"
                    value={editForm.goal}
                    onChange={(e) => setEditForm((f) => ({ ...f, goal: e.target.value }))}
                  />
                </label>
                <label className="text-xs font-semibold space-y-1">
                  <span>Target exam date</span>
                  <input
                    type="date"
                    className="app-input w-full px-3 py-2 text-sm rounded-lg"
                    value={editForm.exam}
                    onChange={(e) => setEditForm((f) => ({ ...f, exam: e.target.value }))}
                  />
                </label>
                <label className="text-xs font-semibold space-y-1">
                  <span>Bedtime</span>
                  <input
                    type="time"
                    className="app-input w-full px-3 py-2 text-sm rounded-lg"
                    value={editForm.bed}
                    onChange={(e) => setEditForm((f) => ({ ...f, bed: e.target.value }))}
                  />
                </label>
                <label className="text-xs font-semibold space-y-1">
                  <span>Reset password (optional)</span>
                  <input
                    type="password"
                    minLength={6}
                    placeholder="Leave blank to keep"
                    className="app-input w-full px-3 py-2 text-sm rounded-lg"
                    value={editForm.newPassword}
                    onChange={(e) => setEditForm((f) => ({ ...f, newPassword: e.target.value }))}
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <label className="text-xs font-semibold space-y-1">
                  <span>Address</span>
                  <textarea
                    rows={2}
                    className="app-input w-full px-3 py-2 text-sm rounded-lg"
                    value={editForm.address}
                    onChange={(e) => setEditForm((f) => ({ ...f, address: e.target.value }))}
                  />
                </label>
                <label className="text-xs font-semibold space-y-1">
                  <span>Study bio / goal</span>
                  <textarea
                    rows={2}
                    className="app-input w-full px-3 py-2 text-sm rounded-lg"
                    value={editForm.bio}
                    onChange={(e) => setEditForm((f) => ({ ...f, bio: e.target.value }))}
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-5 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editForm.listed}
                    onChange={(e) => setEditForm((f) => ({ ...f, listed: e.target.checked }))}
                  />
                  Show on visitors list
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editForm.hide}
                    onChange={(e) => setEditForm((f) => ({ ...f, hide: e.target.checked }))}
                  />
                  Hide from leaderboard
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editForm.onboarded}
                    onChange={(e) => setEditForm((f) => ({ ...f, onboarded: e.target.checked }))}
                  />
                  Registration locked
                </label>
              </div>

              {editStatus && (
                <p className="text-xs font-semibold text-[var(--success)] inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  {editStatus}
                </p>
              )}
              {editError && (
                <p role="alert" className="text-xs font-semibold text-[var(--danger)]">
                  {editError}
                </p>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 pt-3 border-t app-divider">
                {selectedStudent.email !== user.email ? (
                  confirmDeleteStudent ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={editDeleting}
                        onClick={() => void handleDeleteStudentRecord()}
                        className="flex-1 sm:flex-none justify-center px-3 py-2.5 sm:py-2 rounded-lg text-xs font-semibold bg-[var(--danger)] text-white inline-flex items-center gap-1.5"
                      >
                        {editDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Confirm permanent delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteStudent(false)}
                        className="app-btn-secondary px-3 py-2.5 sm:py-2 rounded-lg text-xs font-semibold"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteStudent(true)}
                      className="app-btn-secondary w-full sm:w-auto justify-center px-3 py-2.5 sm:py-2 rounded-lg text-xs font-semibold text-[var(--danger)] inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete record
                    </button>
                  )
                ) : (
                  <span className="text-[11px] app-muted text-center sm:text-left">Active admin session</span>
                )}

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setSelectedStudent(null)}
                    className="app-btn-secondary flex-1 sm:flex-none justify-center px-4 py-2.5 sm:py-2 rounded-lg text-xs font-semibold"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={editSaving}
                    className="app-btn-primary flex-1 sm:flex-none justify-center px-5 py-2.5 sm:py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {editSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save all changes
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
