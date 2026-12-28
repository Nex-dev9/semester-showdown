// Every number the group might want to tune lives here.
export const RULES = {
  goalPointsTotal: 1000,
  goalPointsWeeklyMax: 100,
  workoutPoints: 25,
  stepPoints: 15,
  challengePoints: 10,
  boosterStep: 1.05,
  boosterMax: 1.5,
  boosterMissPenalty: 2,
  goodWeekStepShare: 0.8,
  maxWeeklyLossPct: 1,
  weight: { min: 1, suggested: 5, max: 10 },
  strength: { min: 2, max: 50, suggested: { beginner: 25, intermediate: 12, advanced: 6 } },
  lifts: { min: 3, max: 5 },
  passes: 2,
  minHealthyBmi: 18.5,
  strengthLookbackDays: 28,
} as const;
/** Good weeks needed to reach the booster cap (9). */
export const BOOSTER_TOP = Math.ceil(Math.log(RULES.boosterMax) / Math.log(RULES.boosterStep));
