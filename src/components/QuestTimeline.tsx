import React, { useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { Link2, Navigation, Plus, Route, X } from "lucide-react";
import {
  PaymentDisplayMode,
  QuestStage,
  StageMediaItem,
} from "../types/quest";
import { buildNaverDirectionsUrl, isValidHttpUrl } from "../utils/questUtils";
import { StageCard } from "./StageCard";
import { SpringCopyButton } from "./SpringCopyButton";

interface QuestTimelineProps {
  stages: QuestStage[];
  focusedStageId: string;
  onFocusStage: (id: string) => void;
  paymentMode: PaymentDisplayMode;
  basePartySize: number;
  memberNames: string[];
  rawMemberNames: string[];
  onUpdateMemberName: (index: number, name: string) => void;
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
  basePartySize,
  memberNames,
  rawMemberNames,
  onUpdateMemberName,
  onUpdateStage,
  onMoveStage,
  onRemoveStage,
  onAddMediaToStage,
  onRemoveMediaFromStage,
  onAddStage,
  onCopyNotice,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [movingStageId, setMovingStageId] = useState<string | null>(null);
  const [editingRouteLinkStageId, setEditingRouteLinkStageId] = useState<string | null>(null);
  const moveTimerRef = useRef<number | null>(null);

  const handleMoveStageWithSpring = (index: number, direction: -1 | 1) => {
    const moved = stages[index];
    if (moved) {
      setMovingStageId(moved.id);
      if (moveTimerRef.current) {
        window.clearTimeout(moveTimerRef.current);
      }
      moveTimerRef.current = window.setTimeout(() => {
        setMovingStageId(null);
      }, 480);
    }
    onMoveStage(index, direction);
  };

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
              <motion.button
                key={st.id}
                layout="position"
                transition={
                  prefersReducedMotion
                    ? { duration: 0.01 }
                    : { type: "spring", stiffness: 420, damping: 28, mass: 0.85 }
                }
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
              </motion.button>
            );
          })}
        </div>
      </LayoutGroup>

      {/* Vertical Timeline Rail + Cards with Spring Reorder Motion */}
      <LayoutGroup id="timeline-reorder-group">
        <div className="space-y-0">
          {stages.map((stage, idx) => {
            const isFocused = stage.id === focusedStageId;
            const isMoving = stage.id === movingStageId;
            const isLast = idx === stages.length - 1;
            const hasCustomRouteUrl = Boolean(
              stage.customRouteUrl && isValidHttpUrl(stage.customRouteUrl)
            );
            const isEditingRouteLink = editingRouteLinkStageId === stage.id;

            return (
              <motion.div
                key={stage.id}
                layout="position"
                transition={
                  prefersReducedMotion
                    ? { duration: 0.01 }
                    : {
                        layout: {
                          type: "spring",
                          stiffness: 350,
                          damping: 23,
                          mass: 0.9,
                        },
                      }
                }
                className={`relative pl-7 sm:pl-9 ${isMoving ? "z-20" : "z-0"}`}
              >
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
                <div className="flex items-center justify-between gap-2 bg-[#EFE8DA] border border-[#DED6C6] rounded-xl px-3.5 py-2 text-xs sm:text-sm text-[#1E1D1B]">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <Navigation className="w-3.5 h-3.5 text-[#3D7051] shrink-0" />
                    <input
                      type="text"
                      value={stage.travelFromPrev}
                      onChange={(e) =>
                        onUpdateStage(stage.id, { travelFromPrev: e.target.value })
                      }
                      aria-label={`Step ${idx + 1} 이동 정보`}
                      placeholder="이동 경로 / 시간 입력"
                      className="w-full bg-transparent border-b border-transparent hover:border-[#C9BFA9] focus:border-[#D9467E] outline-none text-[#1E1D1B] placeholder:text-[#877F73] font-medium min-w-[110px]"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingRouteLinkStageId((prev) =>
                          prev === stage.id ? null : stage.id
                        )
                      }
                      aria-expanded={isEditingRouteLink}
                      aria-label={`Step ${idx + 1} 경로 링크 입력`}
                      title="네이버 지도 경로 링크 붙여넣기"
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isEditingRouteLink || hasCustomRouteUrl
                          ? "bg-[#F9E2EC] border-[#D9467E] text-[#A9285B]"
                          : "bg-[#FBF8F2] border-[#D6CCBA] hover:border-[#B8AD9B] text-[#5E584F] hover:text-[#1E1D1B]"
                      }`}
                    >
                      <Link2 className="w-3 h-3 shrink-0" />
                      <span>{hasCustomRouteUrl ? "링크 수정" : "링크 추가"}</span>
                    </button>

                    <a
                      href={buildNaverDirectionsUrl(stage.customRouteUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Step ${idx + 1} 네이버 지도 경로 안내`}
                      title={
                        hasCustomRouteUrl
                          ? "저장된 네이버 지도 경로로 바로가기"
                          : "네이버 지도 경로 찾기 바로가기"
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        hasCustomRouteUrl
                          ? "bg-[#E7F3EC] border-[#3D7051] text-[#2F5940] hover:bg-[#D9ECE1]"
                          : "bg-[#FBF8F2] border-[#D6CCBA] hover:border-[#3D7051] text-[#3D7051] hover:text-[#2F5940]"
                      }`}
                    >
                      <Route className="w-3 h-3 shrink-0" />
                      <span>경로 안내</span>
                    </a>
                  </div>
                </div>

                <AnimatePresence initial={false}>
                  {isEditingRouteLink && (
                    <motion.div
                      key="route-link-editor"
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, height: 0, y: -8 }
                      }
                      animate={
                        prefersReducedMotion
                          ? { opacity: 1 }
                          : { opacity: 1, height: "auto", y: 0 }
                      }
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, height: 0, y: -6 }
                      }
                      transition={
                        prefersReducedMotion
                          ? { duration: 0.01 }
                          : {
                              height: { type: "spring", stiffness: 400, damping: 26, mass: 0.8 },
                              y: { type: "spring", stiffness: 440, damping: 22, mass: 0.75 },
                              opacity: { duration: 0.16 },
                            }
                      }
                      style={{ overflow: "hidden" }}
                    >
                      <div className="mt-2 p-3 bg-[#FBF8F2] border border-[#D9467E]/45 rounded-xl space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`route-url-${stage.id}`}
                            className="text-[11px] font-semibold text-[#A9285B]"
                          >
                            네이버 지도 경로 링크 붙여넣기 (입력 시 경로 안내에서 해당 경로로 바로 이동)
                          </label>
                          <button
                            type="button"
                            onClick={() => setEditingRouteLinkStageId(null)}
                            aria-label="경로 링크 입력 닫기"
                            className="p-0.5 rounded-md text-[#6E685F] hover:text-[#1E1D1B] cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            id={`route-url-${stage.id}`}
                            type="url"
                            value={stage.customRouteUrl || ""}
                            onChange={(e) =>
                              onUpdateStage(stage.id, {
                                customRouteUrl: e.target.value,
                              })
                            }
                            placeholder="https://naver.me/... 또는 https://map.naver.com/p/directions/..."
                            className="flex-1 min-w-0 bg-[#F4EFE6] border border-[#DED6C6] focus:border-[#D9467E] rounded-lg px-2.5 py-1.5 text-xs text-[#1E1D1B] placeholder:text-[#877F73] outline-none"
                          />
                          {stage.customRouteUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateStage(stage.id, { customRouteUrl: "" })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-[#EAE3D5] hover:bg-[#DED6C6] text-[11px] font-medium text-[#1E1D1B] whitespace-nowrap cursor-pointer shrink-0"
                            >
                              초기화
                            </button>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Stage Card & Timeline Node Marker */}
              <div className="relative pb-2">
                <button
                  type="button"
                  onClick={() => onFocusStage(stage.id)}
                  aria-label={`${stage.placeName} 카드 선택`}
                  className="absolute -left-7 sm:-left-[33px] top-4 w-[22px] h-[22px] rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
                >
                  {isFocused ? (
                    <span className="w-5 h-5 rounded-full bg-[#FBF8F2] border-2 border-[#D9467E] flex items-center justify-center shadow-sm">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#1E1D1B]" />
                    </span>
                  ) : (
                    <span className="w-4 h-4 rounded-full bg-[#F4EFE6] border-2 border-[#1E1D1B]" />
                  )}
                </button>
                <StageCard
                  stage={stage}
                  index={idx}
                  totalCount={stages.length}
                  isFocused={isFocused}
                  paymentMode={paymentMode}
                  basePartySize={basePartySize}
                  memberNames={memberNames}
                  rawMemberNames={rawMemberNames}
                  onUpdateMemberName={onUpdateMemberName}
                  onFocus={() => onFocusStage(stage.id)}
                  onUpdateStage={onUpdateStage}
                  onMoveStage={handleMoveStageWithSpring}
                  onRemoveStage={onRemoveStage}
                  onAddMediaToStage={onAddMediaToStage}
                  onRemoveMediaFromStage={onRemoveMediaFromStage}
                />
              </div>
            </motion.div>
          );
        })}

        {stages.length < 10 && (
          <motion.div
            layout="position"
            transition={
              prefersReducedMotion
                ? { duration: 0.01 }
                : { type: "spring", stiffness: 380, damping: 26, mass: 0.85 }
            }
            className="relative pl-7 sm:pl-9 pt-3"
          >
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
          </motion.div>
        )}
        </div>
      </LayoutGroup>
    </section>
  );
};
