import React, { useState } from "react";
import { ShieldAlert, CheckCircle2, Users, ChevronDown, UserPlus, X } from "lucide-react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { PaymentDisplayMode } from "../types/quest";
import { formatKRW } from "../utils/questUtils";
import { OdometerNumber } from "./OdometerNumber";
import { SpringNumberStepper } from "./SpringNumberStepper";
import { SpringBudgetRangeSlider } from "./SpringBudgetRangeSlider";

interface QuestStatusHudProps {
  questTitle: string;
  onChangeTitle: (title: string) => void;
  partySize: number;
  requiredMemberSlots: number;
  memberNames: string[];
  onChangePartySize: (next: number) => void;
  onUpdateMemberName: (index: number, name: string) => void;
  onAddExtraMember: () => void;
  onRemoveExtraMember: (index: number) => void;
  hasMixedHeadcount: boolean;
  onSyncAllParticipants: () => void;
  paymentMode: PaymentDisplayMode;
  onChangePaymentMode: (mode: PaymentDisplayMode) => void;
  currentPerPersonTotal: number;
  currentGrandTotal: number;
  budgetMinPerPerson?: number;
  budgetMaxPerPerson?: number;
  onChangeBudgetRange: (minBudget: number | undefined, maxBudget: number | undefined) => void;
}

export const QuestStatusHud: React.FC<QuestStatusHudProps> = ({
  questTitle,
  onChangeTitle,
  partySize,
  requiredMemberSlots,
  memberNames,
  onChangePartySize,
  onUpdateMemberName,
  onAddExtraMember,
  onRemoveExtraMember,
  hasMixedHeadcount,
  onSyncAllParticipants,
  paymentMode,
  onChangePaymentMode,
  currentPerPersonTotal,
  currentGrandTotal,
  budgetMinPerPerson,
  budgetMaxPerPerson,
  onChangeBudgetRange,
}) => {
  const [isMembersOpen, setIsMembersOpen] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const hasBudget = typeof budgetMaxPerPerson === "number" && budgetMaxPerPerson > 0;
  const minVal = budgetMinPerPerson ?? 20000;
  const maxVal = budgetMaxPerPerson ?? 60000;
  const budgetRatio = hasBudget
    ? Math.round((currentPerPersonTotal / maxVal) * 100)
    : 0;
  const clampedWidth = Math.min(100, Math.max(0, budgetRatio));
  const isOverBudget = hasBudget && currentPerPersonTotal > maxVal;
  const isBelowMin = hasBudget && currentPerPersonTotal < minVal;
  const isInRange = hasBudget && !isOverBudget && !isBelowMin;

  const baseMembers = memberNames.slice(0, partySize);
  const extraMembers = memberNames.slice(partySize);
  const heroAmount =
    paymentMode === "per_person" ? currentPerPersonTotal : currentGrandTotal;

  const typedMembers = memberNames
    .map((m) => (m ? m.trim() : ""))
    .filter(Boolean);
  const memberPreview = typedMembers.slice(0, 4).join(", ");

  return (
    <section
      id="setup"
      aria-label="모임 타이틀, 인원 및 예산 설정"
      className="space-y-4"
    >
      {/* Top Dark Charcoal Contour Hero Banner inspired by Image 2 */}
      <div className="ink-contour-card p-5 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex-1 min-w-0 space-y-2">
            <span className="font-mono-num text-[11px] uppercase tracking-[0.16em] text-[#9CC5AA] block">
              OUTING ROUTE &amp; SPLIT PLANNER
            </span>
            <label htmlFor="quest-title-input" className="sr-only">
              모임 타이틀
            </label>
            <input
              id="quest-title-input"
              type="text"
              value={questTitle}
              onChange={(e) => onChangeTitle(e.target.value)}
              maxLength={60}
              className="w-full bg-transparent border-b-2 border-white/15 focus:border-[#EC5A92] pb-1.5 font-display text-2xl sm:text-3xl font-bold text-[#FBF8F2] placeholder:text-white/40 outline-none transition-colors"
              placeholder="모임 제목을 입력하세요"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="bg-white/8 border border-white/12 rounded-2xl px-4 py-2.5 flex flex-col justify-center min-w-[160px]">
              <span className="font-mono-num text-[11px] text-[#C9C1B5]">
                {paymentMode === "per_person" ? "1인 예상 총액" : `전체 합계 (${partySize}명)`}
              </span>
              <OdometerNumber
                value={heroAmount}
                digits={7}
                max={9999999}
                suffix="원"
                className="text-xl sm:text-2xl font-bold text-[#FBF8F2]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Warm Paper Setup Sheet */}
      <div className="paper-card p-4 sm:p-6 space-y-5">
        {/* Controls Row: 기본 인원 + 참여 인원 입력 (항상 1인당/전체 결제보다 위에 배치) */}
        <div className="space-y-3">
          <div className="flex flex-col items-start gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <SpringNumberStepper
                value={partySize}
                min={1}
                max={30}
                suffix="명"
                label="기본 인원"
                onChange={onChangePartySize}
                decrementAriaLabel="기본 인원 감소"
                incrementAriaLabel="기본 인원 증가"
              />

              {hasMixedHeadcount && (
                <button
                  type="button"
                  onClick={onSyncAllParticipants}
                  className="tactile-btn btn-paper px-3.5 h-[44px] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  전원 {partySize}명 동기화
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsMembersOpen((prev) => !prev)}
              aria-expanded={isMembersOpen}
              aria-controls="member-names-spring-panel"
              className={`tactile-btn flex items-center gap-2 px-3.5 py-2 text-xs font-semibold border cursor-pointer transition-colors ${
                isMembersOpen
                  ? "bg-[#1E1D1B] text-[#FBF8F2] border-[#1E1D1B]"
                  : "bg-[#F4EFE6] text-[#1E1D1B] border-[#DED6C6] hover:border-[#B8AD9B]"
              }`}
            >
              <Users
                className={`w-3.5 h-3.5 shrink-0 ${
                  isMembersOpen ? "text-[#EC5A92]" : "text-[#3D7051]"
                }`}
              />
              <span>
                참여 인원 입력 ({partySize}명
                {extraMembers.length > 0 ? ` + 중간 합류 ${extraMembers.length}명` : ""})
              </span>
              {!isMembersOpen && memberPreview && (
                <span className="hidden sm:inline font-normal text-[#6E685F] truncate max-w-[240px]">
                  · {memberPreview}
                  {typedMembers.length > 4 ? "…" : ""}
                </span>
              )}
              <span
                className={`inline-flex items-center justify-center ml-0.5 transition-transform duration-150 ${
                  isMembersOpen ? "rotate-180" : "rotate-0"
                }`}
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>

          {/* Member Names Panel directly below 기본 인원 (no vertical spring motion) */}
          {isMembersOpen && (
            <div id="member-names-spring-panel">
              <div className="bg-[#F4EFE6] border border-[#DED6C6] rounded-2xl p-3.5 sm:p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#1E1D1B]">
                    기본 인원 이름 ({partySize}명)
                  </span>
                  <span className="text-[11px] sm:text-xs text-[#6E685F]">
                    결제자 선택 및 차수별 송금 정산란에 그대로 반영됩니다
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
                  {baseMembers.map((name, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 bg-[#FBF8F2] border border-[#DED6C6] focus-within:border-[#D9467E] rounded-xl px-3 py-2 transition-colors"
                    >
                      <span className="font-mono-num text-[11px] font-bold text-[#3D7051] shrink-0">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <input
                        type="text"
                        value={name}
                        maxLength={12}
                        onChange={(e) => onUpdateMemberName(idx, e.target.value)}
                        aria-label={`참여 인원 ${idx + 1} 이름`}
                        placeholder={idx === 0 ? "총무(나)" : `멤버 ${idx + 1}`}
                        className="w-full bg-transparent text-xs sm:text-sm font-medium text-[#1E1D1B] outline-none placeholder:text-[#877F73] min-w-0"
                      />
                    </div>
                  ))}
                </div>

                {/* Mid-Course Joining Members (Step 2~10 추가 합류 인원) */}
                <div className="pt-3 border-t border-[#DED6C6] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#1E1D1B]">
                        중간 합류 인원 ({extraMembers.length}명)
                      </span>
                      <span className="text-[11px] text-[#6E685F]">
                        스텝 2~10에서 인원이 늘어날 때 이름도 함께 표시됩니다
                      </span>
                    </div>
                    {memberNames.length < 30 && (
                      <button
                        type="button"
                        onClick={onAddExtraMember}
                        className="tactile-btn btn-paper px-2.5 py-1 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5 text-[#D9467E]" />
                        <span>중간 합류 인원 추가</span>
                      </button>
                    )}
                  </div>

                  {extraMembers.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
                      {extraMembers.map((name, extraIdx) => {
                        const actualIdx = partySize + extraIdx;
                        const canRemove = actualIdx >= requiredMemberSlots;
                        return (
                          <div
                            key={actualIdx}
                            className="flex items-center gap-1.5 bg-[#FBF8F2] border border-[#D9467E]/40 focus-within:border-[#D9467E] rounded-xl px-3 py-2 transition-colors"
                          >
                            <span className="font-mono-num text-[11px] font-bold text-[#D9467E] shrink-0">
                              {String(actualIdx + 1).padStart(2, "0")}
                            </span>
                            <input
                              type="text"
                              value={name}
                              maxLength={12}
                              onChange={(e) => onUpdateMemberName(actualIdx, e.target.value)}
                              aria-label={`중간 합류 인원 ${actualIdx + 1} 이름`}
                              placeholder={`멤버 ${actualIdx + 1}`}
                              className="w-full bg-transparent text-xs sm:text-sm font-medium text-[#1E1D1B] outline-none placeholder:text-[#877F73] min-w-0"
                            />
                            {canRemove && (
                              <button
                                type="button"
                                onClick={() => onRemoveExtraMember(actualIdx)}
                                aria-label={`중간 합류 인원 ${actualIdx + 1} 슬롯 삭제`}
                                className="text-[#877F73] hover:text-[#C6386F] shrink-0 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Payment Mode Toggle Row strictly below 참여 인원 입력란 */}
          <div className="pt-3 border-t border-[#EAE3D5] flex flex-wrap items-center justify-between gap-2.5">
            <span className="font-mono-num text-xs font-semibold text-[#5E584F]">
              금액 표시 기준
            </span>
            <LayoutGroup id="payment-mode-group">
              <div
                role="group"
                aria-label="결제 표시 모드 전환"
                className="relative inline-flex flex-nowrap items-center bg-[#EAE3D5] border border-[#D6CCBA] rounded-2xl p-1 shrink-0"
              >
              {(
                [
                  { value: "per_person", label: "1인당 (1/N)" },
                  { value: "total", label: "전체 결제" },
                ] as const
              ).map((item) => {
                const isActive = paymentMode === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => onChangePaymentMode(item.value)}
                    className={`relative px-3.5 h-9 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      isActive
                        ? "text-[#FBF8F2]"
                        : "text-[#5E584F] hover:text-[#1E1D1B]"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="payment-mode-spring-pill"
                        transition={
                          prefersReducedMotion
                            ? { duration: 0.01 }
                            : { type: "spring", stiffness: 460, damping: 28, mass: 0.78 }
                        }
                        className="absolute inset-0 rounded-xl bg-[#1E1D1B] shadow-xs"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
              </div>
            </LayoutGroup>
          </div>
        </div>

        {/* Budget Range Slider & Editorial Gauge Strip */}
        <div className="pt-4 border-t border-[#EAE3D5] grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className={`${hasBudget ? "lg:col-span-6" : "lg:col-span-12"} space-y-1`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono-num text-xs font-semibold text-[#3D7051] uppercase tracking-wider">
                1인 목표 예산 범위
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: "가성비 2~4만", min: 20000, max: 40000 },
                  { label: "표준 3.5~6만", min: 35000, max: 60000 },
                  { label: "여유 6~10만", min: 60000, max: 100000 },
                ].map((preset) => {
                  const isActive =
                    hasBudget && minVal === preset.min && maxVal === preset.max;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onChangeBudgetRange(preset.min, preset.max)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer whitespace-nowrap transition-colors ${
                        isActive
                          ? "border-[#D9467E] bg-[#F9E2EC] text-[#A9285B] font-semibold"
                          : "border-[#DED6C6] bg-[#F4EFE6] text-[#5E584F] hover:border-[#B8AD9B]"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                {hasBudget && (
                  <button
                    type="button"
                    onClick={() => onChangeBudgetRange(undefined, undefined)}
                    className="px-2 py-1 rounded-lg text-[11px] text-[#877F73] hover:text-[#1E1D1B] cursor-pointer whitespace-nowrap"
                  >
                    해제
                  </button>
                )}
              </div>
            </div>

            <SpringBudgetRangeSlider
              minValue={minVal}
              maxValue={maxVal}
              minLimit={0}
              maxLimit={150000}
              stepAmount={5000}
              onChange={(nextMin, nextMax) => onChangeBudgetRange(nextMin, nextMax)}
            />
          </div>

          {hasBudget && (
            <div className="lg:col-span-6">
              <div className="space-y-2 bg-[#F4EFE6] border border-[#DED6C6] rounded-2xl p-3.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 font-semibold">
                    {isOverBudget ? (
                      <>
                        <ShieldAlert className="w-4 h-4 text-[#C6386F] shrink-0" />
                        <span className="text-[#A9285B]">
                          상한 초과 · {formatKRW(currentPerPersonTotal - maxVal)} 오버
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-[#3D7051] shrink-0" />
                        <span className="text-[#2F5940]">
                          {isBelowMin
                            ? `최소 예산보다 ${formatKRW(minVal - currentPerPersonTotal)} 여유`
                            : `목표 범위(${formatKRW(minVal)}~${formatKRW(maxVal)}) 적정`}
                        </span>
                      </>
                    )}
                  </span>
                  <span className="font-mono-num text-[#1E1D1B] font-bold">
                    상한 대비 {budgetRatio}%
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={budgetRatio}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="1인 목표 예산 상한 대비 사용률"
                  className="w-full h-2.5 bg-[#E2D7C5] rounded-full overflow-hidden"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isOverBudget
                        ? "bg-[#D9467E]"
                        : isInRange
                          ? "bg-[#EC5A92]"
                          : "bg-[#3D7051]"
                    }`}
                    style={{ width: `${clampedWidth}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
