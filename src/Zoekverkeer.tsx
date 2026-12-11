import { useEffect, useState } from "react";
import { supabase } from "./supabase";

// Blok "Gevonden in Google" op de statistiekenpagina: cijfers uit Google Search Console voor www.nestmundo.com.
// Komt via de serverfunctie search-console (alleen voor beheerders). Search Console geeft alleen opgetelde,
// anonieme cijfers; er gaat niets van Nestmundo naar Google.

interface Rij { sleutel: string; klikken: number; vertoningen: number; ctr: number; positie: number }
interface Data {
  site: string; via: "google" | "serviceaccount"; van: string; tot: string; dagen: number;
  totaal: Omit<Rij, "sleutel">; per_dag: Rij[]; zoekwoorden: Rij[]; paginas: Rij[]; landen: Rij[]; apparaten: Rij[];
}

const n = (v: number) => v.toLocaleString("nl-NL");
const datum = (s: string) => new Date(s).toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
const APPARAAT: Record<string, string> = { MOBILE: "📱 Telefoon", DESKTOP: "💻 Computer", TABLET: "📲 Tablet" };
const land = (code: string) => {
  try { return new Intl.DisplayNames(["nl"], { type: "region" }).of(code.slice(0, 2).toUpperCase()) ?? code; } catch { return code; }
};
const pagina = (url: string) => url.replace(/^https?:\/\/[^/]+/, "") || "/";

const UITLEG: Record<string, string> = {
  niet_gekoppeld: "Search Console is nog niet gekoppeld.",
  opnieuw_koppelen: "De toestemming van Google is verlopen of ingetrokken. Koppel opnieuw met de knop hieronder.",
  google_login_niet_ingesteld: "Inloggen met Google is nog niet ingesteld: de geheimen GSC_OAUTH_CLIENT_ID en GSC_OAUTH_CLIENT_SECRET ontbreken in Supabase.",
  sleutel_onleesbaar: "De sleutel in Supabase (GSC_SERVICE_ACCOUNT) is geen geldige JSON. Plak de hele inhoud van het gedownloade bestand opnieuw.",
  google_inlog_mislukt: "Google accepteert de sleutel niet. Is de Search Console API aangezet in Google Cloud, en is de sleutel niet verwijderd?",
  geen_rechten: "Het gekoppelde account heeft geen toegang tot www.nestmundo.com in Search Console. Koppel met het Google-account dat eigenaar is in Search Console.",
};

const TERUG: Record<string, string> = {
  ok: "Gekoppeld met Google. De zoekcijfers staan hieronder.",
  geweigerd: "Je hebt bij Google geen toestemming gegeven. Er is niets gekoppeld.",
  geen_toestemming: "Zet bij Google het vinkje voor Search Console aan en probeer het opnieuw.",
  mislukt: "Koppelen met Google is niet gelukt. Probeer het opnieuw.",
};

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

// Per dag bij 7 dagen, anders per week (maandag), zodat de staven leesbaar blijven op een telefoon.
function perPeriode(rijen: Rij[], dagen: number) {
  if (dagen <= 7) return rijen.map((r) => ({ label: datum(r.sleutel), klikken: r.klikken, vertoningen: r.vertoningen }));
  const weken = new Map<string, { klikken: number; vertoningen: number }>();
  for (const r of rijen) {
    const d = new Date(r.sleutel);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const k = d.toISOString().slice(0, 10);
    const w = weken.get(k) ?? { klikken: 0, vertoningen: 0 };
    w.klikken += r.klikken; w.vertoningen += r.vertoningen;
    weken.set(k, w);
  }
  return [...weken.entries()].sort().map(([k, w]) => ({ label: datum(k), ...w }));
}

function Tabel({ kop, rijen, naam }: { kop: string; rijen: Rij[]; naam: (s: string) => string }) {
  if (rijen.length === 0) return null;
  return (
    <table className="stack">
      <thead><tr><th>{kop}</th><th>Klikken</th><th>Vertoningen</th><th>Klikratio</th><th>Gem. positie</th></tr></thead>
      <tbody>{rijen.map((r) => (
        <tr key={r.sleutel}>
          <td className="kop">{naam(r.sleutel)}</td>
          <td data-label="Klikken">{n(r.klikken)}</td>
          <td data-label="Vertoningen">{n(r.vertoningen)}</td>
          <td data-label="Klikratio">{r.ctr}%</td>
          <td data-label="Gem. positie">{r.positie}</td>
        </tr>
      ))}</tbody>
    </table>
  );
}

export default function Zoekverkeer() {
  const [dagen, setDagen] = useState(28);
  const [data, setData] = useState<Data | null>(null);
  const [fout, setFout] = useState("");
  const [laden, setLaden] = useState(true);
  const [meer, setMeer] = useState(false);
  const [googleLogin, setGoogleLogin] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [opnieuw, setOpnieuw] = useState(0);
  // Melding na terugkomst van Google (?google=ok of een fout), daarna uit de adresbalk halen.
  const [melding] = useState(() => {
    const p = new URLSearchParams(location.search);
    const g = p.get("google");
    if (g) { p.delete("google"); history.replaceState(null, "", `${location.pathname}${p.size ? `?${p}` : ""}`); }
    return g ? TERUG[g] ?? null : null;
  });

  useEffect(() => {
    setLaden(true); setFout("");
    supabase.functions.invoke("search-console", { body: { dagen } }).then(({ data: d, error }) => {
      setLaden(false);
      if (error) { setFout("De zoekcijfers konden niet worden opgehaald. Staat de serverfunctie search-console al live?"); return; }
      setGoogleLogin(Boolean(d?.google_login));
      if (d?.error) { setData(null); setFout(UITLEG[d.error] ?? `Search Console gaf een fout: ${d.error}`); return; }
      setData(d as Data);
    });
  }, [dagen, opnieuw]);

  const koppelen = async () => {
    setBezig(true);
    const { data: d } = await supabase.functions.invoke("search-console", { body: { actie: "koppelen" } });
    if (d?.url) { location.href = d.url; return; }
    setBezig(false);
    setFout(UITLEG[d?.error] ?? "Koppelen kon niet worden gestart.");
  };
  const ontkoppelen = async () => {
    if (!confirm("Koppeling met Google ontkoppelen? De zoekcijfers verdwijnen dan uit het beheer.")) return;
    setBezig(true);
    await supabase.functions.invoke("search-console", { body: { actie: "ontkoppelen" } });
    setBezig(false); setOpnieuw((x) => x + 1);
  };

  const periode = data ? perPeriode(data.per_dag, data.dagen) : [];

  return (
    <section className="card">
      <h2>Gevonden in Google</h2>
      <div className="row groepkeuze" role="group" aria-label="Periode">
        {[7, 28, 90].map((d) => (
          <button key={d} className={`chip ${dagen === d ? "on" : ""}`} aria-pressed={dagen === d} onClick={() => setDagen(d)}>
            {d} dagen
          </button>
        ))}
      </div>
      {laden && <p className="muted">Zoekcijfers laden…</p>}
      {melding && <p><b>{melding}</b></p>}
      {!laden && fout && <p className="muted">{fout}</p>}
      {!laden && fout && googleLogin && (
        <p><button onClick={koppelen} disabled={bezig}>{bezig ? "Even wachten…" : "Koppel met Google"}</button></p>
      )}
      {!laden && fout && googleLogin && (
        <p className="muted">Log in met het Google-account dat eigenaar is van www.nestmundo.com in Search Console.
          Nestmundo krijgt alleen leesrechten op de zoekcijfers, niets anders.</p>
      )}
      {!laden && data && <>
        <p className="muted">www.nestmundo.com, {datum(data.van)} t/m {datum(data.tot)}. Google loopt ongeveer twee dagen achter.</p>
        <div className="stats">
          <div className="stat"><b>{n(data.totaal.vertoningen)}</b>Vertoningen<div className="muted">keer in de zoekresultaten</div></div>
          <div className="stat"><b>{n(data.totaal.klikken)}</b>Klikken<div className="muted">naar de website</div></div>
          <div className="stat"><b>{data.totaal.ctr}%</b>Klikratio</div>
          <div className="stat"><b>{data.totaal.positie || "–"}</b>Gem. positie<div className="muted">1 = bovenaan</div></div>
        </div>
        {periode.length > 0 && <>
          <h3>Vertoningen per {data.dagen <= 7 ? "dag" : "week"}</h3>
          <Staven rijen={periode.map((p) => ({ label: p.label, waarde: p.vertoningen }))} />
          <h3>Klikken per {data.dagen <= 7 ? "dag" : "week"}</h3>
          <Staven rijen={periode.map((p) => ({ label: p.label, waarde: p.klikken }))} />
        </>}
        <h3>Zoekwoorden</h3>
        {data.zoekwoorden.length === 0
          ? <p className="muted">Nog geen zoekwoorden. Google toont zoekwoorden pas als er genoeg mensen op zochten.</p>
          : <Tabel kop="Zoekwoord" rijen={meer ? data.zoekwoorden : data.zoekwoorden.slice(0, 10)} naam={(s) => s} />}
        {data.zoekwoorden.length > 10 && (
          <button className="chip" onClick={() => setMeer(!meer)}>{meer ? "Minder tonen" : `Alle ${data.zoekwoorden.length} tonen`}</button>
        )}
        <h3>Pagina's</h3>
        <Tabel kop="Pagina" rijen={data.paginas.slice(0, 10)} naam={pagina} />
        <h3>Landen en apparaten</h3>
        <Tabel kop="Land" rijen={data.landen} naam={land} />
        <Tabel kop="Apparaat" rijen={data.apparaten} naam={(s) => APPARAAT[s] ?? s} />
        {data.via === "google" && (
          <p className="muted">Gekoppeld via een Google-account.{" "}
            <button className="link" onClick={ontkoppelen} disabled={bezig}>Ontkoppelen</button></p>
        )}
      </>}
    </section>
  );
}
