import { useCallback, useEffect, useRef, useState } from "react";
import { errText, supabase } from "./supabase";
import { useTeksten } from "./teksten";

// Controlescherm voor taalcontroleurs: per taal alle teksten uit de taalpakketten, naast een vergelijkingstaal,
// met de opname van de stem (Nesto). Groen = goed, rood = niet goed (met opmerking, juiste tekst en/of uitspraak),
// waarna meteen een nieuwe versie van de opname wordt gemaakt. Nieuwe en gewijzigde teksten staan vanzelf bij "te doen".
// Alle teksten op dit scherm komen uit de taalpakketten (ui.taalcontrole.*), in de taal die gecontroleerd wordt.
// De database (functies taalcontrole_*) bepaalt wie welke taal mag zien; zie de migratie taalcontrole in de app-repo.

export interface TaalInfo { taal: string; naam: string; naam_nl: string; vlag: string }
interface Vorige { versie: number; tekst: string; nieuwe_tekst: string | null; uitspraak: string | null; opmerking: string | null; opnames: string[]; at: string }
interface Rij { sleutel: string; prio: number; aantal: number; tekst: string; bron: string | null; staat: "nieuw" | "goed" | "opnieuw"; reden: "tekst" | "bron" | null; versie: number; vorige: Vorige | null }
interface Groep { groep: string; prio: number; totaal: number; goed: number; nieuw: number; opnieuw: number }
interface Klok { controleur: boolean; loopt?: boolean; vandaag_sec?: number; open_sec?: number; uurprijs_cent?: number }
type Filter = "te_doen" | "goed" | "alles";
type T = ReturnType<typeof useTeksten>;

const P = "ui.taalcontrole.";
const PER_KEER = 40;

// Zelfde schoonmaak en knippen als de app (src/lib/stem.ts), zodat we precies de opname horen die een kind hoort.
const schoon = (t: string) => t.replace(/\p{Extended_Pictographic}/gu, "").replace(/[«»]/g, "").replace(/→/g, ",")
  .replace(/️/g, "").replace(/\s+/g, " ").trim();
function stukken(tekst: string, max = 280): string[] {
  const zinnen = schoon(tekst).match(/[^.!?…]+[.!?…]+["')]*\s*|[^.!?…]+$/g) ?? [];
  const uit: string[] = [];
  let nu = "";
  for (const z of zinnen.map((x) => x.trim()).filter(Boolean)) {
    if (nu && (nu + " " + z).length > max) { uit.push(nu); nu = z; } else nu = nu ? `${nu} ${z}` : z;
  }
  if (nu) uit.push(nu);
  return uit;
}
const heeftInvulplek = (t: string) => /\{[^}]*\}/.test(t);

// Opname(s) van een tekst ophalen; de functie `stem` maakt ze zo nodig (één keer, voor iedereen).
async function opnames(tekst: string, taal: string): Promise<string[] | null> {
  const uit: string[] = [];
  for (const s of stukken(tekst)) {
    const { data } = await supabase.functions.invoke("stem", { body: { tekst: s, taal, karakter: "nesto" } });
    const url = (data as { url?: string } | null)?.url;
    if (!url) return null;
    uit.push(url);
  }
  return uit;
}

let speler: HTMLAudioElement | null = null;
async function speel(urls: string[]) {
  speler ??= new Audio();
  speler.pause();
  for (const u of urls) {
    speler.src = u;
    await new Promise<void>((klaar) => {
      speler!.onended = speler!.onerror = () => klaar();
      speler!.play().catch(() => klaar());
    });
  }
}

const tijd = (sec = 0) => `${Math.floor(sec / 3600)}:${String(Math.floor((sec % 3600) / 60)).padStart(2, "0")}`;

export default function Taalcontrole({ talen, beheerder }: { talen: TaalInfo[]; beheerder: boolean }) {
  const [taal, setTaal] = useState(talen[0]?.taal ?? "");
  const [vergelijk, setVergelijk] = useState("nl");
  const t = useTeksten(beheerder ? "nl" : taal || "nl");
  const [groepen, setGroepen] = useState<Groep[]>([]);
  const [groep, setGroep] = useState("");
  const [prio, setPrio] = useState(1);
  const [filter, setFilter] = useState<Filter>("te_doen");
  const [zoek, setZoek] = useState("");
  const [rijen, setRijen] = useState<Rij[]>([]);
  const [aantal, setAantal] = useState(PER_KEER);
  const [laden, setLaden] = useState(false);
  const [err, setErr] = useState("");
  const [klokTik, setKlokTik] = useState(0);
  const [alleTalen, setAlleTalen] = useState<TaalInfo[]>([]);

  useEffect(() => {
    supabase.rpc("taalcontrole_ik").then(({ data }) => setAlleTalen(((data as { talen?: TaalInfo[] })?.talen) ?? []));
  }, []);
  useEffect(() => { if (taal === vergelijk) setVergelijk(taal === "nl" ? "en" : "nl"); }, [taal, vergelijk]);

  const laadOverzicht = useCallback(() => {
    if (!taal) return;
    supabase.rpc("taalcontrole_overzicht", { p_taal: taal }).then(({ data, error }) => {
      if (error) return setErr(errText(error));
      setGroepen((data as Groep[]) ?? []);
    });
  }, [taal]);

  const laadLijst = useCallback(() => {
    if (!taal || taal === vergelijk) return;
    setLaden(true);
    supabase.rpc("taalcontrole_lijst", { p_taal: taal, p_vergelijk: vergelijk, p_groep: groep, p_filter: filter, p_zoek: zoek.trim(), p_prio: groep ? 0 : prio })
      .then(({ data, error }) => {
        setLaden(false);
        if (error) return setErr(errText(error));
        setErr("");
        setRijen((data as Rij[]) ?? []);
        setAantal(PER_KEER);
      });
  }, [taal, vergelijk, groep, filter, zoek, prio]);

  useEffect(() => { laadOverzicht(); }, [laadOverzicht]);
  useEffect(() => { const k = setTimeout(laadLijst, zoek ? 350 : 0); return () => clearTimeout(k); }, [laadLijst, zoek]);

  if (!talen.length) return <div className="card"><p>{t(P + "geen_toegang")}</p></div>;

  const info = (c: string) => alleTalen.find((x) => x.taal === c) ?? talen.find((x) => x.taal === c);
  const naamVan = (c: string) => { const i = info(c); return i ? `${i.vlag} ${beheerder ? i.naam_nl : i.naam}` : c.toUpperCase(); };
  const inPrio = groepen.filter((g) => g.prio === prio);
  const open = (p: number) => groepen.filter((g) => g.prio === p).reduce((a, g) => a + g.nieuw + g.opnieuw, 0);
  const som = groepen.reduce((a, g) => ({ totaal: a.totaal + g.totaal, goed: a.goed + g.goed, open: a.open + g.nieuw + g.opnieuw }),
    { totaal: 0, goed: 0, open: 0 });

  // Na een oordeel: de stand in de lijst bijwerken zonder alles opnieuw te laden, zodat je rustig verder kunt.
  const bijgewerkt = (sleutel: string, nieuw: Partial<Rij> | null) => {
    setRijen((r) => r.map((x) => (x.sleutel === sleutel && nieuw ? { ...x, ...nieuw } : x)));
    setKlokTik((n) => n + 1);
    laadOverzicht();
  };

  return (
    <div className="taalcontrole">
      <div className="card">
        <h2 style={{ marginTop: 0 }}>{t(P + "titel")}</h2>
        <p className="muted">{t(P + "uitleg")}</p>
        <div className="row">
          <div style={{ flex: 1, minWidth: 160 }}>
            <label htmlFor="tc-taal">{t(P + "taal")}</label>
            <select id="tc-taal" value={taal} onChange={(e) => { setTaal(e.target.value); setGroep(""); }}>
              {talen.map((x) => <option key={x.taal} value={x.taal}>{naamVan(x.taal)}</option>)}
            </select>
          </div>
          <div style={{ flex: 1, minWidth: 160 }}>
            <label htmlFor="tc-verg">{t(P + "vergelijk")}</label>
            <select id="tc-verg" value={vergelijk} onChange={(e) => setVergelijk(e.target.value)}>
              {(alleTalen.length ? alleTalen : talen).filter((x) => x.taal !== taal).map((x) => <option key={x.taal} value={x.taal}>{naamVan(x.taal)}</option>)}
            </select>
          </div>
        </div>
        {som.totaal > 0 && <>
          <div className="tc-balk" aria-hidden><span style={{ width: `${(som.goed / som.totaal) * 100}%` }} /></div>
          <p className="muted" style={{ marginBottom: 0 }}>{t(P + "voortgang", { goed: som.goed, totaal: som.totaal })}</p>
        </>}
      </div>

      <KlokBalk t={t} taal={taal} tik={klokTik} locale={beheerder ? "nl" : taal} />

      <div className="card">
        <div className="row" style={{ marginBottom: ".5rem" }}>
          {[1, 2, 3].map((p) => (
            <button key={p} className={`chip ${prio === p ? "on" : ""}`} onClick={() => { setPrio(p); setGroep(""); }}>
              {p}. {t(P + "prio_" + p)} ({open(p)})
            </button>
          ))}
        </div>
        <label htmlFor="tc-groep">{t(P + "groep_alles")}</label>
        <select id="tc-groep" value={groep} onChange={(e) => setGroep(e.target.value)}>
          <option value="">{t(P + "groep_alles")} ({open(prio)})</option>
          {inPrio.map((g) => <option key={g.groep} value={g.groep}>{g.groep} ({g.nieuw + g.opnieuw} / {g.totaal})</option>)}
        </select>
        <div className="row" style={{ marginTop: ".75rem" }}>
          {(["te_doen", "goed", "alles"] as Filter[]).map((f) => (
            <button key={f} className={`chip ${filter === f ? "on" : ""}`} onClick={() => setFilter(f)}>{t(P + "filter_" + f)}</button>
          ))}
          <input type="text" placeholder={t(P + "zoek")} aria-label={t(P + "zoek")} value={zoek} onChange={(e) => setZoek(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
        </div>
      </div>

      {err && <div className="error">{err}</div>}
      {laden && <p className="muted">{t(P + "laden")}</p>}
      {!laden && !err && rijen.length === 0 && <div className="ok">{t(P + "leeg")}</div>}
      {beheerder && filter === "te_doen" && rijen.some((r) => r.staat === "nieuw") && (
        <button className="secondary" style={{ marginBottom: "1rem" }} onClick={async () => {
          const zichtbaar = rijen.slice(0, aantal).filter((r) => r.staat === "nieuw").map((r) => r.sleutel);
          if (!window.confirm(t(P + "pagina_goed_vraag", { n: zichtbaar.length }))) return;
          const { error } = await supabase.rpc("taalcontrole_goed_veel", { p_taal: taal, p_sleutels: zichtbaar });
          if (error) return setErr(errText(error));
          laadOverzicht(); laadLijst();
        }}>✓ {t(P + "pagina_goed")}</button>
      )}
      {rijen.slice(0, aantal).map((r) => (
        <Item key={r.sleutel} r={r} taal={taal} t={t} bronNaam={naamVan(vergelijk)} taalNaam={naamVan(taal)} klaar={bijgewerkt} />
      ))}
      {rijen.length > aantal && <button className="secondary" onClick={() => setAantal((n) => n + PER_KEER)}>{t(P + "meer")} ({rijen.length - aantal})</button>}
    </div>
  );
}

// De werkklok. Tikt elke minuut zolang je iets doet (klikken, typen, scrollen of luisteren);
// de database zet hem op pauze na 10 minuten zonder tik.
function KlokBalk({ t, taal, tik, locale }: { t: T; taal: string; tik: number; locale: string }) {
  const [k, setK] = useState<Klok | null>(null);
  const actief = useRef(Date.now());

  const klok = useCallback((actie: "start" | "tik" | "stop") =>
    supabase.rpc("taalcontrole_klok", { p_actie: actie, p_taal: taal }).then(({ data }) => { if (data) setK(data as Klok); }), [taal]);

  useEffect(() => { klok("tik"); }, [klok, tik]);
  useEffect(() => {
    const bezig = () => { actief.current = Date.now(); };
    const ev = ["pointerdown", "keydown", "scroll", "wheel"] as const;
    ev.forEach((e) => window.addEventListener(e, bezig, { passive: true }));
    const iv = setInterval(() => {
      const luistert = speler && !speler.paused;
      if (luistert) actief.current = Date.now();
      if (document.visibilityState === "visible" && Date.now() - actief.current < 3 * 60_000) klok("tik");
    }, 60_000);
    return () => { ev.forEach((e) => window.removeEventListener(e, bezig)); clearInterval(iv); };
  }, [klok]);

  if (!k?.controleur) return null;
  const euro = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" })
    .format(((k.open_sec ?? 0) / 3600) * (k.uurprijs_cent ?? 0) / 100);
  return (
    <div className={`card tc-klok ${k.loopt ? "loopt" : ""}`}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <b>⏱ {k.loopt ? t(P + "klok_loopt") : t(P + "klok_pauze")}</b>
          <div className="muted">{t(P + "klok_vandaag")}: {tijd(k.vandaag_sec)} · {t(P + "klok_open")}: {tijd(k.open_sec)} ({euro})</div>
        </div>
        {k.loopt
          ? <button className="secondary" onClick={() => klok("stop")}>{t(P + "klok_pauze")}</button>
          : <button onClick={() => klok("start")}>{t(P + "klok_start")}</button>}
      </div>
      <p className="muted" style={{ margin: ".5rem 0 0", fontSize: ".85rem" }}>{k.loopt ? t(P + "klok_uitleg") : t(P + "klok_gepauzeerd")}</p>
    </div>
  );
}

function Luister({ tekst, taal, t, urls, gehoord }: { tekst: string; taal: string; t: T; urls?: string[]; gehoord?: (u: string[]) => void }) {
  const [stand, setStand] = useState<"" | "laden" | "mislukt">("");
  if (heeftInvulplek(tekst)) return <p className="muted tc-klein" style={{ flex: "1 1 100%" }}>🔇 {t(P + "invulplek")}</p>;
  const klik = async () => {
    setStand("laden");
    const u = urls?.length ? urls : await opnames(tekst, taal);
    if (!u) return setStand("mislukt");
    setStand("");
    gehoord?.(u);
    await speel(u);
  };
  return (
    <span className="row" style={{ gap: ".5rem" }}>
      <button className="secondary tc-luister" onClick={klik} disabled={stand === "laden"}>▶ {stand === "laden" ? t(P + "laden") : t(P + "luister")}</button>
      {stand === "mislukt" && <span className="muted tc-klein">{t(P + "geen_opname")}</span>}
    </span>
  );
}

function Item({ r, taal, t, bronNaam, taalNaam, klaar }: {
  r: Rij; taal: string; t: T; bronNaam: string; taalNaam: string; klaar: (sleutel: string, nieuw: Partial<Rij> | null) => void;
}) {
  const [modus, setModus] = useState<"kijk" | "fout" | "bezig" | "nieuw">("kijk");
  const [gehoord, setGehoord] = useState<string[]>([]);
  const [opmerking, setOpmerking] = useState("");
  const [nieuweTekst, setNieuweTekst] = useState(r.tekst);
  const [uitspraak, setUitspraak] = useState("");
  const [err, setErr] = useState("");
  const [bezig, setBezig] = useState(false);

  const melding = (e: unknown) => {
    const m = errText(e);
    return /invulplekken/.test(m) ? t(P + "fout_invulplekken") : /Schrijf even/.test(m) ? t(P + "fout_leeg") : `${t(P + "fout_algemeen")} (${m})`;
  };

  const goed = async () => {
    setBezig(true); setErr("");
    const { error } = await supabase.rpc("taalcontrole_goed", { p_taal: taal, p_sleutel: r.sleutel, p_opnames: gehoord });
    setBezig(false);
    if (error) return setErr(melding(error));
    klaar(r.sleutel, { staat: "goed", reden: null, vorige: null });
  };

  const fout = async () => {
    setErr("");
    const tekst = nieuweTekst.trim() || r.tekst;
    const delen = stukken(tekst);
    setModus("bezig");
    const { data, error } = await supabase.rpc("taalcontrole_fout", {
      p_taal: taal, p_sleutel: r.sleutel, p_opmerking: opmerking, p_nieuwe_tekst: tekst, p_uitspraak: delen.length === 1 ? uitspraak : "",
      p_stukken: delen, p_opnames: gehoord,
    });
    if (error) { setModus("fout"); return setErr(melding(error)); }
    // Nieuwe opname alvast laten maken, zodat hij klaarstaat als de controleur terugkomt.
    if (!heeftInvulplek(tekst)) await opnames(tekst, taal);
    setModus("nieuw");
    klaar(r.sleutel, {
      staat: "opnieuw", tekst, versie: data as number, reden: null,
      vorige: { versie: (data as number) - 1, tekst: r.tekst, nieuwe_tekst: tekst !== r.tekst ? tekst : null, uitspraak: uitspraak || null,
        opmerking: opmerking || null, opnames: gehoord, at: new Date().toISOString() },
    });
    setOpmerking(""); setUitspraak(""); setGehoord([]);
  };

  const staatLabel = r.staat === "goed" ? "✅" : r.staat === "opnieuw" ? `🔁 ${t(P + "versie", { n: r.versie })}` : `🆕 ${t(P + "nieuw")}`;

  return (
    <div className={`card tc-item tc-${r.staat}`}>
      <div className="row tc-kop">
        <span className="tc-sleutel">{r.sleutel}{r.aantal > 1 ? <b className="tc-keer"> · {t(P + "keer", { n: r.aantal })}</b> : null}</span>
        <span className="tc-staat">{staatLabel}</span>
      </div>
      {r.reden && <p className="tc-reden">{t(P + (r.reden === "tekst" ? "reden_tekst" : "reden_bron"))}</p>}
      <div className="tc-twee">
        <div><div className="tc-taalnaam">{bronNaam}</div><div className="tc-tekst bron">{r.bron ?? "–"}</div></div>
        <div><div className="tc-taalnaam">{taalNaam}</div><div className="tc-tekst">{r.tekst}</div></div>
      </div>

      {modus === "nieuw" && <div className="ok">{t(P + "klaar_nieuw")}</div>}
      {r.staat === "opnieuw" && r.vorige && (
        <div className="tc-vorige">
          <b>{t(P + "versie", { n: r.vorige.versie })}</b>{r.vorige.nieuwe_tekst ? <> · <s>{r.vorige.tekst}</s></> : null}
          {r.vorige.opmerking && <div>{t(P + "opmerking")}: {r.vorige.opmerking}</div>}
          {r.vorige.uitspraak && <div>🗣️ {r.vorige.uitspraak}</div>}
          {r.vorige.opnames.length > 0 && <div style={{ marginTop: ".35rem" }}><Luister tekst={r.vorige.tekst} taal={taal} t={t} urls={r.vorige.opnames} /></div>}
          <div style={{ marginTop: ".5rem" }}><b>{t(P + "versie", { n: r.versie })}</b> · {t(P + "is_dit_beter")}</div>
        </div>
      )}

      {modus === "bezig" ? <p className="muted">{t(P + "bezig")}</p>
        : (
          <div className="row tc-knoppen">
            <Luister tekst={r.tekst} taal={taal} t={t} gehoord={setGehoord} />
            <span style={{ flex: 1 }} />
            <button className="tc-goed" onClick={goed} disabled={bezig}>✓ {t(P + "goed")}</button>
            <button className="tc-fout" onClick={() => { setNieuweTekst(r.tekst); setModus(modus === "fout" ? "kijk" : "fout"); }} disabled={bezig}>✗ {t(P + "niet_goed")}</button>
          </div>
        )}

      {modus === "fout" && (
        <div className="tc-formulier">
          <label htmlFor={`o-${r.sleutel}`}>{t(P + "wat_klopt_niet")}</label>
          <textarea id={`o-${r.sleutel}`} value={opmerking} onChange={(e) => setOpmerking(e.target.value)} placeholder={t(P + "wat_klopt_niet_hint")} style={{ minHeight: 70 }} />
          <label htmlFor={`n-${r.sleutel}`}>{t(P + "juiste_tekst")}</label>
          <textarea id={`n-${r.sleutel}`} value={nieuweTekst} onChange={(e) => setNieuweTekst(e.target.value)} style={{ minHeight: 50 }} />
          {stukken(nieuweTekst || r.tekst).length === 1 ? <>
            <label htmlFor={`u-${r.sleutel}`}>{t(P + "uitspraak")}</label>
            <input id={`u-${r.sleutel}`} type="text" value={uitspraak} onChange={(e) => setUitspraak(e.target.value)} maxLength={300} />
            <p className="muted tc-klein">{t(P + "uitspraak_hint")}</p>
          </> : <p className="muted tc-klein">{t(P + "uitspraak_lang")}</p>}
          {err && <div className="error">{err}</div>}
          <div className="row" style={{ marginTop: ".5rem" }}>
            <button className="tc-fout" onClick={fout}>🔁 {t(P + "opnieuw_maken")}</button>
            <button className="link" onClick={() => { setModus("kijk"); setErr(""); }}>{t(P + "annuleren")}</button>
          </div>
        </div>
      )}
      {modus !== "fout" && err && <div className="error">{err}</div>}
    </div>
  );
}
