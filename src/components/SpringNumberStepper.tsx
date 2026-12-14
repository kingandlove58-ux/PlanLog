import React, { useEffect, useRef } from "react";

interface SpringNumberStepperProps {
  value: number;
  min?: number;
  max?: number;
  suffix?: string;
  label?: string;
  surface?: "light" | "dark";
  onChange: (nextValue: number) => void;
  decrementAriaLabel?: string;
  incrementAriaLabel?: string;
  className?: string;
}

interface SpringState {
  x: number;
  v: number;
  t: number;
  k: number;
  c: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const SpringNumberStepper: React.FC<SpringNumberStepperProps> = ({
  value,
  min = 1,
  max = 30,
  suffix = "명",
  label,
  surface = "light",
  onChange,
  decrementAriaLabel = "인원 감소",
  incrementAriaLabel = "인원 증가",
  className = "",
}) => {
  const minusRef = useRef<HTMLButtonElement | null>(null);
  const plusRef = useRef<HTMLButtonElement | null>(null);
  const numBoxRef = useRef<HTMLDivElement | null>(null);
  const naRef = useRef<HTMLSpanElement | null>(null);
  const nbRef = useRef<HTMLSpanElement | null>(null);

  const prevValueRef = useRef<number>(value);

  const runtimeRef = useRef<{
    triggerChange: (nextVal: number, prevVal: number) => void;
    hitWall: (dir: -1 | 1) => void;
  } | null>(null);

  useEffect(() => {
    const minus = minusRef.current;
    const plus = plusRef.current;
    const numBox = numBoxRef.current;
    const na = naRef.current;
    const nb = nbRef.current;

    if (!minus || !plus || !numBox || !na || !nb) return;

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
      Math.abs(s.x - s.t) < 0.001 && Math.abs(s.v) < 0.001;

    const R = S(0, 260, 24);
    const KM = S(0, 600, 14);
    const KP = S(0, 600, 14);
    const NN = S(0, 500, 16);
    let dir = 1;
    let rafId: number | null = null;
    let last = performance.now();

    const renderFrame = () => {
      const r = R.x;
      na.style.transform = `translateX(${(dir * r * 100).toFixed(2)}%)`;
      na.style.opacity = clamp(1 - Math.abs(r), 0, 1).toFixed(3);
      nb.style.transform = `translateX(${((r - 1) * dir * 100).toFixed(2)}%)`;
      nb.style.opacity = clamp(r, 0, 1).toFixed(3);
      minus.style.transform = `translateX(${(KM.x * 0.06).toFixed(2)}px)`;
      plus.style.transform = `translateX(${(KP.x * 0.06).toFixed(2)}px)`;
      numBox.style.transform = `translateX(${(NN.x * 0.04).toFixed(2)}px)`;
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
          step(KM, subDt);
          step(KP, subDt);
          step(NN, subDt);
        }
        renderFrame();

        if (isSettled(R) && isSettled(KM) && isSettled(KP) && isSettled(NN)) {
          R.x = R.t = 0;
          R.v = 0;
          KM.x = KM.t = 0;
          KM.v = 0;
          KP.x = KP.t = 0;
          KP.v = 0;
          NN.x = NN.t = 0;
          NN.v = 0;
          renderFrame();
          rafId = null;
        } else {
          rafId = requestAnimationFrame(tick);
        }
      };
      rafId = requestAnimationFrame(tick);
    };

    na.textContent = `${value}${suffix}`;
    nb.textContent = "";
    renderFrame();

    runtimeRef.current = {
      triggerChange: (nextVal: number, prevVal: number) => {
        nb.textContent = `${prevVal}${suffix}`;
        na.textContent = `${nextVal}${suffix}`;
        dir = nextVal >= prevVal ? 1 : -1;
        if (reduceMotion) {
          R.x = R.t = R.v = 0;
          renderFrame();
        } else {
          R.x = 1;
          R.v = 0;
          startLoop();
        }
      },
      hitWall: (d: -1 | 1) => {
        if (reduceMotion) return;
        (d < 0 ? KM : KP).v = 300 * d;
        NN.v = 160 * d;
        startLoop();
      },
    };

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      runtimeRef.current = null;
    };
  }, [suffix]);

  useEffect(() => {
    if (value !== prevValueRef.current) {
      runtimeRef.current?.triggerChange(value, prevValueRef.current);
      prevValueRef.current = value;
    }
  }, [value]);

  const handleStep = (d: -1 | 1) => {
    const next = value + d;
    if (next < min || next > max) {
      runtimeRef.current?.hitWall(d);
      return;
    }
    onChange(next);
  };

  const isDark = surface === "dark";

  return (
    <div
      className={`flex items-center justify-between border-1.5 rounded-xl overflow-hidden ${
        isDark
          ? "bg-[#2A2825] border-[#3F3B36]"
          : "bg-[#F4EFE6] border-[#D6CCBA]"
      } ${className}`}
    >
      {label && (
        <span
          className={`px-3 text-xs font-medium whitespace-nowrap ${
            isDark ? "text-[#C9C1B5]" : "text-[#5E584F]"
          }`}
        >
          {label}
        </span>
      )}
      <div className="flex items-center">
        <button
          ref={minusRef}
          type="button"
          onClick={() => handleStep(-1)}
          aria-label={decrementAriaLabel}
          className={`w-10 h-10 sm:h-11 flex items-center justify-center border-l cursor-pointer transition-colors ${
            isDark
              ? "border-[#3F3B36] text-[#FBF8F2] hover:bg-[#383531] hover:text-[#EC5A92]"
              : "border-[#D6CCBA] text-[#1E1D1B] hover:bg-[#EAE3D5] hover:text-[#D9467E]"
          } ${value <= min ? "opacity-40" : ""}`}
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current stroke-[2.2]">
            <path d="M6 12h12" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        <div
          ref={numBoxRef}
          aria-live="polite"
          className={`relative w-14 h-8 overflow-hidden font-mono-num text-sm font-bold ${
            isDark ? "text-[#FBF8F2]" : "text-[#1E1D1B]"
          }`}
        >
          <span
            ref={naRef}
            className="absolute inset-0 flex items-center justify-center whitespace-nowrap"
          >
            {value}
            {suffix}
          </span>
          <span
            ref={nbRef}
            className="absolute inset-0 flex items-center justify-center whitespace-nowrap"
          />
        </div>

        <button
          ref={plusRef}
          type="button"
          onClick={() => handleStep(1)}
          aria-label={incrementAriaLabel}
          className={`w-10 h-10 sm:h-11 flex items-center justify-center border-l cursor-pointer transition-colors ${
            isDark
              ? "border-[#3F3B36] text-[#FBF8F2] hover:bg-[#383531] hover:text-[#EC5A92]"
              : "border-[#D6CCBA] text-[#1E1D1B] hover:bg-[#EAE3D5] hover:text-[#D9467E]"
          } ${value >= max ? "opacity-40" : ""}`}
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current stroke-[2.2]">
            <path d="M6 12h12M12 6v12" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </div>
  );
};
