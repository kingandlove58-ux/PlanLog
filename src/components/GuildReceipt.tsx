import React, { useState } from "react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { Check, Download, FolderOpen, Receipt, ArrowRight } from "lucide-react";
import { PaymentDisplayMode, QuestPlan } from "../types/quest";
import {
  computeSettlementTransfers,
  downloadGuildReceiptPng,
  formatKRW,
  getStageAveragePerPerson,
  getStageTotal,
} from "../utils/questUtils";
import { OdometerNumber } from "./OdometerNumber";
import { ReceiptPreviewModal } from "./ReceiptPreviewModal";

interface GuildReceiptProps {
  plan: QuestPlan;
  paymentMode: PaymentDisplayMode;
  canSaveToFolder?: boolean;
  onOpenSaveToMyPage?: () => void;
}

export const GuildReceipt: React.FC<GuildReceiptProps> = ({
  plan,
  paymentMode,
  canSaveToFolder = false,
  onOpenSaveToMyPage,
}) => {
  const [activeTab, setActiveTab] = useState<"summary" | "settlement">("summary");
  const [saveState, setSaveState] = useState<"idle" | "saved" | "error">("idle");
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [lastReceiptDataUrl, setLastReceiptDataUrl] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const handleSaveReceiptImage = () => {
    const result = downloadGuildReceiptPng(plan, paymentMode);
    if (!result.ok) {
      setSaveState("error");
      window.setTimeout(() => setSaveState("idle"), 2400);
      return;
    }
    if (result.dataUrl) {
      setLastReceiptDataUrl(result.dataUrl);
    }
    if (result.method === "preview" && result.dataUrl) {
      setPreviewImageUrl(result.dataUrl);
    }
    setSaveState("saved");
    window.setTimeout(() => setSaveState("idle"), 3500);
  };

  const grandTotal = plan.stages.reduce(
    (sum, s) => sum + getStageTotal(s),
    0
  );
  const fullCoursePerPerson = Math.round(grandTotal / Math.max(1, plan.partySize));
  const hasMixedParticipants = plan.stages.some(
    (s) => s.participants !== plan.partySize
  );

  const { memberNames, paidTotals, owedTotals, transfers } =
    computeSettlementTransfers(plan);

  return (
    <aside
      id="receipt"
      aria-label="모임 정산 영수증 및 차수별 정산"
      className="pt-2"
    >
      {/* Image 1 Stacked Folder Tab Silhouette with Spring Switcher */}
      <LayoutGroup id="receipt-tab-group">
        <div
          role="tablist"
          aria-label="영수증 보기 전환"
          className="flex flex-nowrap items-end gap-1.5 px-4 sm:px-6 translate-y-[1.5px]"
        >
          {(
            [
              { id: "summary", label: "비용 요약표" },
              { id: "settlement", label: `차수별 송금 정산 (${transfers.length})` },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`relative px-4 py-2 rounded-t-2xl text-xs font-mono-num font-semibold border border-b-0 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? tab.id === "settlement"
                      ? "text-[#A9285B] border-[#DED6C6] z-10"
                      : "text-[#1E1D1B] border-[#DED6C6] z-10"
                    : tab.id === "settlement"
                      ? "bg-[#F9E2EC]/75 text-[#8A3B5B] border-[#E8C5D4] hover:bg-[#F9E2EC]"
                      : "bg-[#EAE3D5] text-[#6E685F] border-[#D6CCBA] hover:text-[#1E1D1B]"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="receipt-folder-tab-spring"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0.01 }
                        : { type: "spring", stiffness: 460, damping: 28, mass: 0.8 }
                    }
                    className="absolute inset-0 rounded-t-2xl bg-[#FBF8F2] shadow-xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  {tab.label}
                  {isActive && (
                    <motion.span
                      layoutId="receipt-folder-dot-spring"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0.01 }
                          : { type: "spring", stiffness: 520, damping: 26 }
                      }
                      className={`w-1.5 h-1.5 rounded-full ${
                        tab.id === "settlement" ? "bg-[#D9467E]" : "bg-[#3D7051]"
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </LayoutGroup>

      {/* Main Warm Paper Receipt Card */}
      <div className="paper-card p-4 sm:p-6 relative">
        {/* Receipt Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-dashed border-[#D6CCBA]">
          <div>
            <span className="font-mono-num text-[11px] uppercase tracking-[0.16em] text-[#3D7051] font-semibold block">
              SPLIT SUMMARY
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E1D1B] mt-0.5">
              모임 정산 영수증
            </h2>
            <p className="font-mono-num text-xs text-[#6E685F] mt-1">
              {plan.stages.length}개 코스 · 기본 인원 {plan.partySize}명
            </p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-[#E3EDE6] border border-[#C6DBC9] flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5 text-[#3D7051]" />
          </div>
        </div>

        {activeTab === "summary" ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EAE3D5] font-mono-num text-[11px] uppercase tracking-wider text-[#877F73]">
                  <th className="py-2 pr-2 font-semibold">장소</th>
                  <th className="py-2 px-2 font-semibold text-right whitespace-nowrap">
                    인원
                  </th>
                  <th className="py-2 pl-2 font-semibold text-right whitespace-nowrap">
                    {paymentMode === "per_person" ? "1인당" : "소계"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE3D5] text-sm">
                {plan.stages.map((stage, idx) => {
                  const stageNum = String(idx + 1).padStart(2, "0");
                  const stageTotal = getStageTotal(stage);
                  const avgPerPerson = getStageAveragePerPerson(stage);
                  const displayValue =
                    paymentMode === "per_person" ? avgPerPerson : stageTotal;
                  const payerName =
                    memberNames[stage.paidByMemberIndex ?? 0] || "총무(나)";
                  return (
                    <tr
                      key={stage.id}
                      className="hover:bg-[#F4EFE6]/70 transition-colors"
                    >
                      <td className="py-2.5 pr-2">
                        <div className="font-semibold text-[#1E1D1B] truncate max-w-[165px] sm:max-w-[200px]">
                          {stage.placeName || `장소 ${idx + 1}`}
                        </div>
                        <div className="font-mono-num text-[11px] text-[#6E685F] mt-0.5">
                          <span className="text-[#D9467E] font-semibold">
                            STEP {stageNum}
                          </span>{" "}
                          · {stage.splitMode === "custom" ? "각자 입력" : "1/N"} · 결제{" "}
                          {payerName}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-xs text-[#5E584F] whitespace-nowrap">
                        {stage.participants}명
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono-num font-bold text-[#1E1D1B] whitespace-nowrap">
                        {formatKRW(displayValue)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div>
              <div className="grid grid-cols-2 gap-2">
                {memberNames.map((name, idx) => (
                  <div
                    key={idx}
                    className="bg-[#F4EFE6] border border-[#DED6C6] rounded-2xl px-3 py-2.5"
                  >
                    <div className="text-xs font-bold text-[#1E1D1B] truncate">
                      {name}
                    </div>
                    <div className="flex flex-col gap-0.5 text-[11px] font-mono-num text-[#5E584F] mt-1">
                      <span>-{formatKRW(paidTotals[idx] || 0)}</span>
                      <span>${formatKRW(owedTotals[idx] || 0)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-[#EAE3D5]">
              <h3 className="font-mono-num text-xs font-semibold text-[#3D7051] uppercase tracking-wider mb-2">
                최종 송금 안내
              </h3>
              {transfers.length === 0 ? (
                <p className="text-xs text-[#5E584F] bg-[#F4EFE6] border border-[#DED6C6] rounded-2xl p-3">
                  추가로 주고받을 송금 차액이 없습니다.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {transfers.map((tr, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between gap-2 bg-[#F4EFE6] border border-[#DED6C6] rounded-2xl px-3 py-2 text-xs sm:text-sm"
                    >
                      <span className="flex items-center gap-1.5 text-[#1E1D1B] font-medium min-w-0 truncate">
                        <span className="truncate">{tr.fromName}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#D9467E] shrink-0" />
                        <span className="truncate font-semibold text-[#3D7051]">
                          {tr.toName}
                        </span>
                      </span>
                      <span className="font-mono-num font-bold text-[#D9467E] whitespace-nowrap shrink-0">
                        {formatKRW(tr.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* Totals Summary Box with Rolling Odometer */}
        <div className="mt-4 pt-4 border-t border-dashed border-[#D6CCBA] space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-semibold text-[#5E584F]">
              {paymentMode === "per_person"
                ? "풀코스 완주 1인 예상"
                : "전체 모임 합산 결제"}
            </span>
            <OdometerNumber
              value={
                paymentMode === "per_person" ? fullCoursePerPerson : grandTotal
              }
              digits={7}
              max={9999999}
              suffix="원"
              className="text-2xl sm:text-3xl font-bold text-[#D9467E]"
            />
          </div>

          <div className="flex items-baseline justify-between gap-3 text-sm text-[#6E685F]">
            <span>
              {paymentMode === "per_person"
                ? "총무 합산 결제 총액"
                : "풀코스 완주 1인 기준"}
            </span>
            <OdometerNumber
              value={
                paymentMode === "per_person" ? grandTotal : fullCoursePerPerson
              }
              digits={7}
              max={9999999}
              suffix="원"
              className="text-sm font-semibold text-[#1E1D1B]"
            />
          </div>

          {hasMixedParticipants && (
            <p className="text-xs text-[#2F5940] bg-[#E3EDE6] border border-[#C6DBC9] rounded-2xl px-3 py-2">
              차수별 참여 인원 변동이 총무 합산 및 1:1 송금 정산에 반영되었습니다.
            </p>
          )}
        </div>

        {/* Receipt Image Download & Logged-in Folder Save Actions */}
        <div className="mt-5 space-y-2">
          <button
            type="button"
            onClick={handleSaveReceiptImage}
            className="tactile-btn btn-ink w-full h-11 px-4 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            {saveState === "saved" ? (
              <>
                <Check className="w-4 h-4 text-[#9CC5AA]" />
                <span>영수증 이미지 저장 완료</span>
              </>
            ) : saveState === "error" ? (
              <span>이미지 생성에 실패했습니다. 다시 시도해 주세요</span>
            ) : (
              <>
                <Download className="w-4 h-4 text-[#EC5A92]" />
                <span>영수증 이미지 저장</span>
              </>
            )}
          </button>

          {saveState === "saved" && lastReceiptDataUrl && !previewImageUrl && (
            <button
              type="button"
              onClick={() => setPreviewImageUrl(lastReceiptDataUrl)}
              className="w-full py-1 text-[11px] font-medium text-[#5E584F] hover:text-[#1E1D1B] underline underline-offset-2 cursor-pointer"
            >
              파일이 저장되지 않았다면 눌러서 이미지로 직접 저장하기
            </button>
          )}

          {canSaveToFolder && onOpenSaveToMyPage && (
            <button
              type="button"
              onClick={onOpenSaveToMyPage}
              className="tactile-btn btn-paper w-full h-10 px-4 text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 text-[#3D7051]" />
              <span>모임 파일에 저장하기</span>
            </button>
          )}
        </div>
      </div>

      <ReceiptPreviewModal
        imageUrl={previewImageUrl}
        title={plan.questTitle.trim() || "모임 정산 영수증"}
        onClose={() => setPreviewImageUrl(null)}
      />
    </aside>
  );
};
