import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

const GUIDE_NEVER_KEY = "planlog_guide_never_v1";
const GUIDE_HIDE_UNTIL_KEY = "planlog_guide_hide_until_v1";
const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const TOTAL_PAGES = 5;

export function shouldShowOnboardingGuide(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.localStorage.getItem(GUIDE_NEVER_KEY) === "true") {
      return false;
    }
    const hideUntilRaw = window.localStorage.getItem(GUIDE_HIDE_UNTIL_KEY);
    if (hideUntilRaw) {
      const hideUntil = Number(hideUntilRaw);
      if (Number.isFinite(hideUntil) && Date.now() < hideUntil) {
        return false;
      }
      window.localStorage.removeItem(GUIDE_HIDE_UNTIL_KEY);
    }
    return true;
  } catch {
    return true;
  }
}

interface SpringState {
  x: number;
  v: number;
  t: number;
  k: number;
  c: number;
}

interface CalloutAnnotation {
  id: string;
  label: string;
  text: string;
  boxTop: number;
  boxLeft: number;
  boxWidth: number;
  boxHeight: number;
}

interface AnnotatedScreenshotProps {
  imageSrc: string;
  imageAlt: string;
  imageCropTopPct?: number;
  imageCropHeightPct?: number;
  alignCalloutsToArrow?: boolean;
  annotations: CalloutAnnotation[];
}

const assetUrl = (filename: string) =>
  `${import.meta.env.BASE_URL}assets/aistudio/${filename}`;

const AnnotatedScreenshot: React.FC<AnnotatedScreenshotProps> = ({
  imageSrc,
  imageAlt,
  imageCropTopPct = -25.11,
  imageCropHeightPct = 143.47,
  alignCalloutsToArrow = true,
  annotations,
}) => {
  const leftColRef = useRef<HTMLDivElement | null>(null);
  const shotBoxRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [calloutTops, setCalloutTops] = useState<number[] | null>(null);
  const [arrowLengths, setArrowLengths] = useState<number[] | null>(null);

  const measureLayout = useCallback(() => {
    const leftEl = leftColRef.current;
    const shotEl = shotBoxRef.current;
    if (!leftEl || !shotEl) return;

    const leftRect = leftEl.getBoundingClientRect();
    const shotRect = shotEl.getBoundingClientRect();
    if (shotRect.width <= 0 || shotRect.height <= 0) return;

    const nextArrowLengths = annotations.map((item) => {
      const boxLeftX = shotRect.left + (item.boxLeft / 100) * shotRect.width;
      return Math.max(12, Math.round(boxLeftX - leftRect.right));
    });
    setArrowLengths((prev) =>
      prev &&
      prev.length === nextArrowLengths.length &&
      prev.every((v, idx) => Math.abs(v - nextArrowLengths[idx]) <= 1)
        ? prev
        : nextArrowLengths
    );

    if (!alignCalloutsToArrow) {
      setCalloutTops(null);
      return;
    }

    const heights = annotations.map(
      (_, idx) => cardRefs.current[idx]?.getBoundingClientRect().height ?? 0
    );
    if (heights.some((h) => h <= 0)) return;

    const containerH = shotRect.height;
    const minGap = 6;
    const n = annotations.length;

    const tops = annotations.map((item, idx) => {
      const targetY = ((item.boxTop + item.boxHeight / 2) / 100) * containerH;
      return targetY - heights[idx] / 2;
    });

    if (n === 1) {
      tops[0] = Math.max(0, Math.min(tops[0], Math.max(0, containerH - heights[0])));
    } else {
      for (let iter = 0; iter < 4; iter++) {
        for (let i = 1; i < n; i++) {
          const minTop = tops[i - 1] + heights[i - 1] + minGap;
          if (tops[i] < minTop) {
            const overlap = minTop - tops[i];
            tops[i - 1] -= overlap * 0.5;
            tops[i] += overlap * 0.5;
          }
        }
      }

      if (tops[0] < 0) {
        tops[0] = 0;
        for (let i = 1; i < n; i++) {
          const minTop = tops[i - 1] + heights[i - 1] + minGap;
          if (tops[i] < minTop) tops[i] = minTop;
        }
      }

      const lastBottom = tops[n - 1] + heights[n - 1];
      if (lastBottom > containerH) {
        tops[n - 1] = Math.max(0, containerH - heights[n - 1]);
        for (let i = n - 2; i >= 0; i--) {
          const maxTop = tops[i + 1] - heights[i] - minGap;
          if (tops[i] > maxTop) tops[i] = maxTop;
        }
        if (tops[0] < 0) {
          tops[0] = 0;
          for (let i = 1; i < n; i++) {
            tops[i] = tops[i - 1] + heights[i - 1] + minGap;
          }
        }
      }
    }

    const rounded = tops.map((t) => Math.round(t));
    setCalloutTops((prev) =>
      prev &&
      prev.length === rounded.length &&
      prev.every((v, idx) => Math.abs(v - rounded[idx]) <= 1)
        ? prev
        : rounded
    );
  }, [alignCalloutsToArrow, annotations]);

  useLayoutEffect(() => {
    measureLayout();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measureLayout());
    if (leftColRef.current) ro.observe(leftColRef.current);
    if (shotBoxRef.current) ro.observe(shotBoxRef.current);
    cardRefs.current.forEach((el) => {
      if (el) ro.observe(el);
    });
    return () => ro.disconnect();
  }, [measureLayout]);

  return (
    <div className="relative grid grid-cols-[minmax(0,1fr)_188px] sm:grid-cols-[minmax(0,1fr)_328px] gap-2 sm:gap-4 items-stretch">
      {/* Left Callout Explanations */}
      <div
        ref={leftColRef}
        className={
          alignCalloutsToArrow
            ? "relative"
            : "flex flex-col justify-between gap-2 py-1"
        }
      >
        {annotations.map((item, idx) => {
          const fallbackTopPct = Math.max(
            0,
            Math.min(70, item.boxTop + item.boxHeight / 2 - 14)
          );
          const cardStyle: React.CSSProperties | undefined = alignCalloutsToArrow
            ? calloutTops && calloutTops[idx] !== undefined
              ? { top: `${calloutTops[idx]}px` }
              : { top: `${fallbackTopPct}%` }
            : undefined;

          return (
            <div
              key={item.id}
              ref={(el) => {
                cardRefs.current[idx] = el;
              }}
              style={cardStyle}
              className={`${
                alignCalloutsToArrow ? "absolute left-0 right-0" : ""
              } bg-[#FBF8F2] border border-[#DED6C6] rounded-xl px-2 py-1.5 sm:px-3 sm:py-2 shadow-xs`}
            >
              <div className="flex items-center gap-1.5 mb-0.5">
                <span className="font-mono-num text-[10px] font-bold text-[#D9467E]">
                  {item.label}
                </span>
              </div>
              <p className="text-[10.5px] sm:text-xs font-medium text-[#1E1D1B] leading-snug break-keep">
                {item.text}
              </p>
            </div>
          );
        })}
      </div>

      {/* Right Cropped App Screenshot with Gray Dashed Boxes + Outward Left Arrows */}
      <div className="relative flex items-center justify-center">
        <div
          ref={shotBoxRef}
          className="relative w-full aspect-[1080/1630] rounded-2xl border-2 border-[#DED6C6] bg-[#EFE8DA] shadow-sm"
        >
          <div className="absolute inset-0 rounded-[14px] overflow-hidden">
            <img
              src={imageSrc}
              alt={imageAlt}
              referrerPolicy="no-referrer"
              className="absolute left-0 w-full max-w-none select-none pointer-events-none"
              style={{
                top: `${imageCropTopPct}%`,
                height: `${imageCropHeightPct}%`,
              }}
            />
          </div>

          {/* Gray Dashed Boxes + Arrows pointing left out of each box */}
          {annotations.map((item, idx) => {
            const arrowW = arrowLengths?.[idx] ?? 26;
            return (
              <div
                key={item.id}
                style={{
                  top: `${item.boxTop}%`,
                  left: `${item.boxLeft}%`,
                  width: `${item.boxWidth}%`,
                  height: `${item.boxHeight}%`,
                }}
                className="absolute border-2 border-dashed border-[#7E766B] bg-[#877F73]/10 rounded-lg pointer-events-none"
              >
                <span className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-[#7E766B] text-[#FBF8F2] font-mono-num text-[9px] font-bold flex items-center justify-center shadow-xs">
                  {item.label}
                </span>

                {/* Outward Left Arrow reaching callout card border */}
                <svg
                  width={arrowW}
                  height="16"
                  viewBox={`0 0 ${arrowW} 16`}
                  fill="none"
                  aria-hidden="true"
                  className="absolute right-full top-1/2 -translate-y-1/2 overflow-visible"
                >
                  <line
                    x1={arrowW}
                    y1="8"
                    x2="4"
                    y2="8"
                    stroke="#7E766B"
                    strokeWidth="2"
                    strokeDasharray="3 2"
                  />
                  <path
                    d="M8 3L2 8L8 13"
                    stroke="#7E766B"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface OnboardingGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const OnboardingGuideModal: React.FC<OnboardingGuideModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [activePage, setActivePage] = useState(0);
  const [hideOneWeek, setHideOneWeek] = useState(false);
  const [neverShowAgain, setNeverShowAgain] = useState(false);

  const stripRef = useRef<HTMLDivElement | null>(null);
  const dotsRef = useRef<HTMLDivElement | null>(null);
  const actRef = useRef<HTMLSpanElement | null>(null);
  const goRef = useRef<((idx: number) => void) | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    setActivePage(0);
    try {
      setNeverShowAgain(window.localStorage.getItem(GUIDE_NEVER_KEY) === "true");
      const rawUntil = window.localStorage.getItem(GUIDE_HIDE_UNTIL_KEY);
      const ts = rawUntil ? Number(rawUntil) : 0;
      setHideOneWeek(Number.isFinite(ts) && ts > Date.now());
    } catch {
      setHideOneWeek(false);
      setNeverShowAgain(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const strip = stripRef.current;
    const dots = dotsRef.current;
    const act = actRef.current;
    if (!strip || !dots || !act) {
      goRef.current = null;
      return;
    }

    const reduceMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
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

    const P = S(0, 170, 22);
    const A = S(0, 400, 30);
    const B = S(0, 400, 30);

    let cur = 0;
    let ready = false;

    const getButtons = () =>
      Array.from(
        dots.querySelectorAll<HTMLButtonElement>("button[data-guide-dot-idx]")
      );

    const go = (rawIdx: number) => {
      const i = Math.max(0, Math.min(TOTAL_PAGES - 1, rawIdx));
      const dir = i >= cur ? 1 : -1;
      cur = i;
      setActivePage(i);

      const btns = getButtons();
      btns.forEach((btn, k) => {
        btn.setAttribute("aria-selected", String(k === i));
      });

      P.t = i;
      if (reduceMotion) P.x = i;

      const btn = btns[i];
      if (!btn) return;
      const w = 20;
      const c = btn.offsetLeft + btn.offsetWidth / 2;
      A.t = c - w / 2;
      B.t = c + w / 2;

      if (reduceMotion) {
        A.x = A.t;
        B.x = B.t;
      } else if (dir > 0) {
        tune(B, 520, 34);
        tune(A, 140, 18);
      } else {
        tune(A, 520, 34);
        tune(B, 140, 18);
      }
    };

    goRef.current = go;

    let rafId = 0;
    let last = performance.now();

    const frameLoop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;

      const btns = getButtons();
      if (!ready && btns[cur] && btns[cur].offsetWidth > 0) {
        go(cur);
        P.x = P.t;
        A.x = A.t;
        B.x = B.t;
        ready = true;
      }

      const sub = 4;
      const subDt = dt / sub;
      for (let k = 0; k < sub; k++) {
        step(P, subDt);
        step(A, subDt);
        step(B, subDt);
      }

      strip.style.transform = `translateX(${(-P.x * 100).toFixed(3)}%)`;
      act.style.transform = `translateX(${A.x.toFixed(2)}px)`;
      act.style.width = `${Math.max(8, B.x - A.x).toFixed(2)}px`;

      rafId = requestAnimationFrame(frameLoop);
    };

    rafId = requestAnimationFrame(frameLoop);

    const onResize = () => {
      const btns = getButtons();
      const btn = btns[cur];
      if (!btn) return;
      const w = 20;
      const c = btn.offsetLeft + btn.offsetWidth / 2;
      A.x = A.t = c - w / 2;
      B.x = B.t = c + w / 2;
    };
    window.addEventListener("resize", onResize);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        goRef.current?.(cur + 1);
      } else if (e.key === "ArrowLeft") {
        goRef.current?.(cur - 1);
      } else if (e.key === "Escape") {
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKeyDown);
      goRef.current = null;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleToggleOneWeek = (checked: boolean) => {
    setHideOneWeek(checked);
    if (checked) setNeverShowAgain(false);
    try {
      if (checked) {
        window.localStorage.setItem(
          GUIDE_HIDE_UNTIL_KEY,
          String(Date.now() + ONE_WEEK_MS)
        );
        window.localStorage.removeItem(GUIDE_NEVER_KEY);
      } else {
        window.localStorage.removeItem(GUIDE_HIDE_UNTIL_KEY);
      }
    } catch {
      // Ignore storage failures
    }
  };

  const handleToggleNever = (checked: boolean) => {
    setNeverShowAgain(checked);
    if (checked) setHideOneWeek(false);
    try {
      if (checked) {
        window.localStorage.setItem(GUIDE_NEVER_KEY, "true");
        window.localStorage.removeItem(GUIDE_HIDE_UNTIL_KEY);
      } else {
        window.localStorage.removeItem(GUIDE_NEVER_KEY);
      }
    } catch {
      // Ignore storage failures
    }
  };

  const handleCloseModal = () => {
    try {
      if (neverShowAgain) {
        window.localStorage.setItem(GUIDE_NEVER_KEY, "true");
        window.localStorage.removeItem(GUIDE_HIDE_UNTIL_KEY);
      } else if (hideOneWeek) {
        window.localStorage.setItem(
          GUIDE_HIDE_UNTIL_KEY,
          String(Date.now() + ONE_WEEK_MS)
        );
        window.localStorage.removeItem(GUIDE_NEVER_KEY);
      }
    } catch {
      // Ignore storage failures
    }
    onClose();
  };

  const handlePrev = () => {
    goRef.current?.(activePage - 1);
  };

  const handleNext = () => {
    if (activePage >= TOTAL_PAGES - 1) {
      handleCloseModal();
      return;
    }
    goRef.current?.(activePage + 1);
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="PlanLog 사용 설명서"
      className="fixed inset-0 z-50 bg-[#1E1D1B]/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={handleCloseModal}
    >
      <div
        className="bg-[#F4EFE6] border-2 border-[#DED6C6] rounded-3xl shadow-2xl w-full max-w-[740px] max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar: Title + Close */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#FBF8F2] border-b border-[#DED6C6] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="brand-wordmark text-lg sm:text-xl leading-none">
              Planlog
            </span>
            <span className="text-xs sm:text-sm font-bold text-[#1E1D1B] truncate">
              사용 설명서
            </span>
          </div>

          <button
            type="button"
            onClick={handleCloseModal}
            aria-label="사용 설명서 닫기"
            className="w-8 h-8 rounded-xl bg-[#F4EFE6] border border-[#DED6C6] hover:border-[#1E1D1B] text-[#5E584F] hover:text-[#1E1D1B] flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Spring Slide Carousel Viewport */}
        <div className="h-[min(63vh,540px)] min-h-[340px] overflow-hidden">
          <div ref={stripRef} className="pgd-strip h-full">
            {/* PAGE 1: PlanLog 이용 방법 */}
            <div className="pgd-slide !bg-transparent h-full overflow-y-auto px-4 sm:px-7 py-5 sm:py-7">
              <div className="ink-contour-card p-6 sm:p-8 text-center space-y-5">
                <span className="font-mono-num text-[11px] uppercase tracking-[0.16em] text-[#9CC5AA] block">
                  WELCOME TO PLANLOG · 1/5
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#FBF8F2]">
                  PlanLog 이용 방법
                </h2>
                <p className="text-sm sm:text-base text-[#FBF8F2]/90 leading-relaxed max-w-md mx-auto">
                  PlanLog를 처음 만난 당신!
                  <br />
                  어떻게 이용하는 지 알려줄게요😚
                  <br />
                  다음 장으로 넘어가볼까요?
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 text-left">
                  {[
                    { step: "STEP 01", title: "제목·인원·예산" },
                    { step: "STEP 02", title: "장소·동선·금액" },
                    { step: "STEP 03", title: "요약표·송금 정산" },
                    { step: "STEP 04", title: "로그인 파일 저장" },
                  ].map((item) => (
                    <div
                      key={item.step}
                      className="bg-white/8 border border-white/15 rounded-2xl p-3"
                    >
                      <span className="font-mono-num text-[10px] font-bold text-[#EC5A92] block">
                        {item.step}
                      </span>
                      <span className="text-xs font-semibold text-[#FBF8F2] mt-0.5 block">
                        {item.title}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* PAGE 2: 모임 제목 및 인원과 예산 설정 */}
            <div className="pgd-slide !bg-transparent h-full overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-3.5">
              <div>
                <span className="font-mono-num text-[11px] font-bold text-[#3D7051] uppercase tracking-wider block">
                  GUIDE 2/5
                </span>
                <h3 className="font-display text-lg sm:text-xl font-bold text-[#1E1D1B]">
                  모임 제목 및 인원과 예산 설정
                </h3>
              </div>

              <AnnotatedScreenshot
                imageSrc={assetUrl(
                  "Screenshot_20261217_011410_Chrome_e35f6e9a.jpg"
                )}
                imageAlt="모임 제목 및 인원과 예산 설정 화면 안내"
                annotations={[
                  {
                    id: "p2-title",
                    label: "1",
                    text: "우리 모임은 어떤 모임인가요? 이름을 정해주세요!",
                    boxTop: 18,
                    boxLeft: 7,
                    boxWidth: 86,
                    boxHeight: 11,
                  },
                  {
                    id: "p2-party",
                    label: "2",
                    text: "몇명이서 만나는 지 적어주세요! '참여인원'에서 이름도 적을 수 있습니다.",
                    boxTop: 46.5,
                    boxLeft: 6,
                    boxWidth: 88,
                    boxHeight: 15.5,
                  },
                  {
                    id: "p2-mode",
                    label: "3",
                    text: "1인당 총액을 어떻게 볼 수 있는 지도 고를 수 있어요.",
                    boxTop: 63,
                    boxLeft: 6,
                    boxWidth: 88,
                    boxHeight: 12,
                  },
                ]}
              />
            </div>

            {/* PAGE 3: 장소 • 동선 및 예상 금액 미리보기 */}
            <div className="pgd-slide !bg-transparent h-full overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-3.5">
              <div>
                <span className="font-mono-num text-[11px] font-bold text-[#3D7051] uppercase tracking-wider block">
                  GUIDE 3/5
                </span>
                <h3 className="font-display text-lg sm:text-xl font-bold text-[#1E1D1B]">
                  장소 · 동선 및 예상 금액 미리보기
                </h3>
              </div>

              <AnnotatedScreenshot
                imageSrc={assetUrl(
                  "Screenshot_20261217_011427_Chrome_31f0a4b3.jpg"
                )}
                imageAlt="장소 입력, 링크 변경, 사진 업로드 및 정산 배분 방식 안내"
                annotations={[
                  {
                    id: "p3-place",
                    label: "1",
                    text: "장소를 입력하고 '링크 변경'으로 해당 장소의 위치를 링크로 걸 수 있어요!",
                    boxTop: 30.5,
                    boxLeft: 12,
                    boxWidth: 81,
                    boxHeight: 19,
                  },
                  {
                    id: "p3-split",
                    label: "2",
                    text: "'각자 입력'은 인원별 금액을 따로, '똑같이 1/N'은 전체를 똑같이 나눠 계산해요.",
                    boxTop: 54.5,
                    boxLeft: 12,
                    boxWidth: 81,
                    boxHeight: 7.5,
                  },
                  {
                    id: "p3-extra",
                    label: "3",
                    text: "참여 인원을 늘려 별도로 인원을 추가하면 추가된 인원의 이름과 예상 금액도 따로 쓸 수 있어요!",
                    boxTop: 65,
                    boxLeft: 12,
                    boxWidth: 81,
                    boxHeight: 28,
                  },
                ]}
              />
            </div>

            {/* PAGE 4: 전체 예상 소비 비용 및 차수별 송금 */}
            <div className="pgd-slide !bg-transparent h-full overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4">
              <div>
                <span className="font-mono-num text-[11px] font-bold text-[#3D7051] uppercase tracking-wider block">
                  GUIDE 4/5
                </span>
                <h3 className="font-display text-lg sm:text-xl font-bold text-[#1E1D1B]">
                  전체 예상 소비 비용 및 차수별 송금
                </h3>
              </div>

              <div className="space-y-4">
                <AnnotatedScreenshot
                  imageSrc={assetUrl(
                    "Screenshot_20261217_011429_Chrome_41006104.jpg"
                  )}
                  imageAlt="비용 요약표 영수증 화면 안내"
                  annotations={[
                    {
                      id: "p4-summary",
                      label: "1",
                      text: "비용 요약표에서 코스별 비용과 풀코스 1인 예상·총무 합산 결제 총액을 한눈에 확인하고 영수증 이미지로 저장할 수 있어요!",
                      boxTop: 27,
                      boxLeft: 6,
                      boxWidth: 88,
                      boxHeight: 65,
                    },
                  ]}
                />

                <AnnotatedScreenshot
                  imageSrc={assetUrl(
                    "Screenshot_20261217_011515_Chrome_d79b1121.jpg"
                  )}
                  imageAlt="차수별 송금 정산 화면 안내"
                  imageCropTopPct={-23.77}
                  imageCropHeightPct={140.65}
                  annotations={[
                    {
                      id: "p4-member-cost",
                      label: "2",
                      text: "차수별 송금 정산에서는 각 인원마다 '지출 -', '내야되는 비용 $' 금액을 확인할 수 있어요.",
                      boxTop: 37,
                      boxLeft: 5.5,
                      boxWidth: 50,
                      boxHeight: 16.5,
                    },
                    {
                      id: "p4-transfer",
                      label: "3",
                      text: "아래 '최종 송금 안내'에서 누가 누구에게 더 줘야할 지를 알 수 있어요!",
                      boxTop: 55,
                      boxLeft: 5.5,
                      boxWidth: 89,
                      boxHeight: 13,
                    },
                  ]}
                />
              </div>
            </div>

            {/* PAGE 5: 오늘의 약속의 저장 '로그인' */}
            <div className="pgd-slide !bg-transparent h-full overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4">
              <div>
                <span className="font-mono-num text-[11px] font-bold text-[#3D7051] uppercase tracking-wider block">
                  GUIDE 5/5
                </span>
                <h3 className="font-display text-lg sm:text-xl font-bold text-[#1E1D1B]">
                  오늘의 약속의 저장 &lsquo;로그인&rsquo;
                </h3>
              </div>

              <div className="space-y-4">
                <AnnotatedScreenshot
                  imageSrc={assetUrl(
                    "Screenshot_20261217_011437_Chrome_e2acd654.jpg"
                  )}
                  imageAlt="Google 로그인 화면 안내"
                  annotations={[
                    {
                      id: "p5-login-gate",
                      label: "1",
                      text: "로그인하면 내 모임 기록을 영구 보관할 수 있습니다.",
                      boxTop: 59,
                      boxLeft: 9,
                      boxWidth: 82,
                      boxHeight: 12,
                    },
                  ]}
                />

                <AnnotatedScreenshot
                  imageSrc={assetUrl(
                    "Screenshot_20261217_011451_Chrome_6fd28eb0.jpg"
                  )}
                  imageAlt="파일 카테고리에 저장 화면 안내"
                  annotations={[
                    {
                      id: "p5-archive",
                      label: "2",
                      text: "오늘의 약속이 사라지지 않도록 파일에 저장해보세요! 카테고리별로 깔끔하게 관리할 수 있어요.",
                      boxTop: 43,
                      boxLeft: 5,
                      boxWidth: 90,
                      boxHeight: 39,
                    },
                  ]}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer: Spring Pagination Dots + Prev/Next + Dismissal Checkboxes */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#FBF8F2] border-t border-[#DED6C6] space-y-3 shrink-0">
          {/* Spring Stretching Pagination Dots */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handlePrev}
              disabled={activePage === 0}
              className="tactile-btn btn-paper px-3.5 h-10 text-xs sm:text-sm font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>이전</span>
            </button>

            <div className="flex flex-col items-center gap-1">
              <div
                ref={dotsRef}
                className="pgd-dots !mt-0"
                role="tablist"
                aria-label="사용 설명서 페이지"
              >
                <span ref={actRef} className="pgd-act" aria-hidden="true" />
                {Array.from({ length: TOTAL_PAGES }, (_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    role="tab"
                    data-guide-dot-idx={idx}
                    aria-selected={idx === activePage}
                    aria-label={`${idx + 1}페이지 보기`}
                    onClick={() => goRef.current?.(idx)}
                  />
                ))}
              </div>
              <span className="font-mono-num text-[11px] font-semibold text-[#6E685F]">
                {activePage + 1} / {TOTAL_PAGES}
              </span>
            </div>

            <button
              type="button"
              onClick={handleNext}
              className="tactile-btn btn-pink px-4 h-10 text-xs sm:text-sm font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span>{activePage === TOTAL_PAGES - 1 ? "시작하기" : "다음"}</span>
              {activePage < TOTAL_PAGES - 1 && (
                <ChevronRight className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* 1-Week / Never Show Again Checkboxes */}
          <div className="pt-2.5 border-t border-[#EAE3D5] flex flex-wrap items-center justify-start gap-x-4 gap-y-1.5 text-xs text-[#5E584F]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hideOneWeek}
                onChange={(e) => handleToggleOneWeek(e.target.checked)}
                className="w-4 h-4 accent-[#D9467E] rounded cursor-pointer"
              />
              <span>일주일 동안 보지 않기</span>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={neverShowAgain}
                onChange={(e) => handleToggleNever(e.target.checked)}
                className="w-4 h-4 accent-[#1E1D1B] rounded cursor-pointer"
              />
              <span>다시는 보지 않기</span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === "undefined") return modalContent;
  return createPortal(modalContent, document.body);
};
