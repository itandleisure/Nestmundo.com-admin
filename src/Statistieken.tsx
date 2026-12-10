import { useEffect, useMemo, useState } from "react";
import { errText, supabase } from "./supabase";
import Zoekverkeer from "./Zoekverkeer";

// Tabblad Statistieken. Alles komt uit admin_statistieken() in de database en is al opgeteld:
// nooit per kind of per gezin. Een leeftijdsgroep met minder dan 3 kinderen blijft leeg.

type Groep = "3-5" | "6-7" | "8-9" | "10-12";
const GROEPEN: Groep[] = ["3-5", "6-7", "8-9", "10-12"];

interface Week { week: string; nieuw: number; keuzehulp_af: number; met_kind: number }
interface SpelRij { spel: string; groep: Groep; verborgen: boolean; starts: number | null; rondes: number | null; kinderen: number | null; pct_omlaag: number | null }
interface LeerRij {
  onderdeel: string; groep: Groep; verborgen: boolean; sessies: number | null; kinderen: number | null;
  score: number | null; pct_onder_half: number | null; vast: number | null; minuten: number | null;
}
interface UitjesWeek { week: string; plekken: number; tips: number; fotos: number; fotos_gemeld: number; tips_gemeld: number; plekken_gemeld: number }
interface Stat {
  drempel: number; sinds_spel_tellingen: string | null;
  groei: {
    weken: Week[];
    trechter: { aangemeld: number; keuzehulp_af: number; kind_toegevoegd: number; kind_actief: number };
    behoud: { d7_basis: number; d7_actief: number; d30_basis: number; d30_actief: number };
  };
  spellen: SpelRij[]; leren: LeerRij[];
  beloning: { minuten_verdiend_30d: number; lerende_kinderen_30d: number; stickers_30d: number; tekeningen_30d: number; tekeningen_beoordeeld_30d: number };
  speeltijd: Record<string, { minuten: number; kind_dagen: number; gem_per_dag: number | null }>;
  uitjes: UitjesWeek[];
  techniek: { tablets: number; tablets_gebruikt_7d: number; kind_inlog_mislukt_7d: number; kind_inlog_gelukt_7d: number; talen: Record<string, number> };
}

// Spellen en puzzels met de leeftijdsgroepen waarvoor ze standaard aan staan (zoals in de app).
const ALLE: Groep[] = GROEPEN;
const SPELLEN: Record<string, { naam: string; groepen: Groep[] }> = {
  paartjes: { naam: "🃏 Paartjes zoeken", groepen: ALLE },
  ballonnen: { naam: "🎈 Ballonnen prikken", groepen: ["3-5", "6-7"] },
  poetsen: { naam: "🪥 Tanden poetsen", groepen: ["3-5", "6-7"] },
  vlieguit: { naam: "🪺 Vlieg Uit!", groepen: ALLE },
  kiezels: { naam: "🪨 Kiezels", groepen: ALLE },
  puzzels: { naam: "🧩 Puzzels (menu)", groepen: ALLE },
  pixels: { naam: "🎨 Pixelnest", groepen: ALLE },
  salto: { naam: "🧃 Hup Pakkie!", groepen: ALLE },
  oogst: { naam: "🚜 Oogstmeester", groepen: ALLE },
  landjepik: { naam: "🟩 Landjepik", groepen: ALLE },
  doolhof: { naam: "🧩 Doolhof", groepen: ALLE },
  verbind: { naam: "🧩 Verbind de stippen", groepen: ALLE },
  verschillen: { naam: "🧩 Zoek de verschillen", groepen: ALLE },
  tegenpolen: { naam: "🧩 Tegenpolen", groepen: ALLE },
  zonmaan: { naam: "🧩 Zon en Maan", groepen: ALLE },
  sudoku: { naam: "🧩 Sudoku", groepen: ["6-7", "8-9", "10-12"] },
  woordzoeker: { naam: "🧩 Woordzoeker", groepen: ["6-7", "8-9", "10-12"] },
  tentjes: { naam: "🧩 Tentjes", groepen: ["6-7", "8-9", "10-12"] },
  rebus: { naam: "🧩 Rebus", groepen: ["6-7", "8-9", "10-12"] },
  kamers: { naam: "🧩 Cijferkamers", groepen: ["8-9", "10-12"] },
  bruggen: { naam: "🧩 Eilandbruggen", groepen: ["8-9", "10-12"] },
  kruiswoord: { naam: "🧩 Kruiswoord", groepen: ["8-9", "10-12"] },
  cijferleggen: { naam: "🧩 Cijferleggen", groepen: ["8-9", "10-12"] },
};
const TAAL: Record<string, string> = { nl: "Nederlands", es: "Spaans", en: "Engels", de: "Duits", fr: "Frans" };
const spelNaam = (id: string) => SPELLEN[id]?.naam ?? id;
const leerNaam = (id: string) => {
  if (id === "sommen") return "➕ Sommen";
  if (id === "klok") return "🕒 Klokkijken";
  if (id === "kassa") return "🛒 Kassaspel";
  if (id.startsWith("woordjes-")) return `🔤 Woordjes ${TAAL[id.slice(9)] ?? id.slice(9)}`;
  return id;
};

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((100 * a) / b)}%` : "–");
const n = (v: number | null | undefined) => (v == null ? "–" : v.toLocaleString("nl-NL"));
const weekLabel = (s: string) => new Date(s).toLocaleDateString("nl-NL", { day: "numeric", month: "short" });

function Tegel({ waarde, label, sub }: { waarde: string | number; label: string; sub?: string }) {
  return <div className="stat"><b>{waarde}</b>{label}{sub && <div className="muted">{sub}</div>}</div>;
}

function Staven({ rijen }: { rijen: { label: string; waarde: number }[] }) {
  const max = Math.max(1, ...rijen.map((r) => r.waarde));
  return (
    <div className="staven" role="img" aria-label={rijen.map((r) => `${r.label}: ${r.waarde}`).join(", ")}>
      {rijen.map((r) => (
        <div className="staaf" key={r.label}>
          <span className="staaf-getal">{r.waarde || ""}</span>
          <span className="staaf-balk" style={{ height: `${(r.waarde / max) * 100}%` }} />
          <span className="staaf-label">{r.label}</span>
        </div>
      ))}
    </div>
  );
}

export default function Statistieken() {
  const [st, setSt] = useState<Stat | null>(null);
  const [err, setErr] = useState("");
  const [groep, setGroep] = useState<Groep | "alle">("alle");

  useEffect(() => {
    supabase.rpc("admin_statistieken").then(({ data, error }) => {
      if (error) setErr(/admin_statistieken|could not find/i.test(error.message)
        ? "De statistieken staan nog niet in de database. Dit lost zich vanzelf op zodra de app-update live staat."
        : errText(error));
      else setSt(data as Stat);
    });
  }, []);

  // Spellen: tellen per gekozen groep (of alle groepen samen), inclusief spellen die nog nooit gespeeld zijn.
  const spellen = useMemo(() => {
    if (!st) return { rijen: [], nooit: [] as string[], verborgen: false };
    const inGroep = (g: Groep) => groep === "alle" || g === groep;
    const verborgen = groep !== "alle" && st.spellen.some((r) => r.groep === groep && r.verborgen);
    const per: Record<string, { starts: number; rondes: number; omlaag: number[] }> = {};
    for (const r of st.spellen) {
      if (!inGroep(r.groep) || r.verborgen) continue;
      const p = (per[r.spel] ??= { starts: 0, rondes: 0, omlaag: [] });
      p.starts += r.starts ?? 0; p.rondes += r.rondes ?? 0;
      if (r.pct_omlaag != null && groep !== "alle") p.omlaag.push(r.pct_omlaag);
    }
    const rijen = Object.entries(per).map(([spel, p]) => ({ spel, ...p })).sort((a, b) => b.starts - a.starts || b.rondes - a.rondes);
    const nooit = verborgen ? [] : Object.entries(SPELLEN)
      .filter(([id, s]) => (groep === "alle" || s.groepen.includes(groep)) && !(per[id]?.starts || per[id]?.rondes))
      .map(([id]) => id);
    return { rijen, nooit, verborgen };
  }, [st, groep]);

  const leren = useMemo(() => {
    if (!st) return [];
    return st.leren.filter((r) => groep === "alle" || r.groep === groep)
      .sort((a, b) => (b.sessies ?? -1) - (a.sessies ?? -1));
  }, [st, groep]);

  // Waar lopen kinderen vast? Onderdelen met vastgelopen kinderen of veel sessies onder de 50%.
  const vast = useMemo(() => {
    if (!st) return [];
    const l = st.leren.filter((r) => !r.verborgen && ((r.vast ?? 0) > 0 || (r.pct_onder_half ?? 0) >= 30))
      .map((r) => ({ naam: leerNaam(r.onderdeel), groep: r.groep, tekst: `${r.vast ?? 0} kind(eren) vastgelopen · ${r.pct_onder_half}% van de sessies onder de helft goed`, gewicht: (r.vast ?? 0) * 100 + (r.pct_onder_half ?? 0) }));
    const s = st.spellen.filter((r) => !r.verborgen && (r.pct_omlaag ?? 0) >= 40)
      .map((r) => ({ naam: spelNaam(r.spel), groep: r.groep, tekst: `${r.pct_omlaag}% van de rondes ging het niveau omlaag`, gewicht: r.pct_omlaag ?? 0 }));
    return [...l, ...s].sort((a, b) => b.gewicht - a.gewicht);
  }, [st]);

  if (err) return <div className="error">{err}</div>;
  if (!st) return <p className="muted">Statistieken laden…</p>;

  const t = st.groei.trechter, b = st.groei.behoud;
  const games = st.speeltijd.games, videos = st.speeltijd.videos;
  const u = st.uitjes;
  const uTot = u.reduce((a, w) => ({ plekken: a.plekken + w.plekken, tips: a.tips + w.tips, fotos: a.fotos + w.fotos,
    gemeld: a.gemeld + w.fotos_gemeld + w.tips_gemeld + w.plekken_gemeld }), { plekken: 0, tips: 0, fotos: 0, gemeld: 0 });

  return (
    <div className="statistieken">
      <p className="muted">Alleen opgetelde cijfers, nooit per kind of per gezin. Een leeftijdsgroep met minder dan {st.drempel} kinderen
        blijft leeg, en scores per onderdeel verschijnen pas vanaf {st.drempel} kinderen.</p>

      <Zoekverkeer />

      <section className="card">
        <h2>Groei</h2>
        <h3>Nieuwe gezinnen per week</h3>
        <Staven rijen={st.groei.weken.map((w) => ({ label: weekLabel(w.week), waarde: w.nieuw }))} />
        <h3>Van aanmelding tot actief kind</h3>
        <div className="stats">
          <Tegel waarde={t.aangemeld} label="Aangemeld" />
          <Tegel waarde={t.keuzehulp_af} label="Keuzehulp afgerond" sub={pct(t.keuzehulp_af, t.aangemeld)} />
          <Tegel waarde={t.kind_toegevoegd} label="Kind toegevoegd" sub={pct(t.kind_toegevoegd, t.aangemeld)} />
          <Tegel waarde={t.kind_actief} label="Kind heeft geleerd of gespeeld" sub={pct(t.kind_actief, t.aangemeld)} />
        </div>
        <h3>Nog actief</h3>
        <div className="stats">
          <Tegel waarde={pct(b.d7_actief, b.d7_basis)} label="Na 7 dagen" sub={`${b.d7_actief} van ${b.d7_basis} gezinnen`} />
          <Tegel waarde={pct(b.d30_actief, b.d30_basis)} label="Na 30 dagen" sub={`${b.d30_actief} van ${b.d30_basis} gezinnen`} />
        </div>
        <p className="muted">"Nog actief na 7 dagen": iemand uit het gezin kwam 7 dagen of later na de aanmelding nog terug.
          Er is nog geen wachtlijst; zodra die er is, komt "wachtlijst naar aanmelding" hier bij.</p>
      </section>

      <div className="row groepkeuze" role="group" aria-label="Leeftijdsgroep">
        {(["alle", ...GROEPEN] as const).map((g) => (
          <button key={g} className={`chip ${groep === g ? "on" : ""}`} aria-pressed={groep === g} onClick={() => setGroep(g)}>
            {g === "alle" ? "Alle leeftijden" : `${g} jaar`}
          </button>
        ))}
      </div>

      <section className="card">
        <h2>Spelletjes (laatste 30 dagen)</h2>
        {st.sinds_spel_tellingen
          ? <p className="muted">Geteld sinds {new Date(st.sinds_spel_tellingen).toLocaleDateString("nl-NL")}.</p>
          : <p className="muted">Het tellen van spelletjes is net begonnen; de eerste cijfers verschijnen zodra kinderen spelen.</p>}
        {spellen.verborgen
          ? <p className="muted">Nog te weinig kinderen in deze leeftijdsgroep om iets te tonen.</p>
          : <>
            <table className="stack">
              <thead><tr><th>Spel</th><th>Keer geopend</th><th>Rondes</th>{groep !== "alle" && <th>Niveau omlaag</th>}</tr></thead>
              <tbody>{spellen.rijen.map((r) => (
                <tr key={r.spel}>
                  <td className="kop">{spelNaam(r.spel)}</td>
                  <td data-label="Keer geopend">{n(r.starts)}</td>
                  <td data-label="Rondes">{n(r.rondes)}</td>
                  {groep !== "alle" && <td data-label="Niveau omlaag">{r.omlaag.length ? `${r.omlaag[0]}%` : "–"}</td>}
                </tr>
              ))}</tbody>
            </table>
            {spellen.rijen.length === 0 && <p className="muted">Nog geen spelletjes gespeeld.</p>}
            {spellen.nooit.length > 0 && <p><b>Nog niet gespeeld:</b> {spellen.nooit.map(spelNaam).join(", ")}</p>}
          </>}
      </section>

      <section className="card">
        <h2>Leren (laatste 30 dagen)</h2>
        <table className="stack">
          <thead><tr><th>Onderdeel</th><th>Groep</th><th>Sessies</th><th>Gem. goed</th><th>Onder de helft</th><th>Vastgelopen</th></tr></thead>
          <tbody>{leren.map((r) => (
            <tr key={`${r.onderdeel}-${r.groep}`}>
              <td className="kop">{leerNaam(r.onderdeel)}</td>
              <td data-label="Groep">{r.groep} jaar</td>
              {r.verborgen
                ? <td data-label="Cijfers" colSpan={4} className="muted">te weinig kinderen</td>
                : <>
                  <td data-label="Sessies">{n(r.sessies)}</td>
                  <td data-label="Gem. goed">{r.score == null ? "–" : `${r.score}%`}</td>
                  <td data-label="Onder de helft">{r.pct_onder_half == null ? "–" : `${r.pct_onder_half}%`}</td>
                  <td data-label="Vastgelopen">{r.vast == null ? "–" : r.vast}</td>
                </>}
            </tr>
          ))}</tbody>
        </table>
        {leren.length === 0 && <p className="muted">Nog geen leersessies in deze periode.</p>}
        <p className="muted">"Vastgelopen": de laatste 3 keer allemaal minder dan 60% goed. "–" betekent minder dan {st.drempel} kinderen.</p>
      </section>

      <section className="card">
        <h2>Waar lopen kinderen vast?</h2>
        {vast.length === 0
          ? <p className="muted">Geen opvallende onderdelen. Hier komt een onderdeel te staan zodra kinderen er vaak niet uitkomen
              (en er genoeg kinderen zijn om dat te tonen).</p>
          : <ul className="vastlijst">{vast.map((v) => <li key={`${v.naam}-${v.groep}`}><b>{v.naam}</b> ({v.groep} jaar): {v.tekst}</li>)}</ul>}
      </section>

      <section className="card">
        <h2>Leren levert speeltijd op</h2>
        <div className="stats">
          <Tegel waarde={n(st.beloning.minuten_verdiend_30d)} label="Minuten verdiend (30 dagen)"
            sub={st.beloning.lerende_kinderen_30d ? `gem. ${Math.round(st.beloning.minuten_verdiend_30d / st.beloning.lerende_kinderen_30d)} per lerend kind` : undefined} />
          <Tegel waarde={n(st.beloning.stickers_30d)} label="Stickers verdiend" />
          <Tegel waarde={n(st.beloning.tekeningen_30d)} label="Tekeningen gemaakt" sub={`${st.beloning.tekeningen_beoordeeld_30d} beoordeeld door ouders`} />
          <Tegel waarde={games?.gem_per_dag ?? "–"} label="Min. spelletjes per kind per speeldag" />
          <Tegel waarde={videos?.gem_per_dag ?? "–"} label="Min. filmpjes per kind per kijkdag" />
        </div>
      </section>

      <section className="card">
        <h2>Uitjes (laatste 8 weken)</h2>
        <div className="stats">
          <Tegel waarde={uTot.plekken} label="Nieuwe plekken van gezinnen" />
          <Tegel waarde={uTot.tips} label="Tips" />
          <Tegel waarde={uTot.fotos} label="Foto's" />
          <Tegel waarde={uTot.gemeld} label="Meldingen" sub={uTot.fotos ? `${pct(u.reduce((a, w) => a + w.fotos_gemeld, 0), uTot.fotos)} van de foto's gemeld` : undefined} />
        </div>
        <table className="stack">
          <thead><tr><th>Week van</th><th>Plekken</th><th>Tips</th><th>Foto's</th><th>Meldingen</th></tr></thead>
          <tbody>{[...u].reverse().filter((w) => w.plekken + w.tips + w.fotos + w.fotos_gemeld + w.tips_gemeld + w.plekken_gemeld > 0).map((w) => (
            <tr key={w.week}>
              <td className="kop">{weekLabel(w.week)}</td>
              <td data-label="Plekken">{w.plekken}</td><td data-label="Tips">{w.tips}</td><td data-label="Foto's">{w.fotos}</td>
              <td data-label="Meldingen">{w.fotos_gemeld + w.tips_gemeld + w.plekken_gemeld}</td>
            </tr>
          ))}</tbody>
        </table>
        <p className="muted">Weken zonder nieuwe plekken, tips, foto's of meldingen staan niet in de lijst.</p>
      </section>

      <section className="card">
        <h2>Techniek</h2>
        <div className="stats">
          <Tegel waarde={st.techniek.tablets} label="Gezinstablets gekoppeld" sub={`${st.techniek.tablets_gebruikt_7d} gebruikt in 7 dagen`} />
          <Tegel waarde={st.techniek.kind_inlog_gelukt_7d} label="Kind-inlogs (7 dagen)"
            sub={`${st.techniek.kind_inlog_mislukt_7d} mislukte plaatjescodes`} />
          {Object.entries(st.techniek.talen).sort((a, b) => b[1] - a[1]).map(([taal, aantal]) => (
            <Tegel key={taal} waarde={aantal} label={`Gezinnen in het ${TAAL[taal] ?? taal}`} />
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Nog niet beschikbaar</h2>
        <ul>
          <li><b>Wachtlijst</b>: er is nog geen wachtlijst, dus ook geen "wachtlijst naar aanmelding".</li>
          <li><b>Klusjes en zakgeld</b>: klusjes zitten nog niet in de app.</li>
          <li><b>Geld</b> (proef naar betaald, opzeggingen, omzet per maand): er zijn nog geen abonnementen.</li>
          <li><b>Foutmeldingen, offline gebruik en soort apparaat</b>: de app houdt dit nog niet bij.</li>
        </ul>
      </section>
    </div>
  );
}
