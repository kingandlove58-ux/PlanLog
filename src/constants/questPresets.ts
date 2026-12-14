import { QuestPlan } from "../types/quest";

export const INITIAL_SAMPLE_QUEST: QuestPlan = {
  questTitle: "",
  partySize: 2,
  memberNames: ["", ""],
  stages: [
    {
      id: "stage-init-1",
      placeName: "",
      activityType: "음식",
      recommendedMenu: "",
      pricePerPerson: 0,
      splitMode: "custom",
      memberPrices: [0, 0],
      travelFromPrev: "",
      mapSearchQuery: "",
      participants: 2,
      paidByMemberIndex: 0,
    },
  ],
};
