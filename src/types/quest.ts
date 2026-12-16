export type PaymentDisplayMode = "per_person" | "total";

export const PLACE_CATEGORIES = ["음식", "카페", "사진", "놀거리"] as const;
export type PlaceCategory = (typeof PLACE_CATEGORIES)[number];

export interface StageMediaItem {
  id: string;
  type: "image" | "video";
  url: string;
  fileName: string;
  caption?: string;
}

export type TravelMode = "walking" | "transit" | "driving";
export type SplitMode = "equal" | "custom";
export type MapProvider = "naver" | "kakao" | "google";

export interface QuestStage {
  id: string;
  placeName: string;
  activityType?: PlaceCategory;
  recommendedMenu: string;
  pricePerPerson: number;
  splitMode?: SplitMode;
  memberPrices?: number[];
  travelFromPrev: string;
  mapSearchQuery: string;
  customMapUrl?: string;
  mapProvider?: MapProvider;
  customRouteUrl?: string;
  travelMode?: TravelMode;
  participants: number;
  paidByMemberIndex?: number;
  mediaItems?: StageMediaItem[];
}

export interface QuestPlan {
  questTitle: string;
  partySize: number;
  stages: QuestStage[];
  budgetMinPerPerson?: number;
  budgetMaxPerPerson?: number;
  memberNames?: string[];
}

export interface SettlementTransfer {
  fromName: string;
  toName: string;
  amount: number;
}

export interface MeetingFolder {
  id: string;
  ownerId: string;
  name: string;
  sortOrder: number;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface SavedPlanRecord {
  id: string;
  ownerId: string;
  folderId: string;
  questTitle: string;
  partySize: number;
  budgetMinPerPerson?: number;
  budgetMaxPerPerson?: number;
  paymentMode: PaymentDisplayMode;
  memberNames: string[];
  stages: QuestStage[];
  grandTotal: number;
  perPersonTotal: number;
  createdAtMs?: number;
  updatedAtMs?: number;
}
