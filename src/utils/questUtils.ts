import LZString from "lz-string";
import {
  MapProvider,
  PLACE_CATEGORIES,
  PaymentDisplayMode,
  PlaceCategory,
  QuestPlan,
  QuestStage,
  SettlementTransfer,
  SplitMode,
  TravelMode,
} from "../types/quest";

export function formatKRW(amount: number): string {
  return `${Math.round(amount).toLocaleString("ko-KR")}원`;
}

export function normalizeCategory(raw?: string): PlaceCategory {
  if (!raw) return "음식";
  if ((PLACE_CATEGORIES as readonly string[]).includes(raw)) {
    return raw as PlaceCategory;
  }
  if (raw.includes("카페") || raw.includes("디저트")) return "카페";
  if (raw.includes("사진") || raw.includes("네컷") || raw.includes("포토")) return "사진";
  if (
    raw.includes("놀") ||
    raw.includes("펍") ||
    raw.includes("바") ||
    raw.includes("보드") ||
    raw.includes("전시") ||
    raw.includes("산책")
  ) {
    return "놀거리";
  }
  return "음식";
}

export function getDefaultMemberNames(count: number): string[] {
  return Array.from({ length: count }, (_, idx) =>
    idx === 0 ? "총무(나)" : `멤버 ${idx + 1}`
  );
}

export function normalizeMemberNames(
  names: string[] | undefined,
  maxCount: number
): string[] {
  const base = Array.isArray(names) ? [...names] : [];
  const result: string[] = [];
  for (let i = 0; i < maxCount; i++) {
    const candidate = typeof base[i] === "string" ? base[i].trim() : "";
    result.push(candidate || (i === 0 ? "총무(나)" : `멤버 ${i + 1}`));
  }
  return result;
}

export function isValidHttpUrl(value?: string): boolean {
  if (!value) return false;
  try {
    const u = new URL(value.trim());
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export function buildMapSearchUrl(
  query: string,
  customMapUrl?: string,
  mapProvider: MapProvider = "naver"
): string {
  if (customMapUrl && isValidHttpUrl(customMapUrl)) {
    return customMapUrl.trim();
  }
  const clean = query.trim() || "서울";
  if (mapProvider === "kakao") {
    return `https://map.kakao.com/link/search/${encodeURIComponent(clean)}`;
  }
  if (mapProvider === "google") {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clean)}`;
  }
  return `https://map.naver.com/p/search/${encodeURIComponent(clean)}`;
}

export function buildNaverDirectionsUrl(customRouteUrl?: string): string {
  if (customRouteUrl && isValidHttpUrl(customRouteUrl)) {
    return customRouteUrl.trim();
  }
  return "https://map.naver.com/p/directions/-/-/-/transit";
}

export function buildMapLegDirectionsUrl(
  origin: string,
  destination: string,
  customRouteUrl?: string,
  travelMode: TravelMode = "walking"
): string {
  if (customRouteUrl && isValidHttpUrl(customRouteUrl)) {
    return customRouteUrl.trim();
  }
  const mode =
    travelMode === "transit" || travelMode === "driving" ? travelMode : "walking";
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
    origin.trim() || "서울"
  )}&destination=${encodeURIComponent(
    destination.trim() || "서울"
  )}&travelmode=${mode}`;
}

export function getStageMemberAmounts(stage: QuestStage): number[] {
  const count = Math.max(1, stage.participants);
  if (stage.splitMode === "custom") {
    return Array.from({ length: count }, (_, idx) =>
      Math.max(0, Number(stage.memberPrices?.[idx]) || 0)
    );
  }
  const unit = Math.max(0, Number(stage.pricePerPerson) || 0);
  return Array.from({ length: count }, () => unit);
}

export function getStageTotal(stage: QuestStage): number {
  return getStageMemberAmounts(stage).reduce((sum, amt) => sum + amt, 0);
}

export function getStageAveragePerPerson(stage: QuestStage): number {
  const count = Math.max(1, stage.participants);
  return Math.round(getStageTotal(stage) / count);
}

export function computeSettlementTransfers(plan: QuestPlan): {
  memberNames: string[];
  paidTotals: number[];
  owedTotals: number[];
  transfers: SettlementTransfer[];
  hasMultiplePayers: boolean;
} {
  const maxSlot = Math.max(
    plan.partySize,
    ...plan.stages.map((s) => Math.max(s.participants, (s.paidByMemberIndex ?? 0) + 1))
  );
  const memberNames = normalizeMemberNames(plan.memberNames, maxSlot);
  const paidTotals = new Array<number>(maxSlot).fill(0);
  const owedTotals = new Array<number>(maxSlot).fill(0);

  const payerIndices = new Set<number>();

  plan.stages.forEach((stage) => {
    const payerIdx = Math.min(maxSlot - 1, Math.max(0, stage.paidByMemberIndex ?? 0));
    payerIndices.add(payerIdx);
    const amounts = getStageMemberAmounts(stage);
    const stageTotal = amounts.reduce((sum, a) => sum + a, 0);
    paidTotals[payerIdx] += stageTotal;

    amounts.forEach((amt, m) => {
      owedTotals[m] += amt;
    });
  });

  const balances = memberNames.map((name, idx) => ({
    name,
    net: paidTotals[idx] - owedTotals[idx],
  }));

  const creditors = balances
    .filter((b) => b.net > 0)
    .map((b) => ({ ...b }))
    .sort((a, b) => b.net - a.net);

  const debtors = balances
    .filter((b) => b.net < 0)
    .map((b) => ({ name: b.name, debt: -b.net }))
    .sort((a, b) => b.debt - a.debt);

  const transfers: SettlementTransfer[] = [];
  let ci = 0;
  let di = 0;

  while (ci < creditors.length && di < debtors.length) {
    const c = creditors[ci];
    const d = debtors[di];
    const amt = Math.min(c.net, d.debt);
    if (amt > 0) {
      transfers.push({
        fromName: d.name,
        toName: c.name,
        amount: Math.round(amt),
      });
    }
    c.net -= amt;
    d.debt -= amt;
    if (c.net <= 0.5) ci++;
    if (d.debt <= 0.5) di++;
  }

  return {
    memberNames,
    paidTotals,
    owedTotals,
    transfers,
    hasMultiplePayers: payerIndices.size > 1 || (payerIndices.size === 1 && !payerIndices.has(0)),
  };
}

export function encodeQuestToHash(plan: QuestPlan): string {
  const compact = {
    t: plan.questTitle,
    p: plan.partySize,
    b0: plan.budgetMinPerPerson ?? 0,
    b1: plan.budgetMaxPerPerson ?? 0,
    m: plan.memberNames ?? [],
    s: plan.stages.map((st) => ({
      n: st.placeName,
      a: normalizeCategory(st.activityType),
      m: st.recommendedMenu,
      c: st.pricePerPerson,
      sm: st.splitMode,
      mp:
        st.splitMode === "custom" ||
        (Array.isArray(st.memberPrices) && st.memberPrices.some((v) => v > 0))
          ? st.memberPrices
          : undefined,
      r: st.travelFromPrev,
      q: st.mapSearchQuery,
      u: st.customMapUrl || undefined,
      mpv: st.mapProvider || undefined,
      ru: st.customRouteUrl || undefined,
      tm: st.travelMode || undefined,
      k: st.participants,
      pb: st.paidByMemberIndex ?? 0,
    })),
  };
  const compressed = LZString.compressToEncodedURIComponent(JSON.stringify(compact));
  return `#q=${compressed}`;
}

export function decodeQuestFromHash(hash: string): QuestPlan | null {
  if (!hash || !hash.startsWith("#q=")) return null;
  try {
    const encoded = hash.slice(3);
    const json = LZString.decompressFromEncodedURIComponent(encoded);
    if (!json) return null;
    const parsed = JSON.parse(json) as {
      t?: string;
      p?: number;
      b?: number;
      b0?: number;
      b1?: number;
      m?: string[];
      s?: Array<{
        n?: string;
        a?: string;
        m?: string;
        c?: number;
        sm?: string;
        mp?: number[];
        r?: string;
        q?: string;
        u?: string;
        mpv?: string;
        ru?: string;
        tm?: string;
        k?: number;
        pb?: number;
      }>;
    };
    if (!Array.isArray(parsed.s) || parsed.s.length === 0) return null;
    const partySize = Math.min(30, Math.max(1, Number(parsed.p) || 4));
    const stages: QuestStage[] = parsed.s.map((st, idx) => {
      const splitMode: SplitMode = st.sm === "custom" ? "custom" : "equal";
      const participants = Math.min(30, Math.max(1, Number(st.k) || partySize));
      const memberPrices = Array.isArray(st.mp)
        ? Array.from({ length: participants }, (_, i) => Math.max(0, Number(st.mp?.[i]) || 0))
        : undefined;
      return {
        id: `stage-shared-${idx}-${Date.now()}`,
        placeName: typeof st.n === "string" && st.n.trim() ? st.n : `행선지 ${idx + 1}`,
        activityType: normalizeCategory(st.a),
        recommendedMenu: typeof st.m === "string" ? st.m : "",
        pricePerPerson: Math.max(0, Number(st.c) || 0),
        splitMode,
        memberPrices,
        travelFromPrev: typeof st.r === "string" ? st.r : "",
        mapSearchQuery: typeof st.q === "string" && st.q.trim() ? st.q : st.n || "서울",
        customMapUrl: typeof st.u === "string" && st.u.trim() ? st.u.trim() : undefined,
        mapProvider:
          st.mpv === "kakao" || st.mpv === "google" ? st.mpv : "naver",
        customRouteUrl: typeof st.ru === "string" && st.ru.trim() ? st.ru.trim() : undefined,
        travelMode:
          st.tm === "transit" || st.tm === "driving" ? st.tm : "walking",
        participants,
        paidByMemberIndex: Math.max(0, Number(st.pb) || 0),
      };
    });
    const bMax = Number(parsed.b1) || Number(parsed.b) || 0;
    const bMin = Number(parsed.b0) || 0;
    return {
      questTitle: typeof parsed.t === "string" && parsed.t.trim() ? parsed.t : "모임 일정",
      partySize,
      budgetMinPerPerson: bMin > 0 ? bMin : undefined,
      budgetMaxPerPerson: bMax > 0 ? bMax : undefined,
      memberNames: Array.isArray(parsed.m) ? parsed.m : undefined,
      stages,
    };
  } catch {
    return null;
  }
}

export function formatKakaoNotice(plan: QuestPlan, shareUrl: string): string {
  const grandTotal = plan.stages.reduce((acc, s) => acc + getStageTotal(s), 0);
  const fullCoursePerPerson = Math.round(grandTotal / Math.max(1, plan.partySize));
  const { memberNames, transfers, hasMultiplePayers } = computeSettlementTransfers(plan);

  const stageLines = plan.stages
    .map((stage, idx) => {
      const amounts = getStageMemberAmounts(stage);
      const stageTotal = amounts.reduce((a, b) => a + b, 0);
      const avgPerPerson = getStageAveragePerPerson(stage);
      const num = String(idx + 1).padStart(2, "0");
      const payerLabel = memberNames[stage.paidByMemberIndex ?? 0] || "총무(나)";
      const category = normalizeCategory(stage.activityType);
      const placeLabel = stage.placeName.trim() || `장소 ${idx + 1}`;
      const budgetText =
        stage.splitMode === "custom"
          ? `  · 예산: 합계 ${formatKRW(stageTotal)} (${amounts
              .map((amt, i) => `${memberNames[i] || `멤버 ${i + 1}`} ${formatKRW(amt)}`)
              .join(", ")})`
          : `  · 예산: 1인 ${formatKRW(avgPerPerson)} / 합계 ${formatKRW(stageTotal)}`;
      return [
        `[STEP ${num}] ${placeLabel} (${stage.participants}명${
          hasMultiplePayers ? ` · 결제: ${payerLabel}` : ""
        })`,
        stage.travelFromPrev.trim() ? `  · 이동: ${stage.travelFromPrev}` : null,
        stage.customRouteUrl && isValidHttpUrl(stage.customRouteUrl)
          ? `  · 경로: ${stage.customRouteUrl.trim()}`
          : null,
        `  · 카테고리: [${category}]`,
        budgetText,
        `  · 위치: ${buildMapSearchUrl(
          stage.mapSearchQuery || placeLabel,
          stage.customMapUrl,
          stage.mapProvider ?? "naver"
        )}`,
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");

  const budgetLine =
    plan.budgetMaxPerPerson && plan.budgetMaxPerPerson > 0
      ? `목표 1인 예산: ${formatKRW(plan.budgetMinPerPerson ?? 0)} ~ ${formatKRW(plan.budgetMaxPerPerson)} (${
          fullCoursePerPerson > plan.budgetMaxPerPerson
            ? `${formatKRW(fullCoursePerPerson - plan.budgetMaxPerPerson)} 초과`
            : fullCoursePerPerson < (plan.budgetMinPerPerson ?? 0)
              ? "최소 예산보다 여유"
              : "목표 범위 내 적정"
        })`
      : null;

  const transferSection =
    transfers.length > 0
      ? [
          `--------------------------------`,
          `[송금 정산 안내]`,
          ...transfers.map(
            (t) => `  · ${t.fromName} → ${t.toName}: ${formatKRW(t.amount)}`
          ),
        ].join("\n")
      : null;

  const baseMemberLine = `참여 인원(${plan.partySize}명): ${memberNames
    .slice(0, plan.partySize)
    .join(", ")}`;
  const extraMemberLine =
    memberNames.length > plan.partySize
      ? `중간 합류(${memberNames.length - plan.partySize}명): ${memberNames
          .slice(plan.partySize)
          .join(", ")}`
      : null;

  return [
    `[모임 일정] ${plan.questTitle.trim() || "모임 일정"}`,
    baseMemberLine,
    extraMemberLine,
    `--------------------------------`,
    stageLines,
    `--------------------------------`,
    `풀코스 완주 1인 예상: ${formatKRW(fullCoursePerPerson)}`,
    `전체 모임 합산 결제: ${formatKRW(grandTotal)}`,
    budgetLine,
    transferSection,
    ``,
    `일정 확인 링크: ${shareUrl}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export interface ReceiptImageResult {
  ok: boolean;
  dataUrl?: string;
  method?: "download" | "share" | "preview";
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(",");
  const mimeMatch = parts[0]?.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/png";
  const binary = atob(parts[1] || "");
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = filename;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(blobUrl);
  }, 30000);
}

export function saveReceiptDataUrl(
  dataUrl: string,
  filename = `planlog-receipt-${Date.now()}.jpg`
): boolean {
  try {
    const blob = dataUrlToBlob(dataUrl);
    triggerBlobDownload(blob, filename);
    return true;
  } catch {
    return false;
  }
}

export async function shareReceiptDataUrl(
  dataUrl: string,
  title = "모임 정산 영수증"
): Promise<"shared" | "unsupported" | "cancelled" | "failed"> {
  if (
    typeof navigator === "undefined" ||
    typeof navigator.share !== "function" ||
    typeof File === "undefined"
  ) {
    return "unsupported";
  }
  try {
    const blob = dataUrlToBlob(dataUrl);
    const file = new File([blob], `planlog-receipt-${Date.now()}.jpg`, {
      type: "image/jpeg",
    });
    if (navigator.canShare && !navigator.canShare({ files: [file] })) {
      return "unsupported";
    }
    await navigator.share({
      files: [file],
      title,
    });
    return "shared";
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return "cancelled";
    }
    return "failed";
  }
}

export function renderGuildReceiptJpg(
  plan: QuestPlan,
  paymentMode: PaymentDisplayMode
): { ok: boolean; dataUrl?: string; title?: string } {
  try {
    const stages = Array.isArray(plan.stages) ? plan.stages : [];
    const width = 760;
    const lineHeight = 58;
    const { memberNames, transfers } = computeSettlementTransfers(plan);
    const transferHeight = transfers.length > 0 ? 74 + transfers.length * 32 : 0;
    const height = 290 + stages.length * lineHeight + transferHeight;

    const canvas = document.createElement("canvas");
    const maxPixels = 12_000_000;
    const scale = width * 2 * (height * 2) > maxPixels || height * 2 > 16000 ? 1 : 2;
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { ok: false };

    const fontStack =
      '"DearFromsol", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';

    ctx.scale(scale, scale);

    // Warm Cream Paper Backdrop
    ctx.fillStyle = "#F4EFE6";
    ctx.fillRect(0, 0, width, height);

    // Outer Warm Paper Rounded Card
    ctx.fillStyle = "#FBF8F2";
    drawRoundedRect(ctx, 24, 24, width - 48, height - 48, 24);
    ctx.fill();
    ctx.strokeStyle = "#DED6C6";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Header
    ctx.fillStyle = "#3D7051";
    ctx.font = `bold 14px ${fontStack}`;
    ctx.fillText("PLANLOG // SPLIT SUMMARY", 52, 68);

    const safeTitle = ((plan.questTitle || "").trim() || "모임 정산 영수증").slice(0, 28);
    ctx.fillStyle = "#1E1D1B";
    ctx.font = `bold 26px ${fontStack}`;
    ctx.fillText(safeTitle, 52, 106);

    ctx.fillStyle = "#5E584F";
    ctx.font = `15px ${fontStack}`;
    ctx.fillText(
      `${stages.length}개 코스 · 기본 인원 ${plan.partySize}명 · ${
        paymentMode === "per_person" ? "1인당(1/N) 기준" : "전체 합산 기준"
      }`,
      52,
      134
    );

    // Dashed divider
    ctx.strokeStyle = "#D6CCBA";
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(52, 156);
    ctx.lineTo(width - 52, 156);
    ctx.stroke();

    // Stage rows
    let y = 198;
    stages.forEach((stage, idx) => {
      const num = String(idx + 1).padStart(2, "0");
      const payer = memberNames[stage.paidByMemberIndex ?? 0] || "총무(나)";
      const stageTotal = getStageTotal(stage);
      const avgPerPerson = getStageAveragePerPerson(stage);
      const amount = paymentMode === "per_person" ? avgPerPerson : stageTotal;
      const participants = Math.max(1, Number(stage.participants) || 1);

      ctx.fillStyle = "#D9467E";
      ctx.font = `bold 13px ${fontStack}`;
      ctx.fillText(`STEP ${num}`, 52, y);

      ctx.fillStyle = "#1E1D1B";
      ctx.font = `bold 18px ${fontStack}`;
      ctx.fillText(((stage.placeName || "").trim() || `장소 ${idx + 1}`).slice(0, 22), 140, y);

      ctx.fillStyle = "#6E685F";
      ctx.font = `13px ${fontStack}`;
      ctx.fillText(
        `${participants}명 · ${stage.splitMode === "custom" ? "각자 입력" : "1/N"} · 결제: ${payer}`,
        140,
        y + 20
      );

      ctx.fillStyle = "#1E1D1B";
      ctx.font = `bold 18px ${fontStack}`;
      ctx.textAlign = "right";
      ctx.fillText(formatKRW(amount), width - 52, y + 4);
      ctx.textAlign = "left";

      y += lineHeight;
    });

    // Totals divider
    ctx.beginPath();
    ctx.moveTo(52, y + 4);
    ctx.lineTo(width - 52, y + 4);
    ctx.stroke();
    ctx.setLineDash([]);

    const grandTotal = stages.reduce((acc, s) => acc + getStageTotal(s), 0);
    const fullCoursePerPerson = Math.round(grandTotal / Math.max(1, plan.partySize));

    y += 42;
    ctx.fillStyle = "#5E584F";
    ctx.font = `bold 16px ${fontStack}`;
    ctx.fillText("풀코스 완주 1인 예상", 52, y);
    ctx.fillStyle = "#D9467E";
    ctx.font = `bold 24px ${fontStack}`;
    ctx.textAlign = "right";
    ctx.fillText(formatKRW(fullCoursePerPerson), width - 52, y);
    ctx.textAlign = "left";

    y += 34;
    ctx.fillStyle = "#6E685F";
    ctx.font = `15px ${fontStack}`;
    ctx.fillText("전체 모임 합산 결제", 52, y);
    ctx.fillStyle = "#1E1D1B";
    ctx.font = `bold 18px ${fontStack}`;
    ctx.textAlign = "right";
    ctx.fillText(formatKRW(grandTotal), width - 52, y);
    ctx.textAlign = "left";

    if (transfers.length > 0) {
      y += 42;
      ctx.fillStyle = "#3D7051";
      ctx.font = `bold 14px ${fontStack}`;
      ctx.fillText("송금 정산 요약", 52, y);
      y += 26;
      transfers.forEach((t) => {
        ctx.fillStyle = "#1E1D1B";
        ctx.font = `14px ${fontStack}`;
        ctx.fillText(`${t.fromName} → ${t.toName}`, 52, y);
        ctx.fillStyle = "#D9467E";
        ctx.font = `bold 15px ${fontStack}`;
        ctx.textAlign = "right";
        ctx.fillText(formatKRW(t.amount), width - 52, y);
        ctx.textAlign = "left";
        y += 28;
      });
    }

    const dataUrl = canvas.toDataURL("image/jpeg", 0.94);
    if (!dataUrl || !dataUrl.startsWith("data:image/jpeg")) {
      return { ok: false };
    }

    return { ok: true, dataUrl, title: safeTitle };
  } catch (err) {
    console.error("Receipt JPG render failed:", err);
    return { ok: false };
  }
}

export function downloadGuildReceiptJpg(
  plan: QuestPlan,
  paymentMode: PaymentDisplayMode
): ReceiptImageResult {
  try {
    const rendered = renderGuildReceiptJpg(plan, paymentMode);
    if (!rendered.ok || !rendered.dataUrl) {
      return { ok: false };
    }

    const dataUrl = rendered.dataUrl;
    const safeTitle = rendered.title || "모임 정산 영수증";
    const blob = dataUrlToBlob(dataUrl);
    const filename = `planlog-receipt-${Date.now()}.jpg`;
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    const isInAppBrowser =
      /KAKAOTALK|Instagram|NAVER|FBAN|FBAV|FB_IAB|Line|DaumApps|Whale|Everytime|Threads|Twitter|GSA|;\s*wv\)|WebView/i.test(
        ua
      );
    const isIOS =
      /iPad|iPhone|iPod/i.test(ua) ||
      (typeof navigator !== "undefined" &&
        navigator.platform === "MacIntel" &&
        navigator.maxTouchPoints > 1);

    if (isIOS && typeof navigator !== "undefined" && typeof File !== "undefined") {
      try {
        const file = new File([blob], filename, { type: "image/jpeg" });
        if (navigator.canShare?.({ files: [file] })) {
          void navigator
            .share({
              files: [file],
              title: safeTitle,
            })
            .catch((err) => {
              if (err instanceof Error && err.name === "AbortError") return;
              triggerBlobDownload(blob, filename);
            });
          return { ok: true, dataUrl, method: "share" };
        }
      } catch {
        // Fall through to anchor download
      }
    }

    triggerBlobDownload(blob, filename);

    if (isInAppBrowser) {
      return { ok: true, dataUrl, method: "preview" };
    }

    return { ok: true, dataUrl, method: "download" };
  } catch (err) {
    console.error("Receipt JPG export failed:", err);
    return { ok: false };
  }
}

export const downloadGuildReceiptPng = downloadGuildReceiptJpg;
