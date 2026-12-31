import React, { useEffect, useState } from "react";
import { Building2, Check, Globe2, Plus, Trash2 } from "lucide-react";
import { api, todayLocalDate } from "../lib/api";
import { parseSemesterSubjects } from "../shared/syllabus";
import { SkeletonRows } from "./SystemLoader";
import type {
  AssignmentItem,
  AssignmentsResponse,
  DeptAssignmentItem,
  HomePayload,
} from "../types";

export function AssignmentsPanel({
  home,
  onXpToast,
  onRefreshHome,
}: {
  home: HomePayload;
  onXpToast: (msg: string) => void;
  onRefreshHome: () => void;
}) {
  const [items, setItems] = useState<AssignmentItem[]>([]);
  const [assignedItems, setAssignedItems] = useState<DeptAssignmentItem[]>([]);
  const [filter, setFilter] = useState<"all" | "pending" | "done">("pending");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const deptSubjects =
    home.me.dept && home.me.sem
      ? parseSemesterSubjects(home.me.dept, home.me.sem).map((s) => s.title)
      : [];

  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState(deptSubjects[0] || "General");
  const [dueDate, setDueDate] = useState(todayLocalDate());
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");

  useEffect(() => {
    setLoading(true);
    api<AssignmentsResponse | AssignmentItem[]>("/assignments")
      .then((res) => {
        if (Array.isArray(res)) {
          setItems(res);
          setAssignedItems([]);
        } else {
          setItems(res.personal || []);
          setAssignedItems(res.assigned || []);
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load assignments."))
      .finally(() => setLoading(false));
  }, []);

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setError("");
    setBusy(true);
    try {
      const created = await api<AssignmentItem>("/assignments", {
        body: { title, subject, dueDate, priority },
      });
      setItems((prev) => [created, ...prev]);
      setTitle("");
      onRefreshHome();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add task.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleItem(item: AssignmentItem) {
    const res = await api<{ item: AssignmentItem; xpEarned: number }>(
      `/assignments/${item.id}`,
      { method: "PATCH", body: { done: !item.done } }
    );
    setItems((prev) => prev.map((x) => (x.id === item.id ? res.item : x)));
    if (res.xpEarned > 0) onXpToast(`Quest cleared: +${res.xpEarned} XP`);
    onRefreshHome();
  }

  async function toggleAssignedItem(item: DeptAssignmentItem) {
    const res = await api<{ item: DeptAssignmentItem; xpEarned: number }>(
      `/assignments/assigned/${item.id}`,
      { method: "PATCH", body: { done: !item.done } }
    );
    setAssignedItems((prev) => prev.map((x) => (x.id === item.id ? res.item : x)));
    if (res.xpEarned > 0) onXpToast(`Department task cleared: +${res.xpEarned} XP`);
    onRefreshHome();
  }

  async function deleteItem(id: number) {
    await api(`/assignments/${id}`, { method: "DELETE" });
    setItems((prev) => prev.filter((x) => x.id !== id));
    onRefreshHome();
  }

  const today = todayLocalDate();
  const visiblePersonal = items.filter((item) =>
    filter === "all" ? true : filter === "pending" ? !item.done : item.done
  );
  const visibleAssigned = assignedItems.filter((item) =>
    filter === "all" ? true : filter === "pending" ? !item.done : Boolean(item.done)
  );
  const pendingCount =
    items.filter((i) => !i.done).length + assignedItems.filter((i) => !i.done).length;
  const doneCount =
    items.filter((i) => i.done).length + assignedItems.filter((i) => Boolean(i.done)).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Assignments &amp; Deadlines</h1>
          <p className="text-xs app-muted mt-1">
            {home.me.dept ? `${home.me.dept} · ` : ""}
            {pendingCount} pending · {doneCount} completed · +15 XP per finished task
          </p>
        </div>
        <div className="w-full sm:w-auto grid grid-cols-3 sm:flex gap-1 p-1 rounded-lg app-subtle">
          {(
            [
              ["pending", `Pending (${pendingCount})`],
              ["done", `Done (${doneCount})`],
              ["all", "All"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilter(val)}
              className={`px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                filter === val
                  ? "bg-[var(--surface)] text-[var(--ink)] shadow-sm"
                  : "app-muted hover:text-[var(--ink)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Department & College-wide Admin Assignments */}
      {!loading && visibleAssigned.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">
              Assigned by Department &amp; College ({visibleAssigned.length})
            </h2>
            <span className="text-[11px] app-muted">
              Only tasks for {home.me.dept || "your department"} &amp; college-wide notices
            </span>
          </div>
          <div className="app-surface rounded-lg divide-y app-divider border border-[var(--gold)]/30">
            {visibleAssigned.map((item) => {
              const overdue = !item.done && item.dueDate < today;
              const priorityColor =
                item.priority === "high"
                  ? "text-[var(--danger)]"
                  : item.priority === "medium"
                    ? "text-[var(--warn)]"
                    : "app-muted";
              return (
                <div
                  key={`assigned-${item.id}`}
                  className="px-4 py-3.5 flex items-start gap-3 hover:bg-[var(--surface-subtle)]/40"
                >
                  <button
                    type="button"
                    aria-label={item.done ? "Mark assigned task pending" : "Mark assigned task complete"}
                    onClick={() => void toggleAssignedItem(item)}
                    className={`mt-0.5 w-8 h-8 sm:w-6 sm:h-6 rounded flex items-center justify-center border shrink-0 transition-colors ${
                      item.done
                        ? "bg-[var(--success)] border-[var(--success)] text-white"
                        : "border-[var(--gold)]/60 hover:border-[var(--accent)]"
                    }`}
                  >
                    {item.done && <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={`text-sm font-semibold ${item.done ? "line-through app-muted" : ""}`}>
                        {item.title}
                      </p>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-[var(--gold-soft)] text-[var(--gold)]">
                        {item.dept ? (
                          <>
                            <Building2 className="w-3 h-3" />
                            {item.dept}
                          </>
                        ) : (
                          <>
                            <Globe2 className="w-3 h-3" />
                            Entire College
                          </>
                        )}
                      </span>
                    </div>
                    {item.description && (
                      <p className="text-xs app-muted mt-1 leading-relaxed">{item.description}</p>
                    )}
                    <p className="text-xs app-muted mt-1">
                      <span>{item.subject}</span>
                      {item.sem && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>Sem {item.sem}</span>
                        </>
                      )}
                      <span aria-hidden="true"> · </span>
                      <span className={`font-mono-tabular ${overdue ? "text-[var(--danger)] font-semibold" : ""}`}>
                        Due {item.dueDate}
                        {overdue ? " (Overdue)" : ""}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span className={`capitalize font-medium ${priorityColor}`}>
                        {item.priority} priority
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>
                        Assigned by {item.assignedBy} ({item.assignedByRole === "main" ? "Main Admin" : "Dept Admin"})
                      </span>
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Personal Task Form */}
      <form onSubmit={addItem} className="app-surface rounded-lg p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-semibold">Add a personal study task or lab record</h2>
        <div className="grid sm:grid-cols-12 gap-3">
          <input
            className="sm:col-span-4 app-input px-3 py-2 text-sm rounded-lg"
            placeholder="Task title (e.g. DBMS Lab Record 4)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <input
            className="sm:col-span-3 app-input px-3 py-2 text-sm rounded-lg"
            list="assign-subjects"
            placeholder="Subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
          <datalist id="assign-subjects">
            {deptSubjects.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <input
            type="date"
            aria-label="Due date"
            className="sm:col-span-2 app-input px-3 py-2 text-sm rounded-lg"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <select
            aria-label="Priority"
            className="sm:col-span-1 app-input px-2 py-2 text-sm rounded-lg"
            value={priority}
            onChange={(e) => setPriority(e.target.value as "low" | "medium" | "high")}
          >
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <button
            type="submit"
            disabled={busy}
            className="sm:col-span-2 app-btn-primary px-3 py-2 text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-1"
          >
            <Plus className="w-4 h-4" /> Add
          </button>
        </div>
        {error && (
          <p role="alert" className="text-xs text-[var(--danger)] font-medium">
            {error}
          </p>
        )}
      </form>

      {loading ? (
        <SkeletonRows count={3} />
      ) : visiblePersonal.length === 0 && visibleAssigned.length === 0 ? (
        <div className="app-surface rounded-lg p-8 text-center">
          <p className="font-semibold">Nothing in this queue</p>
          <p className="text-xs app-muted mt-1">
            Add assignments, mini-project milestones, or lab submissions to keep track of deadlines.
          </p>
        </div>
      ) : visiblePersonal.length > 0 ? (
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold app-muted">
            Personal Study Tasks ({visiblePersonal.length})
          </h2>
          <div className="app-surface rounded-lg divide-y app-divider">
            {visiblePersonal.map((item) => {
              const overdue = !item.done && item.dueDate < today;
              const priorityColor =
                item.priority === "high"
                  ? "text-[var(--danger)]"
                  : item.priority === "medium"
                    ? "text-[var(--warn)]"
                    : "app-muted";
              return (
                <div
                  key={item.id}
                  className="px-4 py-3.5 flex items-center gap-3 hover:bg-[var(--surface-subtle)]/40"
                >
                  <button
                    type="button"
                    aria-label={item.done ? "Mark pending" : "Mark complete"}
                    onClick={() => void toggleItem(item)}
                    className={`w-8 h-8 sm:w-6 sm:h-6 rounded flex items-center justify-center border shrink-0 transition-colors ${
                      item.done
                        ? "bg-[var(--success)] border-[var(--success)] text-white"
                        : "border-[var(--border-hairline)] hover:border-[var(--accent)]"
                    }`}
                  >
                    {item.done && <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-medium ${item.done ? "line-through app-muted" : ""}`}>
                      {item.title}
                    </p>
                    <p className="text-xs app-muted mt-0.5">
                      <span>{item.subject}</span>
                      <span aria-hidden="true"> · </span>
                      <span className={`font-mono-tabular ${overdue ? "text-[var(--danger)] font-semibold" : ""}`}>
                        Due {item.dueDate}
                        {overdue ? " (Overdue)" : ""}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span className={`capitalize font-medium ${priorityColor}`}>
                        {item.priority} priority
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${item.title}`}
                    onClick={() => void deleteItem(item.id)}
                    className="w-9 h-9 grid place-items-center rounded-lg app-muted hover:text-[var(--danger)] shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
