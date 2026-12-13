import { useEffect, useState } from "react";
import { errText, supabase } from "./supabase";

// Aanbrengen (doorverwijzen): partneraanmeldingen van de website (nestmundo.com/partners/), partners met hun code en
// commissie, gezinnen die anderen uitnodigen, beloningen die met de hand moeten, en de instellingen.
// Database: migratie 20261213070000_aanbrengen.sql in Nestmundo.com-app.

interface Instellingen {
  korting_centen: number; commissie_pct: number; wachtdagen: number; commissie_maanden: number;
  max_beloningen_jaar: number; min_uitbetaling_centen: number;
}
interface Aanmelding {
  id: number; aangevraagd_op: string; naam: string; email: string; bedrijf: string | null; btw_nummer: string | null;
  kanaal: string; link: string | null; bereik: string | null; gewenste_code: string | null; bericht: string | null;
  taal: string; status: "nieuw" | "goedgekeurd" | "afgewezen";
}
interface Munt { munt: string; wacht: number | null; vrij: number | null; uitbetaald: number | null }
interface Partner {
  id: string; code: string; naam: string | null; email: string | null; bedrijf: string | null; btw_nummer: string | null;
  iban: string | null; commissie_pct: number | null; korting_centen: number | null; actief: boolean; notitie: string | null; aangemaakt_op: string;
  aangemeld: number; betaald: number; per_munt: Munt[];
}
interface Overzicht {
  instellingen: Instellingen; aanmeldingen: Aanmelding[]; partners: Partner[];
  gezinnen: { codes: number; aangebracht: number; betaald: number; geblokkeerd: number };
  beloningen: Record<string, number>;
  handmatig: { id: number; gezin: string; vrij_op: string; hoe: string | null }[];
  top_gezinnen: { code: string; gezin: string; aangebracht: number; betaald: number }[];
}

const APP = "https://app.nestmundo.com";
const KANAAL: Record<string, string> = {
  blog: "Blog of website", social: "Social media", nieuwsbrief: "Nieuwsbrief", school: "School of opvang",
  makelaar: "Makelaar", relocatie: "Relocatie of HR", anders: "Anders",
};
const BELONING: Record<string, string> = {
  wacht: "in wachttijd", te_geven: "klaar om te geven", gegeven: "gegeven", later: "wacht op abonnement", handmatig: "met de hand", vervallen: "vervallen",
};
const euro = (c: number | null, munt = "EUR") => ((c ?? 0) / 100).toLocaleString("nl-NL", { style: "currency", currency: munt });
const d = (s: string | null) => (s ? new Date(s).toLocaleDateString("nl-NL") : "–");

export async function telNieuweAanmeldingen(): Promise<number> {
  const { data, error } = await supabase.rpc("admin_aanbreng_overzicht");
  if (error) throw error;
  return ((data as Overzicht).aanmeldingen ?? []).filter((a) => a.status === "nieuw").length;
}

export default function Aanbrengers({ bijgewerkt }: { bijgewerkt?: (n: number) => void }) {
  const [o, setO] = useState<Overzicht | null>(null);
  const [err, setErr] = useState("");
  const [melding, setMelding] = useState("");
  const [nieuw, setNieuw] = useState<{ code: string; naam: string; email: string; bedrijf: string; btw: string; iban: string; pct: string; korting: string; aanmelding: number | null } | null>(null);
  const [link, setLink] = useState("");
  const [inst, setInst] = useState<Instellingen | null>(null);
  const [bezig, setBezig] = useState(false);

  const laad = () => supabase.rpc("admin_aanbreng_overzicht").then(({ data, error }) => {
    if (error) return setErr(/aanbreng/.test(error.message) ? "De tabellen voor aanbrengen staan nog niet in de database." : errText(error));
    const x = data as Overzicht;
    setO(x); setInst(x.instellingen);
    bijgewerkt?.(x.aanmeldingen.filter((a) => a.status === "nieuw").length);
  });
  useEffect(() => { laad(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const rpc = async (fn: string, args: Record<string, unknown>) => {
    setErr(""); setMelding("");
    const { data, error } = await supabase.rpc(fn, args);
    if (error) { setErr(errText(error)); return null; }
    laad();
    return data;
  };

  const uitAanmelding = (a: Aanmelding) => setNieuw({
    code: (a.gewenste_code ?? a.naam.split(" ")[0] ?? "").toUpperCase().replace(/[^A-Z0-9]/g, ""),
    naam: a.naam, email: a.email, bedrijf: a.bedrijf ?? "", btw: a.btw_nummer ?? "", iban: "", pct: "", korting: "", aanmelding: a.id,
  });
  const maak = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nieuw) return;
    const r = await rpc("admin_aanbreng_partner_maken", {
      p_code: nieuw.code, p_naam: nieuw.naam, p_email: nieuw.email, p_bedrijf: nieuw.bedrijf, p_btw_nummer: nieuw.btw,
      p_iban: nieuw.iban, p_commissie_pct: nieuw.pct ? Number(nieuw.pct) : null, p_aanmelding: nieuw.aanmelding,
      p_korting_centen: nieuw.korting ? Math.round(Number(nieuw.korting.replace(",", ".")) * 100) : null,
    }) as { code: string; token: string } | null;
    if (r) { setLink(`${APP}/partner/${r.token}`); setNieuw(null); }
  };
  const nieuweLink = async (p: Partner) => {
    if (!window.confirm(`Nieuwe geheime link voor ${p.code}? De oude link werkt dan niet meer.`)) return;
    const t = await rpc("admin_aanbreng_nieuwe_link", { p_id: p.id }) as string | null;
    if (t) setLink(`${APP}/partner/${t}`);
  };
  const uitbetalen = async (p: Partner, m: Munt) => {
    const kenmerk = window.prompt(`Je hebt ${euro(m.vrij, m.munt)} overgemaakt aan ${p.naam ?? p.code}${p.iban ? ` (${p.iban})` : ""}? Factuurnummer van de partner:`);
    if (kenmerk === null) return;
    const n = await rpc("admin_aanbreng_uitbetalen", { p_id: p.id, p_munt: m.munt, p_kenmerk: kenmerk });
    if (n) setMelding(`${euro(Number(n), m.munt)} vastgelegd als uitbetaald.`);
  };
  const bewerk = async (p: Partner, veld: Partial<Partner>) => {
    const x = { ...p, ...veld };
    await rpc("admin_aanbreng_partner_bijwerken", {
      p_id: x.id, p_naam: x.naam ?? "", p_email: x.email ?? "", p_bedrijf: x.bedrijf ?? "", p_btw_nummer: x.btw_nummer ?? "",
      p_iban: x.iban ?? "", p_commissie_pct: x.commissie_pct, p_actief: x.actief, p_notitie: x.notitie ?? "",
      p_korting_centen: x.korting_centen,
    });
  };
  const verwerken = async () => {
    setBezig(true); setErr(""); setMelding("");
    const { data, error } = await supabase.functions.invoke("aanbreng", { body: { actie: "verwerken" } });
    setBezig(false);
    if (error) return setErr(errText(error));
    const u = (data as { uitkomst: Record<string, number> }).uitkomst ?? {};
    setMelding(Object.keys(u).length ? Object.entries(u).map(([k, v]) => `${v} ${BELONING[k] ?? k}`).join(", ") : "Er was niets te geven.");
    laad();
  };
  const bewaarInst = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inst) return;
    await rpc("admin_aanbreng_instellingen", {
      p_korting_centen: inst.korting_centen, p_commissie_pct: inst.commissie_pct, p_wachtdagen: inst.wachtdagen,
      p_commissie_maanden: inst.commissie_maanden, p_max_beloningen_jaar: inst.max_beloningen_jaar,
      p_min_uitbetaling_centen: inst.min_uitbetaling_centen,
    });
    setMelding("Instellingen bewaard. Let op: verander je de korting, pas dan ook de aanbieding in de Play Console aan.");
  };
  const codeUit = async () => {
    const c = window.prompt("Welke code (van een gezin of partner) wil je uitzetten? Zet je hem later weer aan, typ dan +CODE.");
    if (!c) return;
    await rpc("admin_aanbreng_code_actief", { p_code: c.replace(/^\+/, ""), p_actief: c.startsWith("+") });
    setMelding(`Code ${c.replace(/^\+/, "").toUpperCase()} staat ${c.startsWith("+") ? "aan" : "uit"}.`);
  };

  if (err && !o) return <div className="card"><div className="error">{err}</div></div>;
  if (!o) return <div className="card"><p className="muted">Laden…</p></div>;

  const open = o.aanmeldingen.filter((a) => a.status === "nieuw");
  const tekoop = (k: keyof Instellingen, label: string, schaal = 1) => inst && (
    <label style={{ display: "block", marginTop: ".4rem" }}>{label}
      <input type="number" step="any" value={inst[k] / schaal} style={{ maxWidth: 120, marginLeft: ".5rem" }}
        onChange={(e) => setInst({ ...inst, [k]: Math.round(Number(e.target.value) * schaal) })} />
    </label>
  );

  return (
    <>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Aanbrengen</h3>
        <p className="muted">Nieuwe gezinnen krijgen {euro(o.instellingen.korting_centen)} korting op het eerste jaar. Gezinnen die
          aanbrengen krijgen een maand gratis, partners {Number(o.instellingen.commissie_pct)}% commissie over de eerste {o.instellingen.commissie_maanden} maanden.
          Alles na {o.instellingen.wachtdagen} dagen wachttijd.</p>
        {err && <div className="error">{err}</div>}
        {melding && <div className="ok">{melding}</div>}
        {link && <div className="ok" style={{ wordBreak: "break-all" }}>
          Geheime link voor de partner (alleen nu te zien, stuur hem door): <b>{link}</b>
          <div><button className="link" onClick={() => navigator.clipboard.writeText(link)}>Kopiëren</button> · <button className="link" onClick={() => setLink("")}>Sluiten</button></div>
        </div>}
        <p>Gezinnen: {o.gezinnen.codes} codes, {o.gezinnen.aangebracht} aangebracht, {o.gezinnen.betaald} betalen, {o.gezinnen.geblokkeerd} geblokkeerd.
          Beloningen: {Object.entries(o.beloningen).map(([k, v]) => `${v} ${BELONING[k] ?? k}`).join(", ") || "nog geen"}.</p>
        <div className="row">
          <button disabled={bezig} onClick={verwerken}>{bezig ? "Bezig…" : "Beloningen nu geven"}</button>
          <button className="secondary" onClick={() => setNieuw({ code: "", naam: "", email: "", bedrijf: "", btw: "", iban: "", pct: "", korting: "", aanmelding: null })}>Partner toevoegen</button>
          <button className="secondary" onClick={codeUit}>Code uit- of aanzetten</button>
        </div>
      </div>

      {nieuw && <form className="card" onSubmit={maak}>
        <h3 style={{ marginTop: 0 }}>Partner maken</h3>
        <p className="muted">Alleen partners met een bedrijf (KvK of btw-nummer) die een factuur sturen. Particulieren: geen geldcommissie.</p>
        <label>Code (4 tot 20 letters of cijfers)<input value={nieuw.code} onChange={(e) => setNieuw({ ...nieuw, code: e.target.value.toUpperCase() })} required /></label>
        <label>Naam<input value={nieuw.naam} onChange={(e) => setNieuw({ ...nieuw, naam: e.target.value })} /></label>
        <label>E-mail<input type="email" value={nieuw.email} onChange={(e) => setNieuw({ ...nieuw, email: e.target.value })} /></label>
        <label>Bedrijf<input value={nieuw.bedrijf} onChange={(e) => setNieuw({ ...nieuw, bedrijf: e.target.value })} /></label>
        <label>KvK- of btw-nummer<input value={nieuw.btw} onChange={(e) => setNieuw({ ...nieuw, btw: e.target.value })} /></label>
        <label>IBAN (mag later)<input value={nieuw.iban} onChange={(e) => setNieuw({ ...nieuw, iban: e.target.value })} /></label>
        <label>Eigen commissie % (leeg = standaard {Number(o.instellingen.commissie_pct)}%)<input type="number" step="any" value={nieuw.pct} onChange={(e) => setNieuw({ ...nieuw, pct: e.target.value })} /></label>
        <label>Eigen korting voor het nieuwe gezin in € (leeg = standaard {euro(o.instellingen.korting_centen)})<input type="number" step="any" min="0" max="79" value={nieuw.korting} onChange={(e) => setNieuw({ ...nieuw, korting: e.target.value })} /></label>
        <p className="muted">Een afwijkende korting werkt in de Android-app alleen met een eigen aanbieding in de Play Console met de tag aanbreng-&lt;centen&gt; (bijv. aanbreng-1500 voor €15). Op de website werkt hij meteen.</p>
        <div className="row" style={{ marginTop: ".6rem" }}><button>Partner maken</button><button type="button" className="secondary" onClick={() => setNieuw(null)}>Annuleren</button></div>
      </form>}

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Aanmeldingen van partners{open.length ? ` (${open.length} nieuw)` : ""}</h3>
        {o.aanmeldingen.length === 0 && <p className="muted">Nog geen aanmeldingen via nestmundo.com/partners.</p>}
        {o.aanmeldingen.length > 0 && <table className="stack">
          <thead><tr><th>Wie</th><th>Kanaal</th><th>Bericht</th><th>Aangemeld</th><th></th></tr></thead>
          <tbody>{o.aanmeldingen.map((a) => (
            <tr key={a.id}>
              <td className="kop">{a.naam}{a.bedrijf ? ` · ${a.bedrijf}` : ""}<div><a href={`mailto:${a.email}`}>{a.email}</a></div>
                <div className="muted" style={{ fontSize: ".8rem" }}>{a.btw_nummer ? `KvK/btw: ${a.btw_nummer}` : "Geen KvK/btw opgegeven"} · {a.taal.toUpperCase()}</div></td>
              <td data-label="Kanaal">{KANAAL[a.kanaal] ?? a.kanaal}{a.bereik ? <div className="muted">{a.bereik}</div> : null}
                {a.link ? <div><a href={/^https?:\/\//.test(a.link) ? a.link : `https://${a.link}`} target="_blank" rel="noreferrer noopener">{a.link}</a></div> : null}</td>
              <td data-label="Bericht" style={{ whiteSpace: "pre-wrap" }}>{a.bericht ?? "–"}{a.gewenste_code ? <div className="muted">Code: {a.gewenste_code}</div> : null}</td>
              <td data-label="Aangemeld">{d(a.aangevraagd_op)}<div className="muted">{a.status}</div></td>
              <td>{a.status === "nieuw" && <>
                <button className="link" onClick={() => uitAanmelding(a)}>Goedkeuren</button>{" · "}
                <button className="link" onClick={() => rpc("admin_aanbreng_aanmelding_status", { p_id: a.id, p_status: "afgewezen" })}>Afwijzen</button>
              </>}{" "}<button className="link" onClick={() => window.confirm("Aanmelding verwijderen?") && rpc("admin_aanbreng_aanmelding_verwijderen", { p_id: a.id })}>Verwijderen</button></td>
            </tr>
          ))}</tbody>
        </table>}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Partners</h3>
        {o.partners.length === 0 && <p className="muted">Nog geen partners.</p>}
        {o.partners.length > 0 && <table className="stack">
          <thead><tr><th>Code</th><th>Partner</th><th>Gezinnen</th><th>Commissie</th><th></th></tr></thead>
          <tbody>{o.partners.map((p) => (
            <tr key={p.id} style={{ opacity: p.actief ? 1 : .55 }}>
              <td className="kop">{p.code}<div className="muted" style={{ fontSize: ".8rem" }}>sinds {d(p.aangemaakt_op)}{p.actief ? "" : " · uit"}</div></td>
              <td data-label="Partner">{p.naam ?? "–"}{p.bedrijf ? ` · ${p.bedrijf}` : ""}
                {p.email && <div><a href={`mailto:${p.email}`}>{p.email}</a></div>}
                <div className="muted" style={{ fontSize: ".8rem" }}>{p.btw_nummer ?? "geen KvK/btw"} · {p.iban ?? "geen IBAN"}</div>
                <div style={{ fontSize: ".85rem" }}>Commissie {Number(p.commissie_pct ?? o.instellingen.commissie_pct)}%{p.commissie_pct == null ? " (standaard)" : ""} · korting {euro(p.korting_centen ?? o.instellingen.korting_centen)}{p.korting_centen == null ? " (standaard)" : ""}</div></td>
              <td data-label="Gezinnen">{p.aangemeld} aangemeld<div className="muted">{p.betaald} betalen</div></td>
              <td data-label="Commissie">{p.per_munt.length === 0 ? "–" : p.per_munt.map((m) => (
                <div key={m.munt}>wacht {euro(m.wacht, m.munt)} · <b>vrij {euro(m.vrij, m.munt)}</b> · betaald {euro(m.uitbetaald, m.munt)}
                  {(m.vrij ?? 0) > 0 && <div><button className="link" onClick={() => uitbetalen(p, m)}>
                    {(m.vrij ?? 0) < o.instellingen.min_uitbetaling_centen ? "Toch uitbetalen (onder minimum)" : "Uitbetaald vastleggen"}</button></div>}
                </div>))}</td>
              <td>
                <button className="link" onClick={() => nieuweLink(p)}>Nieuwe link</button>{" · "}
                <button className="link" onClick={() => { const i = window.prompt("IBAN", p.iban ?? ""); if (i !== null) bewerk(p, { iban: i }); }}>IBAN</button>{" · "}
                <button className="link" onClick={() => { const c = window.prompt(`Commissie in % voor ${p.code} (leeg = standaard ${Number(o.instellingen.commissie_pct)}%)`, p.commissie_pct == null ? "" : String(Number(p.commissie_pct))); if (c !== null) bewerk(p, { commissie_pct: c.trim() ? Number(c.replace(",", ".")) : null }); }}>Commissie</button>{" · "}
                <button className="link" onClick={() => { const c = window.prompt(`Korting in € voor gezinnen met code ${p.code} (leeg = standaard ${euro(o.instellingen.korting_centen)}). Android: maak ook een Play-aanbieding met de tag aanbreng-<centen>.`, p.korting_centen == null ? "" : String(p.korting_centen / 100)); if (c !== null) bewerk(p, { korting_centen: c.trim() ? Math.round(Number(c.replace(",", ".")) * 100) : null }); }}>Korting</button>{" · "}
                <button className="link" onClick={() => bewerk(p, { actief: !p.actief })}>{p.actief ? "Uitzetten" : "Aanzetten"}</button>
              </td>
            </tr>
          ))}</tbody>
        </table>}
      </div>

      {o.handmatig.length > 0 && <div className="card">
        <h3 style={{ marginTop: 0 }}>Gratis maand met de hand geven ({o.handmatig.length})</h3>
        <p className="muted">Dit lukte niet vanzelf (bijvoorbeeld een betaling via de App Store). Geef de maand zelf in Stripe of RevenueCat en vink hem dan af.</p>
        {o.handmatig.map((b) => (
          <p key={b.id}>Gezin <code>{b.gezin}</code> · sinds {d(b.vrij_op)}{" "}
            <button className="link" onClick={() => rpc("admin_aanbreng_beloning", { p_id: b.id, p_gegeven: true })}>Gegeven</button>{" · "}
            <button className="link" onClick={() => rpc("admin_aanbreng_beloning", { p_id: b.id, p_gegeven: false })}>Laten vervallen</button></p>
        ))}
      </div>}

      {o.top_gezinnen.length > 0 && <div className="card">
        <h3 style={{ marginTop: 0 }}>Gezinnen die het meest uitnodigen</h3>
        <table className="stack"><thead><tr><th>Gezin</th><th>Code</th><th>Aangebracht</th><th>Betalen</th></tr></thead>
          <tbody>{o.top_gezinnen.map((g) => <tr key={g.code}><td className="kop">{g.gezin}</td><td data-label="Code">{g.code}</td><td data-label="Aangebracht">{g.aangebracht}</td><td data-label="Betalen">{g.betaald}</td></tr>)}</tbody>
        </table>
      </div>}

      {inst && <form className="card" onSubmit={bewaarInst}>
        <h3 style={{ marginTop: 0 }}>Instellingen</h3>
        {tekoop("korting_centen", "Korting nieuw gezin (€, eerste jaar)", 100)}
        {tekoop("commissie_pct", "Commissie partners (%)")}
        {tekoop("commissie_maanden", "Commissie over de eerste ... maanden")}
        {tekoop("wachtdagen", "Wachttijd (dagen, minimaal 14)")}
        {tekoop("max_beloningen_jaar", "Maximaal gratis maanden per gezin per jaar")}
        {tekoop("min_uitbetaling_centen", "Minimum uitbetaling (€)", 100)}
        <button style={{ marginTop: ".8rem" }}>Bewaren</button>
      </form>}
    </>
  );
}
