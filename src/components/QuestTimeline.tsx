import React from "react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { Navigation, Plus } from "lucide-react";
import {
  PaymentDisplayMode,
  QuestStage,
  StageMediaItem,
} from "../types/quest";
import { StageCard } from "./StageCard";
import { SpringCopyButton } from "./SpringCopyButton";

interface QuestTimelineProps {
  stages: QuestStage[];
  focusedStageId: string;
  onFocusStage: (id: string) => void;
  paymentMode: PaymentDisplayMode;
  memberNames: string[];
  onUpdateStage: (id: string, patch: Partial<QuestStage>) => void;
  onMoveStage: (index: number, direction: -1 | 1) => void;
  onRemoveStage: (id: string) => void;
  onAddMediaToStage: (stageId: string, items: StageMediaItem[]) => void;
  onRemoveMediaFromStage: (stageId: string, mediaId: string) => void;
  onAddStage: () => void;
  onCopyNotice: () => Promise<void> | void;
}

export const QuestTimeline: React.FC<QuestTimelineProps> = ({
  stages,
  focusedStageId,
  onFocusStage,
  paymentMode,
  memberNames,
  onUpdateStage,
  onMoveStage,
  onRemoveStage,
  onAddMediaToStage,
  onRemoveMediaFromStage,
  onAddStage,
  onCopyNotice,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const handleSelectPill = (stageId: string) => {
    onFocusStage(stageId);
    const el = document.getElementById(`stage-card-${stageId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  return (
    <section id="timeline" aria-label="예상 동선 타임라인" className="space-y-4">
      {/* Header Row */}
      <div className="flex items-end justify-between gap-3">
        <div>
          <span className="font-mono-num text-[11px] uppercase tracking-[0.16em] text-[#3D7051] font-semibold block">
            TODAY&apos;S ROUTE
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E1D1B]">
            동선 타임라인
          </h2>
        </div>

        <SpringCopyButton
          iconType="share"
          iconOnly
          onCopy={onCopyNotice}
          variant="ink"
          className="w-10 h-10 p-0 shrink-0"
          ariaLabel="공유하기"
          title="공유하기"
        />
      </div>

      {/* Horizontal Stage Selector Strip with Spring Capsule */}
      <LayoutGroup id="timeline-stage-group">
        <div className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-1">
          {stages.map((st, idx) => {
            const isFocused = st.id === focusedStageId;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => handleSelectPill(st.id)}
                className={`relative px-3.5 py-2.5 rounded-2xl text-left transition-colors cursor-pointer shrink-0 flex flex-col items-center min-w-[82px] border ${
                  isFocused
                    ? "text-[#FBF8F2] border-[#1E1D1B]"
                    : "bg-[#FBF8F2] text-[#5E584F] border-[#DED6C6] hover:border-[#B8AD9B] hover:text-[#1E1D1B]"
                }`}
              >
                {isFocused && (
                  <motion.span
                    layoutId="timeline-stage-spring-pill"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0.01 }
                        : { type: "spring", stiffness: 460, damping: 28, mass: 0.8 }
                    }
                    className="absolute inset-0 rounded-[15px] bg-[#1E1D1B] shadow-md"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`relative z-10 font-mono-num text-[11px] font-semibold ${
                    isFocused ? "text-[#C9C1B5]" : "text-[#877F73]"
                  }`}
                >
                  {String(idx + 1).padStart(2, "0")}차
                </span>
                <span className="relative z-10 text-xs font-bold truncate max-w-[92px] mt-0.5">
                  {st.placeName || `장소 ${idx + 1}`}
                </span>
                <span
                  className="relative z-10 w-1.5 h-1.5 mt-1 flex items-center justify-center"
                  aria-hidden="true"
                >
                  {isFocused && (
                    <motion.span
                      layoutId="timeline-stage-spring-dot"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0.01 }
                          : { type: "spring", stiffness: 520, damping: 26 }
                      }
                      className="w-1.5 h-1.5 rounded-full bg-[#EC5A92]"
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </LayoutGroup>

      {/* Vertical Timeline Rail + Cards */}
      <div className="space-y-0">
        {stages.map((stage, idx) => {
          const isFocused = stage.id === focusedStageId;
          const isLast = idx === stages.length - 1;

          return (
            <div key={stage.id} className="relative pl-7 sm:pl-9">
              {/* Vertical Rail Line */}
              {(!isLast || stages.length < 10) && (
                <div
                  aria-hidden="true"
                  className="absolute left-[10px] sm:left-[13px] top-7 bottom-0 w-[1.5px] bg-[#D1C7B7]"
                />
              )}
              {idx > 0 && (
                <div
                  aria-hidden="true"
                  className="absolute left-[10px] sm:left-[13px] top-0 h-7 w-[1.5px] bg-[#D1C7B7]"
                />
              )}

              {/* Travel Connector Row */}
              <div className="py-2">
                <div className="flex items-center gap-2 bg-[#EFE8DA] border border-[#DED6C6] rounded-xl px-3.5 py-2 text-xs sm:text-sm text-[#1E1D1B]">
                  <Navigation className="w-3.5 h-3.5 text-[#3D7051] shrink-0" />
                  <input
                    type="text"
                    value={stage.travelFromPrev}
                    onChange={(e) =>
                      onUpdateStage(stage.id, { travelFromPrev: e.target.value })
                    }
                    aria-label={`Step ${idx + 1} 이동 정보`}
                    placeholder="이동 경로 / 시간 입력"
                    className="w-full bg-transparent border-b border-transparent hover:border-[#C9BFA9] focus:border-[#D9467E] outline-none text-[#1E1D1B] placeholder:text-[#877F73] font-medium min-w-[120px]"
                  />
                </div>
              </div>

              {/* Timeline Node Marker */}
              <button
                type="button"
                onClick={() => onFocusStage(stage.id)}
                aria-label={`${stage.placeName} 카드 선택`}
                className="absolute left-0 sm:left-[3px] top-[62px] w-[22px] h-[22px] rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
              >
                {isFocused ? (
                  <span className="w-5 h-5 rounded-full bg-[#FBF8F2] border-2 border-[#D9467E] flex items-center justify-center shadow-sm">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#1E1D1B]" />
                  </span>
                ) : (
                  <span className="w-4 h-4 rounded-full bg-[#F4EFE6] border-2 border-[#1E1D1B]" />
                )}
              </button>

              {/* Stage Card */}
              <div className="pb-2">
                <StageCard
                  stage={stage}
                  index={idx}
                  totalCount={stages.length}
                  isFocused={isFocused}
                  paymentMode={paymentMode}
                  memberNames={memberNames}
                  onFocus={() => onFocusStage(stage.id)}
                  onUpdateStage={onUpdateStage}
                  onMoveStage={onMoveStage}
                  onRemoveStage={onRemoveStage}
                  onAddMediaToStage={onAddMediaToStage}
                  onRemoveMediaFromStage={onRemoveMediaFromStage}
                />
              </div>
            </div>
          );
        })}

        {stages.length < 10 && (
          <div className="relative pl-7 sm:pl-9 pt-3">
            <span
              aria-hidden="true"
              className="absolute left-[4px] sm:left-[7px] top-[27px] w-3.5 h-3.5 rounded-full bg-[#F4EFE6] border-2 border-dashed border-[#877F73]"
            />
            <button
              type="button"
              onClick={onAddStage}
              className="w-full py-3.5 border-2 border-dashed border-[#C9BFA9] hover:border-[#D9467E] bg-[#FBF8F2]/70 hover:bg-[#FBF8F2] rounded-2xl text-[#5E584F] hover:text-[#1E1D1B] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer min-h-[48px]"
            >
              <Plus className="w-4 h-4 text-[#D9467E]" />
              <span>장소 추가 ({stages.length}/10)</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
