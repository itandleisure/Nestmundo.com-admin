import { useEffect, useRef, useState } from "react";
import { errText, supabase } from "./supabase";

// Hulpgesprek met een ouder van een testgezin: bellen vanuit het beheer (video via Whereby, Europees, geen opnames).
// De ouder krijgt in de app een oproep (met Nesto) en een pushbericht, en kiest zelf of die opneemt.
// Tijdens het gesprek zie je hier op welke pagina van de app de ouder is (alleen het adres, geen inhoud).
// Wil de ouder iets laten zien: het gesprek klein zetten in de app en erheen gaan, of op een computer het scherm delen.

interface Status {
  id: string; status: "belt" | "bezig" | "klaar" | "gemist" | "geweigerd"; host_url: string | null;
  waar_pad: string | null; waar_at: string | null; opgenomen_at: string | null; created_at: string;
  waar_info: { breedte?: number; hoogte?: number; app?: string; versie?: number; taal?: string } | null;
  paden: { pad: string; at: string }[];
}

// Leesbare namen voor de pagina's van de app (de langste passende begint wint).
const PAGINAS: [string, string][] = [
  ["/kind/leren/kassa", "Kind: kassaspel"], ["/kind/leren/klok", "Kind: klokkijken"], ["/kind/leren/tekenen", "Kind: tekenen"],
  ["/kind/leren/voorlezen", "Kind: voorlezen"], ["/kind/leren/vak", "Kind: leren (vak)"], ["/kind/leren", "Kind: leren"],
  ["/kind/spelletjes", "Kind: spelletjes"], ["/kind/filmpjes", "Kind: filmpjes"], ["/kind/klusjes", "Kind: klusjes"],
  ["/kind/stickers", "Kind: stickerboek"], ["/kind/spaarpot", "Kind: spaarpot"], ["/kind/bellen", "Kind: bellen"],
  ["/kind/verhaal", "Kind: verhaal van vandaag"], ["/kind/verhuizen", "Kind: verhuisverhaal"], ["/kind/tekenboek", "Kind: tekenboek"],
  ["/kind", "Kind: beginscherm (ouder kijkt mee als kind)"], ["/kinderen/", "Instellingen van een kind"], ["/kinderen", "Kind kiezen"],
  ["/kind-toevoegen", "Kind toevoegen"], ["/welkom", "Keuzehulp (eerste keer)"], ["/beheer", "Beheer van het gezin"],
  ["/kanalen", "Filmpjes: kanalen"], ["/uitnodigen", "Gezinslid uitnodigen"], ["/tablet", "Tablet klaarzetten"],
  ["/verhuisgids", "Verhuisgids"], ["/zinnen", "Zinnen"], ["/community", "Community"], ["/bedrijven", "Bedrijvengids"],
  ["/prikbord", "Prikbord"], ["/samenspelen", "Samen spelen"], ["/samen-op-tv", "Samen op tv"], ["/taalcoaches", "Taalcoaches"],
  ["/abonnement", "Abonnement"], ["/hulp", "Hulp en vragen"], ["/uitjes", "Uitjes"], ["/plekfotos", "Plekfoto's"],
  ["/opa-oma", "Familie en vrienden (bellen)"], ["/voorlezen", "Voorlezen inspreken"], ["/tekenboek", "Tekenboek"],
  ["/tekeningen", "Tekeningen beoordelen"], ["/verhuisverhaal", "Verhuisverhaal"], ["/klusjes", "Klusjes en zakgeld"],
  ["/plek/", "Een plek (uitje)"], ["/les/", "Leslokaal"], ["/", "Beginscherm ouder"],
];
const paginaNaam = (pad: string) => PAGINAS.find(([p]) => (p === "/" ? pad === "/" || pad.startsWith("/?") : pad.startsWith(p)))?.[1] ?? pad;
const tijd = (s: string) => new Date(s).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const APP: Record<string, string> = { web: "browser", android: "Android-app", ios: "iPhone-app" };

async function functie(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("hulp-bellen", { body });
  const fout = (data as { error?: string } | null)?.error;
  if (error || fout) {
    let m = fout ?? errText(error);
    const ctx = (error as { context?: Response } | null)?.context;
    if (!fout && ctx?.json) m = ((await ctx.json().catch(() => null)) as { error?: string } | null)?.error ?? m;
    throw new Error(m);
  }
  return data as { id?: string; push?: number };
}

export default function HulpGesprek({ testgezinId, naam, sluit }: { testgezinId: number; naam: string; sluit: () => void }) {
  const [id, setId] = useState<string | null>(null);
  const [st, setSt] = useState<Status | null>(null);
  const [push, setPush] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const gestart = useRef(false);

  useEffect(() => {
    if (gestart.current) return;
    gestart.current = true;
    functie({ actie: "bel", testgezin_id: testgezinId })
      .then((r) => { setId(r.id ?? null); setPush(r.push ?? 0); })
      .catch((e) => setErr((e as Error).message));
  }, [testgezinId]);

  useEffect(() => {
    if (!id) return;
    let weg = false;
    const kijk = () => supabase.rpc("admin_hulp_status", { p_id: id }).then(({ data, error }) => {
      if (weg) return;
      if (error) setErr(errText(error)); else setSt(data as Status);
    });
    kijk();
    const t = window.setInterval(kijk, 3000);
    return () => { weg = true; window.clearInterval(t); };
  }, [id]);

  const afgelopen = st && ["klaar", "gemist", "geweigerd"].includes(st.status);
  const ophangen = async () => {
    if (id && !afgelopen) await functie({ actie: "ophangen", id }).catch(() => {});
    sluit();
  };
  // Venster dicht of weg: ophangen, zodat de ouder niet blijft wachten.
  useEffect(() => {
    if (!id) return;
    const weg = () => { void supabase.functions.invoke("hulp-bellen", { body: { actie: "ophangen", id } }); };
    window.addEventListener("pagehide", weg);
    return () => window.removeEventListener("pagehide", weg);
  }, [id]);

  const host = st?.host_url;
  const src = host ? `${host}${host.includes("?") ? "&" : "?"}displayName=${encodeURIComponent("NestMundo")}&chat=off&background=off` : null;
  const status = !st ? "Kamer klaarzetten…"
    : st.status === "belt" ? `Gaat over bij ${naam}…`
    : st.status === "bezig" ? `In gesprek met ${naam}`
    : st.status === "geweigerd" ? `${naam} heeft nu niet opgenomen.`
    : st.status === "gemist" ? `${naam} heeft niet opgenomen (de app stond waarschijnlijk niet open).`
    : "Het gesprek is voorbij.";

  return (
    <div className="hulp-venster" role="dialog" aria-label={`Hulpgesprek met ${naam}`}>
      <div className="hulp-kop">
        <strong>📞 {status}</strong>
        <button className={afgelopen ? "" : "rood"} onClick={ophangen}>{afgelopen ? "Sluiten" : "Ophangen"}</button>
      </div>
      {err && <div className="error">{err}</div>}
      {st?.status === "belt" && <p className="muted">De ouder ziet de oproep zodra de app openstaat (we kijken elke 20 seconden).
        {push ? ` Er is ook een pushbericht gestuurd naar ${push} toestel${push === 1 ? "" : "len"}.` : " Er is geen pushbericht gestuurd: deze ouder heeft pushberichten niet aan (of gebruikt de Android-app). Stuur eventueel even een WhatsApp dat je belt."}</p>}
      <div className="hulp-inhoud">
        {src && !afgelopen && <div className="hulp-video">
          <iframe src={src} title="Hulpgesprek" allow="camera; microphone; fullscreen; speaker; display-capture; autoplay" />
          <a href={src} target="_blank" rel="noreferrer" className="muted" style={{ fontSize: ".85rem" }}>Lukt de video hier niet? Open het gesprek in een nieuw venster</a>
        </div>}
        <div className="hulp-waar card">
          <h4 style={{ marginTop: 0 }}>Waar is de ouder in de app?</h4>
          {st?.status === "bezig" && st.waar_pad ? <>
            <p style={{ fontSize: "1.15rem", margin: ".2rem 0" }}><b>{paginaNaam(st.waar_pad)}</b></p>
            <p className="muted" style={{ margin: 0 }}><code>{st.waar_pad}</code> · sinds {st.waar_at ? tijd(st.waar_at) : "–"}</p>
            {st.waar_info && <p className="muted">{APP[st.waar_info.app ?? ""] ?? st.waar_info.app} · scherm {st.waar_info.breedte}×{st.waar_info.hoogte}
              {st.waar_info.versie ? ` · versie ${st.waar_info.versie}` : ""}{st.waar_info.taal ? ` · taal ${st.waar_info.taal}` : ""}</p>}
            {st.paden.length > 1 && <>
              <h4>Eerder in dit gesprek</h4>
              <ol className="hulp-paden">{[...st.paden].reverse().slice(1).map((p) => <li key={p.at}>{tijd(p.at)} · {paginaNaam(p.pad)}</li>)}</ol>
            </>}
          </> : <p className="muted">Zodra de ouder opneemt, zie je hier op welke pagina die is. Vraag de ouder het gesprek
            klein in de hoek te zetten en te laten zien waar het misgaat. Op een computer kan de ouder ook het scherm delen.</p>}
          <p className="muted" style={{ fontSize: ".8rem" }}>Je ziet alleen het adres van de pagina, niet wat er op het scherm staat of wat de ouder typt.
            Na het ophangen wordt deze lijst gewist.</p>
        </div>
      </div>
    </div>
  );
}
