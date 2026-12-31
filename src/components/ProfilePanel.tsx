import { useRef, useState } from "react";
import { Camera, CheckCircle2, Lock, Loader2, RotateCcw, ShieldCheck, Sparkles } from "lucide-react";
import { AVATAR_PRESETS, UserAvatar } from "./Ic";
import { StudentIdCard } from "./StudentIdCard";
import { formatDuration } from "../lib/api";
import type { GenderOption, HomePayload } from "../types";

const STAY_OPTIONS = ["Day Scholar", "Hostel", "PG / Outside"];
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Unsupported image format."));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unavailable."));
        // Center-crop square
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.86));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export function ProfilePanel({
  home,
  onEdit,
  onSave,
}: {
  home: HomePayload;
  onEdit: () => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const { me, xp, study, att, ready } = home;

  const [sem, setSem] = useState(me.sem ? String(me.sem) : "");
  const [exam, setExam] = useState(me.exam ?? "");
  const [goal, setGoal] = useState(String(me.goal || 2));
  const [bed, setBed] = useState(me.bed ?? "23:00");
  const [stayType, setStayType] = useState(me.stayType ?? "");
  const [bloodGroup, setBloodGroup] = useState(me.bloodGroup ?? "");
  const [targetCgpa, setTargetCgpa] = useState(me.targetCgpa ?? "");
  const [guardianPhone, setGuardianPhone] = useState(me.guardianPhone ?? "");
  const [address, setAddress] = useState(me.address ?? "");
  const [bio, setBio] = useState(me.bio ?? "");
  const [saving, setSaving] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoMsg, setLogoMsg] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function updateLogo(nextUrl: string | null) {
    setLogoBusy(true);
    setLogoMsg("");
    setError("");
    try {
      await onSave({ avatarUrl: nextUrl });
      setLogoMsg(nextUrl ? "Student logo updated!" : "Reset to default logo.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update logo.");
    } finally {
      setLogoBusy(false);
    }
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Choose a PNG, JPG, or WebP image for your logo.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be smaller than 5 MB.");
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file);
      await updateLogo(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process image.");
    }
  }

  const completionFields = [
    sem,
    exam,
    goal,
    bed,
    stayType,
    bloodGroup,
    targetCgpa,
    guardianPhone,
    address,
    bio,
  ];
  const filledCount = completionFields.filter((v) => String(v || "").trim().length > 0).length;
  const completionPct = Math.round((filledCount / completionFields.length) * 100);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus("");
    setError("");
    try {
      await onSave({
        sem: sem ? Number(sem) : null,
        exam: exam || null,
        goal: Number(goal),
        bed: bed || null,
        stayType: stayType || null,
        bloodGroup: bloodGroup || null,
        targetCgpa: targetCgpa || null,
        guardianPhone: guardianPhone || null,
        address: address || null,
        bio: bio || null,
      });
      setStatus("Profile details saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile details.");
    } finally {
      setSaving(false);
    }
  }

  const lockedFields: Array<[string, string]> = [
    ["Full name", me.name || "—"],
    ["Gender", me.gender || "Not set"],
    ["Gmail / Email", me.email || "Linked via Google"],
    ["Password", me.authProvider === "password" ? "•••••••• (Encrypted)" : "Managed by Google Sign-In"],
    ["Register number", me.reg || "—"],
    ["Phone number", me.phone || "Not recorded"],
    ["Department", me.dept || "Not set"],
  ];

  const statsGroups: Array<[string, Array<[string, string | number]>]> = [
    [
      "Progress snapshot",
      [
        ["Level", `Lv. ${xp.level}`],
        ["Total XP", xp.total],
        ["Current streak", `${study.streak} days`],
        ["Total study time", formatDuration(study.allSeconds)],
        ["This week", formatDuration(study.weekSeconds)],
        ["Saved notes", home.notesCount],
        ["Top questions ready", `${ready.done} / ${ready.total}`],
      ],
    ],
    [
      "Attendance summary",
      [
        ["Percentage", att.pct === null ? "Not marked" : `${att.pct}%`],
        ["Classes present", `${att.came} / ${att.held}`],
        ["Minimum required", `${att.min}%`],
        ["Residence", me.stayType || "Not set"],
        ["Target CGPA", me.targetCgpa || "Not set"],
        ["Sign-in method", me.authProvider === "password" ? "Email & Password" : "Google Account"],
      ],
    ],
  ];

  return (
    <div className="space-y-5">
      {/* Header card */}
      <section className="app-surface gold gold-card gold-shimmer-card rounded-2xl p-4 sm:p-6 overflow-hidden relative">
        <div className="gold-line-top gold-line-animated" />
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-center text-center sm:text-left gap-4 sm:gap-5">
          <div className="relative group shrink-0">
            <span className="avatar-ring">
              <UserAvatar
                name={me.name}
                gender={me.gender}
                avatarUrl={me.avatarUrl}
                variant="profile"
                sizeClass="w-24 h-24"
                textClass="text-2xl"
              />
            </span>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void handleLogoUpload(e)}
            />
            <button
              type="button"
              disabled={logoBusy}
              onClick={() => fileRef.current?.click()}
              aria-label="Upload custom student logo"
              className="absolute right-0 bottom-0 w-9 h-9 rounded-full app-btn-primary grid place-items-center shadow-lg"
            >
              {logoBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
            </button>
          </div>
          <div className="w-full flex-1 min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold break-words">{me.name}</h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border border-[var(--gold)]/50 text-[var(--gold)] bg-[var(--gold-soft)]">
                <ShieldCheck className="w-3.5 h-3.5" /> Verified
              </span>
            </div>
            <p className="app-muted text-sm font-mono-tabular">
              {me.reg} · {me.dept || "Engineering"} {me.sem ? `· Sem ${me.sem}` : ""}
            </p>
            <div className="pt-2 max-w-sm mx-auto sm:mx-0">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium app-muted">Profile completion</span>
                <span className="font-mono-tabular font-semibold text-[var(--gold)]">
                  {completionPct}% ({filledCount}/{completionFields.length})
                </span>
              </div>
              <div className="xp-track gold-track">
                <div style={{ width: `${completionPct}%` }} />
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onEdit}
            className="app-btn-secondary gold-outline w-full sm:w-auto justify-center px-4 py-2.5 sm:py-2 rounded-lg text-sm font-semibold shrink-0"
          >
            Display &amp; Settings
          </button>
        </div>

        {/* Custom Student Logo Picker */}
        <div className="mt-5 pt-4 border-t app-divider space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[var(--gold)]" />
              Change Student Logo / Avatar
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={logoBusy}
                onClick={() => fileRef.current?.click()}
                className="app-btn-secondary gold-outline px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5" />
                Upload photo
              </button>
              {me.avatarUrl && (
                <button
                  type="button"
                  disabled={logoBusy}
                  onClick={() => void updateLogo(null)}
                  className="app-btn-secondary px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Default
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {AVATAR_PRESETS.map(({ id, label, Icon }) => {
              const active = me.avatarUrl === id;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={logoBusy}
                  onClick={() => void updateLogo(id)}
                  className={`px-3 py-2.5 sm:py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-all cursor-pointer ${
                    active
                      ? "app-btn-primary border-[var(--gold)] scale-[1.03]"
                      : "app-subtle app-divider hover:border-[var(--gold)]"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              );
            })}
            {logoMsg && (
              <span role="status" className="text-xs font-semibold text-[var(--success)] ml-1">
                {logoMsg}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Locked identity details */}
      <section className="app-surface rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold flex items-center gap-2">
              <Lock className="w-4 h-4 text-[var(--gold)]" />
              Locked Account Identity
            </h3>
            <p className="text-xs app-muted mt-0.5">
              Name, Gmail, password, register number, phone number, and department are locked after registration.
            </p>
          </div>
          <span className="text-[11px] font-semibold app-muted border app-divider rounded-md px-2.5 py-1 inline-flex items-center gap-1">
            <Lock className="w-3 h-3" /> Read-only
          </span>
        </div>

        <div className="gold-line" />

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {lockedFields.map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl p-3.5 app-subtle border app-divider flex flex-col gap-1"
            >
              <span className="text-[11px] font-semibold app-muted flex items-center gap-1.5 uppercase tracking-wider">
                <Lock className="w-3 h-3 text-[var(--gold)]" />
                {label}
              </span>
              <span className="text-sm font-medium break-all font-mono-tabular">{value}</span>
            </div>
          ))}
        </div>

        <div className="rounded-xl p-3.5 border border-[var(--gold)]/45 bg-[var(--gold-soft)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[var(--gold)]">Gender Selection &amp; ID Card Theme</p>
            <p className="text-[11px] app-muted mt-0.5">
              Switch between Male, Female, or Transgender anytime to update your portrait and Neon Student ID Card layout.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {(["Male", "Female", "Transgender"] as GenderOption[]).map((g) => {
              const active = me.gender === g;
              return (
                <button
                  key={g}
                  type="button"
                  disabled={logoBusy}
                  onClick={() => void onSave({ gender: g })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                    active
                      ? "app-btn-primary border-[var(--gold)] scale-[1.03]"
                      : "app-btn-secondary gold-outline"
                  }`}
                >
                  {g}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Digital Student ID Card Showcase */}
      <section className="app-surface gold gold-card rounded-2xl p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-md">
            <h3 className="text-base font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--gold)]" />
              Official Digital Student ID Card
            </h3>
            <p className="text-xs app-muted leading-relaxed">
              Your personalized LICET X LEARN ID card adapts to your profile photo, department, semester year, register number, and verification QR code. Click the card once to flip between Front &amp; Back, drag to inspect it, or use the small download icon to save it as a high-res PNG.
            </p>
          </div>
          <div className="flex justify-center">
            <StudentIdCard me={me} />
          </div>
        </div>
      </section>

      {/* Extra editable profile questionnaire */}
      <section className="app-surface gold rounded-2xl p-4 sm:p-6">
        <div className="mb-4">
          <h3 className="text-base font-semibold">Complete Your Student Profile</h3>
          <p className="text-xs app-muted mt-0.5">
            Help personalize your study roadmap, emergency info, and campus tracker. These fields can be updated anytime.
          </p>
        </div>

        <form onSubmit={save} className="space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <label className="block text-xs font-semibold space-y-1">
              <span>Current semester</span>
              <select
                className="app-input w-full rounded-lg px-3 py-2.5 text-sm"
                value={sem}
                onChange={(e) => {
                  setSem(e.target.value);
                  setStatus("");
                }}
              >
                <option value="">Select semester</option>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>
                    Semester {n}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold space-y-1">
              <span>Target exam date</span>
              <input
                type="date"
                className="app-input w-full rounded-lg px-3 py-2.5 text-sm"
                value={exam}
                onChange={(e) => {
                  setExam(e.target.value);
                  setStatus("");
                }}
              />
            </label>

            <label className="block text-xs font-semibold space-y-1">
              <span>Daily study goal</span>
              <select
                className="app-input w-full rounded-lg px-3 py-2.5 text-sm"
                value={goal}
                onChange={(e) => {
                  setGoal(e.target.value);
                  setStatus("");
                }}
              >
                {[1, 2, 3, 4, 5, 6].map((h) => (
                  <option key={h} value={h}>
                    {h} {h === 1 ? "hour / day" : "hours / day"}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold space-y-1">
              <span>Target bedtime</span>
              <input
                type="time"
                className="app-input w-full rounded-lg px-3 py-2.5 text-sm"
                value={bed}
                onChange={(e) => {
                  setBed(e.target.value);
                  setStatus("");
                }}
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <label className="block text-xs font-semibold space-y-1">
              <span>Stay type</span>
              <select
                className="app-input w-full rounded-lg px-3 py-2.5 text-sm"
                value={stayType}
                onChange={(e) => {
                  setStayType(e.target.value);
                  setStatus("");
                }}
              >
                <option value="">Choose option</option>
                {STAY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold space-y-1">
              <span>Blood group</span>
              <select
                className="app-input w-full rounded-lg px-3 py-2.5 text-sm"
                value={bloodGroup}
                onChange={(e) => {
                  setBloodGroup(e.target.value);
                  setStatus("");
                }}
              >
                <option value="">Select group</option>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold space-y-1">
              <span>Target CGPA</span>
              <input
                type="text"
                maxLength={10}
                placeholder="e.g. 9.0"
                className="app-input w-full rounded-lg px-3 py-2.5 text-sm font-mono-tabular"
                value={targetCgpa}
                onChange={(e) => {
                  setTargetCgpa(e.target.value);
                  setStatus("");
                }}
              />
            </label>

            <label className="block text-xs font-semibold space-y-1">
              <span>Guardian / emergency phone</span>
              <input
                type="tel"
                maxLength={20}
                placeholder="+91 98765 00000"
                className="app-input w-full rounded-lg px-3 py-2.5 text-sm font-mono-tabular"
                value={guardianPhone}
                onChange={(e) => {
                  setGuardianPhone(e.target.value);
                  setStatus("");
                }}
              />
            </label>
          </div>

          <div className="grid md:grid-cols-2 gap-3.5">
            <label className="block text-xs font-semibold space-y-1">
              <span>Residential / hostel address</span>
              <textarea
                rows={3}
                maxLength={300}
                placeholder="Street, area, city, PIN code..."
                className="app-input w-full rounded-lg px-3 py-2.5 text-sm"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  setStatus("");
                }}
              />
            </label>

            <label className="block text-xs font-semibold space-y-1">
              <span>Short study goal / bio</span>
              <textarea
                rows={3}
                maxLength={240}
                placeholder="e.g. Preparing for placements & aiming for distinction in Algorithms..."
                className="app-input w-full rounded-lg px-3 py-2.5 text-sm"
                value={bio}
                onChange={(e) => {
                  setBio(e.target.value);
                  setStatus("");
                }}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="app-btn-primary w-full sm:w-auto justify-center px-5 py-2.5 rounded-lg text-sm font-semibold inline-flex items-center gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save profile details
            </button>
            {status && (
              <span role="status" className="text-xs font-semibold text-[var(--success)] inline-flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                {status}
              </span>
            )}
            {error && (
              <span role="alert" className="text-xs font-semibold text-[var(--danger)]">
                {error}
              </span>
            )}
          </div>
        </form>
      </section>

      <div className="grid md:grid-cols-2 gap-4">
        {statsGroups.map(([title, rows]) => (
          <section key={title} className="app-surface rounded-2xl p-4 sm:p-5">
            <h3 className="font-semibold mb-2 text-sm">{title}</h3>
            <dl className="divide-y app-divider text-sm">
              {rows.map(([k, v]) => (
                <div key={k} className="py-2 flex justify-between gap-4">
                  <dt className="app-muted">{k}</dt>
                  <dd className="text-right font-medium font-mono-tabular">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>
  );
}
