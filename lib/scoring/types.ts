export type GoalType = "weight" | "strength";
export type WorkoutSet = { kg: number | null; reps: number | null; type?: string };
export type Exercise = { name: string; templateId?: string | null; sets: WorkoutSet[] };
export type Workout = { date: string; exercises: Exercise[] };
export type Lift = { name: string; templateId?: string | null };
export type Season = { start: string; end: string; dailySteps: number };
export type PlayerData = {
  goalType: GoalType | null;
  targetPct: number | null;
  weeklyWorkouts: number;
  weighIns: { date: string; kg: number }[];
  lifts: Lift[];
  workouts: Workout[];
  steps: Record<string, number>;
  passes: number[];
};
export type Week = { index: number; start: string; end: string; days: number };
