import { Sub } from "@/components/top";
import { WorkoutForm } from "@/components/workout-form";
import { addDays } from "@/lib/dates";
import { goalFormData } from "@/lib/goal-form-data";
import { requirePlayer } from "@/lib/session";
import { today } from "@/lib/today";
export default async function LogWorkout() {
  const me = await requirePlayer(), { known, lifts } = await goalFormData(me);
  return <main className="page plain"><Sub title="Log a workout" href="/" back="Today" /><section><WorkoutForm today={today()} min={addDays(today(), -7)} unit={me.unit} known={[...new Set([...lifts, ...known])]} /></section></main>;
}
