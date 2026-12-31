import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Download, Loader2, RotateCw } from "lucide-react";
import { getGenderAvatarSrc, UserAvatar } from "./Ic";
import type { GenderOption } from "../types";

const FEMALE_CARD_TEMPLATE = "/assets/aistudio/Neon_Anime_College_ID_Card_Set_8a8e7337.png";
const MALE_CARD_TEMPLATE = "/assets/aistudio/Neon_Cyberpunk_Anime_Student_ID_Cards_6fdb8b5c.png";

type StudentIdCardProps = {
  me: {
    name: string;
    reg: string;
    dept: string | null;
    sem: number | null;
    phone: string | null;
    gender?: GenderOption | null;
    avatarUrl?: string | null;
  };
  compact?: boolean;
};

type TemplateGeometry = {
  src: string;
  natW: number;
  natH: number;
  accentHex: string;
  cordColor: string;
  cordGlow: string;
  frontCrop: { x0: number; y0: number; w: number; h: number };
  backCrop: { x0: number; y0: number; w: number; h: number };
  /** Exact center of the top strap loop slot on the front card in PNG pixels */
  frontClasp: { x: number; y: number };
  /** Exact center of the top strap loop slot on the back card in PNG pixels */
  backClasp: { x: number; y: number };
  circle: { cx: number; cy: number; d: number };
  nameplate: { cx: number; cy: number; w: number; h: number };
  backRowsY: number[];
  backValX: number;
  qr: { x: number; y: number; size: number };
};

/**
 * Pixel-verified coordinates measured directly from the 1536x1024 RGBA PNG assets.
 * y0 = 0 preserves the full authentic purple lanyard loop & silver clip with zero cropping.
 */
const FEMALE_GEOMETRY: TemplateGeometry = {
  src: FEMALE_CARD_TEMPLATE,
  natW: 1536,
  natH: 1024,
  accentHex: "#f472b6",
  cordColor: "#e879f9",
  cordGlow: "rgba(244, 114, 182, 0.55)",
  frontCrop: { x0: 69, y0: 0, w: 664, h: 1004 },
  backCrop: { x0: 803, y0: 0, w: 665, h: 1004 },
  frontClasp: { x: 393.5, y: 18 },
  backClasp: { x: 1128, y: 18 },
  circle: { cx: 384, cy: 424, d: 384 },
  nameplate: { cx: 406, cy: 674.5, w: 460, h: 44 },
  backRowsY: [655.5, 691.5, 726.5, 762, 796.5, 832],
  backValX: 1122,
  qr: { x: 1299, y: 750, size: 92 },
};

const MALE_GEOMETRY: TemplateGeometry = {
  src: MALE_CARD_TEMPLATE,
  natW: 1536,
  natH: 1024,
  accentHex: "#38bdf8",
  cordColor: "#60a5fa",
  cordGlow: "rgba(56, 189, 248, 0.55)",
  frontCrop: { x0: 74, y0: 0, w: 649, h: 988 },
  backCrop: { x0: 812, y0: 0, w: 650, h: 988 },
  frontClasp: { x: 382.5, y: 18 },
  backClasp: { x: 1130, y: 18 },
  circle: { cx: 402, cy: 398, d: 368 },
  nameplate: { cx: 404, cy: 633, w: 452, h: 40 },
  backRowsY: [636, 673, 709, 746, 782.5, 819],
  backValX: 1122,
  qr: { x: 1305, y: 737, size: 91 },
};

function computeYearLabel(sem: number | null | undefined): string {
  if (!sem || sem < 1) return "1st Year";
  const year = Math.min(4, Math.ceil(sem / 2));
  const ord = year === 1 ? "1st" : year === 2 ? "2nd" : year === 3 ? "3rd" : "4th";
  return `${ord} Year · Sem ${sem}`;
}

function shortDeptLabel(dept: string | null | undefined): string {
  if (!dept) return "ENGINEERING";
  const d = dept.toLowerCase();
  if (d.includes("computer science")) return "B.E. CSE";
  if (d.includes("information technology")) return "B.Tech IT";
  if (d.includes("artificial intelligence") || d.includes("data science")) return "B.Tech AI & DS";
  if (d.includes("electronics and communication")) return "B.E. ECE";
  if (d.includes("electrical")) return "B.E. EEE";
  if (d.includes("mechanical")) return "B.E. MECH";
  return dept.slice(0, 18);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load image ${src}`));
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawPersonAvatarToCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  const grad = ctx.createRadialGradient(cx, cy - r * 0.25, r * 0.1, cx, cy, r);
  grad.addColorStop(0, "#7c3aed");
  grad.addColorStop(0.6, "#3b0764");
  grad.addColorStop(1, "#090314");
  ctx.fillStyle = grad;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  ctx.fillStyle = "#f3e8ff";
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.26, r * 0.31, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.62, r * 0.56, r * 0.45, 0, Math.PI, 0, false);
  ctx.fill();
  ctx.restore();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 2 && ctx.measureText(`${s}...`).width > maxW) {
    s = s.slice(0, -1);
  }
  return `${s}...`;
}

export function StudentIdCard({ me, compact = false }: StudentIdCardProps) {
  const [flipped, setFlipped] = useState(false);
  const [qrUrl, setQrUrl] = useState<string>("");
  const [downloading, setDownloading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [cardDims, setCardDims] = useState<{ w: number; h: number }>({
    w: compact ? 148 : 230,
    h: compact ? 224 : 348,
  });

  // Coupled 2D elastic spring + damped angular pendulum pose
  const [pose, setPose] = useState({ x: 0, y: 0, rx: 0, ry: 0, rz: 0 });
  const [glare, setGlare] = useState({ x: 50, y: 32, opacity: 0.14 });

  const cardWrapRef = useRef<HTMLDivElement>(null);

  const physicsRef = useRef({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    theta: 0, // pendulum angle in radians
    omega: 0, // angular velocity rad/s
    rx: 0,
    ry: 0,
    targetX: 0,
    targetY: 0,
    targetRx: 0,
    targetRy: 0,
    dragging: false,
    hovering: false,
    rafId: 0 as number,
    lastTs: 0,
    idleTime: Math.random() * Math.PI * 2,
  });

  const dragStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const gender = me.gender ?? null;
  const geom: TemplateGeometry | null =
    gender === "Female" ? FEMALE_GEOMETRY : gender === "Male" ? MALE_GEOMETRY : null;

  const cropRatio = geom ? geom.frontCrop.w / geom.frontCrop.h : 664 / 1004;

  // Pivot point right inside the card's authentic top metal clasp slot
  const pivotRatioX = geom
    ? (geom.frontClasp.x - geom.frontCrop.x0) / geom.frontCrop.w
    : 0.5;
  const pivotRatioY = geom
    ? (geom.frontClasp.y - geom.frontCrop.y0) / geom.frontCrop.h
    : 0.032;

  // Track exact rendered card dimensions so the SVG lanyard wire locks to the clasp with 0px gap
  useEffect(() => {
    const el = cardWrapRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setCardDims({ w: r.width, h: r.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cropRatio, compact]);

  const displayDept = shortDeptLabel(me.dept);
  const displayYear = computeYearLabel(me.sem);
  const displaySection = me.sem ? `Sem ${me.sem}` : "Section A";
  const displayContact = me.phone || "Not recorded";
  const verifyPayload = `LICET|${me.reg}|${me.name}|${displayDept}|${displayYear}`;

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(verifyPayload, {
      margin: 1,
      width: 240,
      color: { dark: "#090414", light: "#ffffff" },
    })
      .then((url) => {
        if (alive) setQrUrl(url);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [verifyPayload]);

  const startPhysicsLoop = useCallback(() => {
    const p = physicsRef.current;
    if (p.rafId) return;
    p.lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.004, (now - p.lastTs) / 1000));
      p.lastTs = now;
      p.idleTime += dt;

      // 1. Elastic lanyard translational spring (feels weighty, stretches and snaps smoothly)
      const stiffness = p.dragging ? 310 : 145;
      const damping = p.dragging ? 23 : 10.5;

      const ax = (p.targetX - p.x) * stiffness - p.vx * damping;
      const ay = (p.targetY - p.y) * stiffness - p.vy * damping;
      p.vx += ax * dt;
      p.vy += ay * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // 2. Coupled physical pendulum equation:
      //    I * theta'' = -m*g*L*sin(theta) - m*L*ax*cos(theta) - damping*omega
      const effectiveL = 135; // effective lanyard + card center-of-mass arm in px
      const gravity = 2850;
      const idleBreeze =
        !p.dragging && !p.hovering
          ? Math.sin(p.idleTime * 1.15) * 0.012
          : 0;
      const restoringTorque = (-gravity / effectiveL) * Math.sin(p.theta - idleBreeze);
      const inertiaTorque = p.dragging
        ? (-p.vx * 0.022 - p.x * 0.045)
        : (-ax / (effectiveL * 1.35)) * Math.cos(p.theta);
      const angularDrag = p.dragging ? 8.5 : 4.2;

      const alpha = restoringTorque + inertiaTorque - p.omega * angularDrag;
      p.omega += alpha * dt;
      p.theta += p.omega * dt;
      // Soft clamp to prevent wild spin
      const maxRad = 0.62; // ~35 deg
      if (p.theta > maxRad) {
        p.theta = maxRad;
        p.omega *= -0.4;
      } else if (p.theta < -maxRad) {
        p.theta = -maxRad;
        p.omega *= -0.4;
      }

      // 3. Smooth 3D hover tilt interpolation
      const tiltEase = 1 - Math.exp(-14 * dt);
      p.rx += (p.targetRx - p.rx) * tiltEase;
      p.ry += (p.targetRy - p.ry) * tiltEase;

      const rzDeg = (p.theta * 180) / Math.PI;
      setPose({ x: p.x, y: p.y, rx: p.rx, ry: p.ry, rz: rzDeg });

      p.rafId = requestAnimationFrame(step);
    };

    p.rafId = requestAnimationFrame(step);
  }, []);

  // Run subtle idle pendulum breathing animation & stop cleanly on unmount
  useEffect(() => {
    const p = physicsRef.current;
    startPhysicsLoop();
    return () => {
      if (p.rafId) {
        cancelAnimationFrame(p.rafId);
        p.rafId = 0;
      }
    };
  }, [startPhysicsLoop]);

  function updateHoverGlare(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    setGlare({
      x: Math.round(px * 100),
      y: Math.round(py * 100),
      opacity: 0.44,
    });

    const p = physicsRef.current;
    p.hovering = true;
    p.targetRx = (0.5 - py) * 16;
    p.targetRy = (px - 0.5) * 20;
    startPhysicsLoop();
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button[data-no-drag='true']")) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);

    const p = physicsRef.current;
    p.dragging = true;
    dragStartRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: p.x,
      origY: p.y,
      moved: 0,
    };
    setDragging(true);
    startPhysicsLoop();
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    updateHoverGlare(e);

    const st = dragStartRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    st.moved = Math.hypot(dx, dy);

    const maxX = compact ? 150 : 210;
    const maxY = compact ? 105 : 140;
    const p = physicsRef.current;
    p.targetX = Math.max(-maxX, Math.min(maxX, st.origX + dx));
    p.targetY = Math.max(-45, Math.min(maxY, st.origY + dy));
    p.targetRx = Math.max(-15, Math.min(15, -dy * 0.08));
    p.targetRy = Math.max(-18, Math.min(18, dx * 0.1));
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const st = dragStartRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const totalMoved = st.moved;
    dragStartRef.current = null;

    const p = physicsRef.current;
    p.dragging = false;
    p.targetX = 0;
    p.targetY = 0;
    p.targetRx = 0;
    p.targetRy = 0;
    setDragging(false);

    if (totalMoved < 7) {
      // Give a tiny crisp tap impulse when flipping!
      p.omega += (Math.random() > 0.5 ? 1 : -1) * 0.55;
      suppressClickRef.current = true;
      setFlipped((f) => !f);
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 90);
    }
  }

  function onPointerLeave() {
    if (dragStartRef.current) return;
    const p = physicsRef.current;
    p.hovering = false;
    p.targetRx = 0;
    p.targetRy = 0;
    setGlare({ x: 50, y: 32, opacity: 0.14 });
  }

  async function handleDownload(e: React.MouseEvent) {
    e.stopPropagation();
    if (downloading) return;
    setDownloading(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1536;
      canvas.height = 1024;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const detailValues = [
        me.name,
        displayDept,
        displayYear,
        displaySection,
        me.reg,
        displayContact,
      ];
      const qrImage = qrUrl ? await loadImage(qrUrl).catch(() => null) : null;

      const customAvatarUrl =
        me.avatarUrl && me.avatarUrl.startsWith("data:image/") ? me.avatarUrl : null;
      const avatarSrc = customAvatarUrl || getGenderAvatarSrc(gender);
      const avatarImg = avatarSrc ? await loadImage(avatarSrc).catch(() => null) : null;

      if (geom) {
        const bg = await loadImage(geom.src);
        ctx.drawImage(bg, 0, 0, 1536, 1024);

        if (customAvatarUrl && avatarImg) {
          const { cx, cy, d } = geom.circle;
          const r = d / 2 - 4;
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.clip();
          const minSide = Math.min(avatarImg.width, avatarImg.height);
          ctx.drawImage(
            avatarImg,
            (avatarImg.width - minSide) / 2,
            (avatarImg.height - minSide) / 2,
            minSide,
            minSide,
            cx - r,
            cy - r,
            r * 2,
            r * 2
          );
          ctx.restore();
        } else if (me.avatarUrl && me.avatarUrl !== "preset:default") {
          drawPersonAvatarToCanvas(ctx, geom.circle.cx, geom.circle.cy, geom.circle.d / 2 - 4);
        }

        // Front Nameplate Overlay (exact pixel-verified center)
        ctx.save();
        ctx.fillStyle = "#ffffff";
        ctx.font = '700 28px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.shadowColor = geom.accentHex;
        ctx.shadowBlur = 10;
        ctx.fillText(
          fitText(ctx, me.name.toUpperCase(), geom.nameplate.w - 36),
          geom.nameplate.cx,
          geom.nameplate.cy
        );
        ctx.restore();

        // Back STUDENT DETAILS Overlay aligned tightly beside colons
        ctx.save();
        ctx.fillStyle = "#f8fafc";
        ctx.font = '600 21px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        detailValues.forEach((val, idx) => {
          const y = geom.backRowsY[idx];
          const maxTextW = idx >= 3 ? 166 : 308;
          ctx.fillText(fitText(ctx, val, maxTextW), geom.backValX, y);
        });
        ctx.restore();

        if (qrImage) {
          ctx.save();
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(geom.qr.x, geom.qr.y, geom.qr.size, geom.qr.size);
          ctx.drawImage(qrImage, geom.qr.x + 3, geom.qr.y + 3, geom.qr.size - 6, geom.qr.size - 6);
          ctx.restore();
        }
      } else {
        // Transgender / Neutral Violet-Gold Dual Card Export
        ctx.fillStyle = "#090414";
        ctx.fillRect(0, 0, 1536, 1024);

        const drawCardShell = (x: number) => {
          ctx.save();
          drawRoundedRectPath(ctx, x, 40, 680, 944, 34);
          const bgGrad = ctx.createLinearGradient(x, 40, x + 680, 984);
          bgGrad.addColorStop(0, "#14092d");
          bgGrad.addColorStop(0.5, "#1f0c44");
          bgGrad.addColorStop(1, "#090314");
          ctx.fillStyle = bgGrad;
          ctx.fill();
          ctx.lineWidth = 5;
          ctx.strokeStyle = "#c084fc";
          ctx.stroke();

          ctx.fillStyle = "#fde047";
          ctx.font = '700 24px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
          ctx.textAlign = "center";
          ctx.fillText("LOYOLA-ICAM COLLEGE", x + 340, 112);
          ctx.font = '600 18px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
          ctx.fillStyle = "#e9d5ff";
          ctx.fillText("OF ENGINEERING AND TECHNOLOGY", x + 340, 144);
          ctx.font = '700 18px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
          ctx.fillStyle = "#f472b6";
          ctx.fillText("LICET X LEARN", x + 340, 932);
          ctx.restore();
        };

        drawCardShell(56);
        const fCx = 56 + 340;
        const fCy = 410;
        if (avatarImg) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(fCx, fCy, 168, 0, Math.PI * 2);
          ctx.clip();
          const minSide = Math.min(avatarImg.width, avatarImg.height);
          ctx.drawImage(
            avatarImg,
            (avatarImg.width - minSide) / 2,
            (avatarImg.height - minSide) / 2,
            minSide,
            minSide,
            fCx - 168,
            fCy - 168,
            336,
            336
          );
          ctx.restore();
        } else {
          drawPersonAvatarToCanvas(ctx, fCx, fCy, 168);
        }
        ctx.save();
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(fCx, fCy, 172, 0, Math.PI * 2);
        ctx.stroke();

        drawRoundedRectPath(ctx, 130, 622, 532, 66, 20);
        ctx.fillStyle = "rgba(10, 4, 24, 0.9)";
        ctx.fill();
        ctx.strokeStyle = "#e879f9";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = '700 28px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(fitText(ctx, me.name.toUpperCase(), 480), fCx, 655);
        ctx.font = '600 19px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
        ctx.fillStyle = "#fde047";
        ctx.fillText(`${displayDept} · ${me.reg}`, fCx, 740);
        ctx.restore();

        drawCardShell(800);
        const labels = ["NAME", "DEPARTMENT", "YEAR", "SECTION", "REGISTER NO.", "CONTACT"];
        ctx.save();
        drawRoundedRectPath(ctx, 846, 250, 588, 620, 22);
        ctx.fillStyle = "rgba(12, 5, 28, 0.9)";
        ctx.fill();
        ctx.strokeStyle = "#a855f7";
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.fillStyle = "#fde047";
        ctx.font = '700 24px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
        ctx.textAlign = "center";
        ctx.fillText("STUDENT DETAILS", 1140, 304);

        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        labels.forEach((lbl, idx) => {
          const y = 390 + idx * 62;
          ctx.fillStyle = "#c084fc";
          ctx.font = '700 19px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
          ctx.fillText(lbl, 876, y);
          ctx.fillStyle = "#ffffff";
          ctx.font = '600 21px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
          ctx.fillText(`:  ${fitText(ctx, detailValues[idx], 340)}`, 1044, y);
        });

        if (qrImage) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(1070, 725, 140, 140);
          ctx.drawImage(qrImage, 1075, 730, 130, 130);
        }
        ctx.restore();
      }

      const dataUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `LICET_ID_${(me.reg || "STUDENT").replace(/[^A-Z0-9_-]/gi, "_")}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setDownloading(false);
    }
  }

  const cardWidthClass = compact
    ? "w-[138px] sm:w-[152px] lg:w-[164px]"
    : "w-[224px] sm:w-[248px]";

  const backRows: Array<[string, string]> = [
    ["NAME", me.name],
    ["DEPARTMENT", displayDept],
    ["YEAR", displayYear],
    ["SECTION", displaySection],
    ["REGISTER NO.", me.reg],
    ["CONTACT", displayContact],
  ];

  const showAvatarOverlay = Boolean(me.avatarUrl);

  // Exact SVG lanyard wire coordinates locked from ceiling pin directly into the card's metal loop hole
  const restDrop = compact ? 22 : 28;
  const pinX = pivotRatioX * cardDims.w;
  const pinY = 4;
  // Because transformOrigin sits right at the loop hole (pivotRatioX * W, pivotRatioY * H),
  // rotating around that point keeps the wire end pinned at exact world coords (pinX + x, restDrop + pivotY + y)!
  const claspEndX = pinX + pose.x;
  const claspEndY = restDrop + pivotRatioY * cardDims.h + pose.y;

  // Natural cord curvature: slight slack bow when hanging/pushed up, taut straight line when pulled down
  const cordDist = Math.hypot(claspEndX - pinX, claspEndY - pinY);
  const restCordDist = Math.max(12, restDrop + pivotRatioY * cardDims.h - pinY);
  const slack = Math.max(0, 1 - cordDist / (restCordDist * 1.15));
  const midX = (pinX + claspEndX) / 2 + pose.x * 0.08;
  const midY = (pinY + claspEndY) / 2 + slack * 10;
  const cordPath = `M ${pinX.toFixed(1)} ${pinY.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${claspEndX.toFixed(1)} ${claspEndY.toFixed(1)}`;
  const cordColor = geom?.cordColor || "#c084fc";

  return (
    <div
      className="relative flex flex-col items-center select-none z-20 font-sans"
      style={{ paddingTop: `${restDrop}px` }}
    >
      {/* Exact SVG Lanyard Strap + Ceiling Brass Pin + Split-Ring Clasp locked to card loop hole */}
      <svg
        aria-hidden="true"
        className="absolute top-0 left-0 w-full h-full pointer-events-none z-30"
        style={{ overflow: "visible" }}
      >
        {/* Soft drop shadow cord */}
        <path
          d={cordPath}
          fill="none"
          stroke="rgba(0,0,0,0.55)"
          strokeWidth={compact ? 5.5 : 7}
          strokeLinecap="round"
          transform="translate(0, 1.5)"
        />
        {/* Braided outer lanyard ribbon */}
        <path
          d={cordPath}
          fill="none"
          stroke="#1e1038"
          strokeWidth={compact ? 5 : 6.5}
          strokeLinecap="round"
        />
        {/* Vibrant metallic core ribbon */}
        <path
          d={cordPath}
          fill="none"
          stroke={cordColor}
          strokeWidth={compact ? 2.6 : 3.2}
          strokeLinecap="round"
        />
        {/* Fine woven shimmer dashed highlight */}
        <path
          d={cordPath}
          fill="none"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth={1.1}
          strokeDasharray="3 4"
          strokeLinecap="round"
        />

        {/* Fixed top anchor stud (gold mount + metallic collar) */}
        <circle cx={pinX} cy={pinY} r={compact ? 5.5 : 6.5} fill="#0f071f" stroke="#fde047" strokeWidth={1.6} />
        <circle cx={pinX} cy={pinY} r={compact ? 2.2 : 2.6} fill="#fde047" />

        {/* Dynamic metallic split-ring attached directly into the card's top purple loop */}
        <circle
          cx={claspEndX}
          cy={claspEndY}
          r={compact ? 4 : 5}
          fill="rgba(24,24,27,0.4)"
          stroke="#e4e4e7"
          strokeWidth={1.8}
        />
        <circle cx={claspEndX} cy={claspEndY} r={1.4} fill="#ffffff" />
      </svg>

      {/* Interactive Coupled Spring + Pendulum Card Wrapper */}
      <div
        ref={cardWrapRef}
        role="button"
        tabIndex={0}
        aria-label={`Student ID Card for ${me.name}. Click to flip, drag to swing.`}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setFlipped((f) => !f);
          }
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={onPointerLeave}
        onClick={(e) => {
          if (suppressClickRef.current) return;
          if ((e.target as HTMLElement).closest("button[data-no-drag='true']")) return;
        }}
        style={{
          transformOrigin: `${(pivotRatioX * 100).toFixed(2)}% ${(pivotRatioY * 100).toFixed(2)}%`,
          transform: `translate3d(${pose.x}px, ${pose.y}px, 0) rotate(${pose.rz}deg) perspective(950px) rotateX(${pose.rx}deg) rotateY(${pose.ry}deg)`,
          touchAction: "none",
          aspectRatio: geom ? `${geom.frontCrop.w} / ${geom.frontCrop.h}` : "664 / 1004",
          filter: dragging
            ? `drop-shadow(0 20px 26px rgba(0,0,0,0.68)) drop-shadow(0 0 12px ${geom?.cordGlow || "rgba(192,132,252,0.45)"})`
            : `drop-shadow(0 12px 18px rgba(0,0,0,0.58)) drop-shadow(0 0 7px ${geom?.cordGlow || "rgba(192,132,252,0.35)"})`,
        }}
        className={`relative ${cardWidthClass} ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        } group will-change-transform transition-[filter] duration-200`}
      >
        {/* Small Download Icon Button */}
        <button
          type="button"
          data-no-drag="true"
          title="Download ID Card PNG"
          aria-label="Download Student ID Card"
          disabled={downloading}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => void handleDownload(e)}
          className="absolute top-[7%] right-1 z-40 w-6 h-6 rounded-full bg-black/80 hover:bg-[#eab308] text-[#fde047] hover:text-black border border-[#fde047]/65 backdrop-blur-md grid place-items-center shadow-lg cursor-pointer transition-all hover:scale-110"
        >
          {downloading ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Download className="w-3 h-3" />
          )}
        </button>

        {/* 3D Flip Container */}
        <div style={{ perspective: "1200px" }} className="w-full h-full">
          <div
            style={{
              transformStyle: "preserve-3d",
              transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
              transition: "transform 650ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
            className="relative w-full h-full"
          >
            {/* ================= FRONT SIDE ================= */}
            <div
              style={{ backfaceVisibility: "hidden" }}
              className="absolute inset-0 overflow-hidden bg-transparent"
            >
              {geom ? (
                <>
                  {/* Zero-distortion pixel-locked image crop including full top loop & clip */}
                  <img
                    src={geom.src}
                    alt={`${gender} Student ID Card Front`}
                    draggable={false}
                    style={{
                      position: "absolute",
                      left: `${(-geom.frontCrop.x0 / geom.frontCrop.w) * 100}%`,
                      top: `${(-geom.frontCrop.y0 / geom.frontCrop.h) * 100}%`,
                      width: `${(geom.natW / geom.frontCrop.w) * 100}%`,
                      height: `${(geom.natH / geom.frontCrop.h) * 100}%`,
                      maxWidth: "none",
                      maxHeight: "none",
                    }}
                    className="block pointer-events-none select-none"
                  />

                  {showAvatarOverlay && (
                    <div
                      style={{
                        left: `${((geom.circle.cx - geom.frontCrop.x0) / geom.frontCrop.w) * 100}%`,
                        top: `${((geom.circle.cy - geom.frontCrop.y0) / geom.frontCrop.h) * 100}%`,
                        width: `${(geom.circle.d / geom.frontCrop.w) * 100}%`,
                      }}
                      className="absolute aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full overflow-hidden ring-2 ring-white/85 shadow-lg pointer-events-none"
                    >
                      <UserAvatar
                        name={me.name}
                        gender={gender}
                        avatarUrl={me.avatarUrl}
                        sizeClass="w-full h-full"
                      />
                    </div>
                  )}

                  {/* Perfectly centered Front Nameplate */}
                  <div
                    style={{
                      left: `${((geom.nameplate.cx - geom.frontCrop.x0) / geom.frontCrop.w) * 100}%`,
                      top: `${((geom.nameplate.cy - geom.frontCrop.y0) / geom.frontCrop.h) * 100}%`,
                      width: `${(geom.nameplate.w / geom.frontCrop.w) * 100}%`,
                      height: `${(geom.nameplate.h / geom.frontCrop.h) * 100}%`,
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center text-center px-1 pointer-events-none"
                  >
                    <p
                      className={`font-sans font-bold uppercase tracking-[0.06em] text-white text-center truncate w-full leading-none drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] ${
                        compact ? "text-[8px] sm:text-[9px] lg:text-[9.5px]" : "text-[11px] sm:text-[12.5px]"
                      }`}
                    >
                      {me.name}
                    </p>
                  </div>
                </>
              ) : (
                /* Transgender / Neutral Violet-Gold Student ID Front */
                <div className="w-full h-full p-2.5 flex flex-col items-center justify-between bg-gradient-to-b from-[#160832] via-[#1f0b47] to-[#0a0317] border-2 border-purple-400/80 rounded-[14px] text-white shadow-inner">
                  <div className="w-7 h-2.5 rounded-full bg-black/70 border border-purple-300/70 -mt-0.5 shrink-0" />
                  <div className="text-center">
                    <p className="font-sans text-[6.5px] sm:text-[7.5px] font-bold tracking-[0.08em] text-amber-300 leading-tight">
                      LOYOLA-ICAM COLLEGE
                    </p>
                    <p className="font-sans text-[5.5px] sm:text-[6.5px] tracking-wide text-purple-200/90">
                      OF ENGINEERING &amp; TECH
                    </p>
                  </div>
                  <div className="w-[56%] aspect-square rounded-full p-0.5 bg-gradient-to-tr from-fuchsia-500 via-purple-400 to-amber-300 shadow-[0_0_18px_rgba(192,132,252,0.55)]">
                    <UserAvatar
                      name={me.name}
                      gender={gender}
                      avatarUrl={me.avatarUrl}
                      sizeClass="w-full h-full"
                    />
                  </div>
                  <div className="w-full space-y-1 text-center">
                    <div className="px-2 py-1 rounded-md bg-black/75 border border-fuchsia-400/65 flex items-center justify-center">
                      <p
                        className={`font-sans font-bold uppercase tracking-[0.06em] truncate w-full text-center leading-none ${
                          compact ? "text-[8.5px] sm:text-[9.5px]" : "text-[11px] sm:text-xs"
                        }`}
                      >
                        {me.name}
                      </p>
                    </div>
                    <p className="font-sans text-[7px] sm:text-[8px] font-medium text-amber-300/95 truncate">
                      {displayDept} · {me.reg}
                    </p>
                  </div>
                  <p className="font-sans text-[7px] font-bold tracking-[0.14em] text-fuchsia-300 pb-0.5">
                    LICET X LEARN
                  </p>
                </div>
              )}

              {/* Laminated Specular Glossy Glare following pointer */}
              <div
                style={{
                  background: `radial-gradient(circle 115px at ${glare.x}% ${glare.y}%, rgba(255,255,255,${glare.opacity}) 0%, rgba(255,255,255,0.12) 38%, transparent 72%)`,
                  borderRadius: "14px",
                  top: "4.5%",
                }}
                className="absolute inset-x-0 bottom-0 pointer-events-none mix-blend-screen transition-opacity duration-200"
              />

              <div className="absolute bottom-[4%] right-[5%] px-1.5 py-0.5 rounded-full bg-black/75 border border-white/25 text-[7px] text-white/95 inline-flex items-center gap-0.5 pointer-events-none shadow">
                <RotateCw className="w-2 h-2 text-[#fde047]" />
                <span>Flip</span>
              </div>
            </div>

            {/* ================= BACK SIDE ================= */}
            <div
              style={{
                backfaceVisibility: "hidden",
                transform: "rotateY(180deg)",
              }}
              className="absolute inset-0 overflow-hidden bg-transparent"
            >
              {geom ? (
                <>
                  {/* Zero-distortion pixel-locked back crop */}
                  <img
                    src={geom.src}
                    alt={`${gender} Student ID Card Back`}
                    draggable={false}
                    style={{
                      position: "absolute",
                      left: `${(-geom.backCrop.x0 / geom.backCrop.w) * 100}%`,
                      top: `${(-geom.backCrop.y0 / geom.backCrop.h) * 100}%`,
                      width: `${(geom.natW / geom.backCrop.w) * 100}%`,
                      height: `${(geom.natH / geom.backCrop.h) * 100}%`,
                      maxWidth: "none",
                      maxHeight: "none",
                    }}
                    className="block pointer-events-none select-none"
                  />

                  {/* Aligned STUDENT DETAILS values tightly beside colons */}
                  {backRows.map(([, val], idx) => (
                    <div
                      key={idx}
                      style={{
                        left: `${((geom.backValX - geom.backCrop.x0) / geom.backCrop.w) * 100}%`,
                        top: `${((geom.backRowsY[idx] - geom.backCrop.y0) / geom.backCrop.h) * 100}%`,
                        width: idx >= 3 ? "25%" : "44%",
                      }}
                      className="absolute -translate-y-1/2 flex items-center pointer-events-none"
                    >
                      <p
                        className={`font-sans font-semibold tracking-[0.015em] text-white/95 truncate leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${
                          compact ? "text-[5.5px] sm:text-[6.2px]" : "text-[8.5px] sm:text-[9.5px]"
                        }`}
                      >
                        {val}
                      </p>
                    </div>
                  ))}

                  {qrUrl && (
                    <div
                      style={{
                        left: `${((geom.qr.x - geom.backCrop.x0) / geom.backCrop.w) * 100}%`,
                        top: `${((geom.qr.y - geom.backCrop.y0) / geom.backCrop.h) * 100}%`,
                        width: `${(geom.qr.size / geom.backCrop.w) * 100}%`,
                      }}
                      className="absolute aspect-square bg-white p-[1.5px] rounded-[2px] shadow pointer-events-none"
                    >
                      <img src={qrUrl} alt="Verify student QR" className="w-full h-full block" />
                    </div>
                  )}
                </>
              ) : (
                /* Transgender / Neutral Violet-Gold Student ID Back */
                <div className="w-full h-full p-2.5 flex flex-col justify-between bg-gradient-to-b from-[#160832] via-[#1b093d] to-[#090314] border-2 border-purple-400/80 rounded-[14px] text-white">
                  <div className="mx-auto w-7 h-2.5 rounded-full bg-black/70 border border-purple-300/70 -mt-0.5 shrink-0" />
                  <div className="text-center">
                    <p className="font-sans text-[6.5px] font-bold tracking-[0.08em] text-amber-300">
                      LOYOLA-ICAM COLLEGE
                    </p>
                    <div className="mt-1 py-0.5 rounded bg-purple-900/70 border border-fuchsia-400/50">
                      <span className="font-sans text-[7px] font-bold tracking-[0.14em] text-amber-200">
                        STUDENT DETAILS
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1 my-auto px-1">
                    {backRows.map(([lbl, val]) => (
                      <div key={lbl} className="flex items-center gap-1 font-sans text-[6.2px] sm:text-[7.2px]">
                        <span className="w-[44%] font-bold text-fuchsia-300 shrink-0 truncate">{lbl}</span>
                        <span className="text-white/95 font-medium truncate">: {val}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-center pb-1">
                    {qrUrl && (
                      <div className="w-10 h-10 sm:w-12 sm:h-12 bg-white p-0.5 rounded">
                        <img src={qrUrl} alt="Verify student QR" className="w-full h-full block" />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Laminated Specular Glossy Glare on Back */}
              <div
                style={{
                  background: `radial-gradient(circle 115px at ${100 - glare.x}% ${glare.y}%, rgba(255,255,255,${glare.opacity}) 0%, rgba(255,255,255,0.12) 38%, transparent 72%)`,
                  borderRadius: "14px",
                  top: "4.5%",
                }}
                className="absolute inset-x-0 bottom-0 pointer-events-none mix-blend-screen transition-opacity duration-200"
              />

              <div className="absolute bottom-[4%] left-[5%] px-1.5 py-0.5 rounded-full bg-black/75 border border-white/25 text-[7px] text-white/95 inline-flex items-center gap-0.5 pointer-events-none shadow">
                <RotateCw className="w-2 h-2 text-[#fde047]" />
                <span>Front</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
