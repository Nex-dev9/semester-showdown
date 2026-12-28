import "server-only";
import { z } from "zod";
import { appUrl, env } from "../env";

const API = "https://api.hevyapp.com";
const num = z.number().nullish();
export const workoutSchema = z.object({
  id: z.string(), title: z.string().nullish(), start_time: z.string(), end_time: z.string().nullish(),
  exercises: z.array(z.object({
    title: z.string(), exercise_template_id: z.string().nullish(),
    sets: z.array(z.object({ type: z.string().nullish(), weight_kg: num, reps: num })).default([]),
  })).default([]),
});
export type HevyWorkout = z.infer<typeof workoutSchema>;
const page = { page: z.number(), page_count: z.number() };
const workoutsSchema = z.object({ ...page, workouts: z.array(workoutSchema).default([]) });
const eventsSchema = z.object({
  ...page,
  events: z.array(z.union([
    z.object({ type: z.literal("updated"), workout: workoutSchema }),
    z.object({ type: z.literal("deleted"), id: z.string() }),
  ])),
});
const measurementsSchema = z.object({ ...page, body_measurements: z.array(z.object({ date: z.string(), weight_kg: num })).default([]) });
const tokenSchema = z.object({ access_token: z.string(), refresh_token: z.string(), expires_in: z.number() });
const firstTokenSchema = tokenSchema.extend({ user_id: z.string(), username: z.string().nullish() });

export class HevyError extends Error {
  constructor(public status: number, what: string) { super(`Hevy ${what} failed (${status})`); }
}

export const redirectUri = () => `${appUrl()}/api/hevy/callback`;
export function authorizeUrl(state: string) {
  const u = new URL("https://hevy.com/oauth/authorize");
  u.search = new URLSearchParams({ client_id: env("HEVY_CLIENT_ID"), redirect_uri: redirectUri(), state }).toString();
  return u.toString();
}
async function token(body: Record<string, string>) {
  const res = await fetch("https://hevy.com/api/token", {
    method: "POST", signal: AbortSignal.timeout(15000), cache: "no-store",
    body: new URLSearchParams({ ...body, client_id: env("HEVY_CLIENT_ID"), client_secret: env("HEVY_CLIENT_SECRET") }),
  });
  if (!res.ok) throw new HevyError(res.status, "sign-in");
  return res.json();
}
export const exchangeCode = async (code: string) => firstTokenSchema.parse(await token({ grant_type: "authorization_code", code }));
export const refreshTokens = async (t: string) => tokenSchema.parse(await token({ grant_type: "refresh_token", refresh_token: t }));

async function get(path: string, accessToken: string) {
  const res = await fetch(API + path, {
    headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000), cache: "no-store",
  });
  if (!res.ok) throw new HevyError(res.status, path.split("?")[0]);
  return res.json();
}
export const getWorkouts = async (t: string, p: number) => workoutsSchema.parse(await get(`/v1/workouts?page=${p}&pageSize=10`, t));
export const getEvents = async (t: string, since: string, p: number) =>
  eventsSchema.parse(await get(`/v1/workouts/events?since=${encodeURIComponent(since)}&page=${p}&pageSize=10`, t));
export const getWorkout = async (t: string, id: string) => workoutSchema.parse(await get(`/v1/workouts/${encodeURIComponent(id)}`, t));
export const getMeasurements = async (t: string, p: number) =>
  measurementsSchema.parse(await get(`/v1/body_measurements?page=${p}&pageSize=10`, t));
