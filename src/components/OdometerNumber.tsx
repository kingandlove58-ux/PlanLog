import React, { useEffect, useId, useRef } from "react";

interface OdometerNumberProps {
  value: number;
  digits?: number;
  max?: number;
  prefix?: string;
  suffix?: string;
  staggerMs?: number;
  blurStrength?: number;
  className?: string;
}

interface SpringState {
  x: number;
  v: number;
  t: number;
  k: number;
  c: number;
}

interface ColumnModel {
  c: number;
  p: number;
  el: HTMLSpanElement;
  nodes: HTMLSpanElement[];
  sep: HTMLSpanElement | null;
  feBlur: SVGFEGaussianBlurElement | null;
  filterId: string;
  s: SpringState;
  w: SpringState;
  delayTimer: number | null;
  blur: number;
}

const mod = (n: number, m: number) => ((n % m) + m) % m;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function stepSpring(s: SpringState, dt: number) {
  const a = -s.k * (s.x - s.t) - s.c * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
}

function isSettled(s: SpringState): boolean {
  return Math.abs(s.x - s.t) < 0.0005 && Math.abs(s.v) < 0.0005;
}

export const OdometerNumber: React.FC<OdometerNumberProps> = ({
  value,
  digits = 7,
  max = 9999999,
  prefix = "",
  suffix = "원",
  staggerMs = 45,
  blurStrength = 1,
  className = "",
}) => {
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  const controllerRef = useRef<{
    setValue: (v: number, instant?: boolean) => void;
  } | null>(null);

  const safeValue = Math.max(0, Math.min(max, Math.round(value)));

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const rollK = 320;
    const rollC = reduceMotion ? 2 * Math.sqrt(rollK) : 24;
    const widthK = 380;
    const widthC = reduceMotion ? 2 * Math.sqrt(widthK) : 22;

    root.innerHTML = "";

    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = "position:absolute;width:0;height:0;pointer-events:none;";
    const defs = document.createElementNS(NS, "defs");
    svg.appendChild(defs);
    root.appendChild(svg);

    const makeSpan = (cls: string, text: string) => {
      const s = document.createElement("span");
      s.className = cls;
      s.textContent = text;
      root.appendChild(s);
      return s;
    };

    if (prefix) makeSpan("odo-pre", prefix);
    const probe = makeSpan("odo-probe", "0");
    const sepProbe = makeSpan("odo-probe", ",");

    const cols: ColumnModel[] = [];
    let H = 0;
    let DW = 0;
    let SW = 0;
    let R = 1;

    for (let c = digits - 1; c >= 0; c--) {
      const el = makeSpan("odo-col", "");
      const nodes = Array.from({ length: 4 }, () => {
        const d = document.createElement("span");
        d.className = "odo-dg";
        el.appendChild(d);
        return d;
      });

      const filterId = `odo-cb-${uid}-${c}`;
      const filter = document.createElementNS(NS, "filter");
      filter.id = filterId;
      filter.setAttribute("x", "-20%");
      filter.setAttribute("y", "-60%");
      filter.setAttribute("width", "140%");
      filter.setAttribute("height", "220%");
      const feBlur = document.createElementNS(NS, "feGaussianBlur");
      feBlur.setAttribute("stdDeviation", "0 0");
      filter.appendChild(feBlur);
      defs.appendChild(filter);

      const s: SpringState = { x: 0, v: 0, t: 0, k: rollK, c: rollC };
      const w: SpringState = {
        x: c === 0 ? 1 : 0,
        v: 0,
        t: c === 0 ? 1 : 0,
        k: widthK,
        c: widthC,
      };

      const sep = c > 0 && c % 3 === 0 ? makeSpan("odo-sep", ",") : null;

      cols[c] = {
        c,
        p: 10 ** c,
        el,
        nodes,
        sep,
        feBlur,
        filterId,
        s,
        w,
        delayTimer: null,
        blur: 0,
      };
    }

    if (suffix) makeSpan("odo-suf", suffix);

    const measure = () => {
      const r = probe.getBoundingClientRect();
      H = r.height || 20;
      DW = r.width || 12;
      R = H * 0.9;
      SW = sepProbe.getBoundingClientRect().width || 6;
    };

    const applyTarget = (col: ColumnModel, t: number, instant: boolean) => {
      const s = col.s;
      if (instant || reduceMotion) {
        s.x = s.t = t;
        s.v = 0;
      } else {
        const d = t - s.x;
        if (Math.abs(d) > 25 && (col.c === 0 || s.x >= 1)) {
          s.x += Math.trunc((d - Math.sign(d) * 15) / 10) * 10;
        }
        s.t = t;
      }
      col.w.t = col.c === 0 || t > 0 ? 1 : 0;
      if (instant || reduceMotion) {
        col.w.x = col.w.t;
        col.w.v = 0;
      }
    };

    const renderFrame = () => {
      for (let c = 0; c < cols.length; c++) {
        const col = cols[c];
        const s = col.s;
        const x = s.x;
        const base = Math.floor(x);

        for (let k = 0; k < col.nodes.length; k++) {
          const n = col.nodes[k];
          const i = base - 1 + k;
          const blank = i < 0 || i * col.p > max || (col.c > 0 && i === 0);
          const txt = blank ? "" : String(mod(i, 10));
          if (n.textContent !== txt) n.textContent = txt;
          const a = clamp(((i - x) * H) / R, -1.5, 1.5);
          const cs = Math.cos(a);
          n.style.transform = `translate3d(-50%,${(R * Math.sin(a)).toFixed(2)}px,0) scaleY(${cs.toFixed(3)})`;
          n.style.opacity = (cs * cs * cs).toFixed(3);
        }

        const w = Math.max(0, col.w.x);
        const wc = Math.min(w, 1);
        const op = clamp(w * 1.5 - 0.2, 0, 1);
        col.el.style.width = `${(w * DW).toFixed(2)}px`;
        col.el.style.opacity = String(op);

        if (col.sep) {
          col.sep.style.width = `${(w * SW).toFixed(2)}px`;
          col.sep.style.opacity = String(op);
        }

        const px = Math.abs(s.v) * H;
        const b = reduceMotion
          ? 0
          : Math.round(Math.min(px * 0.0032 * blurStrength, H * 0.16) * 4) / 4;
        if (b !== col.blur) {
          col.blur = b;
          if (b < 0.25) {
            col.el.style.filter = "none";
          } else if (col.feBlur) {
            col.feBlur.setAttribute("stdDeviation", `0 ${b}`);
            col.el.style.filter = `url(#${col.filterId})`;
          }
        }
        col.el.style.transform = `scale(${(0.45 + 0.55 * wc).toFixed(3)},${(
          1 + Math.min(px * 0.00005 * blurStrength, 0.16)
        ).toFixed(3)})`;
      }
    };

    let rafId: number | null = null;
    let lastTime = performance.now();

    const startLoop = () => {
      if (rafId !== null) return;
      lastTime = performance.now();
      const tick = (now: number) => {
        const dt = Math.min((now - lastTime) / 1000, 1 / 30);
        lastTime = now;

        const sub = 4;
        const subDt = dt / sub;
        for (let k = 0; k < sub; k++) {
          for (let c = 0; c < cols.length; c++) {
            stepSpring(cols[c].s, subDt);
            stepSpring(cols[c].w, subDt);
          }
        }

        renderFrame();

        let allSettled = true;
        for (let c = 0; c < cols.length; c++) {
          const col = cols[c];
          if (col.delayTimer !== null || !isSettled(col.s) || !isSettled(col.w)) {
            allSettled = false;
            break;
          }
        }

        if (allSettled) {
          for (let c = 0; c < cols.length; c++) {
            cols[c].s.x = cols[c].s.t;
            cols[c].s.v = 0;
            cols[c].w.x = cols[c].w.t;
            cols[c].w.v = 0;
          }
          renderFrame();
          rafId = null;
        } else {
          rafId = requestAnimationFrame(tick);
        }
      };
      rafId = requestAnimationFrame(tick);
    };

    const setValue = (v: number, instant = false) => {
      cols.forEach((col) => {
        if (col.delayTimer !== null) {
          window.clearTimeout(col.delayTimer);
          col.delayTimer = null;
        }

        const run = () => {
          col.delayTimer = null;
          applyTarget(col, Math.floor(v / col.p), instant);
          if (instant) {
            renderFrame();
          } else {
            startLoop();
          }
        };

        if (instant || reduceMotion || col.c === 0 || !staggerMs) {
          run();
        } else {
          col.delayTimer = window.setTimeout(run, col.c * staggerMs);
          startLoop();
        }
      });
    };

    controllerRef.current = { setValue };

    measure();
    setValue(safeValue, true);

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            measure();
            renderFrame();
          })
        : null;
    if (ro) ro.observe(root);

    document.fonts?.ready.then(() => {
      measure();
      renderFrame();
    });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      cols.forEach((col) => {
        if (col.delayTimer !== null) window.clearTimeout(col.delayTimer);
      });
      controllerRef.current = null;
    };
  }, [digits, max, prefix, suffix, staggerMs, blurStrength, uid]);

  useEffect(() => {
    controllerRef.current?.setValue(safeValue, false);
  }, [safeValue]);

  const ariaLabel = `${prefix}${safeValue.toLocaleString("ko-KR")}${suffix}`;

  return (
    <span
      ref={rootRef}
      className={`odo font-mono-num ${className}`}
      aria-label={ariaLabel}
    />
  );
};
