import React, { useMemo, useState } from "react";
import { User } from "firebase/auth";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Download,
  Folder,
  FolderPlus,
  LogIn,
  LogOut,
  Pencil,
  Receipt,
  Save,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import {
  MeetingFolder,
  PaymentDisplayMode,
  QuestPlan,
  SavedPlanRecord,
} from "../types/quest";
import {
  computeSettlementTransfers,
  downloadGuildReceiptPng,
  encodeQuestToHash,
  formatKakaoNotice,
  formatKRW,
  getStageAveragePerPerson,
  getStageTotal,
} from "../utils/questUtils";
import {
  BLUEPRINT_LIMITS,
  createMeetingFolder,
  deleteMeetingFolderWithPlans,
  deleteSavedPlan,
  moveSavedPlanToFolder,
  overwriteSavedPlan,
  renameMeetingFolder,
  saveNewPlanToFolder,
} from "../services/planStorageService";
import { FIREBASE_PROJECT_ID } from "../lib/firebase";
import { PersonLineIcon } from "./PersonLineIcon";
import { ReceiptPreviewModal } from "./ReceiptPreviewModal";

interface MyPageViewProps {
  user: User | null;
  authReady: boolean;
  profileReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  onGoogleLogin: () => Promise<void>;
  onLogout: () => Promise<void>;
  onBackToPlanner: () => void;
  currentPlan: QuestPlan;
  currentPaymentMode: PaymentDisplayMode;
  activeSavedPlanId: string | null;
  onSetActiveSavedPlanId: (id: string | null) => void;
  folders: MeetingFolder[];
  plans: SavedPlanRecord[];
  onLoadSavedPlan: (record: SavedPlanRecord) => void;
  onOpenGuide: () => void;
}

function toFriendlyErrorMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  if (!raw) return fallback;
  if (raw.includes("Missing or insufficient permissions")) {
    return "계정 권한 확인 중 문제가 발생했습니다. 새로고침하거나 다시 로그인해 주세요.";
  }
  if (raw.includes("Quota exceeded")) {
    return "일일 데이터베이스 사용량을 초과했습니다. 잠시 후 다시 시도해 주세요.";
  }
  if (raw.includes("the client is offline") || raw.includes("Failed to get document")) {
    return "네트워크 연결을 확인한 뒤 다시 시도해 주세요.";
  }
  if (raw.startsWith("{")) {
    return fallback;
  }
  return raw;
}

function formatKoreanDate(ms?: number): string {
  if (!ms) return "방금 저장됨";
  const d = new Date(ms);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(
    d.getDate()
  ).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
}

export const MyPageView: React.FC<MyPageViewProps> = ({
  user,
  authReady,
  profileReady,
  isSigningIn,
  authError,
  onGoogleLogin,
  onLogout,
  onBackToPlanner,
  currentPlan,
  currentPaymentMode,
  activeSavedPlanId,
  onSetActiveSavedPlanId,
  folders,
  plans,
  onLoadSavedPlan,
  onOpenGuide,
}) => {
  const [selectedFolderId, setSelectedFolderId] = useState<string>("all");
  const [saveTargetFolderId, setSaveTargetFolderId] = useState<string>("");
  const [newFolderName, setNewFolderName] = useState("");
  const [quickFolderName, setQuickFolderName] = useState("");
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState("");
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(
    null
  );
  const [confirmDeletePlanId, setConfirmDeletePlanId] = useState<string | null>(
    null
  );
  const [expandedReceiptPlanId, setExpandedReceiptPlanId] = useState<string | null>(
    null
  );
  const [copiedPlanId, setCopiedPlanId] = useState<string | null>(null);
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const effectiveSaveFolderId = useMemo(() => {
    if (saveTargetFolderId && folders.some((f) => f.id === saveTargetFolderId)) {
      return saveTargetFolderId;
    }
    if (selectedFolderId !== "all" && folders.some((f) => f.id === selectedFolderId)) {
      return selectedFolderId;
    }
    return folders[0]?.id || "";
  }, [folders, saveTargetFolderId, selectedFolderId]);

  const activeSavedRecord = useMemo(
    () => plans.find((p) => p.id === activeSavedPlanId) || null,
    [plans, activeSavedPlanId]
  );

  const planCountByFolder = useMemo(() => {
    const map: Record<string, number> = {};
    plans.forEach((p) => {
      map[p.folderId] = (map[p.folderId] || 0) + 1;
    });
    return map;
  }, [plans]);

  const visiblePlans = useMemo(() => {
    if (selectedFolderId === "all") return plans;
    return plans.filter((p) => p.folderId === selectedFolderId);
  }, [plans, selectedFolderId]);

  const currentGrandTotal = useMemo(
    () => currentPlan.stages.reduce((sum, s) => sum + getStageTotal(s), 0),
    [currentPlan.stages]
  );
  const currentPerPerson = Math.round(
    currentGrandTotal / Math.max(1, currentPlan.partySize)
  );

  const flashStatus = (msg: string) => {
    setErrorMessage(null);
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isBusy) return;
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setErrorMessage("모임 파일 이름을 입력해 주세요.");
      return;
    }
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const nextSort =
        folders.length > 0
          ? Math.max(...folders.map((f) => f.sortOrder)) + 1
          : 0;
      const createdId = await createMeetingFolder(user.uid, trimmed, nextSort);
      setNewFolderName("");
      setSelectedFolderId(createdId);
      setSaveTargetFolderId(createdId);
      flashStatus(`'${trimmed}' 모임 파일을 추가했습니다.`);
    } catch (err) {
      setErrorMessage(
        toFriendlyErrorMessage(err, "모임 파일을 추가하지 못했습니다.")
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveRenameFolder = async (folder: MeetingFolder) => {
    if (!user || isBusy) return;
    const trimmed = editingFolderName.trim();
    if (!trimmed) {
      setErrorMessage("모임 파일 이름은 비워둘 수 없습니다.");
      return;
    }
    setIsBusy(true);
    setErrorMessage(null);
    try {
      await renameMeetingFolder(user.uid, folder.id, trimmed, folder.sortOrder);
      setEditingFolderId(null);
      setEditingFolderName("");
      flashStatus(`모임 파일 이름을 '${trimmed}'(으)로 수정했습니다.`);
    } catch (err) {
      setErrorMessage(
        toFriendlyErrorMessage(err, "모임 파일 이름을 수정하지 못했습니다.")
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteFolder = async (folder: MeetingFolder) => {
    if (!user || isBusy) return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const idsInFolder = plans
        .filter((p) => p.folderId === folder.id)
        .map((p) => p.id);
      await deleteMeetingFolderWithPlans(user.uid, folder.id, idsInFolder);
      if (selectedFolderId === folder.id) setSelectedFolderId("all");
      if (activeSavedRecord?.folderId === folder.id) {
        onSetActiveSavedPlanId(null);
      }
      setConfirmDeleteFolderId(null);
      flashStatus(`'${folder.name}' 모임 파일을 삭제했습니다.`);
    } catch (err) {
      setErrorMessage(
        toFriendlyErrorMessage(err, "모임 파일을 삭제하지 못했습니다.")
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveCurrentAsNew = async () => {
    if (!user || isBusy) return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      let targetId = effectiveSaveFolderId;
      if (!targetId) {
        const folderTitle = quickFolderName.trim() || "내 모임 파일";
        targetId = await createMeetingFolder(user.uid, folderTitle, 0);
        setQuickFolderName("");
        setSelectedFolderId(targetId);
        setSaveTargetFolderId(targetId);
      }
      const newPlanId = await saveNewPlanToFolder(
        user.uid,
        targetId,
        currentPlan,
        currentPaymentMode
      );
      onSetActiveSavedPlanId(newPlanId);
      flashStatus("현재 타임라인과 영수증을 모임 파일에 저장했습니다.");
    } catch (err) {
      setErrorMessage(
        toFriendlyErrorMessage(err, "일정을 저장하지 못했습니다.")
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleOverwriteActivePlan = async () => {
    if (!user || !activeSavedRecord || isBusy) return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      await overwriteSavedPlan(
        user.uid,
        activeSavedRecord.id,
        activeSavedRecord.folderId,
        currentPlan,
        currentPaymentMode
      );
      flashStatus("불러온 모임 파일 내용을 최신 상태로 덮어썼습니다.");
    } catch (err) {
      setErrorMessage(
        toFriendlyErrorMessage(err, "파일을 업데이트하지 못했습니다.")
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleMovePlanToFolder = async (record: SavedPlanRecord, nextFolderId: string) => {
    if (!user || !nextFolderId || nextFolderId === record.folderId || isBusy) return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      await moveSavedPlanToFolder(user.uid, record.id, nextFolderId);
      const targetName =
        folders.find((f) => f.id === nextFolderId)?.name || "선택한 모임 파일";
      flashStatus(`'${targetName}'(으)로 이동했습니다.`);
    } catch (err) {
      setErrorMessage(
        toFriendlyErrorMessage(err, "모임 파일로 이동하지 못했습니다.")
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeletePlan = async (recordId: string) => {
    if (!user || isBusy) return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      await deleteSavedPlan(user.uid, recordId);
      if (activeSavedPlanId === recordId) {
        onSetActiveSavedPlanId(null);
      }
      setConfirmDeletePlanId(null);
      flashStatus("저장된 일정을 삭제했습니다.");
    } catch (err) {
      setErrorMessage(
        toFriendlyErrorMessage(err, "저장된 일정을 삭제하지 못했습니다.")
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopySavedNotice = async (record: SavedPlanRecord) => {
    const planObj: QuestPlan = {
      questTitle: record.questTitle,
      partySize: record.partySize,
      budgetMinPerPerson: record.budgetMinPerPerson,
      budgetMaxPerPerson: record.budgetMaxPerPerson,
      memberNames: record.memberNames,
      stages: record.stages,
    };
    const hash = encodeQuestToHash(planObj);
    const shareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    const text = formatKakaoNotice(planObj, shareUrl);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPlanId(record.id);
      window.setTimeout(() => {
        setCopiedPlanId((prev) => (prev === record.id ? null : prev));
      }, 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <section aria-label="마이페이지" className="space-y-6">
      {/* Top Back Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToPlanner}
          className="tactile-btn btn-paper px-3.5 h-10 text-xs sm:text-sm font-semibold flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#3D7051]" />
          <span>타임라인으로 돌아가기</span>
        </button>

        {user && (
          <button
            type="button"
            onClick={onLogout}
            className="tactile-btn btn-paper px-3.5 h-10 text-xs font-semibold text-[#5E584F] hover:text-[#C6386F] flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>로그아웃</span>
          </button>
        )}
      </div>

      {!authReady ? (
        <div className="paper-card p-8 text-center text-sm text-[#5E584F]">
          계정 상태를 확인하고 있습니다...
        </div>
      ) : !user ? (
        /* Unauthenticated Google Login Gate */
        <div className="ink-contour-card p-6 sm:p-10 text-center max-w-xl mx-auto space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/15 mx-auto flex items-center justify-center text-[#FBF8F2]">
            <PersonLineIcon className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <span className="font-mono-num text-[11px] uppercase tracking-[0.16em] text-[#9CC5AA] block">
              MY PAGE · CLOUD ARCHIVE
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#FBF8F2]">
              마이페이지
            </h1>
            <p className="text-xs sm:text-sm text-[#C9C1B5] leading-relaxed">
              로그인 없이도 타임라인 작성과 영수증 공유를 이용할 수 있습니다.
              구글 로그인을 하면 타임라인과 영수증을 나만의{" "}
              <strong className="text-[#EC5A92]">모임 파일</strong> 카테고리별로
              저장하고 관리할 수 있어요.
            </p>
          </div>

          {authError && (
            <div className="text-xs text-[#F9E2EC] bg-[#C6386F]/25 border border-[#EC5A92]/50 rounded-xl px-3.5 py-2.5 space-y-2 text-left">
              <p>{toFriendlyErrorMessage(authError, "로그인 처리 중 오류가 발생했습니다.")}</p>
              {authError.includes("승인된 도메인") && (
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline text-[#FBF8F2] hover:text-[#EC5A92]"
                >
                  Firebase 승인된 도메인 설정 열기 →
                </a>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={isSigningIn}
              onClick={onGoogleLogin}
              className="tactile-btn btn-pink px-6 h-11 text-sm font-semibold flex items-center justify-center gap-2 w-full sm:w-auto cursor-pointer disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              <span>{isSigningIn ? "로그인 중..." : "Google로 로그인"}</span>
            </button>
            <button
              type="button"
              onClick={onBackToPlanner}
              className="tactile-btn btn-dark-surface px-5 h-11 text-xs sm:text-sm font-medium w-full sm:w-auto cursor-pointer"
            >
              로그인 없이 계속하기
            </button>
          </div>
        </div>
      ) : (
        /* Authenticated My Page */
        <div className="space-y-6">
          {/* Profile Hero Banner */}
          <div className="ink-contour-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || "프로필"}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-2xl object-cover border border-white/20 shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-[#FBF8F2] shrink-0">
                  <PersonLineIcon className="w-6 h-6" />
                </div>
              )}
              <div className="min-w-0">
                <span className="font-mono-num text-[11px] uppercase tracking-[0.16em] text-[#9CC5AA] block">
                  MY PAGE
                </span>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[#FBF8F2] truncate">
                  {user.displayName || "플랜로그 사용자"}
                </h1>
                {user.email && (
                  <p className="text-xs text-[#C9C1B5] truncate">{user.email}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="bg-white/8 border border-white/12 rounded-2xl px-4 py-2 text-center">
                <span className="font-mono-num text-[11px] text-[#C9C1B5] block">
                  모임 파일
                </span>
                <span className="font-mono-num text-lg font-bold text-[#EC5A92]">
                  {folders.length}개
                </span>
              </div>
              <div className="bg-white/8 border border-white/12 rounded-2xl px-4 py-2 text-center">
                <span className="font-mono-num text-[11px] text-[#C9C1B5] block">
                  저장된 일정
                </span>
                <span className="font-mono-num text-lg font-bold text-[#FBF8F2]">
                  {plans.length}개
                </span>
              </div>
            </div>
          </div>

          {!profileReady && !authError && (
            <div className="bg-[#EFE8DA] border border-[#DED6C6] text-[#5E584F] rounded-2xl px-4 py-3 text-xs sm:text-sm font-medium">
              계정 및 저장된 모임 파일을 불러오고 있습니다...
            </div>
          )}

          {statusMessage && (
            <div className="bg-[#E3EDE6] border border-[#3D7051]/40 text-[#2F5940] rounded-2xl px-4 py-3 text-xs sm:text-sm font-semibold">
              {statusMessage}
            </div>
          )}

          {(errorMessage || authError) && (
            <div className="bg-[#F9E2EC] border border-[#D9467E]/50 text-[#A9285B] rounded-2xl px-4 py-3 text-xs sm:text-sm font-semibold">
              {errorMessage ||
                toFriendlyErrorMessage(
                  authError,
                  "모임 파일 정보를 불러오는 중 문제가 발생했습니다."
                )}
            </div>
          )}

          {/* Save Current Draft Card */}
          <div className="paper-card p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="font-mono-num text-[11px] uppercase tracking-[0.14em] text-[#3D7051] font-semibold block">
                  CURRENT TIMELINE &amp; RECEIPT
                </span>
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#1E1D1B]">
                  현재 타임라인 · 영수증 저장하기
                </h2>
              </div>
              <div className="font-mono-num text-xs text-[#5E584F]">
                {currentPlan.stages.length}개 코스 · {currentPlan.partySize}명 ·{" "}
                <span className="font-bold text-[#D9467E]">
                  합계 {formatKRW(currentGrandTotal)}
                </span>{" "}
                (1인 {formatKRW(currentPerPerson)})
              </div>
            </div>

            <div className="bg-[#F4EFE6] border border-[#DED6C6] rounded-2xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#1E1D1B] truncate">
                  {currentPlan.questTitle.trim() || "제목 없는 모임"}
                </div>
                <div className="text-xs text-[#6E685F] truncate mt-0.5">
                  {currentPlan.stages
                    .map((s, i) => s.placeName.trim() || `장소 ${i + 1}`)
                    .join(" → ")}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {folders.length > 0 ? (
                  <select
                    aria-label="저장할 모임 파일 선택"
                    value={effectiveSaveFolderId}
                    onChange={(e) => setSaveTargetFolderId(e.target.value)}
                    className="h-10 px-3 rounded-xl bg-[#FBF8F2] border border-[#D6CCBA] text-xs font-semibold text-[#1E1D1B] outline-none cursor-pointer"
                  >
                    {folders.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {folder.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={quickFolderName}
                    onChange={(e) => setQuickFolderName(e.target.value)}
                    maxLength={BLUEPRINT_LIMITS.MAX_FOLDER_NAME_LENGTH}
                    placeholder="새 모임 파일 이름 (예: 친구 모임)"
                    className="h-10 px-3 rounded-xl bg-[#FBF8F2] border border-[#D6CCBA] focus:border-[#D9467E] text-xs text-[#1E1D1B] outline-none w-48"
                  />
                )}

                {activeSavedRecord && (
                  <button
                    type="button"
                    disabled={isBusy || !profileReady}
                    onClick={handleOverwriteActivePlan}
                    className="tactile-btn btn-paper px-3.5 h-10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5 text-[#3D7051]" />
                    <span>기존 파일 덮어쓰기</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isBusy || !profileReady}
                  onClick={handleSaveCurrentAsNew}
                  className="tactile-btn btn-pink px-4 h-10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {folders.length > 0
                      ? "모임 파일에 저장"
                      : "모임 파일 만들고 저장"}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Meeting Folders Category Manager */}
          <div className="paper-card p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="font-mono-num text-[11px] uppercase tracking-[0.14em] text-[#3D7051] font-semibold block">
                  MEETING FOLDERS
                </span>
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#1E1D1B]">
                  모임 파일 카테고리 ({folders.length}개)
                </h2>
              </div>

              <form
                onSubmit={handleCreateFolder}
                className="flex items-center gap-2 w-full sm:w-auto"
              >
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.MAX_FOLDER_NAME_LENGTH}
                  placeholder="새 모임 파일 이름"
                  aria-label="새 모임 파일 이름"
                  className="flex-1 sm:w-48 h-10 px-3 rounded-xl bg-[#F4EFE6] border border-[#DED6C6] focus:border-[#D9467E] text-xs sm:text-sm text-[#1E1D1B] outline-none"
                />
                <button
                  type="submit"
                  disabled={isBusy || !profileReady}
                  className="tactile-btn btn-ink px-3.5 h-10 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-[#EC5A92]" />
                  <span>추가</span>
                </button>
              </form>
            </div>

            {folders.length === 0 ? (
              <div className="bg-[#F4EFE6] border border-dashed border-[#C9BFA9] rounded-2xl p-6 text-center text-xs sm:text-sm text-[#6E685F]">
                아직 만든 모임 파일이 없습니다. 위 입력란에서 모임 파일 카테고리를
                원하는 개수만큼 추가해 보세요.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedFolderId("all")}
                  className={`flex items-center justify-between px-4 py-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                    selectedFolderId === "all"
                      ? "bg-[#1E1D1B] border-[#1E1D1B] text-[#FBF8F2]"
                      : "bg-[#F4EFE6] border-[#DED6C6] text-[#1E1D1B] hover:border-[#B8AD9B]"
                  }`}
                >
                  <span className="flex items-center gap-2 text-xs sm:text-sm font-bold">
                    <Folder
                      className={`w-4 h-4 ${
                        selectedFolderId === "all"
                          ? "text-[#EC5A92]"
                          : "text-[#3D7051]"
                      }`}
                    />
                    <span>전체 모임 파일</span>
                  </span>
                  <span className="font-mono-num text-xs opacity-80">
                    {plans.length}개
                  </span>
                </button>

                {folders.map((folder) => {
                  const isSelected = selectedFolderId === folder.id;
                  const isEditing = editingFolderId === folder.id;
                  const isConfirmingDelete = confirmDeleteFolderId === folder.id;
                  const count = planCountByFolder[folder.id] || 0;

                  return (
                    <div
                      key={folder.id}
                      className={`rounded-2xl border p-3 transition-colors space-y-2 ${
                        isSelected
                          ? "bg-[#1E1D1B] border-[#1E1D1B] text-[#FBF8F2]"
                          : "bg-[#F4EFE6] border-[#DED6C6] text-[#1E1D1B]"
                      }`}
                    >
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editingFolderName}
                            onChange={(e) => setEditingFolderName(e.target.value)}
                            maxLength={BLUEPRINT_LIMITS.MAX_FOLDER_NAME_LENGTH}
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void handleSaveRenameFolder(folder);
                              } else if (e.key === "Escape") {
                                setEditingFolderId(null);
                              }
                            }}
                            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#FBF8F2] border border-[#D9467E] text-xs font-semibold text-[#1E1D1B] outline-none"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSaveRenameFolder(folder)}
                            aria-label="이름 저장"
                            className="w-8 h-8 rounded-lg bg-[#3D7051] text-white flex items-center justify-center cursor-pointer shrink-0"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingFolderId(null)}
                            aria-label="이름 수정 취소"
                            className="w-8 h-8 rounded-lg bg-[#EAE3D5] text-[#5E584F] flex items-center justify-center cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedFolderId(folder.id)}
                            className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                          >
                            <Folder
                              className={`w-4 h-4 shrink-0 ${
                                isSelected ? "text-[#EC5A92]" : "text-[#3D7051]"
                              }`}
                            />
                            <span className="text-xs sm:text-sm font-bold truncate">
                              {folder.name}
                            </span>
                            <span className="font-mono-num text-[11px] opacity-75 shrink-0">
                              ({count})
                            </span>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteFolderId(null);
                                setEditingFolderId(folder.id);
                                setEditingFolderName(folder.name);
                              }}
                              aria-label={`${folder.name} 이름 수정`}
                              title="이름 수정"
                              className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                                isSelected
                                  ? "text-[#C9C1B5] hover:bg-white/10 hover:text-white"
                                  : "text-[#6E685F] hover:bg-[#EAE3D5] hover:text-[#1E1D1B]"
                              }`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFolderId(null);
                                setConfirmDeleteFolderId(
                                  isConfirmingDelete ? null : folder.id
                                );
                              }}
                              aria-label={`${folder.name} 삭제`}
                              title="모임 파일 삭제"
                              className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                                isSelected
                                  ? "text-[#C9C1B5] hover:bg-white/10 hover:text-[#EC5A92]"
                                  : "text-[#6E685F] hover:bg-[#F9E2EC] hover:text-[#C6386F]"
                              }`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}

                      {isConfirmingDelete && (
                        <div
                          className={`pt-2 border-t text-[11px] flex items-center justify-between gap-2 ${
                            isSelected
                              ? "border-white/15 text-[#F9E2EC]"
                              : "border-[#DED6C6] text-[#A9285B]"
                          }`}
                        >
                          <span>
                            {count > 0
                              ? `일정 ${count}개도 함께 삭제됩니다.`
                              : "이 모임 파일을 삭제할까요?"}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteFolder(folder)}
                              className="px-2 py-1 rounded-lg bg-[#D9467E] text-white font-semibold cursor-pointer"
                            >
                              삭제
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteFolderId(null)}
                              className="px-2 py-1 rounded-lg bg-[#EAE3D5] text-[#1E1D1B] cursor-pointer"
                            >
                              취소
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Saved Timelines & Receipts List */}
          <div className="paper-card p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="font-mono-num text-[11px] uppercase tracking-[0.14em] text-[#3D7051] font-semibold block">
                  SAVED PLANS &amp; RECEIPTS
                </span>
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#1E1D1B]">
                  {selectedFolderId === "all"
                    ? "전체 저장 목록"
                    : `${
                        folders.find((f) => f.id === selectedFolderId)?.name ||
                        "모임 파일"
                      } 저장 목록`}{" "}
                  ({visiblePlans.length}개)
                </h2>
              </div>
            </div>

            {visiblePlans.length === 0 ? (
              <div className="bg-[#F4EFE6] border border-dashed border-[#C9BFA9] rounded-2xl p-8 text-center text-xs sm:text-sm text-[#6E685F]">
                이 모임 파일에 저장된 타임라인과 영수증이 없습니다.
              </div>
            ) : (
              <div className="space-y-3">
                {visiblePlans.map((record) => {
                  const folderName =
                    folders.find((f) => f.id === record.folderId)?.name ||
                    "모임 파일";
                  const isExpanded = expandedReceiptPlanId === record.id;
                  const isConfirmingDelete = confirmDeletePlanId === record.id;
                  const isActiveLoaded = activeSavedPlanId === record.id;
                  const planObj: QuestPlan = {
                    questTitle: record.questTitle,
                    partySize: record.partySize,
                    budgetMinPerPerson: record.budgetMinPerPerson,
                    budgetMaxPerPerson: record.budgetMaxPerPerson,
                    memberNames: record.memberNames,
                    stages: record.stages,
                  };
                  const settlement = isExpanded
                    ? computeSettlementTransfers(planObj)
                    : null;

                  return (
                    <article
                      key={record.id}
                      className={`rounded-2xl border p-4 space-y-3 ${
                        isActiveLoaded
                          ? "bg-[#FBF8F2] border-[#D9467E]"
                          : "bg-[#F4EFE6] border-[#DED6C6]"
                      }`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-lg bg-[#E3EDE6] text-[#2F5940] font-mono-num text-[11px] font-semibold">
                              {folderName}
                            </span>
                            {isActiveLoaded && (
                              <span className="px-2 py-0.5 rounded-lg bg-[#F9E2EC] text-[#A9285B] font-mono-num text-[11px] font-semibold">
                                현재 편집 중
                              </span>
                            )}
                            <span className="font-mono-num text-[11px] text-[#877F73]">
                              {formatKoreanDate(record.updatedAtMs)}
                            </span>
                          </div>
                          <h3 className="font-display text-base sm:text-lg font-bold text-[#1E1D1B] truncate">
                            {record.questTitle}
                          </h3>
                          <p className="text-xs text-[#5E584F] truncate">
                            {record.stages
                              .map(
                                (s, idx) =>
                                  `${String(idx + 1).padStart(2, "0")}차 ${
                                    s.placeName.trim() || `장소 ${idx + 1}`
                                  }`
                              )
                              .join(" → ")}
                          </p>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
                          <div className="text-left sm:text-right font-mono-num">
                            <div className="text-[11px] text-[#6E685F]">
                              {record.stages.length}개 코스 · {record.partySize}명
                            </div>
                            <div className="text-sm sm:text-base font-bold text-[#D9467E]">
                              합계 {formatKRW(record.grandTotal)}
                            </div>
                            <div className="text-[11px] text-[#5E584F]">
                              1인 예상 {formatKRW(record.perPersonTotal)}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onLoadSavedPlan(record)}
                              className="tactile-btn btn-ink px-3 h-9 text-xs font-semibold cursor-pointer"
                            >
                              불러오기
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedReceiptPlanId(
                                  isExpanded ? null : record.id
                                )
                              }
                              className={`tactile-btn px-3 h-9 text-xs font-semibold flex items-center gap-1 cursor-pointer border-1.5 ${
                                isExpanded
                                  ? "border-[#D9467E] bg-[#F9E2EC] text-[#A9285B]"
                                  : "btn-paper"
                              }`}
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              <span>{isExpanded ? "영수증 닫기" : "영수증 보기"}</span>
                            </button>

                            {folders.length > 1 && (
                              <select
                                aria-label="다른 모임 파일로 이동"
                                disabled={isBusy}
                                value={record.folderId}
                                onChange={(e) => {
                                  const nextId = e.target.value;
                                  if (nextId && nextId !== record.folderId && user) {
                                    void handleMovePlanToFolder(record, nextId);
                                  }
                                }}
                                className="h-9 px-2.5 rounded-xl bg-[#FBF8F2] border border-[#D6CCBA] text-[11px] font-semibold text-[#5E584F] outline-none cursor-pointer disabled:opacity-50"
                              >
                                {folders.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    이동: {f.name}
                                  </option>
                                ))}
                              </select>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeletePlanId(
                                  isConfirmingDelete ? null : record.id
                                )
                              }
                              aria-label={`${record.questTitle} 삭제`}
                              className="w-9 h-9 rounded-xl border border-[#D6CCBA] bg-[#FBF8F2] text-[#6E685F] hover:text-[#C6386F] hover:border-[#D9467E] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {isConfirmingDelete && (
                        <div className="pt-2.5 border-t border-[#DED6C6] flex items-center justify-between gap-2 text-xs text-[#A9285B]">
                          <span>이 저장된 타임라인과 영수증을 삭제할까요?</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeletePlan(record.id)}
                              className="px-2.5 py-1 rounded-lg bg-[#D9467E] text-white font-semibold cursor-pointer disabled:opacity-50"
                            >
                              삭제
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePlanId(null)}
                              className="px-2.5 py-1 rounded-lg bg-[#EAE3D5] text-[#1E1D1B] cursor-pointer"
                            >
                              취소
                            </button>
                          </div>
                        </div>
                      )}

                      {isExpanded && settlement && (
                        <div className="pt-3 border-t border-dashed border-[#D6CCBA] bg-[#FBF8F2] rounded-2xl p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono-num text-xs font-bold text-[#3D7051]">
                              저장된 영수증 상세
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleCopySavedNotice(record)}
                                className="tactile-btn btn-paper px-3 h-8 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Share2 className="w-3 h-3 text-[#3D7051]" />
                                <span>
                                  {copiedPlanId === record.id
                                    ? "복사 완료!"
                                    : "공지 링크 복사"}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const res = downloadGuildReceiptPng(
                                    planObj,
                                    record.paymentMode
                                  );
                                  if (!res.ok) {
                                    setErrorMessage("영수증 이미지 생성에 실패했습니다.");
                                    return;
                                  }
                                  if (res.method === "preview" && res.dataUrl) {
                                    setPreviewReceiptUrl(res.dataUrl);
                                  } else {
                                    setStatusMessage("영수증 이미지를 저장했습니다.");
                                  }
                                }}
                                className="tactile-btn btn-ink px-3 h-8 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Download className="w-3 h-3 text-[#EC5A92]" />
                                <span>PNG 저장</span>
                              </button>
                            </div>
                          </div>

                          <div className="divide-y divide-[#EAE3D5] text-xs">
                            {record.stages.map((st, idx) => {
                              const stTotal = getStageTotal(st);
                              const stAvg = getStageAveragePerPerson(st);
                              const payer =
                                settlement.memberNames[st.paidByMemberIndex ?? 0] ||
                                "총무(나)";
                              return (
                                <div
                                  key={st.id}
                                  className="py-2 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <span className="font-mono-num text-[#D9467E] font-bold mr-1.5">
                                      STEP {String(idx + 1).padStart(2, "0")}
                                    </span>
                                    <span className="font-semibold text-[#1E1D1B]">
                                      {st.placeName.trim() || `장소 ${idx + 1}`}
                                    </span>
                                    <span className="text-[#6E685F] ml-1.5">
                                      ({st.participants}명 ·{" "}
                                      {st.splitMode === "custom" ? "각자 입력" : "1/N"} ·
                                      결제 {payer})
                                    </span>
                                  </div>
                                  <span className="font-mono-num font-bold text-[#1E1D1B] shrink-0">
                                    {formatKRW(
                                      record.paymentMode === "per_person"
                                        ? stAvg
                                        : stTotal
                                    )}
                                  </span>
                                </div>
                              );
                            })}
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                            {settlement.memberNames.map((name, mIdx) => (
                              <div
                                key={mIdx}
                                className="bg-[#F4EFE6] border border-[#DED6C6] rounded-xl px-2.5 py-2"
                              >
                                <div className="text-[11px] font-bold text-[#1E1D1B] truncate">
                                  {name}
                                </div>
                                <div className="flex flex-col text-[11px] font-mono-num text-[#5E584F] mt-0.5">
                                  <span>
                                    -{formatKRW(settlement.paidTotals[mIdx] || 0)}
                                  </span>
                                  <span>
                                    ${formatKRW(settlement.owedTotals[mIdx] || 0)}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>

                          {settlement.transfers.length > 0 && (
                            <div className="pt-2 space-y-1">
                              <div className="font-mono-num text-[11px] font-bold text-[#3D7051]">
                                송금 안내
                              </div>
                              {settlement.transfers.map((tr, tIdx) => (
                                <div
                                  key={tIdx}
                                  className="flex items-center justify-between text-xs bg-[#F4EFE6] border border-[#DED6C6] rounded-xl px-3 py-1.5"
                                >
                                  <span className="flex items-center gap-1.5 text-[#1E1D1B]">
                                    <span>{tr.fromName}</span>
                                    <ArrowRight className="w-3 h-3 text-[#D9467E]" />
                                    <span className="font-semibold text-[#3D7051]">
                                      {tr.toName}
                                    </span>
                                  </span>
                                  <span className="font-mono-num font-bold text-[#D9467E]">
                                    {formatKRW(tr.amount)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {authReady && (
        <div
          className={`paper-card p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            !user ? "max-w-xl mx-auto" : ""
          }`}
        >
          <div className="space-y-1 min-w-0">
            <span className="font-mono-num text-[11px] uppercase tracking-[0.14em] text-[#3D7051] font-semibold block">
              HOW TO USE
            </span>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#1E1D1B]">
              PlanLog 이용 방법
            </h2>
            <p className="text-xs sm:text-sm text-[#5E584F] leading-relaxed">
              모임 제목·인원 설정부터 장소 동선, 1/N·각자 입력 정산, 파일 저장까지
              사용 설명서를 언제든 다시 확인할 수 있어요.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenGuide}
            className="tactile-btn btn-paper px-4 h-11 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shrink-0 cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-[#D9467E]" />
            <span>이용 방법 다시 보기</span>
          </button>
        </div>
      )}

      <ReceiptPreviewModal
        imageUrl={previewReceiptUrl}
        onClose={() => setPreviewReceiptUrl(null)}
      />
    </section>
  );
};
