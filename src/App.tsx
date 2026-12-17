import { useCallback, useEffect, useMemo, useState } from "react";
import {
  User,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from "firebase/auth";
import { TopHeader } from "./components/TopHeader";
import { QuestStatusHud } from "./components/QuestStatusHud";
import { QuestTimeline } from "./components/QuestTimeline";
import { GuildReceipt } from "./components/GuildReceipt";
import { MyPageView } from "./components/MyPageView";
import {
  OnboardingGuideModal,
  shouldShowOnboardingGuide,
} from "./components/OnboardingGuideModal";
import { INITIAL_SAMPLE_QUEST } from "./constants/questPresets";
import { FIREBASE_PROJECT_ID, auth, googleProvider } from "./lib/firebase";
import {
  ensureUserProfile,
  resetProfileCache,
  subscribeUserFolders,
  subscribeUserPlans,
} from "./services/planStorageService";
import {
  MeetingFolder,
  PaymentDisplayMode,
  QuestPlan,
  QuestStage,
  SavedPlanRecord,
  StageMediaItem,
} from "./types/quest";
import {
  decodeQuestFromHash,
  encodeQuestToHash,
  formatKakaoNotice,
  getStageTotal,
  normalizeCategory,
  normalizeMemberNames,
} from "./utils/questUtils";

const STORAGE_KEY = "quest_planner_saved_plan_v2";

function loadInitialPlan(): QuestPlan {
  if (typeof window !== "undefined") {
    const fromHash = decodeQuestFromHash(window.location.hash);
    if (fromHash) return fromHash;

    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as QuestPlan;
        if (parsed && Array.isArray(parsed.stages) && parsed.stages.length > 0) {
          return {
            ...parsed,
            stages: parsed.stages.map((st) => ({
              ...st,
              activityType: normalizeCategory(st.activityType),
            })),
          };
        }
      }
    } catch {
      // Fallback to initial sample
    }
  }
  return INITIAL_SAMPLE_QUEST;
}

function formatGoogleAuthError(err: unknown): string | null {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code ?? "")
      : "";
  const msg = err instanceof Error ? err.message : String(err);

  if (
    code === "auth/popup-closed-by-user" ||
    code === "auth/cancelled-popup-request" ||
    msg.includes("popup-closed-by-user") ||
    msg.includes("cancelled-popup-request")
  ) {
    return null;
  }

  if (
    code === "auth/unauthorized-domain" ||
    msg.includes("unauthorized-domain")
  ) {
    const host =
      typeof window !== "undefined" && window.location.hostname
        ? window.location.hostname
        : "배포 도메인";
    return `현재 도메인(${host})이 Firebase 승인된 도메인에 등록되지 않았습니다. Firebase 콘솔(${FIREBASE_PROJECT_ID})의 Authentication → 설정 → 승인된 도메인에 "${host}"을 추가해 주세요.`;
  }

  if (code === "auth/popup-blocked" || msg.includes("popup-blocked")) {
    return "브라우저에서 로그인 팝업이 차단되었습니다. 팝업을 허용한 뒤 다시 시도해 주세요.";
  }

  if (
    code === "auth/operation-not-supported-in-this-environment" ||
    msg.includes("operation-not-supported-in-this-environment")
  ) {
    return "현재 브라우저 환경(인앱 브라우저 등)에서는 구글 로그인이 제한됩니다. Chrome 또는 Safari에서 열어주세요.";
  }

  if (
    code === "auth/network-request-failed" ||
    msg.includes("network-request-failed")
  ) {
    return "네트워크 오류로 로그인하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.";
  }

  const label = code || "unknown";
  return `구글 로그인 중 문제가 발생했습니다 (${label}). 잠시 후 다시 시도해 주세요.`;
}

export default function App() {
  const [plan, setPlan] = useState<QuestPlan>(loadInitialPlan);
  const [paymentMode, setPaymentMode] = useState<PaymentDisplayMode>("per_person");
  const [focusedStageId, setFocusedStageId] = useState<string>(
    () => loadInitialPlan().stages[0]?.id || ""
  );
  const [isMyPageOpen, setIsMyPageOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(() =>
    shouldShowOnboardingGuide()
  );
  const handleOpenGuide = useCallback(() => setIsGuideOpen(true), []);
  const handleCloseGuide = useCallback(() => setIsGuideOpen(false), []);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [folders, setFolders] = useState<MeetingFolder[]>([]);
  const [savedPlans, setSavedPlans] = useState<SavedPlanRecord[]>([]);
  const [activeSavedPlanId, setActiveSavedPlanId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);
      setAuthError(null);
      setProfileReady(false);
      if (!nextUser) {
        resetProfileCache();
        setFolders([]);
        setSavedPlans([]);
        setActiveSavedPlanId(null);
      }
    });

    void getRedirectResult(auth).catch((err) => {
      if (!active) return;
      const formatted = formatGoogleAuthError(err);
      if (formatted) {
        setIsMyPageOpen(true);
        setAuthError(formatted);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;
    let unsubFolders: (() => void) | undefined;
    let unsubPlans: (() => void) | undefined;

    setProfileReady(false);
    setAuthError(null);

    void ensureUserProfile(user)
      .then(() => {
        if (!active) return;
        setProfileReady(true);
        setAuthError(null);
        unsubFolders = subscribeUserFolders(user.uid, setFolders, (err) => {
          if (active) setAuthError(err.message);
        });
        unsubPlans = subscribeUserPlans(user.uid, setSavedPlans, (err) => {
          if (active) setAuthError(err.message);
        });
      })
      .catch((err) => {
        if (active) {
          setProfileReady(false);
          setAuthError(
            err instanceof Error ? err.message : "프로필 동기화에 실패했습니다."
          );
        }
      });

    return () => {
      active = false;
      unsubFolders?.();
      unsubPlans?.();
    };
  }, [authReady, user]);

  useEffect(() => {
    if (!plan.stages.some((st) => st.id === focusedStageId)) {
      setFocusedStageId(plan.stages[0]?.id || "");
    }
  }, [plan.stages, focusedStageId]);

  useEffect(() => {
    try {
      const serializable: QuestPlan = {
        ...plan,
        stages: plan.stages.map((st) => ({
          ...st,
          mediaItems: (st.mediaItems ?? []).filter((m) => m.url.startsWith("data:")),
        })),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // Ignore storage quota errors
    }
  }, [plan]);

  useEffect(() => {
    const handleHashChange = () => {
      const decoded = decodeQuestFromHash(window.location.hash);
      if (decoded) {
        setPlan(decoded);
        setFocusedStageId(decoded.stages[0]?.id || "");
      }
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  const hasMixedHeadcount = useMemo(
    () => plan.stages.some((s) => s.participants !== plan.partySize),
    [plan.stages, plan.partySize]
  );

  const currentGrandTotal = useMemo(
    () => plan.stages.reduce((sum, s) => sum + getStageTotal(s), 0),
    [plan.stages]
  );

  const currentPerPersonTotal = useMemo(
    () => Math.round(currentGrandTotal / Math.max(1, plan.partySize)),
    [currentGrandTotal, plan.partySize]
  );

  const requiredMemberSlots = useMemo(
    () =>
      Math.max(
        plan.partySize,
        ...plan.stages.map((s) =>
          Math.max(s.participants, (s.paidByMemberIndex ?? 0) + 1)
        )
      ),
    [plan.partySize, plan.stages]
  );

  const maxMemberSlots = useMemo(
    () =>
      Math.min(
        30,
        Math.max(
          requiredMemberSlots,
          Array.isArray(plan.memberNames) ? plan.memberNames.length : 0
        )
      ),
    [requiredMemberSlots, plan.memberNames]
  );

  const rawMemberNames = useMemo(() => {
    const base = Array.isArray(plan.memberNames) ? plan.memberNames : [];
    return Array.from({ length: maxMemberSlots }, (_, idx) =>
      typeof base[idx] === "string" ? base[idx] : ""
    );
  }, [plan.memberNames, maxMemberSlots]);

  const memberNames = useMemo(
    () => normalizeMemberNames(plan.memberNames, maxMemberSlots),
    [plan.memberNames, maxMemberSlots]
  );

  const handleChangePartySize = (nextSize: number) => {
    setPlan((prev) => {
      const prevNames = Array.isArray(prev.memberNames) ? prev.memberNames : [];
      const stageRequiredSlots = Math.max(
        nextSize,
        ...prev.stages.map((s) => {
          const effectiveParticipants =
            s.participants === prev.partySize ? nextSize : s.participants;
          return Math.max(effectiveParticipants, (s.paidByMemberIndex ?? 0) + 1);
        })
      );
      let targetLen = Math.max(stageRequiredSlots, prevNames.length);
      while (
        targetLen > stageRequiredSlots &&
        !(prevNames[targetLen - 1] ?? "").trim()
      ) {
        targetLen--;
      }
      const resizedNames = Array.from({ length: targetLen }, (_, idx) =>
        typeof prevNames[idx] === "string" ? prevNames[idx] : ""
      );
      return {
        ...prev,
        partySize: nextSize,
        memberNames: resizedNames,
        stages: prev.stages.map((stage) => {
          if (stage.participants !== prev.partySize) return stage;
          const nextPrices =
            stage.splitMode === "custom"
              ? Array.from({ length: nextSize }, (_, idx) => stage.memberPrices?.[idx] ?? 0)
              : stage.memberPrices;
          return {
            ...stage,
            participants: nextSize,
            ...(nextPrices ? { memberPrices: nextPrices } : {}),
          };
        }),
      };
    });
  };

  const handleSyncAllParticipants = () => {
    setPlan((prev) => ({
      ...prev,
      stages: prev.stages.map((stage) => ({
        ...stage,
        participants: prev.partySize,
        ...(stage.splitMode === "custom"
          ? {
              memberPrices: Array.from(
                { length: prev.partySize },
                (_, idx) => stage.memberPrices?.[idx] ?? 0
              ),
            }
          : {}),
      })),
    }));
  };

  const handleUpdateStage = (id: string, patch: Partial<QuestStage>) => {
    setPlan((prev) => ({
      ...prev,
      stages: prev.stages.map((stage) =>
        stage.id === id ? { ...stage, ...patch } : stage
      ),
    }));
  };

  const handleUpdateMemberName = (index: number, name: string) => {
    setPlan((prev) => {
      const maxSlot = Math.min(
        30,
        Math.max(
          prev.partySize,
          ...prev.stages.map((s) => Math.max(s.participants, (s.paidByMemberIndex ?? 0) + 1)),
          Array.isArray(prev.memberNames) ? prev.memberNames.length : 0,
          index + 1
        )
      );
      const prevNames = Array.isArray(prev.memberNames) ? prev.memberNames : [];
      const next = Array.from({ length: maxSlot }, (_, idx) =>
        typeof prevNames[idx] === "string" ? prevNames[idx] : ""
      );
      next[index] = name;
      return { ...prev, memberNames: next };
    });
  };

  const handleMoveStage = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= plan.stages.length) return;
    setPlan((prev) => {
      const next = [...prev.stages];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return { ...prev, stages: next };
    });
  };

  const handleRemoveStage = (id: string) => {
    if (plan.stages.length <= 1) return;
    setPlan((prev) => ({
      ...prev,
      stages: prev.stages.filter((stage) => stage.id !== id),
    }));
  };

  const handleAddStage = () => {
    if (plan.stages.length >= 10) return;
    const id = `stage-${Date.now()}`;
    setPlan((prev) => ({
      ...prev,
      stages: [
        ...prev.stages,
        {
          id,
          placeName: "",
          activityType: "음식",
          recommendedMenu: "",
          pricePerPerson: 0,
          splitMode: "custom",
          memberPrices: new Array(prev.partySize).fill(0),
          travelFromPrev: "",
          mapSearchQuery: "",
          participants: prev.partySize,
          paidByMemberIndex: 0,
          mediaItems: [],
        },
      ],
    }));
    setFocusedStageId(id);
  };

  const handleAddMediaToStage = (stageId: string, items: StageMediaItem[]) => {
    setPlan((prev) => ({
      ...prev,
      stages: prev.stages.map((st) =>
        st.id === stageId
          ? { ...st, mediaItems: [...(st.mediaItems ?? []), ...items] }
          : st
      ),
    }));
  };

  const handleRemoveMediaFromStage = (stageId: string, mediaId: string) => {
    setPlan((prev) => ({
      ...prev,
      stages: prev.stages.map((st) =>
        st.id === stageId
          ? {
              ...st,
              mediaItems: (st.mediaItems ?? []).filter((m) => m.id !== mediaId),
            }
          : st
      ),
    }));
  };

  const buildNoticeShareUrl = () => {
    const hash = encodeQuestToHash(plan);
    const fullUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, "", `${window.location.pathname}${hash}`);
    return fullUrl;
  };

  const handleCopyNotice = async () => {
    const shareUrl = buildNoticeShareUrl();
    const noticeText = formatKakaoNotice(plan, shareUrl);
    try {
      await navigator.clipboard.writeText(noticeText);
    } catch {
      // Clipboard blocked
    }
  };

  const handleGoogleLogin = async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code ?? "")
          : "";
      const msg = err instanceof Error ? err.message : String(err);
      const isTopWindow =
        typeof window !== "undefined" && window.self === window.top;

      if (
        isTopWindow &&
        (code === "auth/popup-blocked" ||
          msg.includes("popup-blocked") ||
          code === "auth/operation-not-supported-in-this-environment" ||
          msg.includes("operation-not-supported-in-this-environment"))
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          const formattedRedirect = formatGoogleAuthError(redirectErr);
          if (formattedRedirect) setAuthError(formattedRedirect);
          return;
        }
      }

      const formatted = formatGoogleAuthError(err);
      if (formatted) {
        setAuthError(formatted);
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      setAuthError(null);
      resetProfileCache();
      await signOut(auth);
    } catch {
      setAuthError("로그아웃 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    }
  };

  const handleNavigateSection = (sectionId: string) => {
    setIsMyPageOpen(false);
    window.requestAnimationFrame(() => {
      const target = document.getElementById(sectionId);
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const handleLoadSavedPlan = (record: SavedPlanRecord) => {
    setPlan({
      questTitle: record.questTitle,
      partySize: record.partySize,
      budgetMinPerPerson: record.budgetMinPerPerson,
      budgetMaxPerPerson: record.budgetMaxPerPerson,
      memberNames: record.memberNames,
      stages: record.stages,
    });
    setPaymentMode(record.paymentMode);
    setFocusedStageId(record.stages[0]?.id || "");
    setActiveSavedPlanId(record.id);
    setIsMyPageOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div id="top" className="min-h-screen flex flex-col pb-12">
      <TopHeader
        user={user}
        isMyPageOpen={isMyPageOpen}
        onToggleMyPage={() => {
          setIsMyPageOpen((prev) => !prev);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onNavigateSection={handleNavigateSection}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 sm:pt-7 space-y-6">
        {isMyPageOpen ? (
          <MyPageView
            user={user}
            authReady={authReady}
            profileReady={profileReady}
            isSigningIn={isSigningIn}
            authError={authError}
            onGoogleLogin={handleGoogleLogin}
            onLogout={handleLogout}
            onBackToPlanner={() => setIsMyPageOpen(false)}
            currentPlan={plan}
            currentPaymentMode={paymentMode}
            activeSavedPlanId={activeSavedPlanId}
            onSetActiveSavedPlanId={setActiveSavedPlanId}
            folders={folders}
            plans={savedPlans}
            onLoadSavedPlan={handleLoadSavedPlan}
            onOpenGuide={handleOpenGuide}
          />
        ) : (
          <>
            <QuestStatusHud
              questTitle={plan.questTitle}
              onChangeTitle={(questTitle) =>
                setPlan((prev) => ({ ...prev, questTitle }))
              }
              partySize={plan.partySize}
              memberNames={rawMemberNames}
              onChangePartySize={handleChangePartySize}
              onUpdateMemberName={handleUpdateMemberName}
              hasMixedHeadcount={hasMixedHeadcount}
              onSyncAllParticipants={handleSyncAllParticipants}
              paymentMode={paymentMode}
              onChangePaymentMode={setPaymentMode}
              currentPerPersonTotal={currentPerPersonTotal}
              currentGrandTotal={currentGrandTotal}
              budgetMinPerPerson={plan.budgetMinPerPerson}
              budgetMaxPerPerson={plan.budgetMaxPerPerson}
              onChangeBudgetRange={(budgetMinPerPerson, budgetMaxPerPerson) =>
                setPlan((prev) => ({
                  ...prev,
                  budgetMinPerPerson,
                  budgetMaxPerPerson,
                }))
              }
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7">
                <QuestTimeline
                  stages={plan.stages}
                  focusedStageId={focusedStageId}
                  onFocusStage={setFocusedStageId}
                  paymentMode={paymentMode}
                  basePartySize={plan.partySize}
                  memberNames={memberNames}
                  rawMemberNames={rawMemberNames}
                  onUpdateMemberName={handleUpdateMemberName}
                  onUpdateStage={handleUpdateStage}
                  onMoveStage={handleMoveStage}
                  onRemoveStage={handleRemoveStage}
                  onAddMediaToStage={handleAddMediaToStage}
                  onRemoveMediaFromStage={handleRemoveMediaFromStage}
                  onAddStage={handleAddStage}
                  onCopyNotice={handleCopyNotice}
                />
              </div>

              <div className="lg:col-span-5 lg:sticky lg:top-20">
                <GuildReceipt
                  plan={plan}
                  paymentMode={paymentMode}
                  canSaveToFolder={Boolean(user)}
                  onOpenSaveToMyPage={() => {
                    setIsMyPageOpen(true);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                />
              </div>
            </div>
          </>
        )}
      </main>

      <OnboardingGuideModal
        isOpen={isGuideOpen}
        onClose={handleCloseGuide}
      />
    </div>
  );
}
