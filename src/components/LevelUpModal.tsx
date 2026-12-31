import { useEffect, useRef, useState } from "react";
import { ArrowRight, Play, SkipForward, Sparkles, Volume2, VolumeX, X } from "lucide-react";
import { titleOf } from "./HomePanel";
import { RankCrest } from "./SystemWindow";

const RANK_EVOLUTION_VIDEO = "/assets/aistudio/Rank_Evolution_E_to_D__1__5c5cd805.mp4";
const RANKS = ["E", "D", "C", "B", "A", "S"] as const;
const getRankIndex = (level: number) => Math.min(5, Math.floor((Math.max(1, level) - 1) / 3));

export function readSoundEnabled(): boolean {
  try {
    return localStorage.getItem("pyqSoundEnabled") !== "0";
  } catch {
    return true;
  }
}

export function saveSoundEnabled(enabled: boolean) {
  try {
    localStorage.setItem("pyqSoundEnabled", enabled ? "1" : "0");
  } catch {
    // ignore storage errors
  }
}

function playLevelUpSound(isRankUp: boolean) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = isRankUp
      ? [392, 523.25, 659.25, 783.99, 1046.5]
      : [440, 554.37, 659.25, 880];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === notes.length - 1 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.085);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.085);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.085 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.085 + (idx === notes.length - 1 ? 0.9 : 0.45));

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.085);
      osc.stop(now + idx * 0.085 + 1.0);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1800);
  } catch {
    // audio blocked or unsupported
  }
}

type LevelUpModalProps = {
  fromLevel: number;
  toLevel: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onClose: () => void;
};

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;
  shape: "circle" | "diamond";
};

export function LevelUpModal({
  fromLevel,
  toLevel,
  soundEnabled,
  onToggleSound,
  onClose,
}: LevelUpModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const oldRankIdx = getRankIndex(fromLevel);
  const newRankIdx = getRankIndex(toLevel);
  const oldRank = RANKS[oldRankIdx];
  const newRank = RANKS[newRankIdx];
  const isRankUp = newRankIdx > oldRankIdx;
  const isSRank = newRank === "S";
  const levelDiff = Math.max(1, toLevel - fromLevel);

  // Show the cinematic evolution video first whenever advancing to the next rank
  const [phase, setPhase] = useState<"video" | "card">(isRankUp ? "video" : "card");
  const [videoMuted, setVideoMuted] = useState(!soundEnabled);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoBlocked, setVideoBlocked] = useState(false);

  useEffect(() => {
    setVideoMuted(!soundEnabled);
    if (videoRef.current) {
      videoRef.current.muted = !soundEnabled;
    }
  }, [soundEnabled]);

  useEffect(() => {
    if (phase !== "video") return;
    const vid = videoRef.current;
    if (!vid) return;
    vid.currentTime = 0;
    vid.muted = !soundEnabled;
    const playAttempt = vid.play();
    if (playAttempt && typeof playAttempt.catch === "function") {
      playAttempt.catch(() => {
        // Mobile/browser autoplay with audio blocked — fall back to muted autoplay cleanly
        vid.muted = true;
        setVideoMuted(true);
        vid.play().catch(() => {
          setVideoBlocked(true);
        });
      });
    }
  }, [phase, soundEnabled]);

  useEffect(() => {
    if (phase === "card" && soundEnabled) {
      playLevelUpSound(isRankUp);
    }
  }, [phase, soundEnabled, isRankUp]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (phase !== "card") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;

    const handleResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
    };
    window.addEventListener("resize", handleResize);

    const palette = isRankUp || isSRank
      ? ["#f5c14d", "#fde047", "#38bdf8", "#7dd3fc", "#ffffff"]
      : ["#38bdf8", "#7dd3fc", "#60a5fa", "#f5c14d", "#ffffff"];

    const particles: Particle[] = [];
    const spawnBurst = (cx: number, cy: number, count: number, speedMult = 1) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const speed = (2.2 + Math.random() * 6.8) * speedMult;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          size: 2.5 + Math.random() * 4.5,
          alpha: 1,
          decay: 0.009 + Math.random() * 0.012,
          color: palette[Math.floor(Math.random() * palette.length)],
          shape: Math.random() > 0.45 ? "diamond" : "circle",
        });
      }
    };

    // Initial shockwave bursts
    spawnBurst(width / 2, height / 2, isRankUp ? 95 : 65, 1.15);
    const secondBurst = window.setTimeout(() => {
      spawnBurst(width * 0.35, height * 0.45, 36, 0.9);
      spawnBurst(width * 0.65, height * 0.45, 36, 0.9);
    }, 320);

    let shockRadius = 24;
    let shockAlpha = 0.85;

    const tick = () => {
      ctx.clearRect(0, 0, width, height);

      // Expanding radial shockwave ring
      if (shockAlpha > 0.02) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(width / 2, height / 2, shockRadius, 0, Math.PI * 2);
        ctx.strokeStyle = isRankUp
          ? `rgba(245, 193, 77, ${shockAlpha})`
          : `rgba(56, 189, 248, ${shockAlpha})`;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
        shockRadius += 12;
        shockAlpha *= 0.94;
      }

      // Gentle ambient rising embers
      if (particles.length < 140 && Math.random() < 0.45) {
        particles.push({
          x: Math.random() * width,
          y: height + 10,
          vx: (Math.random() - 0.5) * 0.8,
          vy: -(1.0 + Math.random() * 1.8),
          size: 1.5 + Math.random() * 2.5,
          alpha: 0.75,
          decay: 0.005,
          color: palette[Math.floor(Math.random() * palette.length)],
          shape: "diamond",
        });
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.055;
        p.vx *= 0.988;
        p.alpha -= p.decay;

        if (p.alpha <= 0.01) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.translate(p.x, p.y);
        if (p.shape === "diamond") {
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => {
      window.clearTimeout(secondBurst);
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", handleResize);
    };
  }, [phase, isRankUp, isSRank]);

  if (phase === "video") {
    return (
      <div
        className="fixed inset-0 z-[95] flex flex-col items-center justify-center p-3 sm:p-6 bg-black/95 backdrop-blur-md"
        role="dialog"
        aria-modal="true"
        aria-label={`Rank promotion cinematic from ${oldRank}-Rank to ${newRank}-Rank`}
      >
        <div className="w-full max-w-4xl flex items-center justify-between gap-2 mb-2.5 sm:mb-3 px-1">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-mono-tabular uppercase tracking-[0.2em] text-[var(--gold)] truncate">
              Rank Evolution · {oldRank} → {newRank}
            </p>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const nextMuted = !videoMuted;
                setVideoMuted(nextMuted);
                if (videoRef.current) videoRef.current.muted = nextMuted;
                if (nextMuted === soundEnabled) onToggleSound();
              }}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/15 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {videoMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{videoMuted ? "Unmute" : "Sound on"}</span>
            </button>
            <button
              type="button"
              onClick={() => setPhase("card")}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold bg-[var(--gold)] text-[#1a1000] hover:brightness-110 inline-flex items-center gap-1 cursor-pointer"
            >
              Skip
              <SkipForward className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close rank evolution cinematic"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/15 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="rank-video-stage relative w-full max-w-4xl rounded-xl sm:rounded-2xl overflow-hidden gold-frame bg-black shadow-2xl">
          <video
            ref={videoRef}
            src={RANK_EVOLUTION_VIDEO}
            className="w-full h-full object-contain bg-black block"
            autoPlay
            playsInline
            preload="auto"
            muted={videoMuted}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (v.duration > 0) setVideoProgress(Math.min(100, (v.currentTime / v.duration) * 100));
            }}
            onEnded={() => setPhase("card")}
            onError={() => setPhase("card")}
          />

          {videoBlocked && (
            <button
              type="button"
              onClick={() => {
                setVideoBlocked(false);
                videoRef.current?.play().catch(() => setPhase("card"));
              }}
              className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/65 text-white cursor-pointer"
            >
              <span className="w-16 h-16 rounded-full bg-[var(--gold)] text-[#1a1000] grid place-items-center shadow-xl">
                <Play className="w-7 h-7 fill-current ml-0.5" />
              </span>
              <span className="text-xs font-semibold uppercase tracking-widest text-[var(--gold)]">
                Tap to play rank evolution
              </span>
            </button>
          )}

          {/* Subtle progress track along bottom */}
          <div className="absolute left-0 right-0 bottom-0 h-1 bg-white/15 pointer-events-none">
            <div
              className="h-full bg-gradient-to-r from-[#a855f7] via-[#38bdf8] to-[#f5c542] transition-[width] duration-150"
              style={{ width: `${videoProgress}%` }}
            />
          </div>
        </div>

        <p className="mt-2.5 text-[11px] sm:text-xs text-white/65 text-center px-2">
          Promoting from <b className="text-purple-300">{oldRank}-Rank</b> to{" "}
          <b className="text-sky-300">{newRank}-Rank</b> · Rotate phone sideways for widescreen view
        </p>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-[#020612]/84 backdrop-blur-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={isRankUp ? "Rank promotion celebration" : "Level up celebration"}
      onClick={onClose}
    >
      <canvas
        ref={canvasRef}
        className="fixed inset-0 pointer-events-none"
        aria-hidden="true"
      />

      <div
        className="relative z-10 w-full max-w-lg max-h-[92dvh] overflow-y-auto app-surface gold rounded-2xl p-5 sm:p-8 text-center levelup-modal my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? "Mute celebration sound" : "Enable celebration sound"}
            className="app-btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            {soundEnabled ? "Sound on" : "Muted"}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close level-up window"
            className="app-btn-secondary p-1.5 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="sys-title mb-5">
          {isRankUp ? "System Notice · Rank Promotion" : "System Notice · Level Up"}
        </p>

        {/* Rank Transition Crests */}
        <div className="relative flex items-center justify-center gap-4 sm:gap-6 my-5">
          <div className="flex flex-col items-center opacity-70 scale-90">
            <RankCrest rank={oldRank} size="md" staticMode />
            <span className="mt-2 text-xs font-mono-tabular app-muted">Lv. {fromLevel}</span>
          </div>

          <ArrowRight className="w-6 h-6 text-[var(--gold)] shrink-0 animate-pulse" />

          <div className="relative flex flex-col items-center levelup-crest-pop">
            <span className="levelup-shockwave" aria-hidden="true" />
            <RankCrest rank={newRank} size="lg" />
            <span className="mt-2 text-xs font-mono-tabular font-bold text-[var(--gold)]">
              Lv. {toLevel}
            </span>
          </div>
        </div>

        <h2 className="font-display text-3xl sm:text-4xl font-bold text-[var(--gold)] mt-3">
          {isRankUp ? `${newRank}-Rank Awakened` : `Level ${toLevel} Reached`}
        </h2>
        <p className="text-sm app-muted mt-1.5">
          New title: <span className="font-semibold text-[var(--ink)]">{titleOf(toLevel)}</span>
        </p>

        {/* Stat Surge Grid */}
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2 mt-5 sm:mt-6 pt-4 sm:pt-5 border-t app-divider">
          {["STR", "INT", "VIT", "AGI", "PER"].map((code) => (
            <div key={code} className="rounded-lg app-subtle py-2 px-1 border app-divider">
              <div className="text-[10px] font-mono-tabular app-muted">{code}</div>
              <div className="text-xs sm:text-sm font-mono-tabular font-bold text-[var(--success)]">
                +{levelDiff * (isRankUp ? 3 : 2)}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 sm:mt-6 flex flex-wrap gap-2">
          {isRankUp && (
            <button
              type="button"
              onClick={() => {
                setVideoProgress(0);
                setVideoBlocked(false);
                setPhase("video");
              }}
              className="app-btn-secondary gold-outline py-3 px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 flex-1 sm:flex-none"
            >
              <Play className="w-3.5 h-3.5" />
              Replay video
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="app-btn-primary flex-1 py-3 px-5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            Continue Leveling Up
          </button>
        </div>
      </div>
    </div>
  );
}
