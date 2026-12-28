import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "./env";
/** Full-access Supabase client for accounts and photo files. Server only. */
export const admin = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
