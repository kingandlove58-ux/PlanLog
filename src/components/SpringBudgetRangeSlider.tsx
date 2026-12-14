import React, { useEffect, useRef } from "react";

interface SpringBudgetRangeSliderProps {
  minValue: number;
  maxValue: number;
  minLimit?: number;
  maxLimit?: number;
  stepAmount?: number;
  onChange: (nextMin: number, nextMax: number) => void;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

const formatCompactKRW = (val: number) => {
  const rounded = Math.round(val / 1000) * 1000;
  return `${rounded.toLocaleString("ko-KR")}원`;
};

export const SpringBudgetRangeSlider: React.FC<SpringBudgetRangeSliderProps> = ({
  minValue,
  maxValue,
  minLimit = 0,
  maxLimit = 150000,
  stepAmount = 5000,
  onChange,
}) => {
  const areaRef = useRef<HTMLDivElement | null>(null);
  const fillRef = useRef<HTMLSpanElement | null>(null);
  const thumbARef = useRef<HTMLButtonElement | null>(null);
  const thumbBRef = useRef<HTMLButtonElement | null>(null);
  const tipARef = useRef<HTMLSpanElement | null>(null);
  const tipBRef = useRef<HTMLSpanElement | null>(null);
  const tipMergedRef = useRef<HTMLSpanElement | null>(null);

  const valuesRef = useRef({ min: minValue, max: maxValue });
  valuesRef.current = { min: minValue, max: maxValue };

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const renderRef = useRef<((a: number, b: number) => void) | null>(null);

  useEffect(() => {
    const area = areaRef.current;
    const fill = fillRef.current;
    const A = thumbARef.current;
    const B = thumbBRef.current;
    const ta = tipARef.current;
    const tb = tipBRef.current;
    const tm = tipMergedRef.current;

    if (!area || !fill || !A || !B || !ta || !tb || !tm) return;

    const span = maxLimit - minLimit;
    const gapV = () => (34 / Math.max(1, area.clientWidth)) * span;

    const render = (valA: number, valB: number) => {
      const clampedA = clamp(valA, minLimit, maxLimit);
      const clampedB = clamp(valB, minLimit, maxLimit);
      const w = area.clientWidth || 260;
      const xa = ((clampedA - minLimit) / span) * w;
      const xb = ((clampedB - minLimit) / span) * w;

      A.style.transform = `translateX(${xa.toFixed(2)}px)`;
      B.style.transform = `translateX(${xb.toFixed(2)}px)`;
      A.setAttribute("aria-valuenow", String(Math.round(clampedA)));
      B.setAttribute("aria-valuenow", String(Math.round(clampedB)));

      fill.style.left = `${xa.toFixed(2)}px`;
      fill.style.width = `${Math.max(0, xb - xa).toFixed(2)}px`;

      ta.textContent = formatCompactKRW(clampedA);
      tb.textContent = formatCompactKRW(clampedB);
      tm.textContent = `${formatCompactKRW(clampedA)} – ${formatCompactKRW(clampedB)}`;

      const need = (ta.offsetWidth + tb.offsetWidth) / 2 + 10;
      const merged = xb - xa < need;

      const tipAt = (el: HTMLSpanElement, x: number, visible: boolean) => {
        const clampedX = clamp(
          x - el.offsetWidth / 2,
          -4,
          Math.max(0, w - el.offsetWidth + 4)
        );
        el.style.opacity = visible ? "1" : "0";
        el.style.transform = `translateX(${clampedX.toFixed(2)}px)`;
      };

      const mid = (xa + xb) / 2;
      tipAt(ta, xa, !merged);
      tipAt(tb, xb, !merged);
      tipAt(tm, mid, merged);
    };

    renderRef.current = render;

    const snapStep = (v: number) => Math.round(v / stepAmount) * stepAmount;

    let activeDrag: { isA: boolean; pointerId: number } | null = null;

    const bindThumb = (el: HTMLButtonElement, isA: boolean) => {
      const onDown = (e: PointerEvent) => {
        activeDrag = { isA, pointerId: e.pointerId };
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      };

      const onMove = (e: PointerEvent) => {
        if (!activeDrag || activeDrag.isA !== isA || activeDrag.pointerId !== e.pointerId) {
          return;
        }
        const r = area.getBoundingClientRect();
        const raw = clamp(
          minLimit + ((e.clientX - r.left) / Math.max(1, r.width)) * span,
          minLimit,
          maxLimit
        );
        const minGap = Math.max(stepAmount, gapV());
        const curA = valuesRef.current.min;
        const curB = valuesRef.current.max;

        if (isA) {
          const nextA = clamp(snapStep(Math.min(raw, curB - minGap)), minLimit, curB - stepAmount);
          const nextB = clamp(curB, nextA + stepAmount, maxLimit);
          render(nextA, nextB);
          onChangeRef.current(nextA, nextB);
        } else {
          const nextB = clamp(snapStep(Math.max(raw, curA + minGap)), curA + stepAmount, maxLimit);
          const nextA = clamp(curA, minLimit, nextB - stepAmount);
          render(nextA, nextB);
          onChangeRef.current(nextA, nextB);
        }
      };

      const onUp = (e: PointerEvent) => {
        if (!activeDrag || activeDrag.isA !== isA || activeDrag.pointerId !== e.pointerId) {
          return;
        }
        activeDrag = null;
      };

      const onKeyDown = (e: KeyboardEvent) => {
        const d =
          e.key === "ArrowRight" ? stepAmount : e.key === "ArrowLeft" ? -stepAmount : 0;
        if (!d) return;
        e.preventDefault();
        const curA = valuesRef.current.min;
        const curB = valuesRef.current.max;
        if (isA) {
          const nextA = clamp(curA + d, minLimit, curB - stepAmount);
          render(nextA, curB);
          onChangeRef.current(nextA, curB);
        } else {
          const nextB = clamp(curB + d, curA + stepAmount, maxLimit);
          render(curA, nextB);
          onChangeRef.current(curA, nextB);
        }
      };

      el.addEventListener("pointerdown", onDown);
      el.addEventListener("pointermove", onMove);
      el.addEventListener("pointerup", onUp);
      el.addEventListener("pointercancel", onUp);
      el.addEventListener("keydown", onKeyDown);

      return () => {
        el.removeEventListener("pointerdown", onDown);
        el.removeEventListener("pointermove", onMove);
        el.removeEventListener("pointerup", onUp);
        el.removeEventListener("pointercancel", onUp);
        el.removeEventListener("keydown", onKeyDown);
      };
    };

    const unbindA = bindThumb(A, true);
    const unbindB = bindThumb(B, false);

    render(valuesRef.current.min, valuesRef.current.max);
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => render(valuesRef.current.min, valuesRef.current.max))
        : null;
    if (ro) ro.observe(area);

    return () => {
      if (ro) ro.disconnect();
      unbindA();
      unbindB();
      renderRef.current = null;
    };
  }, [minLimit, maxLimit, stepAmount]);

  useEffect(() => {
    renderRef.current?.(minValue, maxValue);
  }, [minValue, maxValue]);

  return (
    <div className="w-full pt-10 pb-1">
      <div
        ref={areaRef}
        className="relative h-7 touch-none select-none"
      >
        <span
          ref={tipARef}
          className="rng-tip font-mono-num"
        />
        <span
          ref={tipBRef}
          className="rng-tip font-mono-num"
        />
        <span
          ref={tipMergedRef}
          className="rng-tip rng-tip-merged font-mono-num"
        />
        <div className="absolute left-0 right-0 top-3 h-2 bg-[#E2D7C5] border border-[#D4C7B2] rounded-full overflow-hidden">
          <span
            ref={fillRef}
            className="absolute top-0 bottom-0 bg-[#EC5A92] rounded-full"
          />
        </div>
        <button
          ref={thumbARef}
          type="button"
          role="slider"
          aria-label="1인 최소 목표 예산"
          aria-valuemin={minLimit}
          aria-valuemax={maxLimit}
          className="rng-thumb"
        />
        <button
          ref={thumbBRef}
          type="button"
          role="slider"
          aria-label="1인 최대 목표 예산"
          aria-valuemin={minLimit}
          aria-valuemax={maxLimit}
          className="rng-thumb"
        />
      </div>
    </div>
  );
};
