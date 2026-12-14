import React, { useState } from "react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { Navigation, Plus, Link2, X } from "lucide-react";
import {
  PaymentDisplayMode,
  QuestStage,
  StageMediaItem,
  TravelMode,
} from "../types/quest";
import { buildMapLegDirectionsUrl, isValidHttpUrl } from "../utils/questUtils";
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

const TRAVEL_MODES: { value: TravelMode; label: string }[] = [
  { value: "walking", label: "도보" },
  { value: "transit", label: "대중교통" },
  { value: "driving", label: "자동차" },
];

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
  const [editingRouteStageId, setEditingRouteStageId] = useState<string | null>(null);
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
          const prevStage = idx > 0 ? stages[idx - 1] : null;
          const isFocused = stage.id === focusedStageId;
          const isLast = idx === stages.length - 1;
          const isEditingRoute = editingRouteStageId === stage.id;
          const hasCustomRoute = Boolean(
            stage.customRouteUrl && isValidHttpUrl(stage.customRouteUrl)
          );
          const currentTravelMode: TravelMode = stage.travelMode ?? "walking";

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
              <div className="py-2 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#EFE8DA] border border-[#DED6C6] rounded-xl px-3.5 py-2">
                  <div className="flex items-center gap-2 text-xs sm:text-sm text-[#1E1D1B] min-w-0 flex-1">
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
                  {prevStage && (
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={buildMapLegDirectionsUrl(
                          prevStage.mapSearchQuery || prevStage.placeName,
                          stage.mapSearchQuery || stage.placeName,
                          stage.customRouteUrl,
                          currentTravelMode
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-[#3D7051] hover:text-[#2F5940] hover:underline whitespace-nowrap shrink-0 py-0.5 px-1"
                      >
                        {hasCustomRoute ? "지정 경로 →" : "구글 맵 경로 →"}
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingRouteStageId((prev) =>
                            prev === stage.id ? null : stage.id
                          )
                        }
                        aria-expanded={isEditingRoute}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                          isEditingRoute || hasCustomRoute
                            ? "border-[#D9467E] bg-[#F9E2EC] text-[#A9285B]"
                            : "border-[#D6CCBA] bg-[#FBF8F2] text-[#5E584F] hover:text-[#1E1D1B]"
                        }`}
                      >
                        <Link2 className="w-3 h-3" />
                        <span>경로 수정</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Expandable Inter-Stage Route Editor */}
                {prevStage && isEditingRoute && (
                  <div className="bg-[#FBF8F2] border border-[#D9467E]/50 rounded-2xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#A9285B]">
                        {prevStage.placeName || `장소 ${idx}`} → {stage.placeName || `장소 ${idx + 1}`} 구글 맵 경로 설정
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingRouteStageId(null)}
                        aria-label="경로 수정 닫기"
                        className="text-[#6E685F] hover:text-[#1E1D1B] p-1 rounded-lg cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-[#5E584F] mr-1">
                        이동 수단:
                      </span>
                      <LayoutGroup id={`travel-mode-group-${stage.id}`}>
                        <div className="inline-flex flex-nowrap items-center gap-1.5">
                          {TRAVEL_MODES.map((m) => {
                            const isSelected = currentTravelMode === m.value;
                            return (
                              <button
                                key={m.value}
                                type="button"
                                onClick={() =>
                                  onUpdateStage(stage.id, { travelMode: m.value })
                                }
                                className={`relative px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                                  isSelected
                                    ? "border-[#1E1D1B] text-[#FBF8F2]"
                                    : "border-[#DED6C6] bg-[#F4EFE6] text-[#5E584F] hover:text-[#1E1D1B]"
                                }`}
                              >
                                {isSelected && (
                                  <motion.span
                                    layoutId={`travel-mode-spring-pill-${stage.id}`}
                                    transition={
                                      prefersReducedMotion
                                        ? { duration: 0.01 }
                                        : { type: "spring", stiffness: 500, damping: 28, mass: 0.75 }
                                    }
                                    className="absolute inset-0 rounded-[7px] bg-[#1E1D1B]"
                                    aria-hidden="true"
                                  />
                                )}
                                <span className="relative z-10">{m.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </LayoutGroup>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor={`route-origin-${stage.id}`}
                          className="block text-[11px] text-[#5E584F] mb-1"
                        >
                          출발지 검색어 ({prevStage.placeName})
                        </label>
                        <input
                          id={`route-origin-${stage.id}`}
                          type="text"
                          value={prevStage.mapSearchQuery}
                          onChange={(e) =>
                            onUpdateStage(prevStage.id, {
                              mapSearchQuery: e.target.value,
                            })
                          }
                          placeholder="출발 장소 지역명 + 매장명"
                          className="w-full bg-[#F4EFE6] border border-[#DED6C6] focus:border-[#3D7051] rounded-xl px-3 py-1.5 text-xs text-[#1E1D1B] outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`route-dest-${stage.id}`}
                          className="block text-[11px] text-[#5E584F] mb-1"
                        >
                          도착지 검색어 ({stage.placeName})
                        </label>
                        <input
                          id={`route-dest-${stage.id}`}
                          type="text"
                          value={stage.mapSearchQuery}
                          onChange={(e) =>
                            onUpdateStage(stage.id, {
                              mapSearchQuery: e.target.value,
                            })
                          }
                          placeholder="도착 장소 지역명 + 매장명"
                          className="w-full bg-[#F4EFE6] border border-[#DED6C6] focus:border-[#3D7051] rounded-xl px-3 py-1.5 text-xs text-[#1E1D1B] outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor={`route-url-${stage.id}`}
                        className="block text-[11px] text-[#5E584F] mb-1"
                      >
                        직접 구글 맵 경로 URL 붙여넣기 (선택)
                      </label>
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
                          placeholder="https://maps.app.goo.gl/... 또는 https://www.google.com/maps/dir/..."
                          className="flex-1 bg-[#F4EFE6] border border-[#DED6C6] focus:border-[#D9467E] rounded-xl px-3 py-1.5 text-xs text-[#1E1D1B] outline-none min-w-0"
                        />
                        {stage.customRouteUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateStage(stage.id, { customRouteUrl: "" })
                            }
                            className="px-2.5 py-1.5 rounded-xl text-[11px] bg-[#EAE3D5] text-[#1E1D1B] whitespace-nowrap cursor-pointer"
                          >
                            초기화
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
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
