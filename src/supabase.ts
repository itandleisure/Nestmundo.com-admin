import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL ?? "https://pnudjevqmhnqdcarcuor.supabase.co";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_JqzgaMnUN54I7CwBku3Asw_skw3-a0H";

// Sessie alleen in dit tabblad bewaren: na sluiten opnieuw inloggen.
export const supabase = createClient(url, key, {
  auth: { persistSession: true, storage: window.sessionStorage, autoRefreshToken: true },
});

export const errText = (e: unknown) => (e as { message?: string })?.message ?? String(e);
