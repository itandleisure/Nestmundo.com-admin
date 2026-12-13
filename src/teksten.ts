import { useEffect, useState } from "react";
import { supabase } from "./supabase";

// Teksten voor schermen die niet alleen het Nederlandse team ziet (zoals de taalcontrole) komen uit de taalpakketten
// (tabel public.taalpakketten), net als in de app. Zo staat er geen tekst vast in de code en kan elke taal erbij.
const geladen: Record<string, Record<string, string>> = {};

export function useTeksten(taal: string) {
  const [teksten, setTeksten] = useState<Record<string, string>>(geladen[taal] ?? {});
  useEffect(() => {
    if (geladen[taal]) { setTeksten(geladen[taal]); return; }
    let weg = false;
    supabase.from("taalpakketten").select("teksten").eq("taal", taal).maybeSingle().then(({ data }) => {
      const t = (data?.teksten as Record<string, string>) ?? {};
      geladen[taal] = t;
      if (!weg) setTeksten(t);
    });
    return () => { weg = true; };
  }, [taal]);
  // t("ui.taalcontrole.versie", { n: 2 }) -> "Versie 2". Ontbreekt een tekst, dan de sleutel zelf.
  return (sleutel: string, vars: Record<string, string | number> = {}) =>
    (teksten[sleutel] ?? sleutel).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

// Welke schermtaal past bij deze browser (alleen talen met een taalpakket).
export function browserTaal(beschikbaar: string[], anders = "nl") {
  const b = (navigator.language || "").slice(0, 2).toLowerCase();
  return beschikbaar.includes(b) ? b : anders;
}
