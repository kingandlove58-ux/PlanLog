import React, { useEffect, useRef, useState } from "react";
import { Film, Image as ImageIcon, Trash2 } from "lucide-react";
import { StageMediaItem } from "../types/quest";

interface PaginationDotsViewerProps {
  items: StageMediaItem[];
  placeName: string;
  surface?: "light" | "dark";
  onRemoveItem: (mediaId: string) => void;
}

interface SpringState {
  x: number;
  v: number;
  t: number;
  k: number;
  c: number;
}

export const PaginationDotsViewer: React.FC<PaginationDotsViewerProps> = ({
  items,
  placeName,
  surface = "light",
  onRemoveItem,
}) => {
  const stripRef = useRef<HTMLDivElement | null>(null);
  const dotsRef = useRef<HTMLDivElement | null>(null);
  const actRef = useRef<HTMLSpanElement | null>(null);
  const isHoveredRef = useRef(false);

  const [activeIndex, setActiveIndex] = useState(0);
  const goRef = useRef<((idx: number, byUser?: boolean) => void) | null>(null);

  const count = items.length;
  const itemSignature = items.map((m) => m.id).join("|");

  useEffect(() => {
    const strip = stripRef.current;
    const dots = dotsRef.current;
    const act = actRef.current;
    if (!strip || !dots || !act || count === 0) {
      goRef.current = null;
      return;
    }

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

    const P = S(0, 170, 22);
    const A = S(0, 400, 30);
    const B = S(0, 400, 30);

    let cur = Math.min(activeIndex, count - 1);
    let clock = 0;
    let userUntil = 0;
    let ready = false;
    let autoTimer = 2.6;

    const getButtons = () =>
      Array.from(dots.querySelectorAll<HTMLButtonElement>("button[data-dot-idx]"));

    const go = (rawIdx: number, byUser = false) => {
      const i = Math.max(0, Math.min(count - 1, rawIdx));
      const dir = i >= cur ? 1 : -1;
      cur = i;
      setActiveIndex(i);
      if (byUser) {
        userUntil = clock + 7;
      }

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
      clock += dt;

      const btns = getButtons();
      if (!ready && btns[cur] && btns[cur].offsetWidth > 0) {
        go(cur, false);
        P.x = P.t;
        A.x = A.t;
        B.x = B.t;
        ready = true;
      }

      if (ready && count > 1 && !isHoveredRef.current && !reduceMotion) {
        autoTimer -= dt;
        if (autoTimer <= 0) {
          autoTimer = 2.6;
          if (clock >= userUntil) {
            go((cur + 1) % count, false);
          }
        }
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

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      goRef.current = null;
    };
  }, [count, itemSignature]);

  if (count === 0) return null;

  const safeIndex = Math.min(activeIndex, count - 1);
  const currentItem = items[safeIndex] || items[0];
  const isDark = surface === "dark";

  return (
    <div
      className={`mt-4 pt-4 border-t flex flex-col items-center ${
        isDark ? "border-white/10" : "border-[#EAE3D5]"
      }`}
      onMouseEnter={() => {
        isHoveredRef.current = true;
      }}
      onMouseLeave={() => {
        isHoveredRef.current = false;
      }}
    >
      <div className="pgd-pager w-full max-w-[360px]">
        <div
          className={`pgd-view relative border ${
            isDark ? "bg-[#2A2825] border-white/15" : "bg-[#EAE3D5] border-[#DED6C6]"
          }`}
        >
          <div ref={stripRef} className="pgd-strip">
            {items.map((item, idx) => (
              <div key={item.id} className="pgd-slide">
                {item.type === "video" ? (
                  <video
                    src={item.url}
                    autoPlay
                    muted
                    loop
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={item.url}
                    alt={`${placeName} 업로드 사진 ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="pgd-scrim" aria-hidden="true" />
                <div className="pgd-caption">
                  <span className="inline-flex items-center text-white" aria-hidden="true">
                    {item.type === "video" ? (
                      <Film className="w-3.5 h-3.5 text-[#EC5A92] shrink-0" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5 text-[#9CC5AA] shrink-0" />
                    )}
                  </span>
                  <span className="font-mono-num text-[11px] text-white/90 shrink-0">
                    {idx + 1} / {count}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {currentItem && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRemoveItem(currentItem.id);
              }}
              aria-label="현재 사진 또는 영상 삭제"
              title="현재 사진/영상 삭제"
              className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-xl bg-[#1E1D1B]/80 hover:bg-[#C6386F] text-[#FBF8F2] border border-white/20 flex items-center justify-center cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div
          ref={dotsRef}
          className={`pgd-dots ${isDark ? "pgd-dots-dark" : ""}`}
          role="tablist"
          aria-label={`${placeName} 업로드 미디어 슬라이드`}
        >
          <span ref={actRef} className="pgd-act" aria-hidden="true" />
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              data-dot-idx={idx}
              aria-selected={idx === safeIndex}
              aria-label={`${idx + 1}번 미디어 보기`}
              onClick={(e) => {
                e.stopPropagation();
                goRef.current?.(idx, true);
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
