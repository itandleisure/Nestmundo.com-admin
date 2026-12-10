import { useEffect, useState } from "react";
import { errText, supabase } from "./supabase";

// Taalcoaches: aanmeldingen screenen, goedkeuren, pauzeren en meldingen van gezinnen afhandelen.
// Een coach is pas zichtbaar voor gezinnen als identiteit en proefles zijn afgevinkt en de status "goedgekeurd" is.
// Voor lessen aan kinderen is ook een bewijs van goed gedrag nodig dat niet ouder is dan een jaar.

interface Coach {
  id: string; voornaam: string; avatar: string; email: string | null; over_mij: string; talen: string[]; groepen: string[]; land: string;
  uurprijs_cent: number; status: string; id_gecontroleerd: boolean; bewijs_soort: string | null; bewijs_datum: string | null;
  bewijs_geldig: boolean; proefles_gedaan: boolean; beheer_notitie: string | null; pauze_reden: string | null; zichtbaar: boolean;
  uitbetaling_klaar: boolean; lessen_gegeven: number; lessen_gepland: number; meldingen_open: number; created_at: string;
}
interface Melding {
  id: string; coach_id: string; coach_voornaam: string; les_start: string | null; leerling_groep: string | null; door_kind: boolean;
  reden: string; toelichting: string | null; created_at: string; afgehandeld_at: string | null;
}

const STATUS: Record<string, string> = { aangemeld: "Aangemeld", goedgekeurd: "Goedgekeurd", gepauzeerd: "Gepauzeerd", afgewezen: "Afgewezen" };
const REDEN: Record<string, string> = {
  voelde_niet_goed: "Voelde niet goed", ongepast: "Iets ongepasts", contact_buiten_app: "Wilde contact buiten de app",
  kwaliteit: "Les was niet goed", anders: "Iets anders",
};
const BEWIJS: Record<string, string> = { vog: "VOG (Nederland)", certificado: "Certificado de Delitos de Naturaleza Sexual (Spanje)", anders: "Ander bewijs" };
const euro = (c: number) => `€ ${(c / 100).toFixed(2).replace(".", ",")}`;
const d = (s: string | null) => (s ? new Date(s).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short" }) : "–");

export async function telOpenCoaches(): Promise<number> {
  const { data } = await supabase.rpc("admin_coaches");
  return ((data as Coach[]) ?? []).filter((c) => c.status === "aangemeld" || c.meldingen_open > 0).length;
}

export default function Coaches({ bijgewerkt }: { bijgewerkt?: (n: number) => void }) {
  const [rows, setRows] = useState<Coach[]>([]);
  const [meldingen, setMeldingen] = useState<Melding[]>([]);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const load = async () => {
    const [c, m] = await Promise.all([supabase.rpc("admin_coaches"), supabase.rpc("admin_coach_meldingen")]);
    if (c.error) return setErr(errText(c.error));
    const lijst = (c.data as Coach[]) ?? [];
    setRows(lijst); setMeldingen((m.data as Melding[]) ?? []);
    bijgewerkt?.(lijst.filter((x) => x.status === "aangemeld" || x.meldingen_open > 0).length);
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const open = meldingen.filter((m) => !m.afgehandeld_at);

  return (
    <>
      {err && <div className="error">{err}</div>}
      {msg && <div className="card">{msg}</div>}
      {open.length > 0 && <div className="card">
        <h3>🚩 Open meldingen ({open.length})</h3>
        <p className="muted">Elke melding zet de coach meteen op pauze. Neem contact op met het gezin (via een supportticket) en met de coach,
          en beslis dan: weer goedkeuren of afwijzen. Bij twijfel over de veiligheid van een kind: afwijzen.</p>
        {open.map((m) => (
          <div key={m.id} className="card">
            <p><b>{m.coach_voornaam}</b> · {REDEN[m.reden] ?? m.reden}{m.door_kind ? " · gemeld door het kind zelf" : " · gemeld door een ouder"}</p>
            <p className="muted">Les: {d(m.les_start)}{m.leerling_groep ? ` · ${m.leerling_groep}` : ""} · gemeld {d(m.created_at)}</p>
            {m.toelichting && <p style={{ whiteSpace: "pre-wrap" }}>{m.toelichting}</p>}
            <button className="secondary" onClick={async () => {
              const { error } = await supabase.rpc("admin_coach_melding_afhandelen", { p_id: m.id });
              if (error) setErr(errText(error)); else load();
            }}>Afgehandeld</button>
          </div>
        ))}
      </div>}

      <div className="card">
        <p className="muted">{rows.length} coaches · {rows.filter((r) => r.zichtbaar).length} zichtbaar voor gezinnen.</p>
        <button className="secondary" onClick={async () => {
          setMsg("Bezig met uitbetalen en terugbetalen…");
          const { data, error } = await supabase.functions.invoke("coach-stripe", { body: { actie: "verwerk" } });
          if (error) setMsg(`Lukte niet: ${errText(error)}`);
          else {
            const r = data as { gelukt: number; open: number; fouten: string[] };
            setMsg(`${r.gelukt} betalingen verwerkt${r.open ? `, ${r.open} nog open: ${r.fouten.join("; ")}` : ""}.`);
          }
        }}>Uitbetalingen en terugbetalingen nu verwerken</button>
      </div>

      <Wachtlijst fout={setErr} />

      {rows.length === 0 && <p className="muted">Nog geen coaches aangemeld. Coaches melden zich aan op app.nestmundo.com/coach.</p>}
      {rows.map((c) => <CoachKaart key={c.id} c={c} klaar={load} fout={setErr} />)}
    </>
  );
}

function CoachKaart({ c, klaar, fout }: { c: Coach; klaar: () => void; fout: (s: string) => void }) {
  const [idOk, setIdOk] = useState(c.id_gecontroleerd);
  const [soort, setSoort] = useState(c.bewijs_soort ?? "");
  const [datum, setDatum] = useState(c.bewijs_datum ?? "");
  const [proef, setProef] = useState(c.proefles_gedaan);
  const [notitie, setNotitie] = useState(c.beheer_notitie ?? "");

  const bewaar = async (status: string) => {
    const { error } = await supabase.rpc("admin_coach_bijwerken", {
      p_id: c.id, p_status: status, p_id_gecontroleerd: idOk, p_bewijs_soort: soort, p_bewijs_datum: datum || null,
      p_proefles_gedaan: proef, p_notitie: notitie,
    });
    if (error) fout(errText(error)); else { fout(""); klaar(); }
  };

  return (
    <div className="card">
      <p><b>{c.avatar} {c.voornaam}</b> · {c.email ?? "–"} · <b>{STATUS[c.status] ?? c.status}</b>
        {c.zichtbaar ? " · zichtbaar" : " · niet zichtbaar"}{c.meldingen_open ? ` · 🚩 ${c.meldingen_open} open melding(en)` : ""}</p>
      <p className="muted">{c.talen.join(", ")} · {c.groepen.join(", ")} · land: {c.land} · {euro(c.uurprijs_cent)} per uur ·
        uitbetalen {c.uitbetaling_klaar ? "klaar" : "nog niet ingesteld"} · {c.lessen_gegeven} gegeven, {c.lessen_gepland} gepland · aangemeld {d(c.created_at)}</p>
      {c.over_mij && <p style={{ whiteSpace: "pre-wrap" }}>{c.over_mij}</p>}
      {c.pauze_reden && c.status === "gepauzeerd" && <p className="muted">Pauze: {c.pauze_reden}</p>}

      <div className="row" style={{ gap: "1rem", flexWrap: "wrap", alignItems: "center" }}>
        <label style={{ display: "flex", gap: ".4rem", alignItems: "center" }}>
          <input type="checkbox" checked={idOk} onChange={(e) => setIdOk(e.target.checked)} /> Identiteit gecontroleerd
        </label>
        <label style={{ display: "flex", gap: ".4rem", alignItems: "center" }}>
          <input type="checkbox" checked={proef} onChange={(e) => setProef(e.target.checked)} /> Gesprek en proefles gedaan
        </label>
      </div>
      <div className="row" style={{ gap: ".75rem", flexWrap: "wrap", alignItems: "center", marginTop: ".5rem" }}>
        <select value={soort} onChange={(e) => setSoort(e.target.value)} style={{ maxWidth: 360 }} aria-label="Bewijs van goed gedrag">
          <option value="">Geen bewijs van goed gedrag</option>
          {Object.entries(BEWIJS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <label style={{ display: "flex", gap: ".4rem", alignItems: "center" }}>
          Datum afgifte <input type="date" value={datum} onChange={(e) => setDatum(e.target.value)} />
        </label>
        {c.bewijs_datum && <span className="muted">{c.bewijs_geldig ? "geldig" : "verlopen (ouder dan een jaar)"}</span>}
      </div>
      <p className="muted">Zonder geldig bewijs (niet ouder dan een jaar) kan de coach alleen les geven aan ouders.</p>
      <textarea value={notitie} onChange={(e) => setNotitie(e.target.value)} placeholder="Notitie (alleen voor het team)" maxLength={2000}
        style={{ width: "100%", minHeight: 60 }} />
      <div className="row" style={{ gap: ".5rem", flexWrap: "wrap", marginTop: ".5rem" }}>
        <button onClick={() => bewaar("goedgekeurd")}>Goedkeuren</button>
        <button className="secondary" onClick={() => bewaar(c.status)}>Alleen opslaan</button>
        <button className="secondary" onClick={() => bewaar("gepauzeerd")}>Pauzeren</button>
        <button className="secondary" onClick={() => { if (confirm(`${c.voornaam} afwijzen? De coach is dan niet meer zichtbaar.`)) bewaar("afgewezen"); }}>Afwijzen</button>
      </div>
      <Testles c={c} klaar={klaar} fout={fout} />
    </div>
  );
}

// Testles zonder betaling: start over een paar minuten, voor het gezin van het opgegeven ouder-account.
// De coach hoeft hiervoor niet goedgekeurd of zichtbaar te zijn.
function Testles({ c, klaar, fout }: { c: Coach; klaar: () => void; fout: (s: string) => void }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [minuten, setMinuten] = useState(3);
  const [msg, setMsg] = useState("");
  if (!open) return <p style={{ marginTop: ".75rem" }}><button className="link" onClick={() => setOpen(true)}>🧪 Testles plannen (zonder betaling)</button></p>;
  return (
    <div className="card" style={{ marginTop: ".75rem" }}>
      <b>🧪 Testles met {c.voornaam}</b>
      <p className="muted">Gratis les van 60 minuten. Voor het eerste kind van het gezin dat al eens heeft ingelogd (anders voor de ouder zelf).
        De coach blijft onzichtbaar voor andere gezinnen.</p>
      <div className="row" style={{ gap: ".5rem", flexWrap: "wrap", alignItems: "center" }}>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mailadres van het ouder-account" style={{ maxWidth: 300 }} />
        <label>Start over <input type="number" min={0} max={120} value={minuten} onChange={(e) => setMinuten(Number(e.target.value))} style={{ width: 70 }} /> min</label>
        <button disabled={!email} onClick={async () => {
          const { data, error } = await supabase.rpc("admin_coach_testles", { p_coach_id: c.id, p_email: email, p_minuten: minuten });
          if (error) { fout(errText(error)); return; }
          const r = (data as { leerling: string; start_at: string }[])[0];
          setMsg(`Gepland voor ${r.leerling} om ${new Date(r.start_at).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" })}.`);
          klaar();
        }}>Plannen</button>
      </div>
      {msg && <p className="ok">{msg}</p>}
    </div>
  );
}

type Wachtende = { family_id: string; email: string | null; talen: string[]; voor: string[]; created_at: string; bericht_gestuurd_at: string | null };
const TAAL: Record<string, string> = { es: "Spaans", nl: "Nederlands", en: "Engels" };

// Gezinnen op de wachtlijst (zolang er nog geen coaches zijn). Stuur ze één keer een bericht als het zover is.
function Wachtlijst({ fout }: { fout: (s: string) => void }) {
  const [lijst, setLijst] = useState<Wachtende[]>([]);
  const [open, setOpen] = useState(false);
  const laad = () => supabase.rpc("admin_coach_wachtlijst").then(({ data, error }) => {
    if (error) fout(errText(error)); else setLijst((data as Wachtende[]) ?? []);
  });
  useEffect(() => { laad(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const telling = (w: string) => lijst.filter((x) => x.talen.includes(w)).length;
  return (
    <div className="card">
      <h3>📝 Wachtlijst ({lijst.length} gezinnen)</h3>
      <p className="muted">Spaans {telling("es")} · Nederlands {telling("nl")} · Engels {telling("en")} ·
        voor kinderen {lijst.filter((x) => x.voor.includes("kinderen")).length} · voor ouders {lijst.filter((x) => x.voor.includes("ouders")).length}</p>
      {lijst.length > 0 && <button className="secondary" onClick={() => setOpen(!open)}>{open ? "Verbergen" : "Toon lijst"}</button>}
      {open && <>
        <p className="muted">Mail ieder gezin één keer zodra er coaches zijn, en vink het dan af. Gebruik de adressen voor niets anders.</p>
        <button className="secondary" onClick={() => navigator.clipboard.writeText(lijst.filter((x) => !x.bericht_gestuurd_at && x.email).map((x) => x.email).join(", "))}>
          Kopieer adressen zonder bericht</button>
        {lijst.map((x) => (
          <p key={x.family_id}>{x.email ?? "(geen adres)"} · {x.talen.map((t) => TAAL[t] ?? t).join(", ")} · {x.voor.join(" en ")}
            <span className="muted"> · {new Date(x.created_at).toLocaleDateString("nl-NL")}</span>{" "}
            {x.bericht_gestuurd_at ? <span className="muted">· bericht gestuurd</span>
              : <button className="secondary" onClick={async () => {
                  const { error } = await supabase.rpc("admin_coach_wachtlijst_bericht", { p_family_id: x.family_id });
                  if (error) fout(errText(error)); else laad();
                }}>Bericht gestuurd</button>}
          </p>
        ))}
      </>}
    </div>
  );
}
