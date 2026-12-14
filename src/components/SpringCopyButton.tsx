import React, { useEffect, useRef } from "react";

interface SpringCopyButtonProps {
  label?: string;
  copiedLabel?: string;
  onCopy: () => void | Promise<void>;
  variant?: "ink" | "pink" | "paper";
  iconType?: "copy" | "share";
  iconOnly?: boolean;
  className?: string;
  ariaLabel?: string;
  title?: string;
}

interface SpringState {
  x: number;
  v: number;
  t: number;
  k: number;
  c: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const SpringCopyButton: React.FC<SpringCopyButtonProps> = ({
  label = "복사",
  copiedLabel = "복사 완료!",
  onCopy,
  variant = "ink",
  iconType = "copy",
  iconOnly = false,
  className = "",
  ariaLabel,
  title,
}) => {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const copyIconRef = useRef<SVGSVGElement | null>(null);
  const okIconRef = useRef<SVGSVGElement | null>(null);
  const rollRef = useRef<HTMLSpanElement | null>(null);
  const wordWrapRef = useRef<HTMLSpanElement | null>(null);
  const firstLabelRef = useRef<HTMLSpanElement | null>(null);
  const secondLabelRef = useRef<HTMLSpanElement | null>(null);
  const triggerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const copyIcon = copyIconRef.current;
    const okIcon = okIconRef.current;
    const roll = rollRef.current;
    const wrap = wordWrapRef.current;
    const firstEl = firstLabelRef.current;
    const secondEl = secondLabelRef.current;

    if (!copyIcon || !okIcon) return;
    if (!iconOnly && (!roll || !wrap || !firstEl || !secondEl)) return;

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const S = (x: number, k: number, c: number): SpringState => ({
      x,
      v: 0,
      t: x,
      k,
      c: reduceMotion ? 2 * Math.sqrt(k) : c,
    });

    const step = (s: SpringState, dt: number) => {
      const a = -s.k * (s.x - s.t) - s.c * s.v;
      s.v += a * dt;
      s.x += s.v * dt;
    };

    const isSettled = (s: SpringState) =>
      Math.abs(s.x - s.t) < 0.0008 && Math.abs(s.v) < 0.0008;

    const measureWidths = () =>
      iconOnly || !firstEl || !secondEl
        ? [0, 0]
        : [Math.max(24, firstEl.offsetWidth), Math.max(24, secondEl.offsetWidth)];

    const [w0] = measureWidths();
    const R = S(0, 260, 20);
    const I = S(0, 420, 18);
    const RW = S(w0, 300, 24);

    let resetTimer: number | null = null;
    let rafId: number | null = null;
    let last = performance.now();

    const renderFrame = () => {
      if (!iconOnly && roll && wrap) {
        roll.style.width = `${RW.x.toFixed(2)}px`;
        wrap.style.transform = `translateY(${(-20 * R.x).toFixed(2)}px)`;
      }
      const i = clamp(I.x, -0.2, 1.2);
      copyIcon.style.opacity = clamp(1 - i * 1.6, 0, 1).toFixed(3);
      copyIcon.style.transform = `scale(${(1 - 0.5 * clamp(i, 0, 1)).toFixed(3)}) rotate(${(
        -40 * clamp(i, 0, 1)
      ).toFixed(1)}deg)`;
      okIcon.style.opacity = clamp(i * 1.6 - 0.4, 0, 1).toFixed(3);
      okIcon.style.transform = `scale(${(0.4 + 0.6 * i).toFixed(3)})`;
    };

    const startLoop = () => {
      if (rafId !== null) return;
      last = performance.now();
      const tick = (now: number) => {
        const dt = Math.min((now - last) / 1000, 1 / 30);
        last = now;
        const sub = 4;
        const subDt = dt / sub;
        for (let k = 0; k < sub; k++) {
          step(R, subDt);
          step(I, subDt);
          step(RW, subDt);
        }
        renderFrame();

        if (isSettled(R) && isSettled(I) && isSettled(RW)) {
          R.x = R.t;
          R.v = 0;
          I.x = I.t;
          I.v = 0;
          RW.x = RW.t;
          RW.v = 0;
          renderFrame();
          rafId = null;
        } else {
          rafId = requestAnimationFrame(tick);
        }
      };
      rafId = requestAnimationFrame(tick);
    };

    triggerRef.current = () => {
      const widths = measureWidths();
      if (reduceMotion) {
        R.x = R.t = 1;
        I.x = I.t = 1;
        RW.x = RW.t = widths[1];
        renderFrame();
      } else {
        R.t = 1;
        I.t = 1;
        RW.t = widths[1];
        startLoop();
      }

      if (resetTimer !== null) window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        const latestWidths = measureWidths();
        if (reduceMotion) {
          R.x = R.t = 0;
          I.x = I.t = 0;
          RW.x = RW.t = latestWidths[0];
          renderFrame();
        } else {
          R.t = 0;
          I.t = 0;
          RW.t = latestWidths[0];
          startLoop();
        }
      }, 1900);
    };

    const syncWidthOnReady = () => {
      const [initialW] = measureWidths();
      if (R.t === 0) {
        RW.x = RW.t = initialW;
        renderFrame();
      }
    };

    renderFrame();
    document.fonts?.ready.then(syncWidthOnReady);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (resetTimer !== null) window.clearTimeout(resetTimer);
      triggerRef.current = null;
    };
  }, [label, copiedLabel, iconOnly]);

  const variantClass =
    variant === "ink"
      ? "btn-ink"
      : variant === "pink"
        ? "btn-pink"
        : "btn-paper";

  const okColorClass =
    variant === "paper" ? "text-[#3D7051]" : "text-[#6EE7B7]";

  const handleClick = async () => {
    triggerRef.current?.();
    await onCopy();
  };

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={handleClick}
      aria-label={ariaLabel || label}
      title={title || ariaLabel || label}
      className={`tactile-btn ${variantClass} spring-cp-btn ${className}`}
    >
      <span className="spring-cp-ic" aria-hidden="true">
        {iconType === "share" ? (
          <svg
            ref={copyIconRef}
            className="spring-cp-svg"
            viewBox="0 0 24 24"
          >
            <circle cx="18" cy="5" r="2.75" />
            <circle cx="6" cy="12" r="2.75" />
            <circle cx="18" cy="19" r="2.75" />
            <path d="M8.59 13.51l6.83 3.98" />
            <path d="M15.41 6.51l-6.82 3.98" />
          </svg>
        ) : (
          <svg
            ref={copyIconRef}
            className="spring-cp-svg"
            viewBox="0 0 24 24"
          >
            <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
            <path d="M15.5 8.5V7a2.5 2.5 0 0 0-2.5-2.5H7A2.5 2.5 0 0 0 4.5 7v6A2.5 2.5 0 0 0 7 15.5h1.5" />
          </svg>
        )}
        <svg
          ref={okIconRef}
          className={`spring-cp-svg spring-cp-ok ${okColorClass}`}
          viewBox="0 0 24 24"
        >
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
      {!iconOnly && (
        <span ref={rollRef} className="spring-cp-roll">
          <span ref={wordWrapRef} className="spring-cp-w">
            <span ref={firstLabelRef} className="spring-cp-label">
              {label}
            </span>
            <span
              ref={secondLabelRef}
              className={`spring-cp-label font-bold ${okColorClass}`}
            >
              {copiedLabel}
            </span>
          </span>
        </span>
      )}
    </button>
  );
};
