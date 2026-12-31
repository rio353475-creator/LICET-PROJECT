import {
  Bell,
  BookOpen,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  Clock,
  Crown,
  Droplets,
  FileQuestion,
  Flame,
  Gamepad2,
  GraduationCap,
  Home,
  Info,
  Languages,
  Layers,
  LayoutDashboard,
  Megaphone,
  NotebookPen,
  Rocket,
  Shield,
  Sparkles,
  Star,
  Target,
  Trophy,
  UserRound,
  Zap,
} from "lucide-react";
import type { GenderOption } from "../types";

export const FEMALE_AVATAR_SRC = "/assets/aistudio/Neon_Pink_Cherry_Blossom_Portrait_d2f17d1a.png";
export const MALE_AVATAR_SRC = "/assets/aistudio/Neon_Moonlit_Anime_Avatar_3dee5f05.png";

const map = {
  home: Home,
  dashboard: LayoutDashboard,
  attendance: CheckSquare,
  marks: Trophy,
  syllabus: BookOpen,
  papers: FileQuestion,
  practice: Gamepad2,
  quests: Star,
  ai: Sparkles,
  about: Info,
  profile: UserRound,
  planner: CalendarDays,
  assignments: ClipboardList,
  flashcards: Layers,
  notes: NotebookPen,
  shield: Shield,
  bolt: Zap,
  flame: Flame,
  clock: Clock,
  trophy: Target,
  water: Droplets,
  crown: Crown,
  bell: Bell,
  megaphone: Megaphone,
  translate: Languages,
};

export type IcName = keyof typeof map;

/** Uploaded neon-purple sprite tiles — displayed ONLY in Gamer (dark) mode via CSS. */
const GAMER_SPRITE: Partial<Record<IcName, string>> = {
  home: "/assets/gamer-icons/home.png",
  dashboard: "/assets/gamer-icons/dashboard.png",
  syllabus: "/assets/gamer-icons/syllabus.png",
  papers: "/assets/gamer-icons/papers.png",
  flashcards: "/assets/gamer-icons/flashcards.png",
  assignments: "/assets/gamer-icons/assignments.png",
  notes: "/assets/gamer-icons/notes.png",
  practice: "/assets/gamer-icons/practice.png",
  ai: "/assets/gamer-icons/ai.png",
  translate: "/assets/gamer-icons/translate.png",
  quests: "/assets/gamer-icons/quests.png",
  planner: "/assets/gamer-icons/planner.png",
  attendance: "/assets/gamer-icons/attendance.png",
  marks: "/assets/gamer-icons/marks.png",
  profile: "/assets/gamer-icons/profile.png",
  about: "/assets/gamer-icons/about.png",
};

/** Dual-theme icon: neon-purple sprite tiles in Gamer mode, custom pink & dark-blue vector icons in Learner mode. */
export function Ic({ n, lg }: { n: IcName; lg?: boolean }) {
  const Icon = map[n];
  const sprite = GAMER_SPRITE[n];

  return (
    <span className={`ic ic-${n} ${lg ? "ic-lg" : ""} ${sprite ? "ic-has-sprite" : ""}`} aria-hidden="true">
      {sprite && (
        <img
          src={sprite}
          alt=""
          loading="lazy"
          decoding="async"
          className="ic-gamer-img"
        />
      )}
      <span className="ic-vector">
        <Icon strokeWidth={2} />
      </span>
    </span>
  );
}

export const AVATAR_PRESETS = [
  { id: "preset:person", label: "Person Avatar", Icon: UserRound },
  { id: "preset:crown", label: "Crown", Icon: Crown },
  { id: "preset:scholar", label: "Scholar", Icon: GraduationCap },
  { id: "preset:spark", label: "Spark", Icon: Sparkles },
  { id: "preset:shield", label: "Shield", Icon: Shield },
  { id: "preset:rocket", label: "Rocket", Icon: Rocket },
  { id: "preset:flame", label: "Flame", Icon: Flame },
] as const;

const PRESET_MAP = new Map<string, (typeof AVATAR_PRESETS)[number]["Icon"]>(
  AVATAR_PRESETS.map((p) => [p.id, p.Icon])
);

/**
 * Clean person-like SVG avatar with inline CSS gradient container (no duplicate SVG <defs> IDs,
 * so it never disappears when another avatar sits inside a hidden mobile sidebar).
 */
export function PersonAvatarArt({ label }: { label: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      className="w-full h-full flex items-center justify-center rounded-full overflow-hidden relative"
      style={{
        background:
          "radial-gradient(circle at 50% 35%, #7c3aed 0%, #3b0764 58%, #090314 100%)",
        boxShadow: "inset 0 0 0 2px rgba(216, 180, 254, 0.45)",
      }}
    >
      <svg viewBox="0 0 120 120" className="w-full h-full block" aria-hidden="true">
        <circle cx="60" cy="44" r="19" fill="#f3e8ff" />
        <path
          d="M25 106 C27 81, 42 70, 60 70 C78 70, 93 81, 95 106 Z"
          fill="#e9d5ff"
        />
        <circle cx="60" cy="44" r="19" fill="#fde68a" fillOpacity="0.22" />
      </svg>
    </span>
  );
}

/** Resolve default avatar photo path when user has not uploaded a custom image. */
export function getGenderAvatarSrc(gender?: GenderOption | null): string | null {
  if (gender === "Female") return FEMALE_AVATAR_SRC;
  if (gender === "Male") return MALE_AVATAR_SRC;
  return null;
}

/** Customizable student logo/avatar: custom upload -> preset -> gender portrait -> clean person-like avatar. */
export function UserAvatar({
  name,
  gender,
  avatarUrl,
  sizeClass = "w-9 h-9",
  textClass: _textClass = "text-xs",
}: {
  name: string;
  gender?: GenderOption | null;
  avatarUrl?: string | null;
  sizeClass?: string;
  textClass?: string;
  variant?: "main" | "profile";
}) {
  if (avatarUrl && avatarUrl.startsWith("data:image/")) {
    return (
      <span className={`user-avatar-shell ${sizeClass} aspect-square rounded-full overflow-hidden shrink-0 inline-flex items-center justify-center leading-none bg-[var(--surface-subtle)]`}>
        <img src={avatarUrl} alt={name} className="block w-full h-full object-cover object-center rounded-full" />
      </span>
    );
  }

  if (avatarUrl === "preset:person") {
    return (
      <span className={`user-avatar-shell ${sizeClass} aspect-square rounded-full overflow-hidden shrink-0 inline-flex items-center justify-center leading-none`}>
        <PersonAvatarArt label={`${name} person avatar`} />
      </span>
    );
  }

  const PresetIcon = avatarUrl ? PRESET_MAP.get(avatarUrl) : undefined;
  if (PresetIcon) {
    return (
      <span className={`user-avatar-shell avatar-preset-badge ${sizeClass} aspect-square rounded-full overflow-hidden shrink-0 inline-flex items-center justify-center leading-none`}>
        <PresetIcon className="w-[52%] h-[52%] block" strokeWidth={2} />
      </span>
    );
  }

  const genderSrc = getGenderAvatarSrc(gender);
  if (genderSrc) {
    return (
      <span className={`user-avatar-shell ${sizeClass} aspect-square rounded-full overflow-hidden shrink-0 inline-flex items-center justify-center leading-none bg-[#090314]`}>
        <img src={genderSrc} alt={name} className="block w-full h-full object-cover object-center rounded-full" />
      </span>
    );
  }

  // Transgender or unset gender -> crisp person-like avatar
  return (
    <span className={`user-avatar-shell ${sizeClass} aspect-square rounded-full overflow-hidden shrink-0 inline-flex items-center justify-center leading-none`}>
      <PersonAvatarArt label={`${name} avatar`} />
    </span>
  );
}
