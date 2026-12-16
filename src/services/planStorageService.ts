import { User } from "firebase/auth";
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../lib/firebase";
import {
  MeetingFolder,
  PaymentDisplayMode,
  QuestPlan,
  QuestStage,
  SavedPlanRecord,
} from "../types/quest";
import { getStageTotal, normalizeCategory } from "../utils/questUtils";

export const BLUEPRINT_LIMITS = {
  MAX_ID_LENGTH: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  MAX_DISPLAY_NAME_LENGTH: 80,
  MAX_EMAIL_LENGTH: 160,
  MAX_PHOTO_URL_LENGTH: 500,
  MIN_FOLDER_NAME_LENGTH: 1,
  MAX_FOLDER_NAME_LENGTH: 40,
  MIN_TITLE_LENGTH: 1,
  MAX_TITLE_LENGTH: 60,
  MIN_PARTY_SIZE: 1,
  MAX_PARTY_SIZE: 30,
  MAX_STAGES: 10,
  MAX_BUDGET: 10000000,
  MAX_TOTAL: 100000000,
} as const;

export function createValidDocId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, "") || "doc";
  const rand = Math.random().toString(36).slice(2, 9);
  return `${cleanPrefix}_${Date.now()}_${rand}`.slice(
    0,
    BLUEPRINT_LIMITS.MAX_ID_LENGTH
  );
}

function toMillis(val: unknown): number | undefined {
  if (val instanceof Timestamp) return val.toMillis();
  if (
    val &&
    typeof val === "object" &&
    "toMillis" in val &&
    typeof (val as { toMillis: () => number }).toMillis === "function"
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return undefined;
}

const ensuredProfileUids = new Set<string>();
const pendingProfilePromises = new Map<string, Promise<void>>();

export function resetProfileCache(uid?: string): void {
  if (uid) {
    ensuredProfileUids.delete(uid);
    pendingProfilePromises.delete(uid);
  } else {
    ensuredProfileUids.clear();
    pendingProfilePromises.clear();
  }
}

export async function ensureUserProfile(user: User): Promise<void> {
  const existingPromise = pendingProfilePromises.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const run = async (): Promise<void> => {
    const path = `users/${user.uid}`;
    const ref = doc(db, "users", user.uid);
    const displayName = (user.displayName ?? "").slice(
      0,
      BLUEPRINT_LIMITS.MAX_DISPLAY_NAME_LENGTH
    );
    const email = (user.email ?? "").slice(0, BLUEPRINT_LIMITS.MAX_EMAIL_LENGTH);
    const photoURL = (user.photoURL ?? "").slice(
      0,
      BLUEPRINT_LIMITS.MAX_PHOTO_URL_LENGTH
    );

    let snap;
    try {
      snap = await getDoc(ref);
    } catch (error) {
      ensuredProfileUids.delete(user.uid);
      handleFirestoreError(error, OperationType.GET, path);
    }

    if (!snap.exists()) {
      try {
        await setDoc(ref, {
          uid: user.uid,
          displayName,
          email,
          photoURL,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        ensuredProfileUids.delete(user.uid);
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    } else {
      const data = snap.data();
      if (
        data.displayName !== displayName ||
        data.email !== email ||
        data.photoURL !== photoURL
      ) {
        try {
          await updateDoc(ref, {
            displayName,
            email,
            photoURL,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          ensuredProfileUids.delete(user.uid);
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
    }

    ensuredProfileUids.add(user.uid);
  };

  const promise = run().finally(() => {
    pendingProfilePromises.delete(user.uid);
  });
  pendingProfilePromises.set(user.uid, promise);
  return promise;
}

export function subscribeUserFolders(
  uid: string,
  onData: (folders: MeetingFolder[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${uid}/folders`;
  const q = query(
    collection(db, "users", uid, "folders"),
    where("ownerId", "==", uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: MeetingFolder[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          name: String(data.name ?? "모임 파일"),
          sortOrder: Number(data.sortOrder ?? 0),
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      items.sort((a, b) => {
        if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
        return (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0);
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export function subscribeUserPlans(
  uid: string,
  onData: (plans: SavedPlanRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${uid}/plans`;
  const q = query(
    collection(db, "users", uid, "plans"),
    where("ownerId", "==", uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavedPlanRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        const bMin = Number(data.budgetMinPerPerson ?? 0);
        const bMax = Number(data.budgetMaxPerPerson ?? 0);
        const rawStages = Array.isArray(data.stages) ? data.stages : [];
        const stages: QuestStage[] = rawStages.map((st, idx) => ({
          id: typeof st?.id === "string" && st.id ? st.id : `stage-${idx}-${Date.now()}`,
          placeName: typeof st?.placeName === "string" ? st.placeName : "",
          activityType: normalizeCategory(st?.activityType),
          recommendedMenu: "",
          pricePerPerson: Math.max(0, Number(st?.pricePerPerson ?? 0)),
          splitMode: st?.splitMode === "equal" ? "equal" : "custom",
          memberPrices: Array.isArray(st?.memberPrices)
            ? st.memberPrices.map((v: unknown) => Math.max(0, Number(v) || 0))
            : undefined,
          travelFromPrev: typeof st?.travelFromPrev === "string" ? st.travelFromPrev : "",
          mapSearchQuery: typeof st?.mapSearchQuery === "string" ? st.mapSearchQuery : "",
          customMapUrl:
            typeof st?.customMapUrl === "string" && st.customMapUrl
              ? st.customMapUrl
              : undefined,
          mapProvider:
            st?.mapProvider === "kakao" || st?.mapProvider === "google"
              ? st.mapProvider
              : "naver",
          customRouteUrl:
            typeof st?.customRouteUrl === "string" && st.customRouteUrl
              ? st.customRouteUrl
              : undefined,
          travelMode:
            st?.travelMode === "transit" || st?.travelMode === "driving"
              ? st.travelMode
              : "walking",
          participants: Math.min(30, Math.max(1, Number(st?.participants ?? 1))),
          paidByMemberIndex: Math.max(0, Number(st?.paidByMemberIndex ?? 0)),
          mediaItems: [],
        }));

        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          folderId: String(data.folderId ?? ""),
          questTitle: String(data.questTitle ?? "제목 없는 모임"),
          partySize: Math.min(30, Math.max(1, Number(data.partySize ?? 2))),
          budgetMinPerPerson: bMax > 0 ? bMin : undefined,
          budgetMaxPerPerson: bMax > 0 ? bMax : undefined,
          paymentMode: data.paymentMode === "total" ? "total" : "per_person",
          memberNames: Array.isArray(data.memberNames)
            ? data.memberNames.map((n: unknown) => String(n ?? ""))
            : [],
          stages,
          grandTotal: Math.max(0, Number(data.grandTotal ?? 0)),
          perPersonTotal: Math.max(0, Number(data.perPersonTotal ?? 0)),
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      items.sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function createMeetingFolder(
  uid: string,
  rawName: string,
  sortOrder: number
): Promise<string> {
  const name = rawName.trim().slice(0, BLUEPRINT_LIMITS.MAX_FOLDER_NAME_LENGTH);
  if (!name) {
    throw new Error("모임 파일 이름을 입력해 주세요.");
  }
  const folderId = createValidDocId("folder");
  const path = `users/${uid}/folders/${folderId}`;
  const clampedSort = Math.max(0, Math.min(10000, Math.round(sortOrder)));

  if (!ensuredProfileUids.has(uid) && auth.currentUser?.uid === uid) {
    await ensureUserProfile(auth.currentUser);
  }

  try {
    await setDoc(doc(db, "users", uid, "folders", folderId), {
      ownerId: uid,
      name,
      sortOrder: clampedSort,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return folderId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function renameMeetingFolder(
  uid: string,
  folderId: string,
  rawName: string,
  sortOrder: number
): Promise<void> {
  const name = rawName.trim().slice(0, BLUEPRINT_LIMITS.MAX_FOLDER_NAME_LENGTH);
  if (!name) {
    throw new Error("모임 파일 이름을 입력해 주세요.");
  }
  const path = `users/${uid}/folders/${folderId}`;
  const clampedSort = Math.max(0, Math.min(10000, Math.round(sortOrder)));

  try {
    await updateDoc(doc(db, "users", uid, "folders", folderId), {
      name,
      sortOrder: clampedSort,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMeetingFolderWithPlans(
  uid: string,
  folderId: string,
  planIdsInFolder: string[]
): Promise<void> {
  const path = `users/${uid}/folders/${folderId}`;
  try {
    const batch = writeBatch(db);
    planIdsInFolder.forEach((planId) => {
      batch.delete(doc(db, "users", uid, "plans", planId));
    });
    batch.delete(doc(db, "users", uid, "folders", folderId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function buildSanitizedPlanPayload(
  uid: string,
  folderId: string,
  plan: QuestPlan,
  paymentMode: PaymentDisplayMode
) {
  const partySize = Math.min(
    BLUEPRINT_LIMITS.MAX_PARTY_SIZE,
    Math.max(BLUEPRINT_LIMITS.MIN_PARTY_SIZE, Math.round(plan.partySize || 1))
  );
  const questTitle =
    (plan.questTitle ?? "").trim().slice(0, BLUEPRINT_LIMITS.MAX_TITLE_LENGTH) ||
    "제목 없는 모임";

  const memberNames = Array.isArray(plan.memberNames)
    ? plan.memberNames
        .slice(0, BLUEPRINT_LIMITS.MAX_PARTY_SIZE)
        .map((m) => String(m ?? "").slice(0, 20))
    : [];

  const sourceStages: QuestStage[] =
    Array.isArray(plan.stages) && plan.stages.length > 0
      ? plan.stages.slice(0, BLUEPRINT_LIMITS.MAX_STAGES)
      : [
          {
            id: `stage-${Date.now()}`,
            placeName: "",
            activityType: "음식",
            recommendedMenu: "",
            pricePerPerson: 0,
            splitMode: "custom",
            memberPrices: new Array<number>(partySize).fill(0),
            travelFromPrev: "",
            mapSearchQuery: "",
            participants: partySize,
            paidByMemberIndex: 0,
          },
        ];

  const stages = sourceStages.map((st, idx) => {
    const participants = Math.min(
      BLUEPRINT_LIMITS.MAX_PARTY_SIZE,
      Math.max(BLUEPRINT_LIMITS.MIN_PARTY_SIZE, Math.round(st.participants || partySize))
    );
    const splitMode = st.splitMode === "equal" ? "equal" : "custom";
    const memberPrices = Array.from({ length: participants }, (_, i) =>
      Math.max(0, Math.min(10000000, Math.round(Number(st.memberPrices?.[i]) || 0)))
    );
    return {
      id: (st.id || `stage-${idx}-${Date.now()}`).slice(0, 80),
      placeName: (st.placeName || "").slice(0, 60),
      activityType: normalizeCategory(st.activityType),
      recommendedMenu: "",
      pricePerPerson: Math.max(
        0,
        Math.min(10000000, Math.round(Number(st.pricePerPerson) || 0))
      ),
      splitMode,
      memberPrices,
      travelFromPrev: (st.travelFromPrev || "").slice(0, 120),
      mapSearchQuery: (st.mapSearchQuery || "").slice(0, 120),
      customMapUrl: (st.customMapUrl || "").slice(0, 500),
      mapProvider:
        st.mapProvider === "kakao" || st.mapProvider === "google"
          ? st.mapProvider
          : "naver",
      customRouteUrl: (st.customRouteUrl || "").slice(0, 500),
      travelMode:
        st.travelMode === "transit" || st.travelMode === "driving"
          ? st.travelMode
          : "walking",
      participants,
      paidByMemberIndex: Math.max(
        0,
        Math.min(29, Math.round(Number(st.paidByMemberIndex) || 0))
      ),
    };
  });

  const grandTotal = Math.min(
    BLUEPRINT_LIMITS.MAX_TOTAL,
    Math.max(
      0,
      Math.round(sourceStages.reduce((sum, s) => sum + getStageTotal(s), 0))
    )
  );
  const perPersonTotal = Math.min(
    BLUEPRINT_LIMITS.MAX_TOTAL,
    Math.max(0, Math.round(grandTotal / Math.max(1, partySize)))
  );

  const hasBudget =
    typeof plan.budgetMaxPerPerson === "number" && plan.budgetMaxPerPerson > 0;
  const budgetMinPerPerson = hasBudget
    ? Math.max(
        0,
        Math.min(BLUEPRINT_LIMITS.MAX_BUDGET, Math.round(plan.budgetMinPerPerson ?? 0))
      )
    : 0;
  const budgetMaxPerPerson = hasBudget
    ? Math.max(
        0,
        Math.min(BLUEPRINT_LIMITS.MAX_BUDGET, Math.round(plan.budgetMaxPerPerson ?? 0))
      )
    : 0;

  return {
    ownerId: uid,
    folderId,
    questTitle,
    partySize,
    budgetMinPerPerson,
    budgetMaxPerPerson,
    paymentMode: (paymentMode === "total" ? "total" : "per_person") as PaymentDisplayMode,
    memberNames,
    stages,
    grandTotal,
    perPersonTotal,
  };
}

export async function saveNewPlanToFolder(
  uid: string,
  folderId: string,
  plan: QuestPlan,
  paymentMode: PaymentDisplayMode
): Promise<string> {
  const planId = createValidDocId("plan");
  const path = `users/${uid}/plans/${planId}`;
  const payload = buildSanitizedPlanPayload(uid, folderId, plan, paymentMode);

  try {
    await setDoc(doc(db, "users", uid, "plans", planId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return planId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function overwriteSavedPlan(
  uid: string,
  planId: string,
  folderId: string,
  plan: QuestPlan,
  paymentMode: PaymentDisplayMode
): Promise<void> {
  const path = `users/${uid}/plans/${planId}`;
  const payload = buildSanitizedPlanPayload(uid, folderId, plan, paymentMode);

  try {
    await updateDoc(doc(db, "users", uid, "plans", planId), {
      questTitle: payload.questTitle,
      partySize: payload.partySize,
      budgetMinPerPerson: payload.budgetMinPerPerson,
      budgetMaxPerPerson: payload.budgetMaxPerPerson,
      paymentMode: payload.paymentMode,
      memberNames: payload.memberNames,
      stages: payload.stages,
      grandTotal: payload.grandTotal,
      perPersonTotal: payload.perPersonTotal,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function moveSavedPlanToFolder(
  uid: string,
  planId: string,
  nextFolderId: string
): Promise<void> {
  const path = `users/${uid}/plans/${planId}`;
  try {
    await updateDoc(doc(db, "users", uid, "plans", planId), {
      folderId: nextFolderId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSavedPlan(uid: string, planId: string): Promise<void> {
  const path = `users/${uid}/plans/${planId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "plans", planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
