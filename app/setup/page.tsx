import { redirect } from "next/navigation";
import { GoalForm } from "@/components/goal-form";
import { prettyDate } from "@/lib/dates";
import { goalFormData } from "@/lib/goal-form-data";
import { requirePlayer } from "@/lib/session";
export default async function Setup() {
  const me = await requirePlayer({ goal: false });
  if (me.goalType) redirect("/");
  return <main className="page plain"><h1>Pick your goal, {me.name}</h1><p>You compete on your own target, so different goals still make a fair game. The semester runs {prettyDate(me.group.start)} to {prettyDate(me.group.end)}.</p><section className="card"><GoalForm {...(await goalFormData(me))} submit="Start" /></section></main>;
}
