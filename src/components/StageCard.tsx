import React, { useState } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import {
  MapPin,
  ArrowUp,
  ArrowDown,
  Trash2,
  Wallet,
  Link2,
  X,
  Pencil,
  Check,
} from "lucide-react";
import {
  MapProvider,
  PLACE_CATEGORIES,
  PaymentDisplayMode,
  QuestStage,
  StageMediaItem,
} from "../types/quest";
import {
  buildMapSearchUrl,
  formatKRW,
  getStageAveragePerPerson,
  getStageMemberAmounts,
  getStageTotal,
  isValidHttpUrl,
  normalizeCategory,
} from "../utils/questUtils";
import { OdometerNumber } from "./OdometerNumber";
import { SpringNumberStepper } from "./SpringNumberStepper";
import { GooMediaMenu } from "./GooMediaMenu";
import { PaginationDotsViewer } from "./PaginationDotsViewer";

const MAP_PROVIDER_OPTIONS: { value: MapProvider; label: string; placeholder: string }[] = [
  { value: "naver", label: "네이버 지도", placeholder: "https://naver.me/... 또는 https://map.naver.com/..." },
  { value: "kakao", label: "카카오맵", placeholder: "https://kko.to/... 또는 https://map.kakao.com/..." },
  { value: "google", label: "구글 맵", placeholder: "https://maps.app.goo.gl/..." },
];

interface StageCardProps {
  stage: QuestStage;
  index: number;
  totalCount: number;
  isFocused: boolean;
  paymentMode: PaymentDisplayMode;
  basePartySize: number;
  memberNames: string[];
  rawMemberNames: string[];
  onUpdateMemberName: (index: number, name: string) => void;
  onFocus: () => void;
  onUpdateStage: (id: string, patch: Partial<QuestStage>) => void;
  onMoveStage: (index: number, direction: -1 | 1) => void;
  onRemoveStage: (id: string) => void;
  onAddMediaToStage: (stageId: string, items: StageMediaItem[]) => void;
  onRemoveMediaFromStage: (stageId: string, mediaId: string) => void;
}

export const StageCard: React.FC<StageCardProps> = ({
  stage,
  index,
  totalCount,
  isFocused,
  paymentMode,
  basePartySize,
  memberNames,
  rawMemberNames,
  onUpdateMemberName,
  onFocus,
  onUpdateStage,
  onMoveStage,
  onRemoveStage,
  onAddMediaToStage,
  onRemoveMediaFromStage,
}) => {
  const [isEditingMapLink, setIsEditingMapLink] = useState(false);
  const [isEditingPrice, setIsEditingPrice] = useState(false);
  const [selectedMemberIdx, setSelectedMemberIdx] = useState(0);
  const [editingMemberIdx, setEditingMemberIdx] = useState<number | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const stageNumber = String(index + 1).padStart(2, "0");
  const isCustomSplit = stage.splitMode === "custom";
  const memberAmounts = getStageMemberAmounts(stage);
  const stageTotal = getStageTotal(stage);
  const avgPerPerson = getStageAveragePerPerson(stage);
  const participatingMembers = memberNames.slice(0, Math.max(1, stage.participants));
  const safeSelectedMemberIdx = Math.min(
    Math.max(0, participatingMembers.length - 1),
    selectedMemberIdx
  );
  const activeBoxValue = isCustomSplit
    ? memberAmounts[safeSelectedMemberIdx] ?? 0
    : stage.pricePerPerson;

  const primaryAmount =
    isCustomSplit || paymentMode === "total" ? stageTotal : avgPerPerson;
  const primaryLabel = isCustomSplit
    ? `총 합계 (${stage.participants}명)`
    : paymentMode === "per_person"
      ? "1인당 예상"
      : `합계 (${stage.participants}명)`;
  const secondaryText = isCustomSplit
    ? `1인 평균 ${formatKRW(avgPerPerson)} · ${stage.participants}명 참여`
    : paymentMode === "per_person"
      ? `총 ${stage.participants}명 · 합계 ${formatKRW(stageTotal)}`
      : `1인당 ${formatKRW(stage.pricePerPerson)} · ${stage.participants}명 참여`;

  const activeCategory = normalizeCategory(stage.activityType);

  const updateBoxAmount = (nextVal: number) => {
    const clean = Math.max(0, Math.min(10000000, Math.round(nextVal)));
    if (isCustomSplit) {
      const nextPrices = [...memberAmounts];
      nextPrices[safeSelectedMemberIdx] = clean;
      const nextTotal = nextPrices.reduce((sum, v) => sum + v, 0);
      onUpdateStage(stage.id, {
        splitMode: "custom",
        memberPrices: nextPrices,
        pricePerPerson: Math.round(nextTotal / Math.max(1, stage.participants)),
      });
    } else {
      onUpdateStage(stage.id, {
        splitMode: "equal",
        pricePerPerson: clean,
      });
    }
  };

  const handlePriceInput = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, "");
    const num = digits ? parseInt(digits, 10) : 0;
    updateBoxAmount(num);
  };

  const nudgePrice = (delta: number) => {
    updateBoxAmount(activeBoxValue + delta);
  };

  const handleSwitchSplitMode = (nextMode: "custom" | "equal") => {
    const currentMode = isCustomSplit ? "custom" : "equal";
    if (nextMode === currentMode) return;

    if (nextMode === "custom") {
      const savedPrices = Array.isArray(stage.memberPrices) ? stage.memberPrices : [];
      const hasSavedCustomPrices = savedPrices.some((v) => Number(v) > 0);
      const restoredPrices = hasSavedCustomPrices
        ? Array.from({ length: Math.max(1, stage.participants) }, (_, idx) =>
            Math.max(0, Number(savedPrices[idx]) || 0)
          )
        : memberAmounts;
      const nextTotal = restoredPrices.reduce((sum, v) => sum + v, 0);
      onUpdateStage(stage.id, {
        splitMode: "custom",
        memberPrices: restoredPrices,
        pricePerPerson: Math.round(nextTotal / Math.max(1, stage.participants)),
      });
    } else {
      const savedPrices = Array.isArray(stage.memberPrices) ? stage.memberPrices : [];
      onUpdateStage(stage.id, {
        splitMode: "equal",
        pricePerPerson: avgPerPerson,
        memberPrices: isCustomSplit ? memberAmounts : savedPrices,
      });
    }
  };

  const currentPayerIndex = Math.min(
    Math.max(0, memberNames.length - 1),
    stage.paidByMemberIndex ?? 0
  );
  const mediaItems = stage.mediaItems ?? [];
  const activeMapProvider: MapProvider = stage.mapProvider ?? "naver";
  const activeMapOption =
    MAP_PROVIDER_OPTIONS.find((opt) => opt.value === activeMapProvider) ??
    MAP_PROVIDER_OPTIONS[0];
  const hasCustomUrl = Boolean(stage.customMapUrl && isValidHttpUrl(stage.customMapUrl));
  const resolvedMapUrl = buildMapSearchUrl(
    stage.mapSearchQuery || stage.placeName,
    stage.customMapUrl,
    activeMapProvider
  );

  const handlePlaceNameChange = (nextPlaceName: string) => {
    const syncedWithPrev =
      !stage.mapSearchQuery || stage.mapSearchQuery === stage.placeName;
    onUpdateStage(stage.id, {
      placeName: nextPlaceName,
      ...(syncedWithPrev ? { mapSearchQuery: nextPlaceName } : {}),
    });
  };

  const handleSelectFiles = (
    files: FileList,
    _source: "photo" | "video"
  ) => {
    const items: StageMediaItem[] = Array.from(files).map((file, i) => ({
      id: `media-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      type: file.type.startsWith("video/") ? "video" : "image",
      url: URL.createObjectURL(file),
      fileName: file.name,
    }));
    onAddMediaToStage(stage.id, items);
  };

  const surface = isFocused ? "dark" : "light";

  return (
    <article
      id={`stage-card-${stage.id}`}
      aria-label={`Stage ${stageNumber} ${stage.placeName}`}
      onClick={onFocus}
      className={`transition-colors p-4 sm:p-5 ${
        isFocused ? "ink-contour-card" : "paper-card hover:border-[#B8AD9B]"
      }`}
    >
      {/* Top Row: Stage Index, Payer Selector & Reorder Controls */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 pb-3 border-b ${
          isFocused ? "border-white/12" : "border-[#EAE3D5]"
        }`}
      >
        <div
          className={`flex items-center gap-2 text-xs min-w-0 ${
            isFocused ? "text-[#C9C1B5]" : "text-[#6E685F]"
          }`}
        >
          <span
            className={`font-mono-num text-xs font-bold tracking-wider whitespace-nowrap shrink-0 ${
              isFocused ? "text-[#EC5A92]" : "text-[#3D7051]"
            }`}
          >
            STEP {stageNumber}
          </span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{stage.participants}명 참여</span>
          {mediaItems.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span
                className={`whitespace-nowrap font-medium ${
                  isFocused ? "text-[#9CC5AA]" : "text-[#D9467E]"
                }`}
              >
                미디어 {mediaItems.length}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <label
            className={`flex items-center gap-1 border rounded-xl px-2.5 h-9 text-xs ${
              isFocused
                ? "bg-[#2A2825] border-[#3F3B36] text-[#FBF8F2]"
                : "bg-[#F4EFE6] border-[#DED6C6] text-[#1E1D1B]"
            }`}
          >
            <Wallet
              className={`w-3.5 h-3.5 shrink-0 ${
                isFocused ? "text-[#EC5A92]" : "text-[#3D7051]"
              }`}
            />
            <span
              className={`hidden sm:inline ${
                isFocused ? "text-[#B8B0A4]" : "text-[#6E685F]"
              }`}
            >
              결제
            </span>
            <select
              aria-label={`Step ${stageNumber} 실제 결제자`}
              value={currentPayerIndex}
              onChange={(e) =>
                onUpdateStage(stage.id, {
                  paidByMemberIndex: Number(e.target.value),
                })
              }
              className={`bg-transparent font-medium outline-none cursor-pointer pr-1 max-w-[96px] ${
                isFocused ? "text-[#FBF8F2]" : "text-[#1E1D1B]"
              }`}
            >
              {memberNames.map((name, idx) => (
                <option
                  key={idx}
                  value={idx}
                  className="bg-[#FBF8F2] text-[#1E1D1B]"
                >
                  {name}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMoveStage(index, -1);
            }}
            disabled={index === 0}
            aria-label={`Step ${stageNumber} 위로 이동`}
            className={`w-9 h-9 rounded-xl flex items-center justify-center disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed ${
              isFocused
                ? "text-[#C9C1B5] hover:text-white hover:bg-white/10"
                : "text-[#6E685F] hover:text-[#1E1D1B] hover:bg-[#EAE3D5]"
            }`}
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMoveStage(index, 1);
            }}
            disabled={index === totalCount - 1}
            aria-label={`Step ${stageNumber} 아래로 이동`}
            className={`w-9 h-9 rounded-xl flex items-center justify-center disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed ${
              isFocused
                ? "text-[#C9C1B5] hover:text-white hover:bg-white/10"
                : "text-[#6E685F] hover:text-[#1E1D1B] hover:bg-[#EAE3D5]"
            }`}
          >
            <ArrowDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemoveStage(stage.id);
            }}
            disabled={totalCount <= 1}
            aria-label={`Step ${stageNumber} 삭제`}
            className={`w-9 h-9 rounded-xl flex items-center justify-center disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed ${
              isFocused
                ? "text-[#C9C1B5] hover:text-[#F472A6] hover:bg-white/10"
                : "text-[#6E685F] hover:text-[#C6386F] hover:bg-[#F9E2EC]"
            }`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Content: 4 Categories Above Place Input, Map & Plus (+) Media Menu */}
      <div className="mt-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex-1 min-w-0 space-y-2.5">
          {/* 4 Fixed Category Buttons above Place Name Input */}
          <LayoutGroup id={`category-group-${stage.id}`}>
            <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto max-w-full" role="group" aria-label="장소 카테고리">
              {PLACE_CATEGORIES.map((category) => {
                const selected = activeCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateStage(stage.id, { activityType: category });
                    }}
                    className={`relative px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      selected
                        ? isFocused
                          ? "border-[#EC5A92] text-[#1E1D1B]"
                          : "border-[#D9467E] text-[#A9285B]"
                        : isFocused
                          ? "border-[#3F3B36] bg-[#2A2825] text-[#C9C1B5] hover:text-white"
                          : "border-[#DED6C6] bg-[#F4EFE6] text-[#5E584F] hover:text-[#1E1D1B]"
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId={`category-spring-pill-${stage.id}`}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0.01 }
                            : { type: "spring", stiffness: 500, damping: 28, mass: 0.75 }
                        }
                        className={`absolute inset-0 rounded-[11px] ${
                          isFocused ? "bg-[#EC5A92]" : "bg-[#F9E2EC]"
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{category}</span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>

          <div>
            <label htmlFor={`place-${stage.id}`} className="sr-only">
              행선지 이름
            </label>
            <input
              id={`place-${stage.id}`}
              type="text"
              value={stage.placeName}
              onChange={(e) => handlePlaceNameChange(e.target.value)}
              className={`w-full border rounded-xl px-3 py-2 font-display text-lg sm:text-xl font-bold outline-none transition-colors ${
                isFocused
                  ? "bg-[#2A2825] border-[#3F3B36] focus:border-[#EC5A92] text-[#FBF8F2] placeholder:text-white/40"
                  : "bg-[#F4EFE6] border-[#DED6C6] focus:border-[#D9467E] text-[#1E1D1B] placeholder:text-[#877F73]"
              }`}
              placeholder="장소 이름 입력"
            />
          </div>
        </div>

        {/* Right Action Spot: Map Shortcut + Map Link Editor + (+) Goo Media Trigger */}
        <div className="flex items-center gap-2 shrink-0 sm:pt-0.5">
          <a
            href={resolvedMapUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={`tactile-btn px-3 h-11 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
              isFocused ? "btn-dark-surface" : "btn-paper"
            }`}
          >
            <MapPin
              className={`w-3.5 h-3.5 ${
                isFocused ? "text-[#EC5A92]" : "text-[#3D7051]"
              }`}
            />
            <span>{hasCustomUrl ? "지정 링크" : activeMapOption.label}</span>
          </a>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsEditingMapLink((prev) => !prev);
            }}
            aria-expanded={isEditingMapLink}
            title="지도 종류 및 링크 · 검색어 변경"
            className={`tactile-btn px-2.5 h-11 text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer border-1.5 ${
              isEditingMapLink || hasCustomUrl
                ? isFocused
                  ? "border-[#EC5A92] bg-[#EC5A92]/15 text-[#F472A6]"
                  : "border-[#D9467E] bg-[#F9E2EC] text-[#A9285B]"
                : isFocused
                  ? "border-[#423E3A] bg-[#2B2926] text-[#C9C1B5] hover:text-white"
                  : "border-[#D6CCBA] bg-[#FBF8F2] text-[#5E584F] hover:text-[#1E1D1B]"
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>링크 변경</span>
          </button>

          {/* (+) Shape Goo Media Menu Trigger */}
          <GooMediaMenu
            variant="inline"
            onSelectFiles={handleSelectFiles}
            ariaLabel={`${stage.placeName} 사진·동영상 추가 (+)`}
          />
        </div>
      </div>

      {/* Expandable Map Provider / Link / Search Keyword Editor with Spring-Down Motion */}
      <AnimatePresence initial={false}>
        {isEditingMapLink && (
          <motion.div
            key="map-link-editor"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, height: 0, y: -10 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, height: "auto", y: 0 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, height: 0, y: -8 }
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
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`mt-3 p-3.5 border rounded-2xl space-y-3 ${
                isFocused
                  ? "bg-[#2A2825] border-[#EC5A92]/60"
                  : "bg-[#F4EFE6] border-[#D9467E]/50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-xs font-semibold ${
                    isFocused ? "text-[#F472A6]" : "text-[#A9285B]"
                  }`}
                >
                  지도 바로가기 및 검색어 설정
                </span>
                <button
                  type="button"
                  onClick={() => setIsEditingMapLink(false)}
                  aria-label="지도 링크 편집 닫기"
                  className={`cursor-pointer p-1 rounded-lg ${
                    isFocused
                      ? "text-[#C9C1B5] hover:text-white"
                      : "text-[#6E685F] hover:text-[#1E1D1B]"
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`text-[11px] font-medium ${
                    isFocused ? "text-[#C9C1B5]" : "text-[#5E584F]"
                  }`}
                >
                  바로가기 지도:
                </span>
                <LayoutGroup id={`map-provider-group-${stage.id}`}>
                  <div className="inline-flex flex-nowrap items-center gap-1.5">
                    {MAP_PROVIDER_OPTIONS.map((opt) => {
                      const selected = activeMapProvider === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            onUpdateStage(stage.id, { mapProvider: opt.value })
                          }
                          className={`relative px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                            selected
                              ? isFocused
                                ? "border-[#EC5A92] text-[#1E1D1B]"
                                : "border-[#1E1D1B] text-[#FBF8F2]"
                              : isFocused
                                ? "border-[#3F3B36] bg-[#1E1D1B] text-[#C9C1B5] hover:text-white"
                                : "border-[#DED6C6] bg-[#FBF8F2] text-[#5E584F] hover:text-[#1E1D1B]"
                          }`}
                        >
                          {selected && (
                            <motion.span
                              layoutId={`map-provider-spring-pill-${stage.id}`}
                              transition={
                                prefersReducedMotion
                                  ? { duration: 0.01 }
                                  : { type: "spring", stiffness: 500, damping: 28, mass: 0.75 }
                              }
                              className={`absolute inset-0 rounded-[7px] ${
                                isFocused ? "bg-[#EC5A92]" : "bg-[#1E1D1B]"
                              }`}
                              aria-hidden="true"
                            />
                          )}
                          <span className="relative z-10">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </LayoutGroup>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor={`map-url-${stage.id}`}
                    className={`block text-[11px] mb-1 ${
                      isFocused ? "text-[#C9C1B5]" : "text-[#5E584F]"
                    }`}
                  >
                    직접 지도 URL 붙여넣기 (선택)
                  </label>
                  <input
                    id={`map-url-${stage.id}`}
                    type="url"
                    value={stage.customMapUrl || ""}
                    onChange={(e) =>
                      onUpdateStage(stage.id, { customMapUrl: e.target.value })
                    }
                    placeholder={activeMapOption.placeholder}
                    className={`w-full border rounded-xl px-3 py-1.5 text-xs outline-none ${
                      isFocused
                        ? "bg-[#1E1D1B] border-[#3F3B36] focus:border-[#EC5A92] text-[#FBF8F2]"
                        : "bg-[#FBF8F2] border-[#DED6C6] focus:border-[#D9467E] text-[#1E1D1B]"
                    }`}
                  />
                </div>
                <div>
                  <label
                    htmlFor={`map-query-${stage.id}`}
                    className={`block text-[11px] mb-1 ${
                      isFocused ? "text-[#C9C1B5]" : "text-[#5E584F]"
                    }`}
                  >
                    자동 검색 키워드 (지역명 + 매장명)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      id={`map-query-${stage.id}`}
                      type="text"
                      value={stage.mapSearchQuery}
                      onChange={(e) =>
                        onUpdateStage(stage.id, { mapSearchQuery: e.target.value })
                      }
                      placeholder="예: 성수동 성수다락"
                      className={`flex-1 border rounded-xl px-3 py-1.5 text-xs outline-none min-w-0 ${
                        isFocused
                          ? "bg-[#1E1D1B] border-[#3F3B36] focus:border-[#9CC5AA] text-[#FBF8F2]"
                          : "bg-[#FBF8F2] border-[#DED6C6] focus:border-[#3D7051] text-[#1E1D1B]"
                      }`}
                    />
                    {stage.customMapUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateStage(stage.id, {
                            customMapUrl: "",
                            mapSearchQuery: stage.placeName,
                          })
                        }
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] whitespace-nowrap cursor-pointer ${
                          isFocused
                            ? "bg-[#383531] text-[#FBF8F2]"
                            : "bg-[#EAE3D5] text-[#1E1D1B]"
                        }`}
                      >
                        초기화
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pagination Dots Media Viewer */}
      <PaginationDotsViewer
        items={mediaItems}
        placeName={stage.placeName}
        surface={surface}
        onRemoveItem={(mediaId) => onRemoveMediaFromStage(stage.id, mediaId)}
      />

      {/* Bottom Controls Grid */}
      <div
        className={`mt-4 pt-4 border-t space-y-3 ${
          isFocused ? "border-white/12" : "border-[#EAE3D5]"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`text-xs font-semibold ${
              isFocused ? "text-[#C9C1B5]" : "text-[#5E584F]"
            }`}
          >
            정산 배분 방식
          </span>
          <LayoutGroup id={`split-group-${stage.id}`}>
            <div
              role="group"
              aria-label={`Step ${stageNumber} 정산 배분 방식`}
              className={`relative inline-flex flex-nowrap items-center rounded-xl p-1 border shrink-0 ${
                isFocused
                  ? "bg-[#2A2825] border-[#3F3B36]"
                  : "bg-[#EAE3D5] border-[#D6CCBA]"
              }`}
            >
              {(
                [
                  { value: "custom", label: "각자 입력" },
                  { value: "equal", label: "똑같이 1/N" },
                ] as const
              ).map((modeOption) => {
                const active =
                  (isCustomSplit ? "custom" : "equal") === modeOption.value;
                return (
                  <button
                    key={modeOption.value}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSwitchSplitMode(modeOption.value);
                    }}
                    className={`relative px-2.5 h-7 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? isFocused
                          ? "text-[#1E1D1B]"
                          : "text-[#FBF8F2]"
                        : isFocused
                          ? "text-[#C9C1B5] hover:text-white"
                          : "text-[#5E584F] hover:text-[#1E1D1B]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={`split-mode-spring-${stage.id}`}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0.01 }
                            : { type: "spring", stiffness: 480, damping: 28, mass: 0.75 }
                        }
                        className={`absolute inset-0 rounded-lg ${
                          isFocused ? "bg-[#EC5A92]" : "bg-[#1E1D1B]"
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{modeOption.label}</span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-4">
            <SpringNumberStepper
              value={stage.participants}
              min={1}
              max={30}
              suffix="명"
              label="참여"
              surface={surface}
              onChange={(nextCount) => {
                const nextMemberPrices = Array.from(
                  { length: nextCount },
                  (_, idx) =>
                    memberAmounts[idx] ?? (isCustomSplit ? 0 : stage.pricePerPerson)
                );
                onUpdateStage(stage.id, {
                  participants: nextCount,
                  ...(isCustomSplit ? { memberPrices: nextMemberPrices } : {}),
                });
              }}
              decrementAriaLabel={`Step ${stageNumber} 참여 인원 감소`}
              incrementAriaLabel={`Step ${stageNumber} 참여 인원 증가`}
            />
          </div>

          <div
            className={`md:col-span-5 flex items-center border-1.5 rounded-xl overflow-hidden ${
              isFocused
                ? "bg-[#2A2825] border-[#3F3B36] focus-within:border-[#EC5A92]"
                : "bg-[#F4EFE6] border-[#D6CCBA] focus-within:border-[#D9467E]"
            }`}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsEditingPrice(false);
                nudgePrice(-5000);
              }}
              aria-label="금액 5,000원 감소"
              className={`w-9 h-11 flex items-center justify-center text-base font-bold font-mono-num border-r shrink-0 cursor-pointer transition-colors ${
                isFocused
                  ? "border-[#3F3B36] text-[#C9C1B5] hover:bg-[#383531] hover:text-[#EC5A92]"
                  : "border-[#D6CCBA] text-[#5E584F] hover:bg-[#EAE3D5] hover:text-[#D9467E]"
              }`}
            >
              -
            </button>

            {isEditingPrice ? (
              <div className="flex-1 flex items-center h-11 px-2 min-w-0">
                <label htmlFor={`price-${stage.id}`} className="sr-only">
                  금액 입력
                </label>
                <input
                  id={`price-${stage.id}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1000}
                  autoFocus
                  value={activeBoxValue}
                  onChange={(e) => handlePriceInput(e.target.value)}
                  onBlur={() => setIsEditingPrice(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === "Escape") {
                      setIsEditingPrice(false);
                    }
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className={`w-full bg-transparent font-mono-num text-sm font-bold text-right outline-none min-w-0 ${
                    isFocused ? "text-[#FBF8F2]" : "text-[#1E1D1B]"
                  }`}
                />
                <span
                  className={`text-xs ml-1 shrink-0 ${
                    isFocused ? "text-[#B8B0A4]" : "text-[#6E685F]"
                  }`}
                >
                  원
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsEditingPrice(true);
                }}
                aria-label={`${isCustomSplit ? `${participatingMembers[safeSelectedMemberIdx] || "멤버"} ` : ""}금액 ${activeBoxValue.toLocaleString("ko-KR")}원, 클릭하여 직접 입력`}
                title="클릭하여 금액 직접 입력"
                className="flex-1 flex items-center justify-end h-11 px-2 min-w-0 cursor-text"
              >
                <OdometerNumber
                  value={activeBoxValue}
                  digits={7}
                  max={9999999}
                  suffix="원"
                  className={`text-sm font-bold ${
                    isFocused ? "text-[#FBF8F2]" : "text-[#1E1D1B]"
                  }`}
                />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsEditingPrice(false);
                nudgePrice(5000);
              }}
              aria-label="금액 5,000원 증가"
              className={`w-9 h-11 flex items-center justify-center text-base font-bold font-mono-num border-l shrink-0 cursor-pointer transition-colors ${
                isFocused
                  ? "border-[#3F3B36] text-[#C9C1B5] hover:bg-[#383531] hover:text-[#EC5A92]"
                  : "border-[#D6CCBA] text-[#5E584F] hover:bg-[#EAE3D5] hover:text-[#D9467E]"
              }`}
            >
              +
            </button>
          </div>

          <div className="md:col-span-3 text-left md:text-right">
            <div
              className={`text-xs ${
                isFocused ? "text-[#B8B0A4]" : "text-[#6E685F]"
              }`}
            >
              {primaryLabel}
            </div>
            <div className="flex justify-start md:justify-end">
              <OdometerNumber
                value={primaryAmount}
                digits={7}
                max={9999999}
                suffix="원"
                className={`text-xl sm:text-2xl font-bold ${
                  isFocused ? "text-[#F472A6]" : "text-[#1E1D1B]"
                }`}
              />
            </div>
            <div
              className={`font-mono-num text-xs ${
                isFocused ? "text-[#B8B0A4]" : "text-[#6E685F]"
              }`}
            >
              {secondaryText}
            </div>
          </div>
        </div>

        {/* Clickable Per-Member Amount Chips (custom split) or Added-Member Name Chips (equal split) */}
        {(isCustomSplit
          ? participatingMembers.length > 0
          : participatingMembers.length > basePartySize) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {!isCustomSplit && (
              <span
                className={`text-[11px] font-medium mr-0.5 ${
                  isFocused ? "text-[#B8B0A4]" : "text-[#6E685F]"
                }`}
              >
                추가 인원:
              </span>
            )}
            {participatingMembers.map((name, idx) => {
              const isSelected = idx === safeSelectedMemberIdx;
              const isAddedMember = idx >= basePartySize;
              if (!isCustomSplit && !isAddedMember) return null;

              const isEditingName = isAddedMember && editingMemberIdx === idx;
              const amt = memberAmounts[idx] ?? 0;

              if (!isAddedMember) {
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedMemberIdx(idx);
                      setIsEditingPrice(false);
                    }}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-medium border cursor-pointer transition-colors whitespace-nowrap ${
                      isSelected
                        ? isFocused
                          ? "border-[#EC5A92] bg-[#EC5A92]/20 text-[#F472A6]"
                          : "border-[#D9467E] bg-[#F9E2EC] text-[#A9285B]"
                        : isFocused
                          ? "border-[#3F3B36] bg-[#2A2825] text-[#C9C1B5] hover:text-white"
                          : "border-[#DED6C6] bg-[#F4EFE6] text-[#5E584F] hover:text-[#1E1D1B]"
                    }`}
                  >
                    {name} · {formatKRW(amt)}
                  </button>
                );
              }

              if (isEditingName) {
                return (
                  <div
                    key={idx}
                    onClick={(e) => e.stopPropagation()}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border ${
                      isFocused
                        ? "border-[#EC5A92] bg-[#2A2825] text-[#FBF8F2]"
                        : "border-[#D9467E] bg-[#FBF8F2] text-[#1E1D1B]"
                    }`}
                  >
                    <input
                      type="text"
                      value={rawMemberNames[idx] ?? ""}
                      maxLength={12}
                      autoFocus
                      onChange={(e) => onUpdateMemberName(idx, e.target.value)}
                      onBlur={() => setEditingMemberIdx(null)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === "Escape") {
                          setEditingMemberIdx(null);
                        }
                      }}
                      placeholder={`멤버 ${idx + 1}`}
                      aria-label={`추가 인원 ${idx + 1}번 이름 수정`}
                      className={`w-20 bg-transparent text-[11px] font-medium outline-none ${
                        isFocused
                          ? "text-[#FBF8F2] placeholder:text-white/40"
                          : "text-[#1E1D1B] placeholder:text-[#877F73]"
                      }`}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setEditingMemberIdx(null);
                      }}
                      aria-label="멤버 이름 수정 완료"
                      className="text-[#3D7051] hover:text-[#EC5A92] cursor-pointer p-0.5"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                  </div>
                );
              }

              return (
                <div
                  key={idx}
                  className={`inline-flex items-center rounded-xl text-[11px] font-medium border transition-colors whitespace-nowrap ${
                    isCustomSplit && isSelected
                      ? isFocused
                        ? "border-[#EC5A92] bg-[#EC5A92]/20 text-[#F472A6]"
                        : "border-[#D9467E] bg-[#F9E2EC] text-[#A9285B]"
                      : isFocused
                        ? "border-[#3F3B36] bg-[#2A2825] text-[#C9C1B5] hover:text-white"
                        : "border-[#DED6C6] bg-[#F4EFE6] text-[#5E584F] hover:text-[#1E1D1B]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isCustomSplit) {
                        setSelectedMemberIdx(idx);
                        setIsEditingPrice(false);
                      } else {
                        setEditingMemberIdx(idx);
                      }
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (isCustomSplit) setSelectedMemberIdx(idx);
                      setEditingMemberIdx(idx);
                    }}
                    className="pl-2.5 pr-1.5 py-1 cursor-pointer"
                  >
                    {isCustomSplit ? `${name} · ${formatKRW(amt)}` : name}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isCustomSplit) {
                        setSelectedMemberIdx(idx);
                        setIsEditingPrice(false);
                      }
                      setEditingMemberIdx(idx);
                    }}
                    aria-label={`${name} 이름 수정`}
                    title="이름 수정"
                    className={`pr-2 pl-0.5 py-1 cursor-pointer opacity-70 hover:opacity-100 ${
                      isFocused ? "hover:text-white" : "hover:text-[#1E1D1B]"
                    }`}
                  >
                    <Pencil className="w-2.5 h-2.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </article>
  );
};
