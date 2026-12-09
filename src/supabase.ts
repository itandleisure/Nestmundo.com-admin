import { createClient, type SupportedStorage } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL ?? "https://pnudjevqmhnqdcarcuor.supabase.co";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_JqzgaMnUN54I7CwBku3Asw_skw3-a0H";

// "Onthoud deze computer": standaard staat de inlog alleen in dit tabblad (na sluiten opnieuw inloggen,
// met code). Met het vinkje bewaren we de inlog 30 dagen op deze computer, zodat de tweestapscode
// hier maar één keer per 30 dagen nodig is. Uitloggen wist het. Op een andere computer blijft de code nodig.
const ONTHOUD = "nm-beheer-onthoud-tot";
export const ONTHOUD_DAGEN = 30;

function onthouden(): boolean {
  const tot = Number(localStorage.getItem(ONTHOUD) ?? 0);
  if (tot > Date.now()) return true;
  if (tot) vergeet();
  return false;
}

function vergeet() {
  localStorage.removeItem(ONTHOUD);
  for (const k of Object.keys(localStorage)) if (k.startsWith("sb-")) localStorage.removeItem(k);
}

export function zetOnthouden(aan: boolean) {
  if (aan) localStorage.setItem(ONTHOUD, String(Date.now() + ONTHOUD_DAGEN * 24 * 60 * 60 * 1000));
  else vergeet();
}

const opslag: SupportedStorage = {
  getItem: (k) => (onthouden() ? localStorage : sessionStorage).getItem(k),
  setItem: (k, v) => (onthouden() ? localStorage : sessionStorage).setItem(k, v),
  removeItem: (k) => { localStorage.removeItem(k); sessionStorage.removeItem(k); },
};

export const supabase = createClient(url, key, {
  auth: { persistSession: true, storage: opslag, autoRefreshToken: true },
});

export async function uitloggen() {
  await supabase.auth.signOut();
  vergeet();
}

export const errText = (e: unknown) => (e as { message?: string })?.message ?? String(e);
