import React, { useEffect, useId, useRef, useState } from "react";

export type GooMediaAction = "photo" | "video";

interface GooMediaMenuProps {
  onSelectFiles: (files: FileList, source: "photo" | "video") => void;
  disabled?: boolean;
  variant?: "studio" | "inline";
  ariaLabel?: string;
}

interface SpringState {
  x: number;
  v: number;
  t: number;
  k: number;
  c: number;
}

interface BubbleState {
  blob: HTMLDivElement;
  btn: HTMLButtonElement;
  x: SpringState;
  y: SpringState;
  s: SpringState;
  pending: { t: number; pos: { x: number; y: number }; k: number; c: number } | null;
  drag: { id: number; x0: number; y0: number; live: boolean } | null;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

const ACTIONS: Array<{
  key: GooMediaAction;
  label: string;
  toast: string;
  iconSvg: string;
}> = [
  {
    key: "photo",
    label: "사진",
    toast: "사진 추가",
    iconSvg:
      '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m20 15-4.5-4.5L6 19"/>',
  },
  {
    key: "video",
    label: "동영상",
    toast: "동영상 추가",
    iconSvg:
      '<rect x="3.5" y="6" width="12" height="12" rx="2"/><path d="m15.5 10 5-3v10l-5-3z"/>',
  },
];

export const GooMediaMenu: React.FC<GooMediaMenuProps> = ({
  onSelectFiles,
  disabled = false,
  variant = "inline",
  ariaLabel = "사진·동영상 추가 메뉴 열기",
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const filterId = `goo-filter-${uid}`;
  const [isRaised, setIsRaised] = useState(false);

  const isInline = variant === "inline";

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const S = (x: number, k = 400, c = 30): SpringState => ({
      x,
      v: 0,
      t: x,
      k,
      c: reduceMotion ? 2 * Math.sqrt(k) : c,
    });

    const tune = (s: SpringState, k: number, c: number) => {
      s.k = k;
      s.c = reduceMotion ? 2 * Math.sqrt(k) : c;
    };

    const step = (s: SpringState, dt: number) => {
      const a = -s.k * (s.x - s.t) - s.c * s.v;
      s.v += a * dt;
      s.x += s.v * dt;
    };

    const svgWrap = (paths: string, sw = 1.9) =>
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

    const layer = document.createElement("div");
    layer.className = "goo-layer";
    layer.style.filter = `url(#${filterId})`;

    const ui = document.createElement("div");
    ui.className = "goo-ui";

    root.innerHTML = "";
    root.appendChild(layer);
    root.appendChild(ui);

    const T = {
      out: [230, 15] as [number, number],
      in: [520, 34] as [number, number],
      release: [300, 12] as [number, number],
      toast: [260, 17] as [number, number],
      radius: isInline ? 72 : 98,
      stagger: 0.045,
      toastSec: isInline ? 1.2 : 2.0,
    };

    const OX = isInline ? 22 : 170;
    const OY = isInline ? 22 : 190;
    const BS = isInline ? 44 : 48;
    const MS = isInline ? 44 : 62;

    const angles = isInline ? [-118, -62] : [-122, -58];
    const home = angles.map((deg) => {
      const rad = (deg * Math.PI) / 180;
      return { x: Math.cos(rad) * T.radius, y: Math.sin(rad) * T.radius };
    });

    const mainBlob = document.createElement("div");
    mainBlob.className = isInline
      ? "goo-blob goo-blob-main-inline"
      : "goo-blob goo-blob-main";
    mainBlob.style.height = `${MS}px`;

    const mainBtn = document.createElement("button");
    mainBtn.type = "button";
    mainBtn.className = isInline ? "goo-gbtn goo-main goo-main-inline" : "goo-gbtn goo-main";
    mainBtn.setAttribute("aria-label", ariaLabel);
    mainBtn.setAttribute("aria-expanded", "false");
    mainBtn.innerHTML = `<span class="goo-plus">${svgWrap(
      '<path d="M12 5v14M5 12h14"/>',
      2.4
    )}</span><span class="goo-toast"></span>`;

    const plusEl = mainBtn.querySelector(".goo-plus") as HTMLSpanElement;
    const toastEl = mainBtn.querySelector(".goo-toast") as HTMLSpanElement;
    const main = {
      sc: S(1, 520, 16),
      w: S(MS, 300, 20),
      rot: S(0, 320, 20),
    };

    const timers: Array<{ t: number; fn: () => void }> = [];
    const after = (sec: number, fn: () => void) => {
      const timer = { t: sec, fn };
      timers.push(timer);
      return timer;
    };
    const cancel = (timer: { t: number; fn: () => void } | null) => {
      if (!timer) return;
      const idx = timers.indexOf(timer);
      if (idx > -1) timers.splice(idx, 1);
    };

    const bubs: BubbleState[] = ACTIONS.map((act) => {
      const blob = document.createElement("div");
      blob.className = "goo-blob goo-blob-bub";
      blob.style.width = `${BS}px`;
      blob.style.height = `${BS}px`;
      layer.appendChild(blob);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "goo-gbtn goo-bub";
      btn.style.width = `${BS}px`;
      btn.style.height = `${BS}px`;
      btn.setAttribute("aria-label", act.label);
      btn.tabIndex = -1;
      btn.innerHTML = `${svgWrap(act.iconSvg)}<span class="goo-tip">${act.label}</span>`;
      ui.appendChild(btn);

      return {
        blob,
        btn,
        x: S(0),
        y: S(0),
        s: S(0.5, 420, 22),
        pending: null,
        drag: null,
      };
    });

    layer.appendChild(mainBlob);
    ui.appendChild(mainBtn);

    let open = false;
    let toastTimer: { t: number; fn: () => void } | null = null;
    let clock = 0;

    const sendTo = (
      b: BubbleState,
      delay: number,
      pos: { x: number; y: number },
      k: number,
      c: number
    ) => {
      b.pending = { t: delay, pos, k, c };
    };

    function setOpen(v: boolean) {
      if (v === open) return;
      open = v;
      setIsRaised(v);
      mainBtn.setAttribute("aria-expanded", String(v));
      main.rot.t = v ? 135 : 0;
      main.sc.v -= v ? 3 : 1.6;

      bubs.forEach((b, i) => {
        b.btn.tabIndex = v ? 0 : -1;
        if (v) {
          sendTo(b, i * T.stagger, home[i], ...T.out);
          b.s.t = 1;
          tune(b.s, 300, 14);
        } else {
          sendTo(b, (bubs.length - 1 - i) * T.stagger * 0.66, { x: 0, y: 0 }, ...T.in);
          b.s.t = 0.5;
          tune(b.s, 420, 30);
          b.btn.classList.remove("hover");
        }
      });
    }

    function endToast() {
      toastTimer = null;
      mainBtn.classList.remove("toasting");
      tune(main.w, 320, 22);
      main.w.t = MS;
      main.sc.v -= 1.5;
    }

    function triggerAction(i: number) {
      const act = ACTIONS[i];
      if (act.key === "photo") {
        photoInputRef.current?.click();
      } else if (act.key === "video") {
        videoInputRef.current?.click();
      }

      if (isInline) {
        toastEl.innerHTML = svgWrap('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 2.4);
        mainBtn.classList.add("toasting");
        main.sc.v += 4;
        if (toastTimer) cancel(toastTimer);
        toastTimer = after(T.toastSec, endToast);
        return;
      }

      toastEl.innerHTML = `${svgWrap(act.iconSvg)}<span>${act.toast}</span>`;
      toastEl.style.position = "absolute";
      const tw = toastEl.scrollWidth || 120;
      toastEl.style.position = "";

      mainBtn.classList.add("toasting");
      tune(main.w, ...T.toast);
      main.w.t = tw + 44;
      main.sc.v -= 2;
      if (toastTimer) cancel(toastTimer);
      toastTimer = after(T.toastSec, endToast);
    }

    const onMainClick = (e: MouseEvent) => {
      e.stopPropagation();
      if (disabled) return;
      if (toastTimer) {
        cancel(toastTimer);
        endToast();
      }
      setOpen(!open);
    };
    mainBtn.addEventListener("click", onMainClick);

    const band = (r: number, d = 64) => d * (1 - 1 / ((r * 0.55) / d + 1));

    bubs.forEach((b, i) => {
      const btn = b.btn;

      btn.addEventListener("pointerenter", () => {
        if (!open) return;
        btn.classList.add("hover");
        b.s.t = 1.14;
        tune(b.s, 500, 18);
      });

      btn.addEventListener("pointerleave", () => {
        btn.classList.remove("hover");
        if (open && !b.drag) b.s.t = 1;
      });

      btn.addEventListener("pointerdown", (e) => {
        if (!open) return;
        b.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, live: false };
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        b.s.t = 0.92;
      });

      btn.addEventListener("pointermove", (e) => {
        const d = b.drag;
        if (!d || d.id !== e.pointerId) return;
        const dx = e.clientX - d.x0;
        const dy = e.clientY - d.y0;
        const r = Math.hypot(dx, dy);
        if (!d.live && r > 4) {
          d.live = true;
          b.s.t = 1.08;
          btn.classList.remove("hover");
        }
        if (!d.live) return;
        const k = band(r) / (r || 1);
        b.pending = null;
        tune(b.x, 900, 50);
        tune(b.y, 900, 50);
        b.x.t = home[i].x + dx * k;
        b.y.t = home[i].y + dy * k;
      });

      const onUp = (e: PointerEvent) => {
        const d = b.drag;
        if (!d || d.id !== e.pointerId) return;
        b.drag = null;
        if (d.live) {
          tune(b.x, ...T.release);
          tune(b.y, ...T.release);
          b.x.t = home[i].x;
          b.y.t = home[i].y;
          b.s.t = 1;
        } else if (e.type === "pointerup") {
          b.s.t = 1;
          b.s.v += 4;
          after(0.06, () => setOpen(false));
          after(0.18, () => triggerAction(i));
        }
      };

      btn.addEventListener("pointerup", onUp);
      btn.addEventListener("pointercancel", onUp);
      btn.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setOpen(false);
          after(0.18, () => triggerAction(i));
        }
      });
      btn.addEventListener("click", (e) => e.stopPropagation());
    });

    const onDocClick = (e: MouseEvent) => {
      if (open && !root.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("click", onDocClick);
    window.addEventListener("keydown", onKeyDown);

    let rafId = 0;
    let last = performance.now();

    const frameLoop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      clock += dt;

      for (let i = timers.length - 1; i >= 0; i--) {
        if ((timers[i].t -= dt) <= 0) {
          const item = timers.splice(i, 1)[0];
          item.fn();
        }
      }

      const sub = 4;
      const subDt = dt / sub;
      for (let k = 0; k < sub; k++) {
        bubs.forEach((b) => {
          if (b.pending && (b.pending.t -= subDt) <= 0) {
            const p = b.pending;
            b.pending = null;
            tune(b.x, p.k, p.c);
            tune(b.y, p.k, p.c);
            b.x.t = p.pos.x;
            b.y.t = p.pos.y;
          }
          step(b.x, subDt);
          step(b.y, subDt);
          step(b.s, subDt);
        });
        step(main.sc, subDt);
        step(main.w, subDt);
        step(main.rot, subDt);
      }

      const breathe = !open && !toastTimer && !reduceMotion ? Math.sin(clock * 2.2) * 0.015 : 0;
      const w = main.w.x;
      const scMain = main.sc.x + breathe;
      const mt = `translate(${OX - w / 2}px,${OY - MS / 2}px) scale(${scMain})`;
      mainBlob.style.width = `${w}px`;
      mainBlob.style.transform = mt;
      mainBtn.style.width = `${w}px`;
      mainBtn.style.transform = mt;
      plusEl.style.transform = `rotate(${main.rot.x}deg)`;

      bubs.forEach((b) => {
        const x = OX + b.x.x - BS / 2;
        const y = OY + b.y.x - BS / 2;
        const sc = b.s.x;
        const sp = Math.hypot(b.x.v, b.y.v);
        const st = reduceMotion ? 1 : 1 + Math.min(sp / 2600, 0.32);
        const a = Math.atan2(b.y.v, b.x.v);
        b.blob.style.transform = `translate(${x}px,${y}px) rotate(${a}rad) scale(${sc * st},${
          sc / st
        })`;
        b.btn.style.transform = `translate(${x}px,${y}px) scale(${sc})`;
        b.btn.style.opacity = String(clamp((Math.hypot(b.x.x, b.y.x) - 18) / 40, 0, 1));
        b.btn.style.pointerEvents = open ? "auto" : "none";
      });

      rafId = requestAnimationFrame(frameLoop);
    };

    rafId = requestAnimationFrame(frameLoop);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("click", onDocClick);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [ariaLabel, disabled, filterId, isInline]);

  const handleFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    source: "photo" | "video"
  ) => {
    if (e.target.files && e.target.files.length > 0) {
      onSelectFiles(e.target.files, source);
    }
    e.target.value = "";
  };

  return (
    <div
      className={`relative flex flex-col items-center justify-center ${
        isRaised ? "z-30" : "z-10"
      }`}
    >
      {/* Hidden SVG Goo Filter */}
      <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
        <filter id={filterId} x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur in="SourceGraphic" stdDeviation={isInline ? 7 : 10} result="b" />
          <feColorMatrix
            in="b"
            mode="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10"
            result="g"
          />
          <feComposite in="SourceGraphic" in2="g" operator="atop" />
        </filter>
      </svg>

      {/* Real File Inputs: Photo and Video only */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => handleFileChange(e, "photo")}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        multiple
        className="hidden"
        onChange={(e) => handleFileChange(e, "video")}
      />

      {isInline ? (
        <div className="relative w-[44px] h-[44px] overflow-visible flex items-center justify-center">
          <div ref={rootRef} className="goo-root-inline" />
        </div>
      ) : (
        <div className="relative w-[340px] h-[240px] max-w-full overflow-visible flex items-center justify-center">
          <div ref={rootRef} className="goo-root" />
        </div>
      )}
    </div>
  );
};
